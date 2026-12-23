package com.minecart.server.web;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.minecart.registry.AllComponents;
import com.minecart.registry.AllElementInfos;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class PlacementStatsTest {
    @BeforeAll static void initialize() {
        AllComponents.init();
        AllElementInfos.init();
    }

    private final JsonObject board = JsonParser.parseString("""
            {"title":"Two faces","mode":"3d","noBase":true,"gravity":0,"cols":6,"rows":6,"parts":[
               {"id":"plate","model":"baseboard","x":0,"y":48,"z":0,"turn":0,"loose":true,
                "panel":{"cols":5,"rows":5,"faces":2,"fixed":false,"finish":"teal","holes":[3,4]}},
               {"id":"pack","model":"battery","x":12,"y":0,"z":6,"turn":0,"boardId":"plate"},
               {"id":"left","model":"wire_3","x":0,"y":5,"z":12,"turn":3,"boardId":"plate"},
               {"id":"right","model":"wire_3","x":24,"y":5,"z":12,"turn":3,"boardId":"plate"},
               {"id":"load","model":"resistor","x":12,"y":0,"z":24,"turn":0,"boardId":"plate"},
               {"id":"back","model":"resistor","x":12,"y":0,"z":24,"turn":0,"boardId":"plate","under":true}
            ]}
            """).getAsJsonObject();

    private JsonObject part(int index) {
        return board.getAsJsonArray("parts").get(index).getAsJsonObject();
    }

    private void reject() {
        assertThrows(IllegalArgumentException.class, () -> WebCircuit.validateBoard(board, 10));
    }

    @Test void onlyCoincidentStudsOnTheSameFaceConduct() throws Exception {
        try (var worker = new WorldWorker()) {
            var devices = worker.compute("faces", board, null, null, null, false).devices();
            assertEquals("plate:bottom", devices.get(5).getAsJsonObject().get("plane").getAsString());
            var circuit = WebCircuit.computed(board, devices, Map.of(), 10);
            var values = circuit.step(Map.of(), null);
            assertEquals(5 / 100.01, values.get("load").current(), 1e-7);
            assertEquals(0, values.get("back").current(), 1e-7);
            var request = new JsonObject();
            request.add("board", board);
            request.add("devices", devices);
            // The peer sends raw terminal coordinates only, never its own plane assignment.
            assertThrows(IllegalArgumentException.class, () -> new WebCircuit(request, Map.of(), 10));
            devices.forEach(d -> d.getAsJsonObject().remove("plane"));
            var peer = new WebCircuit(request, Map.of(), 10).step(Map.of(), null);
            assertEquals(5 / 100.01, peer.get("load").current(), 1e-7);
            assertEquals(0, peer.get("back").current(), 1e-7);
        }
    }

    @Test void rejectsMissingHostsWrongFacesAndCrossFaceClips() {
        WebCircuit.validateBoard(board, 10);
        part(5).remove("boardId");
        reject();
        part(5).addProperty("boardId", "pack");
        reject();
        part(5).addProperty("boardId", "plate");
        var panel = part(0).getAsJsonObject("panel");
        panel.addProperty("faces", 1);
        reject();
        panel.addProperty("faces", 2);
        var wire = JsonParser.parseString("""
                {"id":"clips","model":"wire","x":12,"y":0,"z":24,"turn":0,"boardId":"plate",
                 "lead":{"ends":[{"at":[-12,2,0],"target":"load","pin":0},{"at":[12,2,0],"target":"back","pin":1}]}}
                """);
        board.getAsJsonArray("parts").add(wire);
        reject();
        part(5).remove("under");
        WebCircuit.validateBoard(board, 10);
    }

    @Test void validatesFixedBoardsCutoutsAndAggregateArea() {
        var plate = part(0);
        var panel = plate.getAsJsonObject("panel");
        for (String holes : new String[]{"[0,0]", "[1.1]", "[25]", "[-1]", "[true]", "{}"}) {
            panel.add("holes", JsonParser.parseString(holes));
            reject();
        }
        panel.remove("holes");
        part(5).remove("under");
        panel.addProperty("fixed", true);
        reject();
        plate.remove("loose");
        plate.addProperty("y", 0);
        reject();
        panel.addProperty("faces", 1);
        WebCircuit.validateBoard(board, 10);
        panel.addProperty("cols", 1);
        panel.addProperty("rows", 1);
        panel.add("holes", JsonParser.parseString("[0]"));
        reject();
        panel.remove("holes");
        panel.addProperty("cols", 4000);
        panel.addProperty("rows", 25);
        WebCircuit.validateBoard(board, 10);
        var second = plate.deepCopy();
        second.addProperty("id", "second");
        second.addProperty("z", 300);
        board.getAsJsonArray("parts").add(second);
        reject();
    }

    @Test void insertsNeedAnAvailableCompatibleStandAndColorLedsUseLedDrive() {
        var stand = part(1);
        stand.addProperty("model", "optic_base");
        var insert = part(2);
        insert.remove("boardId");
        insert.addProperty("model", "lens_insert");
        insert.addProperty("focalLength", 32);
        reject();
        insert.add("mount", JsonParser.parseString("""
                {"host":"pack","port":"insert"}
                """));
        var lamp = part(3);
        lamp.addProperty("model", "led_blue");
        lamp.addProperty("beamWidth", 180);
        WebCircuit.validateBoard(board, 10);
        assertEquals(.5, WebCircuit.drive("led_blue", .01, 2), 1e-9);
        insert.remove("focalLength");
        insert.addProperty("model", "tube_insert");
        reject();
        stand.addProperty("model", "tube_12");
        reject();
        stand.addProperty("empty", true);
        WebCircuit.validateBoard(board, 10);
        var extra = insert.deepCopy();
        extra.addProperty("id", "extra");
        board.getAsJsonArray("parts").add(extra);
        reject();
    }
}
