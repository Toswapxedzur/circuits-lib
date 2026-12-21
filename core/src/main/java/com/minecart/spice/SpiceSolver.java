package com.minecart.spice;

import com.minecart.elements.component.BJTransistor;
import com.minecart.elements.edge.Capacitor;
import com.minecart.logic.CircuitComponent;
import com.minecart.logic.CircuitEdge;
import com.minecart.logic.CircuitNode;
import com.minecart.variant.Informations;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.ArrayList;
import java.util.Collection;
import java.util.IdentityHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Electrical solve of one circuit tick through ngspice.
 *
 * <p>The circuit graph is emitted as a SPICE netlist: every {@link CircuitNode} becomes a node
 * ({@code 0} for the per-component ground the circuit already picks), every {@link CircuitEdge}
 * becomes its device in series with a 0 V "ammeter" source so its branch current is a first-class
 * vector ({@code i(vmN)}, positive from the edge's start to its end). Then ONE transient of exactly
 * one tick is run with ngspice's adaptive,
 * error-controlled integration ({@code .tran ... uic}); capacitor charge is carried across ticks as
 * an initial condition, so the integration error is bounded per tick and never accumulates with
 * simulated time.
 *
 * <p>Element mapping:
 * <ul>
 *   <li>Wire: the ammeter alone (V_start = V_end).</li>
 *   <li>Resistor: {@code R}.</li>
 *   <li>Battery: EMF source from start to a mid node, internal resistance to the end
 *       (V_start - V_end = EMF + I·R).</li>
 *   <li>Capacitor: {@code C} with {@code ic = Q/C} in series with its internal resistance; after the
 *       tick the charge is read back as C·V (no Euler step).</li>
 *   <li>Diode: piecewise resistance (forward / reverse) as a behavioural resistor with a steep
 *       tanh transition, so it stays the same idealised device the rest of the code expects.</li>
 *   <li>BJTransistor: its collector edge becomes a current-controlled current source
 *       {@code beta · i(base ammeter)}, the transistor's constitutive relation.</li>
 * </ul>
 * ngspice is the sole electrical solver. Any element type this builder doesn't recognise makes the
 * circuit unsupported ({@link #solve} returns {@link Result#UNSUPPORTED}); there is no fallback solver,
 * so the caller ({@link com.minecart.logic.ServerCircuit#tick}) zeroes the circuit for that tick. Every
 * element type that currently exists is modelled here, so this only fires for a newly-added element that
 * has not yet been given a branch below.
 */
public final class SpiceSolver {
    private static final Logger log = LoggerFactory.getLogger(SpiceSolver.class);

    public enum Result { OK, FAILED, UNSUPPORTED }

    private SpiceSolver() {}

    /** Netlist + the bookkeeping needed to read results back. */
    static final class Netlist {
        final List<String> lines = new ArrayList<>();
        final Map<CircuitNode, String> nodeNames = new IdentityHashMap<>();
        final Map<CircuitEdge, String> ammeters = new IdentityHashMap<>();
        final Map<Capacitor, String[]> capacitorTerminals = new IdentityHashMap<>();
    }

    /**
     * Solves one tick of {@code dt} seconds. On {@link Result#OK} every node voltage, edge current
     * and capacitor charge has been written into the circuit's variables.
     */
    public static Result solve(Collection<CircuitNode> nodes, Collection<CircuitEdge> edges,
                               Collection<CircuitComponent> components, double dt) {
        return solve(nodes, edges, components, dt, 27);
    }

    public static Result solve(Collection<CircuitNode> nodes, Collection<CircuitEdge> edges,
                               Collection<CircuitComponent> components, double dt, double temperatureCelsius) {
        if (!Double.isFinite(temperatureCelsius) || temperatureCelsius < -40 || temperatureCelsius > 125)
            return Result.FAILED;
        NgSpice ng = NgSpice.get();
        if (ng == null) return Result.UNSUPPORTED;
        Netlist net;
        try {
            net = build(nodes, edges, components, dt);
        } catch (SpiceContext.Unsupported e) {
            log.warn("ngspice backend cannot model {}; no fallback solver, tick will be zeroed", e.getMessage());
            return Result.UNSUPPORTED;
        }
        if (net == null) { // nothing to solve: isolated nodes are their own ground, no current anywhere
            for (CircuitNode n : nodes) n.getVoltage().setValue(0.0);
            for (CircuitEdge e : edges) e.getCurrent().setValue(0.0);
            return Result.OK;
        }

        // Set this on every deck so rooms sharing the native solver remain independent.
        net.lines.add(1, ".temp " + num(temperatureCelsius));

        // All levels share one native circuit and plot. Hold the same lock as the JNA
        // entry points until the last vector has been read, including capacitor charge.
        synchronized (ng) {
            if (ng.isFatal()) return Result.UNSUPPORTED;
            return runTransient(ng, net, dt);
        }
    }

    private static Result runTransient(NgSpice ng, Netlist net, double dt) {
        if (!ng.loadCircuit(net.lines) || !ng.command("run")) {
            log.warn("ngspice solve failed: {}", ng.drainErrors());
            return Result.FAILED;
        }
        Double t = ng.lastValue("time");
        if (t == null || Math.abs(t - dt) > dt * 1e-6) {
            log.warn("ngspice transient did not reach the tick end (t={}): {}", t, ng.drainErrors());
            return Result.FAILED;
        }
        for (Map.Entry<CircuitNode, String> e : net.nodeNames.entrySet()) {
            String name = e.getValue();
            double v = name.equals("0") ? 0.0 : valueOr(ng, "v(" + name + ")", 0.0);
            e.getKey().getVoltage().setValue(v);
        }
        for (Map.Entry<CircuitEdge, String> e : net.ammeters.entrySet()) {
            e.getKey().getCurrent().setValue(valueOr(ng, "i(" + e.getValue() + ")", 0.0));
        }
        for (Map.Entry<Capacitor, String[]> e : net.capacitorTerminals.entrySet()) {
            String[] term = e.getValue();
            double va = term[0].equals("0") ? 0.0 : valueOr(ng, "v(" + term[0] + ")", 0.0);
            double vb = term[1].equals("0") ? 0.0 : valueOr(ng, "v(" + term[1] + ")", 0.0);
            Informations.CapacitorInfo info = e.getKey().get();
            e.getKey().setSolvedCharge(info.getCapacitance() * (va - vb));
        }
        return Result.OK;
    }

    private static double valueOr(NgSpice ng, String vec, double fallback) {
        Double v = ng.lastValue(vec);
        return v == null || v.isNaN() ? fallback : v;
    }

    /** Builds the netlist; visible for tests. Returns {@code null} when there is nothing to solve. */
    static Netlist build(Collection<CircuitNode> nodes, Collection<CircuitEdge> edges,
                         Collection<CircuitComponent> components, double dt) throws SpiceContext.Unsupported {
        Netlist net = new Netlist();
        int nodeIdx = 0;
        for (CircuitNode n : nodes) {
            net.nodeNames.put(n, n.isGrounded() ? "0" : "n" + (nodeIdx++));
        }
        // Collector edges owned by a transistor are controlled sources, not free edges.
        Map<CircuitEdge, BJTransistor> collectorOf = new IdentityHashMap<>();
        for (CircuitComponent c : components) {
            if (c instanceof BJTransistor bjt) {
                if (bjt.getEdgeCollector() != null) collectorOf.put(bjt.getEdgeCollector(), bjt);
            } else if (c != null && !(c.getClass() == CircuitComponent.class)) {
                throw new SpiceContext.Unsupported(c.getClass().getSimpleName());
            }
        }

        List<String> body = new ArrayList<>();
        int idx = 0;
        // First pass: ammeter names, so controlled sources can reference their sensing ammeter.
        for (CircuitEdge e : edges) {
            if (!e.isConnected()) continue;
            net.ammeters.put(e, "vm" + (idx++));
        }
        if (net.ammeters.isEmpty()) return null;
        for (CircuitEdge e : edges) {
            if (!e.isConnected()) continue;
            String s = net.nodeNames.get(e.getStart()), t = net.nodeNames.get(e.getEnd());
            String vm = net.ammeters.get(e);
            if (collectorOf.containsKey(e)) {
                // A transistor's collector edge is a current-controlled current source sensing the base
                // ammeter — component-cross-edge topology, so it stays here rather than on the edge type.
                BJTransistor bjt = collectorOf.get(e);
                String sense = net.ammeters.get(bjt.getEdgeBase());
                if (sense == null) throw new SpiceContext.Unsupported("transistor without a connected base edge");
                String mid = "m_" + vm, id = vm.substring(2);
                // Match the browser model. A floating collector needs an explicit DC path
                // even on ngspice builds where the global rshunt option is ineffective.
                body.add("rleak" + id + " " + s + " " + mid + " 1e12");
                body.add("f" + id + " " + s + " " + mid + " " + sense + " " + num(bjt.getInfo().getBeta()));
                body.add(vm + " " + mid + " " + t + " dc 0");
            } else {
                // Every ordinary device emits its own SPICE model (Wire/Resistor/Battery/Capacitor/Diode …).
                e.emitSpice(new SpiceContext(body, net, e, s, t, vm));
            }
        }

        net.lines.add("circuitslib tick");
        net.lines.addAll(body);
        // Nodes that ngspice would otherwise see as floating (only capacitors / current sources attached)
        // get a huge leak to ground so the DC/UIC start is well posed. It is far below any device value.
        net.lines.add(".options rshunt=1e12 reltol=1e-6 abstol=1e-12 vntol=1e-9 chgtol=1e-16");
        // One tick, adaptive step with error control; print step = a fine fraction of the tick.
        net.lines.add(".tran " + num(dt / 50) + " " + num(dt) + " uic");
        net.lines.add(".end");
        return net;
    }

    /** Below this, a series resistance is treated as an ideal short (keeps the matrix well conditioned). */
    private static final double SHORT_OHMS = 1e-6;

    /** Emits {@code r<id> a b R} unless R is negligible, in which case it returns b renamed to a (no device).
     *  Package-visible so {@link SpiceContext} can offer it to elements' {@code emitSpice}. */
    static String series(List<String> body, String id, String a, String b, double ohms) {
        if (ohms < SHORT_OHMS) return a;
        // Model series resistances with the browser's 100 ppm/°C coefficient at 27 °C.
        body.add("r" + id + " " + a + " " + b + " " + num(ohms) + " tc1=0.0001");
        return b;
    }

    static String num(double v) {
        if (Double.isNaN(v) || Double.isInfinite(v)) v = Informations.LARGE;
        return String.format(Locale.ROOT, "%.12g", v);
    }
}
