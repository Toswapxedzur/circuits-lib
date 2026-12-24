package com.minecart.server.web;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.minecart.registry.AllComponents;
import com.minecart.registry.AllElementInfos;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class StudJointTest {
    @BeforeAll static void initialize() {
        AllComponents.init();
        AllElementInfos.init();
    }

    private final JsonObject board = JsonParser.parseString("""
            {"title":"Two boards","mode":"3d","noBase":true,"gravity":0,"cols":6,"rows":6,"parts":[
               {"id":"a","model":"baseboard","x":0,"y":0,"z":0,"turn":0,
                "panel":{"cols":3,"rows":2,"faces":1,"fixed":true,"finish":"green"}},
               {"id":"b","model":"baseboard","x":0,"y":0,"z":24,"turn":0,
                "panel":{"cols":3,"rows":2,"faces":1,"fixed":true,"finish":"red"}},
               {"id":"pack","model":"battery","x":12,"y":0,"z":6,"turn":0,"boardId":"a"},
               {"id":"left","model":"wire_3","x":0,"y":5,"z":12,"turn":3,"boardId":"a",
                "studs":[{"pin":0,"boardId":"a","x":0,"y":5,"z":0},{"pin":1,"boardId":"b","x":0,"y":5,"z":24}]},
               {"id":"right","model":"wire_3","x":24,"y":5,"z":12,"turn":3,"boardId":"a",
                "studs":[{"pin":0,"boardId":"a","x":24,"y":5,"z":0},{"pin":1,"boardId":"b","x":24,"y":5,"z":24}]},
               {"id":"load","model":"resistor","x":12,"y":0,"z":24,"turn":0,"boardId":"b"}
            ]}
            """).getAsJsonObject();

    private JsonObject part(int i) {
        return board.getAsJsonArray("parts").get(i).getAsJsonObject();
    }

    private void reject() {
        assertThrows(IllegalArgumentException.class, () -> WebCircuit.validateBoard(board, 10));
    }

    @Test void onlyTrustedPerTerminalKeysCanCloseTheCrossBoardCircuit() {
        try (var worker = new WorldWorker()) {
            var plan = worker.compute("joined", board, null, null, null, false);
            WebCircuit.validateRuntime(plan.runtime(), board, 10);
            var circuit = WebCircuit.computed(board, plan.devices(), Map.of(), 10);
            assertEquals(5 / 100.01, circuit.step(Map.of(), null).get("load").current(), 1e-7);
            var devices = plan.devices().deepCopy();
            var request = new JsonObject();
            request.add("board", board);
            request.add("devices", devices);
            devices.forEach(d -> d.getAsJsonObject().remove("plane"));
            assertThrows(IllegalArgumentException.class, () -> new WebCircuit(request, Map.of(), 10));
            var nodes = devices.get(3).getAsJsonObject().getAsJsonArray("nodes");
            assertEquals("b:top|0,24", nodes.get(2).getAsString());
            nodes.remove(2);
            assertThrows(IllegalArgumentException.class, () -> WebCircuit.computed(board, devices, Map.of(), 10));
            devices.forEach(d -> d.getAsJsonObject().remove("nodes"));
            // The raw footprint alone does not connect the two faces.
            assertEquals(0, new WebCircuit(request, Map.of(), 10).step(Map.of(), null).get("load").current(), 1e-7);
            // Addresses are individually legal but this post cannot fit the second socket.
            part(3).getAsJsonArray("studs").get(1).getAsJsonObject().addProperty("x", 12);
            assertThrows(WorldWorker.Failed.class, () -> worker.compute("joined", board, null, null, null, false));
        }
    }

    @Test void freeYawStillRequiresTheRealRotatedFootprint() {
        var request = JsonParser.parseString("""
                {"board":{"title":"Diagonal","mode":"3d","cols":8,"rows":8,"parts":[
                  {"id":"w","model":"wire_6","x":18,"y":0,"z":24,"turn":0,"yaw":-0.9272952180016122,
                   "studs":[{"pin":0,"x":0,"y":0,"z":0},{"pin":1,"x":36,"y":0,"z":48}]}]},
                 "devices":[{"id":"w","kind":"CONDUCTOR","params":[],"xz":[0,0,7.2,9.6,14.4,19.2,21.6,28.8,28.8,38.4,36,48]}]}
                """).getAsJsonObject();
        new WebCircuit(request, Map.of(), 10);
        request.getAsJsonArray("devices").get(0).getAsJsonObject().getAsJsonArray("xz")
                .set(1, JsonParser.parseString("0.01"));
        assertThrows(IllegalArgumentException.class, () -> new WebCircuit(request, Map.of(), 10));
    }

    @Test void unseatedTerminalDoesNotConductThroughItsProjectedCoordinates() {
        // Two terminals on the same pixel can belong to different hosts.
        var request = JsonParser.parseString("""
                {"board":{"title":"Pivot","mode":"3d","cols":4,"rows":4,"parts":[
                  {"id":"pack","model":"battery","x":12,"y":0,"z":6,"turn":0},
                  {"id":"r","model":"resistor","x":12,"y":5,"z":0,"turn":0,
                   "studs":[{"pin":0,"x":0,"y":5,"z":0}]}]},
                 "devices":[{"id":"pack","kind":"BATTERY","params":[5,0.01],"xz":[0,0,24,0]},
                            {"id":"r","kind":"RESISTOR","params":[100],"xz":[0,0,24,0],"nodes":["0,0","@r:1"]}]}
                """).getAsJsonObject();
        var input = request.getAsJsonObject("board");
        var devices = request.getAsJsonArray("devices");
        var open = WebCircuit.computed(input, devices, Map.of(), 10);
        assertEquals(0, open.step(Map.of(), null).get("r").current(), 1e-7);
        input.getAsJsonArray("parts").get(1).getAsJsonObject().getAsJsonArray("studs")
                .add(JsonParser.parseString("""
                        {"pin":1,"x":24,"y":5,"z":0}
                        """));
        devices.get(1).getAsJsonObject().getAsJsonArray("nodes").set(1, JsonParser.parseString("\"24,0\""));
        var closed = WebCircuit.computed(input, devices, Map.of(), 10);
        assertEquals(5 / 100.01, closed.step(Map.of(), null).get("r").current(), 1e-7);
    }

    @Test void validatesJointIndicesFacesAndPanelOffsets() {
        var left = part(3);
        left.add("grab", JsonParser.parseString("""
                {"local":[0,0,0],"target":[0,1,2],"turn":0}
                """));
        WebCircuit.validateBoard(board, 10);
        var posts = left.getAsJsonArray("studs");
        var second = posts.get(1).getAsJsonObject();
        second.addProperty("pin", 0);
        reject();
        second.addProperty("pin", 2);
        reject();
        second.addProperty("pin", 1);
        second.addProperty("under", true);
        reject();
        second.remove("under");
        second.addProperty("x", .001);
        reject();
        second.addProperty("x", 0);
        second.addProperty("boardId", "pack");
        reject();
        posts.remove(1);
        WebCircuit.validateBoard(board, 10);
        posts.remove(0);
        reject();
        left.remove("studs");
        WebCircuit.validateBoard(board, 10); // A hand can load a socket on a fixed plate.
        part(0).add("grab", left.get("grab"));
        reject(); // Glue itself is permanent.
        part(0).remove("grab");
        left.remove("grab");
        part(0).add("panelOffset", JsonParser.parseString("[-1.2,0.1]"));
        WebCircuit.validateBoard(board, 10);
        part(0).add("panelOffset", JsonParser.parseString("[12.01,0]"));
        reject();
        part(0).remove("panelOffset");
        left.addProperty("yaw", Math.PI + .001);
        reject();
    }

    @Test void verifiesForeignCableHostsAndEndpoints() {
        board.getAsJsonArray("parts").add(JsonParser.parseString("""
                {"id":"clips","model":"wire","x":12,"y":0,"z":12,"turn":0,"boardId":"a",
                 "lead":{"ends":[{"at":[0,2,-12],"stud":true},
                     {"at":[0,2,12],"stud":true,"face":{"boardId":"b","x":12,"z":24}}]}}
                """));
        WebCircuit.validateBoard(board, 10);
        var end = part(6).getAsJsonObject("lead").getAsJsonArray("ends").get(1).getAsJsonObject();
        end.addProperty("target", "load");
        reject();
        end.remove("target");
        end.getAsJsonObject("face").addProperty("under", true);
        reject();
        end.getAsJsonObject("face").remove("under");
        end.getAsJsonObject("face").addProperty("boardId", "absent");
        reject();
        end.remove("face");
        end.remove("stud");
        end.addProperty("target", "load");
        end.addProperty("pin", 0);
        WebCircuit.validateBoard(board, 10);
        end.addProperty("target", "absent");
        reject();
    }

    @Test void pivotAndEjectedCellCannotShareOneBodyId() {
        var pack = part(2);
        pack.addProperty("ejected", true);
        pack.add("studs", JsonParser.parseString("""
                [{"boardId":"a","x":0,"y":0,"z":0,"pin":0},{"boardId":"a","x":24,"y":0,"z":0,"pin":1}]
                """));
        WebCircuit.validateBoard(board, 10);
        var studs = pack.getAsJsonArray("studs");
        studs.get(1).getAsJsonObject().addProperty("boardId", "b");
        reject();
        studs.remove(1);
        reject();
    }
}
