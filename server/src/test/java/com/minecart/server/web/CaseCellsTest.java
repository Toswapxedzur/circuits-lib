package com.minecart.server.web;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.minecart.registry.AllComponents;
import com.minecart.registry.AllElementInfos;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class CaseCellsTest {
    @BeforeAll static void initialize() {
        AllComponents.init();
        AllElementInfos.init();
    }

    private final JsonObject board = JsonParser.parseString("""
            {"title":"Removable cells","mode":"3d","cols":8,"rows":8,"parts":[
                {"id":"case","model":"battery","x":36,"y":10,"z":42,"turn":0,"caseCells":true},
                {"id":"load","model":"resistor","x":36,"y":0,"z":12,"turn":0},
                {"id":"left","model":"wire_3","x":24,"y":5,"z":24,"turn":3},
                {"id":"right","model":"wire_3","x":48,"y":5,"z":24,"turn":3}
            ]}
            """).getAsJsonObject();

    private JsonObject addCell(String id, String port) {
        boolean front = port.equals("cellA");
        var cell = JsonParser.parseString("""
                {"id":"%s","model":"battery_cell","x":36,"y":17,"z":%s,"turn":%d,
                 "mount":{"host":"case","port":"%s"}}
                """.formatted(id, front ? "45.5" : "38.5", front ? 0 : 2, port)).getAsJsonObject();
        board.getAsJsonArray("parts").add(cell);
        return cell;
    }

    @Test void voltageFollowsTheTwoOccupiedBaysIncludingUnderCover() throws Exception {
        try (var worker = new WorldWorker()) {
            for (int n = 0; n <= 3; n++) {
                if (n == 1) addCell("rear", "cellB");
                if (n == 2) addCell("front", "cellA");
                if (n == 3) board.getAsJsonArray("parts").add(JsonParser.parseString("""
                        {"id":"lid","model":"cover","x":36,"y":14,"z":42,"turn":0,
                         "mount":{"host":"case","port":"tray"}}
                        """));
                var devices = worker.compute("cells", board, null, null, null, false).devices();
                var nativePlan = WebCircuit.computed(board, devices, Map.of(), 10);
                double volts = 1.5 * Math.min(n, 2);
                var reading = nativePlan.step(Map.of(), null).get("load");
                assertEquals(volts / 100.01, Math.abs(reading.current()), 1e-7);
                var input = new JsonObject();
                input.add("board", board);
                input.add("devices", devices);
                new WebCircuit(input, Map.of(), 10);
                var source = devices.get(0).getAsJsonObject();
                source.addProperty("kind", "BATTERY");
                source.add("params", JsonParser.parseString("[5,0.01]"));
                assertThrows(IllegalArgumentException.class, () -> new WebCircuit(input, Map.of(), 10));
                assertThrows(IllegalArgumentException.class, () -> WebCircuit.computed(board, devices, Map.of(), 10));
            }
        }
    }

    @Test void duplicateBaysLegacyHostsAndMixedEjectionAreRejected() {
        var holder = board.getAsJsonArray("parts").get(0).getAsJsonObject();
        addCell("front", "cellA");
        var duplicate = addCell("extra", "cellA");
        assertThrows(IllegalArgumentException.class, () -> WebCircuit.validateBoard(board, 10));
        duplicate.remove("mount");
        duplicate.addProperty("loose", true);
        duplicate.addProperty("free", true);
        WebCircuit.validateBoard(board, 10);
        holder.addProperty("ejected", true);
        assertThrows(IllegalArgumentException.class, () -> WebCircuit.validateBoard(board, 10));
        holder.remove("ejected");
        holder.remove("caseCells");
        assertThrows(IllegalArgumentException.class, () -> WebCircuit.validateBoard(board, 10));
    }
}
