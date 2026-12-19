package com.minecart.logic;

import com.minecart.elements.node.Junction;
import com.minecart.logic.cascade.CombineCascadeEngine;
import com.minecart.misc.CoreStrings;
import com.minecart.registry.AllComponents;
import com.minecart.serialization.TagUtil;
import com.minecart.serialization.tag.CompoundTag;
import org.junit.jupiter.api.Test;

import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotSame;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertTrue;

class JunctionTest {
    private final ServerLevel level = new ServerLevel();
    private final ServerWorld world = level.createWorld();
    private final Junction junction = world.createNode(AllComponents.JUNCTION);

    private CircuitNode node() {
        return world.createNode(AllComponents.CONNECTION);
    }

    @Test
    void movingTheOtherEndOrReversingAnEdgeNeedsNoNewSlot() {
        junction.set(0, 1);
        CircuitNode old = node();
        CircuitEdge edge = world.connect(AllComponents.RESISTOR, junction, old);
        CircuitNode replacement = node();
        assertTrue(world.changeEdgeEndpoint(edge, junction, replacement));
        assertTrue(world.changeEdgeEndpoint(edge, replacement, junction));
        assertTrue(old.getConnection().isEmpty());
        assertEquals(Set.of(edge), junction.getConnection());
        assertEquals(Set.of(edge), replacement.getConnection());
        assertNull(world.connect(AllComponents.RESISTOR, junction, node()));
    }

    @Test
    void rejectedCombineLeavesBothGraphsUntouched() {
        junction.set(0, 1);
        CircuitNode other = node();
        CircuitEdge first = world.connect(AllComponents.RESISTOR, other, node());
        CircuitEdge second = world.connect(AllComponents.RESISTOR, other, node());
        assertFalse(CombineCascadeEngine.tryCombine(world, junction, other));
        assertTrue(junction.getConnection().isEmpty());
        assertEquals(Set.of(first, second), other.getConnection());
        assertNotSame(junction.getCircuit(), other.getCircuit());
    }

    @Test
    void combineReusesSlotFreedByCollapsingBridgeRegardlessOfInsertionOrder() {
        junction.set(0, 1);
        CircuitNode other = node();
        CircuitEdge retained = world.connect(AllComponents.RESISTOR, other, node());
        CircuitEdge bridge = world.connect(AllComponents.RESISTOR, junction, other);
        assertTrue(world.combineNodes(junction, other));
        assertEquals(Set.of(retained), junction.getConnection());
        assertFalse(bridge.isConnected());
        assertSame(junction, retained.getStart());
    }

    @Test
    void savedLimitSurvivesReloadEvenWhenLoweredAfterWiring() {
        CircuitEdge edge = world.connect(AllComponents.RESISTOR, junction, node());
        junction.set(0, 0);
        CompoundTag tag = new CompoundTag();
        junction.getCircuit().save(tag);
        ServerWorld restored = level.createWorld();
        ServerCircuit circuit = ServerCircuit.loadFromTag(restored, tag);
        Junction loaded = (Junction) circuit.findNode(junction.getId());
        assertEquals(0, loaded.get().getConnection());
        assertTrue(loaded.hasProperty(0));
        assertEquals(0, loaded.getProperty(0));
        assertEquals(Set.of(circuit.findEdge(edge.getId())), loaded.getConnection());
        assertNull(restored.connect(AllComponents.RESISTOR, loaded, restored.createNode(AllComponents.CONNECTION)));
    }

    @Test
    void legacyNodeWithoutCapacityStillAcceptsWiring() {
        CompoundTag tag = new CompoundTag();
        node().save(tag);
        Junction loaded = world.createNode(AllComponents.JUNCTION);
        tag.putString(CoreStrings.ELEMENT_TYPE, AllComponents.JUNCTION.getTypeId());
        TagUtil.putUUID(tag, CoreStrings.ELEMENT_ID, loaded.getId());
        loaded.load(tag);
        assertEquals(Integer.MAX_VALUE, loaded.get().getConnection());
        assertTrue(world.connect(AllComponents.RESISTOR, loaded, node()).isConnected());
    }
}
