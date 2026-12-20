package com.minecart.logic;

import com.minecart.spice.NgSpice;
import com.minecart.spice.SpiceSolver;
import com.minecart.misc.CoreStrings;
import com.minecart.event.events.Event;
import com.minecart.event.events.ServerTickEvent;
import com.minecart.foundation.Circuit;
import com.minecart.foundation.World;
import com.minecart.registry.CircuitElementType;
import com.minecart.serialization.TagUtil;
import com.minecart.serialization.tag.CompoundTag;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Server-side simulation for a {@link Circuit}: per-tick electrical solve (via ngspice, see
 * {@link SpiceSolver}) and world integration. Structure and serialization are on {@link Circuit}.
 */
public class ServerCircuit extends Circuit {

    private static final Logger log = LoggerFactory.getLogger(ServerCircuit.class);
    private static final double CURRENT_SYNC_EPSILON = 1e-12;

    protected boolean dirty;
    private boolean lastSolveFailed;

    /** True if the latest electrical solve fell back to zeroed readings. False before the first tick. */
    public boolean lastSolveFailed() {
        return lastSolveFailed;
    }

    /** Edges that transitioned into overpowered this tick; drained by {@link ServerWorld} after {@link #tick()}. */
    protected final List<CircuitEdge> overpoweredThisTick = new ArrayList<>();

    protected final ServerTickEvent.Circuit preTick = new ServerTickEvent.Circuit(ServerTickEvent.Phase.PRE, this);
    protected final ServerTickEvent.Circuit postTick = new ServerTickEvent.Circuit(ServerTickEvent.Phase.POST, this);

    /**
     * Invoke when the electrical model or topology must be rebuilt (new variables / relations).
     */
    public void markDirty() {
        this.dirty = true;
    }

    @Override
    public ServerWorld getWorld() {
        World w = super.getWorld();
        if (w != null && !(w instanceof ServerWorld)) {
            throw new IllegalStateException("ServerCircuit is bound to a non-server world: " + w.getClass().getName());
        }
        return (ServerWorld) w;
    }

    @Override
    public void setWorld(World world) {
        if (world != null && !(world instanceof ServerWorld)) {
            throw new IllegalArgumentException("ServerCircuit requires ServerWorld");
        }
        super.setWorld(world);
    }

    public void setWorld(ServerWorld world) {
        super.setWorld(world);
    }

    /**
     * Creates a node in this world's graph (delegates to {@link ServerWorld#createNode}).
     * Call from circuit-level orchestration (e.g. {@link CircuitComponent} during {@link CircuitComponent#generate()}) instead of reaching the world from an element.
     */
    public <T extends CircuitNode> T createNode(CircuitElementType<T> type) {
        ServerWorld w = getWorld();
        if (w == null) {
            throw new IllegalStateException("ServerCircuit has no world");
        }
        return w.createNode(type);
    }

    /**
     * Connects two nodes with an edge (delegates to {@link ServerWorld#connect}).
     * @see #createNode(CircuitElementType)
     */
    public <T extends CircuitEdge> T connect(CircuitElementType<T> type, CircuitNode node1, CircuitNode node2) {
        ServerWorld w = getWorld();
        if (w == null) {
            throw new IllegalStateException("ServerCircuit has no world");
        }
        return w.connect(type, node1, node2);
    }

    /**
     * Moves edges reported as newly overpowered this tick to the caller; list is cleared.
     */
    public List<CircuitEdge> drainOverpoweredThisTick() {
        if (overpoweredThisTick.isEmpty()) {
            return List.of();
        }
        List<CircuitEdge> copy = new ArrayList<>(overpoweredThisTick);
        overpoweredThisTick.clear();
        return copy;
    }

    public ServerCircuit() {
        super(UUID.randomUUID());
        dirty = false;
    }

    public ServerCircuit(UUID id) {
        super(id);
        dirty = false;
    }

    /**
     * Whether the ngspice electrical backend is available (libngspice loaded). ngspice is the sole
     * electrical solver — the old hand-rolled EJML linear solver was removed on 2026-09-20 — so when
     * this is {@code false} the simulation cannot solve and every tick zeroes the circuit. Tests use it
     * to skip electrical assertions on a machine without ngspice installed.
     */
    public static final boolean SPICE_BACKEND = NgSpice.available();

    private double tickRateOrDefault() {
        ServerWorld w = getWorld();
        return w != null ? w.getTickRate() : 0.05;
    }

    public void tick() {
        post(preTick);
        overpoweredThisTick.clear();
        if (dirty) {
            update();
            dirty = false;
        }

        Map<CircuitEdge, Double> previousCurrents = snapshotCurrents();
        // ngspice is the sole electrical solver. Any non-OK result (a real solve failure, an element
        // ngspice can't model, or libngspice missing) is a failure: zero the circuit, don't mask it.
        lastSolveFailed = SpiceSolver.solve(nodes, edges, components, tickRateOrDefault())
                != SpiceSolver.Result.OK;
        if (lastSolveFailed) {
            log.warn("electrical solve failed for circuit {}; resetting {} nodes and {} edges to zero",
                    getId(), nodes.size(), edges.size());
            resetElectricalVariablesToZero();
        }
        notifyCurrentChanges(previousCurrents);

        for (CircuitNode node : nodes) {
            node.tick();
        }
        for (CircuitEdge edge : edges) {
            if (!edge.isOverpowered() && edge.shortCircuit()) {
                overpoweredThisTick.add(edge);
            }
            edge.tick();
        }
        post(postTick);
    }

    public boolean destroy(CircuitNode node, boolean simulate) {
        if (simulate) {
            return this.nodes.contains(node);
        }

        ServerWorld w = getWorld();
        if (w == null) {
            throw new IllegalStateException("ServerCircuit has no world");
        }
        for (CircuitEdge edge : new java.util.ArrayList<>(node.getConnection())) {
            w.disconnectWithoutRemoveEvent(edge);
        }

        this.nodes.remove(node);
        this.markDirty();
        return true;
    }

    @Override
    public boolean destroyNodeForTopologyMirror(CircuitNode node) {
        return destroy(node, false);
    }

    protected void update() {
        for (CircuitNode node : nodes) {
            node.setGround(false);
        }
        // Ground exactly one reference node PER connected component. A circuit can hold several
        // disconnected subgraphs (circuits only ever merge, never split), so grounding only the
        // first node of the whole circuit leaves every other subgraph without a voltage reference —
        // ngspice sees a floating subcircuit (no DC path to node 0), the solve is singular and the
        // tick zeroes everything. SpiceSolver maps a grounded node to SPICE node "0"; a degree-0 node
        // forms its own component and is grounded too so it has a well-posed V=0. For the normal
        // single-connected-circuit case this grounds exactly the first node, identical to before.
        Set<CircuitNode> visited = new java.util.HashSet<>();
        for (CircuitNode seed : nodes) {
            if (visited.contains(seed)) {
                continue;
            }
            seed.setGround(true);
            bfs(seed, visited::add, e -> {});
        }
    }

    private Map<CircuitEdge, Double> snapshotCurrents() {
        Map<CircuitEdge, Double> previous = new HashMap<>();
        for (CircuitEdge edge : edges) {
            previous.put(edge, edge.getCurrent().getValue());
        }
        return previous;
    }

    private void resetElectricalVariablesToZero() {
        for (CircuitNode node : nodes) {
            node.getVoltage().setValue(0.0);
        }
        for (CircuitEdge edge : edges) {
            edge.getCurrent().setValue(0.0);
        }
    }

    private void notifyCurrentChanges(Map<CircuitEdge, Double> previousCurrents) {
        ServerWorld world = getWorld();
        if (world == null) {
            return;
        }
        for (CircuitEdge edge : edges) {
            double before = previousCurrents.getOrDefault(edge, 0.0);
            double after = edge.getCurrent().getValue();
            if (Math.abs(after - before) > CURRENT_SYNC_EPSILON) {
                world.getLevel().notifyElementChanged(edge);
            }
        }
    }

    public boolean post(Event event) {
        return world.post(event);
    }

    public static ServerCircuit loadFromTag(ServerWorld world, CompoundTag tag) {
        UUID circuitId = TagUtil.getUUID(tag, CoreStrings.CIRCUIT_ID);
        if (circuitId == null) {
            throw new IllegalArgumentException("Missing '" + CoreStrings.CIRCUIT_ID + "'");
        }
        ServerCircuit circuit = new ServerCircuit(circuitId);
        world.addCircuit(circuit);
        circuit.load(world, tag);
        return circuit;
    }

    @Override
    public void load(World world, CompoundTag tag) {
        if (world != null && !(world instanceof ServerWorld)) {
            throw new IllegalArgumentException("ServerCircuit requires ServerWorld for load");
        }
        super.load(world, tag);
        markDirty();
    }
}
