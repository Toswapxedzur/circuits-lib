package com.minecart.server.web;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.minecart.registry.AllComponents;
import com.minecart.registry.AllElementInfos;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class WorldValidationTest {
    @BeforeAll static void initialize() {
        AllComponents.init();
        AllElementInfos.init();
    }

    private final JsonObject request = JsonParser.parseString("""
            {"board":{"title":"Workbench","mode":"3d","cols":10,"rows":8,
             "wind":[1,-2,3],"flow":[0,0,-100],"waterLevel":-20,"showFields":true,
             "parts":[
               {"id":"cell","model":"battery","x":12,"y":0,"z":6,"turn":0,"params":[5,0]},
               {"id":"gear","model":"rotor","x":60,"y":0,"z":12,"turn":0,"joint":"gear",
                "driver":"m","ratio":0.4,"inertia":0.001,"axis":"z","load":0.5,"stiffness":20},
               {"id":"m","model":"motor","x":12,"y":5,"z":0,"turn":0},
               {"id":"r","model":"reed","x":12,"y":0,"z":24,"turn":0},
               {"id":"ball","model":"magnet","x":36,"y":0,"z":24,"turn":0,"loose":true,
                "mass":0.05,"material":"steel","friction":2,"restitution":0.3,"impulse":[0,120,0],
                "magnetic":-5,"coil":3,"area":0,"lift":-4},
               {"id":"photo","model":"photo","x":12,"y":10,"z":0,"turn":0,"filter":"green","control":0},
               {"id":"lamp","model":"lamp","x":12,"y":15,"z":0,"turn":0,"tint":"green","brightness":2}
             ]},
             "devices":[
               {"id":"cell","kind":"BATTERY","xz":[0,0,24,0],"params":[5,0]},
               {"id":"gear","kind":"NONE","xz":[],"params":[]},
               {"id":"m","kind":"BATTERY","xz":[0,0,24,0],"params":[0,25]},
               {"id":"r","kind":"NONE","xz":[0,24,24,24],"params":[]},
               {"id":"ball","kind":"NONE","xz":[],"params":[]},
               {"id":"photo","kind":"RESISTOR","xz":[0,0,24,0],"params":[100000],
                "optical":{"kind":"photo","base":0,"links":[{"id":"lamp","weight":0.6}]}},
               {"id":"lamp","kind":"RESISTOR","xz":[0,0,24,0],"params":[50]}
             ]}
            """).getAsJsonObject();
    private final JsonObject board = request.getAsJsonObject("board");
    private final JsonObject runtime = JsonParser.parseString("""
            {"bodies":{"ball":{"position":[10,20,0],"rotation":[0,0,0,1],
                "velocity":[0,-30,0],"angular":[1,0,3]}},
             "rotors":{"m":{"angle":3,"speed":-2,"torque":0}},
             "reeds":{"r":true}}
            """).getAsJsonObject();

    private JsonObject part(int i) {
        return board.getAsJsonArray("parts").get(i).getAsJsonObject();
    }

    private JsonObject device(int i) {
        return request.getAsJsonArray("devices").get(i).getAsJsonObject();
    }

    private WebCircuit peer() {
        return new WebCircuit(request, Map.of(), 10);
    }

    private WebCircuit worker() {
        return WebCircuit.computed(board, request.getAsJsonArray("devices"), Map.of(), 10);
    }

    @Test void onlySnapBoardsAcceptPaletteFinishes() {
        var design = JsonParser.parseString("""
                {"title":"Base","mode":"3d","cols":24,"rows":16,"parts":[]}
                """).getAsJsonObject();
        WebCircuit.validateBoard(design, 10);
        for (String finish : new String[]{"clear", "red", "orange", "yellow", "lime", "green", "teal", "cyan",
                "azure", "blue", "violet", "purple", "pink", "white", "lgray", "dgray"}) {
            design.addProperty("finish", finish);
            WebCircuit.validateBoard(design, 10);
        }
        for (String invalid : new String[]{"null", "true", "1", "[\"red\"]", "\"#FFFFFF\"", "\"unknown\""}) {
            design.add("finish", JsonParser.parseString(invalid));
            assertThrows(IllegalArgumentException.class, () -> WebCircuit.validateBoard(design, 10), invalid);
        }
        design.remove("finish");
        design.addProperty("mode", "2d");
        WebCircuit.validateBoard(design, 10);
        design.addProperty("finish", "clear");
        assertThrows(IllegalArgumentException.class, () -> WebCircuit.validateBoard(design, 10));
    }

    @Test void everyExpansionModelProducesAValidNativePlanBeforeAndAfterMotion() throws Exception {
        var all = JsonParser.parseString("""
                {"title":"Catalog","mode":"3d","cols":220,"rows":288,"parts":[]}
                """).getAsJsonObject();
        var parts = all.getAsJsonArray("parts");
        try (var reader = new InputStreamReader(WebCircuit.class.getResourceAsStream("metadata.json"),
                StandardCharsets.UTF_8)) {
            for (var item : JsonParser.parseReader(reader).getAsJsonArray()) {
                var spec = item.getAsJsonObject();
                if (!spec.get("electrical").getAsString().equals("EXPANSION")
                        && !java.util.Set.of("speaker", "piezo", "music", "recording", "radio", "alarm", "amp",
                            "ic", "digit", "space").contains(spec.get("model").getAsString())) continue;
                int i = parts.size();
                String name = spec.get("model").getAsString();
                if (name.equals("motion_27")) {
                    // The point motor works only on a turnout supported by a track stand.
                    parts.add(JsonParser.parseString("""
                            {"id":"stand","model":"motion_railway1","x":936,"y":0,"z":240,"turn":0}
                            """));
                    parts.add(JsonParser.parseString("""
                            {"id":"turnout","model":"motion_42","x":936,"y":40,"z":240,"turn":0,
                             "mount":{"host":"stand","port":"track"}}
                            """));
                    parts.add(JsonParser.parseString("""
                            {"id":"motion_27","model":"motion_27","x":948,"y":40,"z":180,"turn":0,
                             "mount":{"host":"turnout","port":"points"}}
                            """));
                    continue;
                }
                // Align the first socket with a post after rotation and leave
                // clearance for the turning deck and the separate turnout.
                var pins = spec.getAsJsonArray("pins");
                int dx = pins.isEmpty() ? 0 : pins.get(0).getAsInt();
                int dz = pins.isEmpty() ? 0 : pins.get(1).getAsInt();
                int x = 144 + 276 * (i % 8) - Math.floorMod(i % 2 == 0 ? dx : dz, 12);
                int z = 144 + 276 * (i / 8) - Math.floorMod(i % 2 == 0 ? dz : dx, 12);
                parts.add(JsonParser.parseString("""
                        {"id":"%s","model":"%s","x":%d,"y":0,"z":%d,"turn":%d}
                        """.formatted(name, name, x, z, i % 4)));
            }
        }
        try (WorldWorker node = new WorldWorker()) {
            var plan = node.compute("all", all, null, null, null, false);
            var readings = WebCircuit.computed(all, plan.devices(), Map.of(), 100).step(Map.of(), null);
            assertTrue(readings.keySet().containsAll(java.util.Set.of("signal~amber", "scope~b", "tube_24~tilt",
                    "motion_27", "motion_73~clock", "motion_73~out2")));
            var moved = node.compute("all", all, plan.runtime(), null, readings, false);
            WebCircuit.validateRuntime(moved.runtime(), all, 100);
            WebCircuit.computed(all, moved.devices(), Map.of(), 100).step(Map.of(), readings);
        }
    }

    @Test void onlyWorkerCanSelectExpansionBranchesAndDriveSensorLinks() {
        part(3).addProperty("model", "signal");
        device(3).add("xz", JsonParser.parseString("[0,30,24,30,0,18,24,18]"));
        peer();
        device(3).addProperty("kind", "DIODE");
        device(3).add("params", JsonParser.parseString("[220,1000000]"));
        device(3).add("xz", JsonParser.parseString("[0,30,24,30]"));
        worker();
        assertThrows(IllegalArgumentException.class, this::peer);
        var branch = device(3).deepCopy();
        request.getAsJsonArray("devices").add(branch);
        for (String id : new String[]{"r", "r~", "r~a~b", "r~bad name", "m~other", "missing~other"}) {
            branch.addProperty("id", id);
            assertThrows(IllegalArgumentException.class, this::worker, id);
        }
        branch.addProperty("id", "r~green");
        branch.add("xz", JsonParser.parseString("[24,18,0,30]"));
        device(5).getAsJsonObject("optical").getAsJsonArray("links").get(0).getAsJsonObject()
                .addProperty("id", "r~green");
        assertTrue(worker().step(Map.of(), null).containsKey("r~green"));
        assertThrows(IllegalArgumentException.class, this::peer);
        branch.add("xz", JsonParser.parseString("[24,18,0,31]"));
        assertThrows(IllegalArgumentException.class, this::worker);
        branch.add("xz", JsonParser.parseString("[24,18,0,30]"));
        branch.add("params", JsonParser.parseString("[-1,1]"));
        assertThrows(IllegalArgumentException.class, this::worker);
    }

    @Test void opticalSettingsSurviveCloudStorageAndWorkerValidation(@TempDir Path root) throws Exception {
        var publication = JsonParser.parseString("""
                {"id":"optics","user":"author","visibility":"unlisted","permission":"view",
                 "kind":"design","description":"","board":{"title":"Optics","mode":"3d","cols":10,"rows":8,
                 "air":"fog","plateReflectivity":0,"plateRoughness":1,"plateOpacity":0.3,"plateAbsorption":0.1,
                 "plateIndex":2.5,"plateFilter":"#22AaFF","parts":[{"id":"lamp","model":"lamp","x":24,"y":0,
                 "z":12,"turn":0,"sourceSize":6,"beamWidth":360,"roughness":0.4,"absorption":0.5}]}}
                """).getAsJsonObject();
        var store = new DesignStore(root, 10);
        var result = (Map<?, ?>) store.apply("publish", publication, "author");
        var lookup = new JsonObject();
        lookup.addProperty("token", (String) result.get("token"));
        var stored = ((JsonObject) store.apply("get", lookup, null)).getAsJsonObject("board");
        assertEquals(publication.get("board"), stored);
        for (var key : stored.keySet()) if (key.startsWith("plate")) board.add(key, stored.get(key));
        part(6).addProperty("sourceSize", 0.1);
        part(6).addProperty("beamWidth", 360);
        for (String air : new String[]{"clear", "normal", "haze", "fog"}) {
            board.addProperty("air", air);
            worker();
        }
        Map.of("air", "\"smoke\"", "plateFilter", "\"#123\"", "plateReflectivity", "-0.1",
                "plateRoughness", "1.1", "plateOpacity", "false", "plateAbsorption", "\"0\"",
                "plateIndex", "0.99").forEach((key, value) -> {
            var copy = publication.deepCopy();
            copy.getAsJsonObject("board").add(key, JsonParser.parseString(value));
            assertThrows(IllegalArgumentException.class, () -> store.apply("publish", copy, "author"), key);
        });
    }

    @Test void beamAndSurfaceControlsAreBoundedAndOnlyAvailableIn3d() {
        var design = JsonParser.parseString("""
                {"title":"Light","mode":"3d","cols":10,"rows":8,"parts":[
                 {"id":"a","model":"lamp","x":12,"y":0,"z":12,"turn":0}]}
                """).getAsJsonObject();
        var source = design.getAsJsonArray("parts").get(0).getAsJsonObject();
        source.addProperty("sourceSize", 0.1);
        record Emitter(String model, int min, int max) {}
        for (var spec : new Emitter[]{
                new Emitter("lamp", 1, 360), new Emitter("lamp_3v", 1, 360), new Emitter("lamp_6v", 1, 360),
                new Emitter("led", 1, 180), new Emitter("led_green", 1, 180), new Emitter("signal", 1, 180),
                new Emitter("rgb", 1, 180), new Emitter("spotlight", 16, 64), new Emitter("laser", 0, 10)}) {
            source.addProperty("model", spec.model());
            for (double angle : new double[]{spec.min(), spec.max()}) {
                source.addProperty("beamWidth", angle);
                WebCircuit.validateBoard(design, 10);
            }
            for (double angle : new double[]{spec.min() - .01, spec.max() + .01}) {
                source.addProperty("beamWidth", angle);
                assertThrows(IllegalArgumentException.class, () -> WebCircuit.validateBoard(design, 10), spec.model());
            }
        }
        source.remove("beamWidth");
        source.addProperty("model", "photo");
        assertThrows(IllegalArgumentException.class, () -> WebCircuit.validateBoard(design, 10));
        source.addProperty("model", "lamp");
        for (double radius : new double[]{0.09, 6.01}) {
            source.addProperty("sourceSize", radius);
            assertThrows(IllegalArgumentException.class, () -> WebCircuit.validateBoard(design, 10));
        }
        source.remove("sourceSize");
        source.add("pins", JsonParser.parseString("[0,0,24,0]"));
        design.addProperty("mode", "2d");
        WebCircuit.validateBoard(design, 10);
        for (String key : new String[]{"sourceSize", "beamWidth", "roughness", "absorption"}) {
            source.addProperty(key, 1);
            assertThrows(IllegalArgumentException.class, () -> WebCircuit.validateBoard(design, 10), key);
            source.remove(key);
        }
        design.addProperty("air", "clear");
        assertThrows(IllegalArgumentException.class, () -> WebCircuit.validateBoard(design, 10));
    }

    @Test void opticalControlsRequireBoundedValuesAndDistinctCompatibleFibreEnds() {
        part(1).addProperty("model", "tube_24");
        part(1).addProperty("pan", -90);
        part(1).addProperty("tilt", 60);
        part(1).addProperty("power", -3);
        part(1).addProperty("color", "#01afBC");
        part(1).addProperty("reflectivity", 0);
        part(1).addProperty("opacity", 1);
        part(1).addProperty("roughness", 1);
        part(1).addProperty("absorption", 0);
        part(1).addProperty("empty", false);
        part(1).addProperty("reset", true);
        JsonObject fibre = JsonParser.parseString("""
                {"target":"gear","width":4,"links":128}
                """).getAsJsonObject();
        part(6).add("fibre", fibre);
        WebCircuit.validateBoard(board, 10);
        Map.of("pan", "91", "tilt", "-61", "color", "\"#abc\"", "reflectivity", "-1", "opacity", "1.1",
                "roughness", "-0.1", "absorption", "1.1", "power", "1.5", "reset", "1", "empty", "1").forEach((key, value) -> {
            var original = part(1).get(key);
            part(1).add(key, JsonParser.parseString(value));
            assertThrows(IllegalArgumentException.class, () -> WebCircuit.validateBoard(board, 10), key);
            part(1).add(key, original);
        });
        Map.of("width", "0", "links", "3.5", "target", "\"m\"", "extra", "1").forEach((key, value) -> {
            var copy = fibre.deepCopy();
            copy.add(key, JsonParser.parseString(value));
            part(6).add("fibre", copy);
            assertThrows(IllegalArgumentException.class, () -> WebCircuit.validateBoard(board, 10), key);
        });
        part(6).add("fibre", fibre);
        part(5).addProperty("model", "led");
        part(5).add("fibre", fibre.deepCopy());
        assertThrows(IllegalArgumentException.class, () -> WebCircuit.validateBoard(board, 10));
    }

    @Test void instrumentCheckpointsHaveBoundedFieldsAndKnownOwners() {
        var instruments = new JsonObject();
        runtime.add("instruments", instruments);
        var state = new JsonObject();
        instruments.add("gear", state);
        for (int i = 0; i < 32; i++) state.addProperty("s" + i, i);
        WebCircuit.validateRuntime(runtime, board, 10);
        state.addProperty("overflow", 0);
        assertThrows(IllegalArgumentException.class, () -> WebCircuit.validateRuntime(runtime, board, 10));
        state.remove("overflow");
        for (String value : new String[]{"1e999", "-1e13", "false", "\"5\"", "{}", "[]"}) {
            state.add("s0", JsonParser.parseString(value));
            assertThrows(IllegalArgumentException.class, () -> WebCircuit.validateRuntime(runtime, board, 10));
        }
        state.addProperty("s0", -1e12);
        instruments.add("missing", state);
        assertThrows(IllegalArgumentException.class, () -> WebCircuit.validateRuntime(runtime, board, 10));
    }

    @Test void onlyWorkerCanSupplyMotionAndReedFeedback() {
        assertEquals(.2, peer().step(Map.of(), null).get("m").current(), 1e-6);
        device(3).addProperty("kind", "CONDUCTOR");
        assertThrows(IllegalArgumentException.class, this::peer);
        worker();
        device(3).addProperty("kind", "NONE");
        device(2).add("params", JsonParser.parseString("[2,25]"));
        assertThrows(IllegalArgumentException.class, this::peer);
        var readings = worker().step(Map.of(), null);
        assertEquals(.12, readings.get("m").current(), 1e-6);
        assertEquals(.6, readings.get("photo").light(), 1e-8);
        assertFalse(readings.containsKey("ball"));
        device(2).add("params", JsonParser.parseString("[-2,25]"));
        assertEquals(.28, worker().step(Map.of(), null).get("m").current(), 1e-6);
        device(2).add("params", JsonParser.parseString("[2,0]"));
        assertThrows(IllegalArgumentException.class, this::worker);
    }

    @Test void restoredWorkerPlanCarriesBackEmfAndDisconnectsTheTrippedLamp() {
        part(6).addProperty("tripCurrent", .05);
        runtime.add("tripped", JsonParser.parseString("{\"lamp\":true}"));
        WebCircuit.validateRuntime(runtime, board, 10);
        try (WorldWorker node = new WorldWorker()) {
            var plan = node.compute("validation", board, runtime, null, null, false);
            WebCircuit.validateRuntime(plan.runtime(), board, 10);
            var circuit = WebCircuit.computed(board, plan.devices(), Map.of(), 10);
            var readings = circuit.step(Map.of(), null);
            assertTrue(readings.get("m").current() > .2); // Restored negative shaft speed.
            assertFalse(readings.containsKey("lamp"));
            request.add("devices", plan.devices());
            assertThrows(IllegalArgumentException.class, this::peer);
        }
    }

    @Test void generatedPlansStillRequireCorrectKindsPinsAndBoundedLinks() {
        device(3).addProperty("kind", "BATTERY");
        assertThrows(IllegalArgumentException.class, this::worker);
        device(3).addProperty("kind", "NONE");
        device(2).add("xz", JsonParser.parseString("[2,0,24,0]"));
        assertThrows(IllegalArgumentException.class, this::worker);
        device(2).add("xz", JsonParser.parseString("[0,0,24,0]"));
        device(5).getAsJsonObject("optical").getAsJsonArray("links").get(0).getAsJsonObject()
                .addProperty("weight", 321);
        assertThrows(IllegalArgumentException.class, this::worker);
    }

    @Test void electricallyActivePartsLoseAllTerminalsWhenLoose() {
        part(2).addProperty("loose", true);
        assertThrows(IllegalArgumentException.class, this::worker);
        device(2).addProperty("kind", "NONE");
        device(2).add("params", JsonParser.parseString("[]"));
        device(2).add("xz", JsonParser.parseString("[]"));
        assertFalse(peer().step(Map.of(), null).containsKey("m"));
    }

    @Test void onlyPartsWithCurrentLimitsCanRestoreATrip() {
        JsonObject tripped = new JsonObject();
        runtime.add("tripped", tripped);
        tripped.addProperty("m", true);
        assertThrows(IllegalArgumentException.class, () -> WebCircuit.validateRuntime(runtime, board, 10));
        part(2).addProperty("tripCurrent", .1);
        WebCircuit.validateRuntime(runtime, board, 10);
        tripped.addProperty("m", false);
        assertThrows(IllegalArgumentException.class, () -> WebCircuit.validateRuntime(runtime, board, 10));
        part(2).addProperty("tripCurrent", 0);
        assertThrows(IllegalArgumentException.class, this::peer);
    }

    @Test void trippedDevicesRetainFullPinsAndLoseElectricalAndOpticalLinks() {
        part(3).addProperty("model", "tilt");
        part(3).addProperty("tripCurrent", 2);
        device(3).add("xz", JsonParser.parseString("[0,24,24,24,12,12]"));
        worker();
        assertThrows(IllegalArgumentException.class, this::peer);
        device(3).add("xz", JsonParser.parseString("[0,24,12,12]"));
        assertThrows(IllegalArgumentException.class, this::worker);
        device(3).add("xz", JsonParser.parseString("[0,24,24,24,12,12]"));
        part(6).addProperty("tripCurrent", .05);
        device(6).addProperty("kind", "NONE");
        device(6).add("params", JsonParser.parseString("[]"));
        assertThrows(IllegalArgumentException.class, this::worker);
        device(5).remove("optical");
        var readings = worker().step(Map.of(), null);
        assertFalse(readings.containsKey("lamp"));
        assertEquals(.00005, readings.get("photo").current(), 1e-8);
    }

    @Test void generatorUsesConfiguredWindingAndRejectsExcessVoltage() {
        part(2).addProperty("model", "generator");
        part(2).addProperty("z", -6);
        part(2).add("params", JsonParser.parseString("[6,0.5]"));
        device(2).add("params", JsonParser.parseString("[0,0.5]"));
        peer();
        device(2).add("params", JsonParser.parseString("[4.5,0.5]"));
        assertEquals(1.0, worker().step(Map.of(), null).get("m").current(), 1e-6);
        device(2).add("params", JsonParser.parseString("[1000001,0.5]"));
        assertThrows(IllegalArgumentException.class, this::worker);
    }

    @Test void schematicDoesNotAcceptWorldState() {
        JsonObject flat = JsonParser.parseString("""
                {"title":"Flat","mode":"2d","cols":10,"rows":8,
                 "parts":[{"id":"m","model":"motor","x":12,"y":0,"z":0,"turn":0,"pins":[0,0,24,0]}]}
                """).getAsJsonObject();
        WebCircuit.validateBoard(flat, 10);
        assertThrows(IllegalArgumentException.class, () -> WebCircuit.validateRuntime(runtime, flat, 10));
        flat.getAsJsonArray("parts").get(0).getAsJsonObject().addProperty("motor", true);
        assertThrows(IllegalArgumentException.class, () -> WebCircuit.validateBoard(flat, 10));
    }

    @Test void invalidPhysicalFieldsAndDriverGraphsAreRejected() {
        Map.of("mass", "0", "material", "\"ice\"", "inertia", "-1", "ratio", "21",
                "axis", "\"w\"", "filter", "\"white\"", "impulse", "[0,0]", "loose", "1",
                "unknown", "true", "driver", "\"missing\"").forEach((key, invalid) -> {
            JsonObject copy = board.deepCopy();
            copy.getAsJsonArray("parts").get(1).getAsJsonObject().add(key, JsonParser.parseString(invalid));
            assertThrows(IllegalArgumentException.class, () -> WebCircuit.validateBoard(copy, 10), key);
        });
        part(2).addProperty("driver", "gear");
        assertThrows(IllegalArgumentException.class, this::peer);
        part(2).remove("driver");
        board.add("runtime", runtime);
        assertThrows(IllegalArgumentException.class, this::peer);
        board.remove("runtime");
        board.add("wind", JsonParser.parseString("[0,0,101]"));
        assertThrows(IllegalArgumentException.class, this::peer);
    }

    @Test void restoredRuntimeMustMatchBoardAndHaveFinitePhysicalState() {
        WebCircuit.validateRuntime(runtime, board, 10);
        for (String invalid : new String[]{"[0,0,0,0]", "[0,1,1,0]", "[0,0,0]", "[0,0,0,1e999]"}) {
            var copy = runtime.deepCopy();
            copy.getAsJsonObject("bodies").getAsJsonObject("ball").add("rotation", JsonParser.parseString(invalid));
            assertThrows(IllegalArgumentException.class, () -> WebCircuit.validateRuntime(copy, board, 10));
        }
        runtime.getAsJsonObject("reeds").addProperty("m", true);
        assertThrows(IllegalArgumentException.class, () -> WebCircuit.validateRuntime(runtime, board, 10));
        runtime.getAsJsonObject("reeds").remove("m");
        var bodies = runtime.getAsJsonObject("bodies");
        bodies.add("cell", bodies.remove("ball"));
        assertThrows(IllegalArgumentException.class, () -> WebCircuit.validateRuntime(runtime, board, 10));
        part(0).addProperty("ejected", true);
        WebCircuit.validateRuntime(runtime, board, 10);
        part(0).addProperty("loose", true);
        assertThrows(IllegalArgumentException.class, () -> WebCircuit.validateRuntime(runtime, board, 10));
        part(0).remove("loose");
        runtime.getAsJsonObject("rotors").getAsJsonObject("m").addProperty("speed", 1e7);
        assertThrows(IllegalArgumentException.class, () -> WebCircuit.validateRuntime(runtime, board, 10));
    }
}
