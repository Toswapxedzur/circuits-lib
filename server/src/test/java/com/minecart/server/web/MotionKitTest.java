package com.minecart.server.web;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.minecart.registry.AllComponents;
import com.minecart.registry.AllElementInfos;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Path;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class MotionKitTest {
    @BeforeAll static void initialize() {
        AllComponents.init();
        AllElementInfos.init();
    }

    private final JsonObject board = JsonParser.parseString("""
            {"title":"Motion","mode":"3d","cols":24,"rows":24,"parts":[
              {"id":"controller","model":"motion_73","x":24,"y":0,"z":6,"turn":0,
               "program":"manual","out1":-1,"out2":0.75}
            ]}
            """).getAsJsonObject();

    private JsonObject add(String id, String model, String host, String port, int y) {
        var part = JsonParser.parseString("""
                {"id":"%s","model":"motion_%s","x":120,"y":%d,"z":120,"turn":0}
                """.formatted(id, model, y)).getAsJsonObject();
        if (host != null) {
            var seat = new JsonObject();
            seat.addProperty("host", host);
            seat.addProperty("port", port);
            part.add("mount", seat);
        }
        board.getAsJsonArray("parts").add(part);
        return part;
    }

    @Test void programAndNestedMountsRoundTripThroughTheLibrary(@TempDir Path root) throws Exception {
        add("hub", "hub", "beam", "cap0", 26).addProperty("joint", "shaft");
        add("beam", "frame0", "foot", "post0", 6).getAsJsonObject("mount").addProperty("twist", Math.PI / 2);
        add("foot", "frame1", null, null, 0);
        var axle = add("axle", "axle", "hub", "drive", 30);
        axle.addProperty("x", 122.5);
        axle.getAsJsonObject("mount").addProperty("u", -8.5);
        var publication = JsonParser.parseString("""
                {"id":"motion","user":"author","visibility":"unlisted","permission":"view",
                 "kind":"design","description":""}
                """).getAsJsonObject();
        publication.add("board", board);
        var store = new DesignStore(root, 10);
        var result = (Map<?, ?>) store.apply("publish", publication, "author");
        var lookup = new JsonObject();
        lookup.addProperty("token", (String) result.get("token"));
        var stored = ((JsonObject) store.apply("get", lookup, null)).getAsJsonObject("board");
        assertEquals(board, stored);
        try (var worker = new WorldWorker()) {
            var plan = worker.compute("motion", stored, null, null, null, false);
            WebCircuit.validateRuntime(plan.runtime(), stored, 10);
            var readings = WebCircuit.computed(stored, plan.devices(), Map.of(), 10).step(Map.of(), null);
            assertTrue(readings.containsKey("controller~out1"));
            // Supply the controller with the reading from a 3 V rail and
            // verify both signed outputs cross the worker/native boundary.
            var powered = worker.compute("motion", stored, plan.runtime(), null,
                    Map.of("controller", new WebCircuit.Reading(.006, 3, null, null)), false);
            WebCircuit.validateRuntime(powered.runtime(), stored, 10);
            var state = powered.runtime().getAsJsonObject("instruments").getAsJsonObject("controller");
            assertEquals(-1, state.get("out1").getAsDouble());
            assertEquals(.75, state.get("out2").getAsDouble());
            var solved = WebCircuit.computed(stored, powered.devices(), Map.of(), 10).step(Map.of(), readings);
            assertTrue(solved.containsKey("controller~out2"));
        }
    }

    @Test void onlyTheWorkerCanExpandProgramBoardOutputs() {
        var request = JsonParser.parseString("""
                {"devices":[{"id":"controller","kind":"NONE","params":[],
                  "xz":[0,12,12,12,24,12,36,12,48,12,0,0,12,0,36,0,48,0]}]}
                """).getAsJsonObject();
        request.add("board", board);
        var controller = board.getAsJsonArray("parts").get(0).getAsJsonObject();
        for (String program : new String[]{"manual", "inputs", "line", "avoid"}) {
            controller.addProperty("program", program);
            new WebCircuit(request, Map.of(), 10);
        }
        var devices = request.getAsJsonArray("devices");
        devices.add(JsonParser.parseString("""
                {"id":"controller~out1","kind":"BATTERY","params":[-3,1000],"xz":[0,0,48,12]}
                """));
        assertThrows(IllegalArgumentException.class, () -> new WebCircuit(request, Map.of(), 10));
        Map.of("program", "\"unknown\"", "out1", "-1.0001", "out2", "1.001", "model", "\"motion_31\"")
                .forEach((key, value) -> {
                    var copy = board.deepCopy();
                    copy.getAsJsonArray("parts").get(0).getAsJsonObject().add(key, JsonParser.parseString(value));
                    assertThrows(IllegalArgumentException.class, () -> WebCircuit.validateBoard(copy, 10), key);
                });
    }

    @Test void supportDepthMatchesTheWorker() {
        add("p0", "frame1", null, null, 0);
        for (int i = 1; i <= 32; i++) {
            String model = i % 2 == 0 ? "frame2" : "frame0";
            String port = i == 1 ? "post0" : i % 2 == 0 ? "cap0" : "post1";
            add("p" + i, model, "p" + (i - 1), port, i);
        }
        WebCircuit.validateBoard(board, 40);
        add("p33", "frame0", "p32", "post1", 33);
        assertThrows(IllegalArgumentException.class, () -> WebCircuit.validateBoard(board, 40));
    }

    @Test void casterUsesTwoDistinctFreeSocketsOnItsHost() {
        var caster = add("caster", "29", "controller", "caster01", 0).getAsJsonObject("mount");
        WebCircuit.validateBoard(board, 10);
        for (var port : new String[]{"caster00", "caster10", "caster02", "caster09", "caster-1", "caster101"}) {
            caster.addProperty("port", port);
            assertThrows(IllegalArgumentException.class, () -> WebCircuit.validateBoard(board, 10), port);
        }
        caster.addProperty("port", "caster01");
        add("other", "29", "controller", "caster12", 0);
        assertThrows(IllegalArgumentException.class, () -> WebCircuit.validateBoard(board, 10));
    }

    @Test void workerRejectsOverlappingKitOnAnOrdinaryBoard() {
        add("left", "frame1", null, null, 0);
        add("right", "frame1", null, null, 0);
        try (var worker = new WorldWorker()) {
            assertThrows(WorldWorker.Failed.class,
                    () -> worker.compute("collision", board, null, null, null, false));
        }
    }

    @Test void driverRequiresAMountedRotorWithAJoint() {
        add("foot", "frame1", null, null, 0);
        add("beam", "frame0", "foot", "post0", 6);
        var gear = add("gear", "gear", "beam", "cap0", 26);
        add("motor", "16", null, null, 0);
        gear.addProperty("driver", "motor");
        assertThrows(IllegalArgumentException.class, () -> WebCircuit.validateBoard(board, 10));
        gear.addProperty("joint", "shaft");
        WebCircuit.validateBoard(board, 10);
        gear.addProperty("joint", "spring");
        assertThrows(IllegalArgumentException.class, () -> WebCircuit.validateBoard(board, 10));
    }

    @Test void mountedPartsCannotFloatShareAPostOrFormSupportCycles() {
        var beam = add("beam", "frame0", "corner", "post1", 6);
        var fitting = add("corner", "frame2", "beam", "cap0", 30);
        assertThrows(IllegalArgumentException.class, () -> WebCircuit.validateBoard(board, 10));
        add("foot", "frame1", null, null, 0);
        var seat = beam.getAsJsonObject("mount");
        seat.addProperty("host", "foot");
        seat.addProperty("port", "post0");
        WebCircuit.validateBoard(board, 10);
        seat.addProperty("port", "wheel");
        assertThrows(IllegalArgumentException.class, () -> WebCircuit.validateBoard(board, 10));
        seat.addProperty("port", "post0");
        add("other", "frame3", "beam", "cap1", 30);
        assertThrows(IllegalArgumentException.class, () -> WebCircuit.validateBoard(board, 10));
        fitting.remove("mount");
        assertThrows(IllegalArgumentException.class, () -> WebCircuit.validateBoard(board, 10));
    }
}
