package com.minecart.server.listener;

import com.minecart.action.Actions;
import com.minecart.client.handler.CircuitElementHandler;
import com.minecart.client.logic.ClientCircuit;
import com.minecart.client.logic.ClientLevel;
import com.minecart.client.logic.ClientWorld;
import com.minecart.elements.edge.Battery;
import com.minecart.elements.node.Junction;
import com.minecart.logic.ServerLevel;
import com.minecart.logic.ServerWorld;
import com.minecart.protocol.payload.client.ActionPayload;
import com.minecart.registry.AllComponents;
import com.minecart.server.handler.ActionPayloadHandler;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertTrue;

class WiringReplicationTest {
    private final ServerLevel server = new ServerLevel();
    private final ServerWorld world = server.createWorld();
    private final ClientLevel client = new ClientLevel();
    private final ClientWorld mirror = client.getOrCreateWorld(world.getId());
    private final CircuitElementListener listener = new CircuitElementListener(server,
            new CircuitElementHandler(client)::handle);

    @BeforeEach
    void attach() {
        listener.attach();
        server.init();
    }

    private void flush() {
        // The lifecycle listener announces new circuit IDs before the element batch.
        for (var circuit : world.getCircuits()) {
            if (mirror.findCircuit(circuit.getId()) == null) {
                mirror.addCircuit(new ClientCircuit(circuit.getId()));
            }
        }
        listener.sync();
    }

    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void rewireOntoNewJunctionInSameBatch(boolean edgeAlreadySynced) {
        var a = world.createNode(AllComponents.CONNECTION);
        var b = world.createNode(AllComponents.CONNECTION);
        var edge = world.connect(AllComponents.RESISTOR, a, b);
        if (edgeAlreadySynced) flush();

        var junction = world.createNode(AllComponents.JUNCTION);
        assertTrue(world.changeEdgeEndpoint(edge, junction, b));
        flush();

        var copy = mirror.findEdge(edge.getId());
        assertSame(mirror.findNode(junction.getId()), copy.getStart());
        assertSame(mirror.findNode(b.getId()), copy.getEnd());
        assertEquals(Set.of(copy), copy.getStart().getConnection());
        assertTrue(mirror.findNode(a.getId()).getConnection().isEmpty());
    }

    @Test
    void actionEditsReachExistingClientWithoutWaitingForCurrentChanges() {
        var junction = world.createNode(AllComponents.JUNCTION);
        var b = world.createNode(AllComponents.CONNECTION);
        var battery = world.connect(AllComponents.BATTERY, junction, b);
        flush();

        var actions = new ActionPayloadHandler(server);
        var circuitId = junction.getCircuit().getId();
        actions.handle(new ActionPayload(world.getId(), circuitId, junction.getId(),
                new Actions.SetConnectionAction(3)));
        actions.handle(new ActionPayload(world.getId(), circuitId, battery.getId(),
                new Actions.SetVoltageAction(7.5)));
        flush();

        assertEquals(3, ((Junction) mirror.findNode(junction.getId())).get().getConnection());
        assertEquals(7.5, ((Battery) mirror.findEdge(battery.getId())).get().getVoltage());
    }
}
