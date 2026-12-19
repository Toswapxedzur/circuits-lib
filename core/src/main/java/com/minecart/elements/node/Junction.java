package com.minecart.elements.node;

import com.minecart.action.ActionTypes;
import com.minecart.action.Actions;
import com.minecart.logic.CircuitNode;
import com.minecart.foundation.World;
import com.minecart.registry.AllComponents;
import com.minecart.serialization.tag.CompoundTag;
import com.minecart.ui.panel.InfoPanelElementType;
import com.minecart.ui.panel.InfoPanelRegistry;
import com.minecart.ui.panel.InfoPanelTypes;
import com.minecart.ui.panel.PanelFieldKey;
import com.minecart.ui.panel.fields.NumberFieldSpec;
import com.minecart.variant.ElectricalVariate;
import com.minecart.variant.Informations;

import java.util.Objects;

/**
 * A circuit node with a configurable limit on new connections.
 */
public class Junction extends CircuitNode implements ElectricalVariate<Informations.JunctionInfo> {
    Informations.JunctionInfo info;

    public static final InfoPanelElementType<Junction> PANEL_TYPE =
            new InfoPanelElementType<>("junction", Junction.class, InfoPanelTypes.NODE);
    public static final PanelFieldKey<Double> FIELD_MAX_CONNECTIONS =
            PanelFieldKey.doubleKey("junction:maxConnections");

    public Junction(World world) {
        super(world);
        this.info = getDefault();
    }

    @Override
    protected int connectionLimit() {
        return info.getConnection();
    }

    @Override
    public void save(CompoundTag tag) {
        super.save(tag);
        info.save(tag);
    }

    @Override
    public void load(CompoundTag tag) {
        super.load(tag);
        info.load(tag);
    }

    @Override
    public Informations.JunctionInfo get() {
        return info;
    }

    @Override
    public Informations.JunctionInfo getDefault() {
        // A fresh junction must accept wiring; a default of 0 rejected the very first edge (making
        // connect() return null and NPE downstream). Default to effectively unlimited — the user
        // can dial in a finite cap via the panel when they actually want a limited junction.
        return new Informations.JunctionInfo(Integer.MAX_VALUE);
    }

    @Override
    public boolean hasProperty(int index) {
        return index == 0;
    }

    @Override
    public Object getProperty(int index) {
        return hasProperty(index) ? info.getConnection() : null;
    }

    @Override
    public void set(Informations.JunctionInfo property) {
        this.info = Objects.requireNonNull(property, "property");
    }

    @Override
    public void set(int index, Object property) {
        if (index != 0) {
            throw new IllegalArgumentException("Unknown property index: " + index);
        }
        if (!(property instanceof Integer i)) {
            throw new IllegalArgumentException("Expected Integer for max connections, got " + property);
        }
        info.setConnection(i);
    }

    protected void handleConnection(Actions.SetConnectionAction action){
        info.setConnection(action.getValue());
    }

    static {
        AllComponents.JUNCTION.addActionHandler(ActionTypes.SET_CONNECTION, (circuitNode, action) -> circuitNode.handleConnection(action));
        InfoPanelRegistry.bind(AllComponents.JUNCTION, PANEL_TYPE);
        InfoPanelRegistry.registerPanel(PANEL_TYPE, (junction, builder) ->
                builder.add(new NumberFieldSpec(FIELD_MAX_CONNECTIONS, "Max Connections",
                                junction.info.getConnection()),
                        (j, ctx) -> ctx.doubleValue(FIELD_MAX_CONNECTIONS)
                                .filter(v -> Double.isFinite(v) && v >= 0.0 && v <= Integer.MAX_VALUE)
                                .ifPresent(v -> {
                                    j.info.setConnection((int) Math.round(v));
                                    ctx.markChanged(j);
                                })));
    }
}
