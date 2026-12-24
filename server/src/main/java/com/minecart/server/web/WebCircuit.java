package com.minecart.server.web;

import com.google.gson.Gson;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.reflect.TypeToken;
import com.minecart.elements.edge.Capacitor;
import com.minecart.elements.edge.Resistor;
import com.minecart.elements.edge.SolarCell;
import com.minecart.foundation.Circuit;
import com.minecart.logic.CircuitEdge;
import com.minecart.logic.PhysicalCircuitBuilder;
import com.minecart.logic.PhysicalCircuitBuilder.Kind;
import com.minecart.logic.ServerCircuit;
import com.minecart.logic.ServerLevel;
import com.minecart.logic.ServerWorld;
import com.minecart.spice.NgSpice;
import com.minecart.spice.SpiceSolver;

import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.regex.Pattern;

/** The wire boundary. Only bounded coordinates, numbers and core kinds reach PhysicalCircuitBuilder. */
final class WebCircuit {
    private static final Pattern ID = Pattern.compile("[a-zA-Z0-9_-]{1,64}");
    private static final Pattern BRANCH = Pattern.compile("[a-zA-Z0-9_-]{1,32}");
    private static final int MAX_BRANCHES = 8; // Includes the primary branch named after the part.
    private static final Pattern COLOR = Pattern.compile("#[a-fA-F0-9]{6}");
    private static final Set<String> FIBRE_SOURCES = Set.of("rgb", "lamp", "lamp_3v",
            "lamp_6v", "laser", "spotlight", "collimator");
    private static final Set<String> FIBRE_TARGETS = Set.of("photodiode", "tube_6", "tube_8", "tube_10",
            "tube_12", "tube_16", "tube_20", "tube_24", "tube_insert", "collimator");
    private static final Set<String> INSERTS = Set.of("mirror_insert", "lens_insert", "splitter_insert",
            "glass_insert", "tube_insert");
    private static final Set<String> PART_KEYS = Set.of("id", "model", "x", "y", "z", "turn",
            "control", "focalLength", "splitRatio", "rigid", "locked", "oriented", "pivot", "angle", "ejected", "pins", "params");
    private static final Set<String> BOARD_KEYS = Set.of("title", "cols", "rows", "mode", "parts", "sun",
            "ambient", "gravity", "temperature");
    private static final Set<String> BOARD_FINISHES = Set.of("clear", "red", "orange", "yellow", "lime",
            "green", "teal", "cyan", "azure", "blue", "violet", "purple", "pink", "white", "lgray", "dgray");
    private static final Set<String> RESERVED_IDS = Set.of("__proto__", "constructor", "toString", "valueOf",
            "hasOwnProperty", "isPrototypeOf", "propertyIsEnumerable", "toLocaleString", "__defineGetter__",
            "__defineSetter__", "__lookupGetter__", "__lookupSetter__");
    private record Model(String model, String electrical, double[] pins, double[] studs, boolean web) {}
    private static final Map<String, double[]> RATINGS = ratings();

    private static Map<String, double[]> ratings() {
        try (var reader = new InputStreamReader(WebCircuit.class.getResourceAsStream("ratings.json"),
                StandardCharsets.UTF_8)) {
            return new Gson().fromJson(reader, new TypeToken<Map<String, double[]>>() {});
        } catch (IOException e) {
            throw new ExceptionInInitializerError(e);
        }
    }

    private static final Map<String, Model> CATALOG = catalog();

    private static Map<String, Model> catalog() {
        Map<String, Model> models = new HashMap<>();
        try (var reader = new InputStreamReader(WebCircuit.class.getResourceAsStream("metadata.json"),
                StandardCharsets.UTF_8)) {
            for (Model model : new Gson().fromJson(reader, Model[].class)) models.put(model.model, model);
        } catch (IOException e) {
            throw new ExceptionInInitializerError(e);
        }
        models.put("junction", new Model("junction", "NONE", new double[2], null, false));
        models.put("baseboard", new Model("baseboard", "NONE", new double[0], null, true));
        return Map.copyOf(models);
    }

    private static final double COORD_LIMIT = 1_000_000;
    private final ServerLevel level = new ServerLevel();
    private final ServerWorld world = level.createWorld();
    private final Map<String, CircuitEdge> edges = new LinkedHashMap<>();
    private final Map<String, Double> disconnectedCharges = new HashMap<>();
    private final Map<String, String> emitters = new HashMap<>();
    private final Map<String, Sensor> sensors = new LinkedHashMap<>();
    final JsonObject board;
    final JsonArray devices;

    static Map<String, JsonObject> validateBoard(JsonObject board, int maxParts) {
        String title = string(board, "title");
        require(!title.isBlank() && title.length() <= 256);
        String mode = string(board, "mode");
        require(Set.of("2d", "3d").contains(mode));
        for (String key : board.keySet()) {
            if (BOARD_KEYS.contains(key)) continue;
            require(mode.equals("3d"));
            switch (key) {
                case "noBase" -> require(bool(board, key));
                case "finish" -> require(BOARD_FINISHES.contains(string(board, key)));
                case "air" -> require(Set.of("clear", "normal", "haze", "fog").contains(string(board, key)));
                case "plateFilter" -> require(COLOR.matcher(string(board, key)).matches());
                case "plateIndex" -> number(board.get(key), 1, 2.5);
                case "plateReflectivity", "plateRoughness", "plateOpacity", "plateAbsorption" ->
                        number(board.get(key), 0, 1);
                case "wind", "flow" -> vector(board, key, 3, 100);
                case "pressure" -> number(board.get(key), 30, 120);
                case "waterLevel" -> number(board.get(key), -20, 100);
                case "showFields" -> bool(board, key);
                default -> throw new IllegalArgumentException("Unknown board property");
            }
        }
        require(integer(board, "cols", 1, 4096) * integer(board, "rows", 1, 4096) <= 100_000);
        if (board.has("ambient")) number(board.get("ambient"), 0, 1);
        if (board.has("gravity")) number(board.get("gravity"), 0, 4);
        if (board.has("temperature")) number(board.get("temperature"), -40, 125);
        if (board.has("sun")) {
            double[] sun = numbers(board, "sun", 3, COORD_LIMIT);
            require(sun.length == 3 && sun[1] > 0);
        }
        JsonArray parts = board.getAsJsonArray("parts");
        require(parts != null && parts.size() <= maxParts);
        Map<String, JsonObject> byId = new HashMap<>();
        long panelCells = 0;
        for (JsonElement item : parts) {
            JsonObject part = item.getAsJsonObject();
            String id = string(part, "id");
            require(ID.matcher(id).matches() && !RESERVED_IDS.contains(id));
            require(byId.put(id, part) == null);
            Model model = CATALOG.get(string(part, "model"));
            require(model != null);
            for (String key : part.keySet()) {
                if (PART_KEYS.contains(key)) continue;
                require(mode.equals("3d"));
                physicalProperty(part, key);
            }

            for (String key : new String[]{"x", "y", "z"}) number(part.get(key), -COORD_LIMIT, COORD_LIMIT);
            integer(part, "turn", 0, 3);
            require(part.has("panel") == model.model.equals("baseboard"));
            if (part.has("panel")) {
                panelCells += validatePanel(part);
                require(panelCells <= 100_000);
            }
            if (INSERTS.contains(model.model) || MotionMounts.required(model.model)) require(part.has("mount"));
            if (part.has("control")) number(part.get("control"), 0, 1);
            if (part.has("focalLength")) {
                require(model.model.equals("lens") || model.model.equals("lens_insert"));
                number(part.get("focalLength"), 12, 120);
            }
            if (part.has("splitRatio")) {
                require(model.model.equals("splitter") || model.model.equals("splitter_insert"));
                number(part.get("splitRatio"), 0, 1);
            }
            if (part.has("params")) parameters(model, part);
            if (part.has("ejected")) {
                require(mode.equals("3d") && (model.model.equals("battery") || model.model.equals("battery_3v")));
                require(!bool(part, "ejected") || (!loose(part) && !part.has("caseCells")));
            }
            if (mode.equals("2d")) {
                require(!model.web && numbers(part, "pins", 64, COORD_LIMIT).length == model.pins.length);
            } else require(!part.has("pins") && !model.model.equals("junction"));
            if (part.has("rigid")) bool(part, "rigid");
            if (mode.equals("3d")) require(!part.has("oriented") && !part.has("pivot") && !part.has("angle"));
            boolean locked = part.has("locked") && bool(part, "locked");
            boolean oriented = part.has("oriented") && bool(part, "oriented");
            require(!locked || !oriented);
            if (part.has("pivot")) {
                require(!locked && !oriented && numbers(part, "pivot", 2, COORD_LIMIT).length == 2);
            }
            if (part.has("angle")) number(part.get("angle"), -1e6, 1e6);
        }
        Set<String> seats = new HashSet<>();
        for (JsonObject p : byId.values()) {
            if (p.has("boardId")) {
                JsonObject host = byId.get(string(p, "boardId"));
                require(host != null && host.has("panel") && !p.has("mount") && !p.has("free"));
                if (p.has("under")) require(integer(object(host, "panel"), "faces", 1, 2) == 2);
            }
            if (p.has("studs")) validateStuds(board, byId, p);
            if (p.has("grab")) require(hasBody(p) || !p.has("panel") && !p.has("lead"));
            if (p.has("lead")) {
                JsonObject lead = object(p, "lead");
                boolean bent = lead.has("bends") && lead.get("bends").isJsonArray()
                        && lead.getAsJsonArray("bends").asList().stream().anyMatch(b -> !b.isJsonNull());
                for (JsonElement end : lead.getAsJsonArray("ends")) {
                    require(end.isJsonObject());
                    JsonObject e = end.getAsJsonObject();
                    JsonObject destination = null;
                    if (e.has("face")) {
                        require(bool(e, "stud") && !e.has("target") && !e.has("pin"));
                        destination = object(e, "face");
                        require(Set.of("boardId", "under", "x", "z").containsAll(destination.keySet()));
                        validatePost(board, byId, destination);
                    } else if (e.has("target")) {
                        destination = byId.get(string(e, "target"));
                        require(destination != null && destination != p && !destination.has("panel"));
                    }
                    // A straight lead cannot pass through its own panel.
                    if (!bent && destination != null && Objects.equals(p.get("boardId"), destination.get("boardId")))
                        require(p.has("under") == destination.has("under"));
                }
            }
            if (!p.has("mount")) continue;
            JsonObject m = object(p, "mount");
            String host = string(m, "host"), port = string(m, "port");
            require(byId.containsKey(host) && !host.equals(string(p, "id")));
            JsonObject parent = byId.get(host);
            // Match the geometry worker's 32-level limit, including cycles,
            // even for published designs that never run a simulation.
            JsonObject ancestor = parent;
            for (int depth = 1; ancestor.has("mount"); depth++) {
                require(depth < 32);
                ancestor = byId.get(string(object(ancestor, "mount"), "host"));
                require(ancestor != null);
            }
            if (string(p, "model").startsWith("motion_")) {
                Model spec = CATALOG.get(string(parent, "model"));
                require(!loose(parent) && MotionMounts.compatible(spec.model, port, string(p, "model"), spec.pins));
                if (port.startsWith("deck")) {
                    require(m.size() == (m.has("twist") ? 3 : 2));
                    if (m.has("twist")) {
                        double angle = number(m.get("twist"), 0, Math.PI / 2 + 1e-6);
                        require(angle <= 1e-6 || Math.abs(angle - Math.PI / 2) <= 1e-6);
                    }
                }
                if (port.startsWith("caster")) {
                    require(!parent.has("mount") && m.size() == 2);
                    for (int i = 6; i <= 7; i++) {
                        int socket = port.charAt(i) - '0';
                        require(seats.add(host + ":socket" + socket));
                        if (parent.has("studs")) for (JsonElement post : parent.getAsJsonArray("studs")) {
                            require(post.isJsonObject() && integer(post.getAsJsonObject(), "pin", 0, Integer.MAX_VALUE) != socket);
                        }
                    }
                }
                if (port.startsWith("post") && parent.has("mount"))
                    require(!string(object(parent, "mount"), "port").equals("cap" + port.charAt(4)));
                // capN chooses the incoming socket on the fitting. All choices use the same post.
                if (port.startsWith("cap")) port = "cap";
            }
            if (port.equals("insert")) {
                String stand = string(parent, "model");
                require(!loose(parent));
                if (stand.equals("optic_base")) {
                    require(Set.of("mirror_insert", "lens_insert", "splitter_insert").contains(string(p, "model")));
                } else {
                    require((stand.startsWith("panel_h_") || stand.startsWith("panel_v_")
                            || stand.startsWith("panel_dual_") || (stand.startsWith("tube_") && !INSERTS.contains(stand)))
                            && bool(parent, "empty"));
                }
            }
            if (port.equals("cellA") || port.equals("cellB"))
                require(parent.has("caseCells") && !loose(parent) && m.size() == 2);
            if (port.equals("tray"))
                require(Set.of("battery", "battery_3v").contains(string(parent, "model")) && !loose(parent)
                        && (!parent.has("ejected") || !bool(parent, "ejected")));
            // Continuous surfaces may accept several parts. The shared geometry
            // worker tests local bounds, mating frames and clearance.
            if (!port.equals("rod") && !port.equals("face")) require(seats.add(host + ":" + port));
        }
        validateDrivers(byId);
        validateFibres(byId);
        return byId;
    }

    private static long validatePanel(JsonObject part) {
        JsonObject panel = object(part, "panel");
        require(Set.of("cols", "rows", "finish", "fixed", "faces", "holes").containsAll(panel.keySet()));
        require(!part.has("boardId") && !part.has("mount") && !part.has("free")
                && !part.has("driver") && !part.has("joint"));
        require(part.get("x").getAsDouble() % 12 == 0 && part.get("z").getAsDouble() % 12 == 0);
        long cells = integer(panel, "cols", 1, 4096) * integer(panel, "rows", 1, 4096);
        require(cells <= 100_000 && BOARD_FINISHES.contains(string(panel, "finish")));
        long faces = integer(panel, "faces", 1, 2);
        boolean fixed = bool(panel, "fixed");
        double y = part.get("y").getAsDouble();
        require(loose(part) != fixed && (fixed ? faces == 1 && y == 0 : y >= faces - 1));
        if (panel.has("holes")) {
            require(panel.get("holes").isJsonArray() && panel.getAsJsonArray("holes").size() < cells);
            Set<Integer> holes = new HashSet<>();
            for (JsonElement hole : panel.getAsJsonArray("holes")) {
                double i = number(hole, 0, cells - 1);
                require(i == (int) i && holes.add((int) i));
            }
        }
        return cells;
    }

    private static String planeOf(JsonObject part) {
        return part.has("boardId") ? string(part, "boardId") + (part.has("under") ? ":bottom" : ":top") : "";
    }

    // References are to the face's authored grid. The geometry worker checks
    // cutouts and the exact transformed fit before returning its contact plan.
    private static void validatePost(JsonObject board, Map<String, JsonObject> parts, JsonObject post) {
        for (String key : List.of("x", "z")) require(number(post.get(key), -COORD_LIMIT, COORD_LIMIT) % 12 == 0);
        if (!post.has("boardId")) {
            require(!post.has("under") && !board.has("noBase"));
            return;
        }
        JsonObject host = parts.get(string(post, "boardId"));
        require(host != null && host.has("panel"));
        if (post.has("under")) require(bool(post, "under") && integer(object(host, "panel"), "faces", 1, 2) == 2);
    }

    private static void validateStuds(JsonObject board, Map<String, JsonObject> parts, JsonObject p) {
        require(!p.has("panel") && !p.has("mount") && !p.has("lead") && !loose(p));
        int count = Math.max(1, CATALOG.get(string(p, "model")).pins.length / 2);
        JsonArray studs = p.getAsJsonArray("studs");
        require((!studs.isEmpty() || p.has("releaseRotation")) && studs.size() <= count);
        Set<Long> pins = new HashSet<>();
        for (JsonElement item : studs) {
            require(item.isJsonObject());
            JsonObject post = item.getAsJsonObject();
            require(Set.of("pin", "boardId", "under", "x", "y", "z", "support", "post").containsAll(post.keySet()));
            if (post.has("support")) {
                JsonObject support = parts.get(string(post, "support"));
                require(support != null && support != p && pivotBody(support)
                        && planeOf(post).equals(planeOf(support)));
                integer(post, "post", 0, 63);
                for (String k : List.of("x", "z")) number(post.get(k), -COORD_LIMIT, COORD_LIMIT);
            } else {
                require(!post.has("post"));
                validatePost(board, parts, post);
            }
            number(post.get("y"), 0, 100000);
            require(pins.add(integer(post, "pin", 0, count - 1)));
        }
        if (!studs.isEmpty()) require(planeOf(p).equals(planeOf(studs.get(0).getAsJsonObject())));
        // One part id cannot represent both a swinging case and an ejected cell.
        if (p.has("ejected") && bool(p, "ejected")) require(!pivotBody(p));
    }

    private static boolean pivotBody(JsonObject p) {
        if (!p.has("studs")) return false;
        JsonArray studs = p.getAsJsonArray("studs");
        if (studs.size() <= 1) return true;
        for (JsonElement item : studs)
            if (item.getAsJsonObject().has("support")
                    || !Objects.equals(item.getAsJsonObject().get("boardId"), p.get("boardId"))) return true;
        return false;
    }

    // A pivot has a moving body but keeps its electrical terminals.
    private static boolean hasBody(JsonObject p) {
        return loose(p) || pivotBody(p) || p.has("ejected") && bool(p, "ejected");
    }

    private static boolean loose(JsonObject part) {
        return part.has("loose") && bool(part, "loose");
    }

    private record BeamRange(int min, int max) {}

    private static boolean isLed(String model) {
        return model.equals("led") || model.startsWith("led_") && CATALOG.containsKey(model);
    }

    private static BeamRange beamWidthRange(String model) {
        if (isLed(model)) return new BeamRange(1, 180);
        return switch (model) {
            case "lamp", "lamp_3v", "lamp_6v" -> new BeamRange(1, 360);
            case "signal", "rgb" -> new BeamRange(1, 180);
            case "laser" -> new BeamRange(0, 10);
            case "spotlight" -> new BeamRange(16, 64);
            default -> throw new IllegalArgumentException("Expected a light source");
        };
    }

    private static void physicalProperty(JsonObject part, String key) {
        JsonElement value = part.get(key);
        switch (key) {
            case "panel" -> object(part, key); // validatePanel checks the entire placement.
            case "panelOffset" -> {
                require(part.has("panel"));
                vector(part, key, 2, loose(part) ? 100000 : 12);
            }
            case "yaw" -> {
                require(!part.has("mount") && !part.has("lead"));
                number(value, -Math.PI, Math.PI);
            }
            case "studs" -> require(value.isJsonArray());
            case "program" -> require(string(part, "model").equals("motion_73")
                    && Set.of("manual", "inputs", "line", "avoid").contains(string(part, key)));
            case "out1", "out2" -> {
                require(string(part, "model").equals("motion_73"));
                number(value, -1, 1);
            }
            case "cranking" -> require(bool(part, key) && string(part, "model").equals("generator")
                    && number(part.get("control"), 0, 1) > 0);
            case "boardId" -> require(ID.matcher(string(part, key)).matches());
            case "under" -> require(part.has("boardId") && bool(part, key));
            case "group" -> require(ID.matcher(string(part,key)).matches());
            case "lead" -> {
                String model = string(part, "model");
                require(Set.of("wire","jumper","audio").contains(model));
                JsonObject lead = object(part,key);
                require(lead.size() <= 3 && lead.has("ends") && lead.get("ends").isJsonArray());
                require(lead.getAsJsonArray("ends").size() == (model.equals("wire") ? 2 : 4));
                if (lead.has("ohms")) {
                    require(model.equals("wire"));
                    number(lead.get("ohms"), 0, 100);
                }
                // The geometry worker validates socket references and span lengths.
            }
            case "caseCells" -> require(bool(part, key)
                    && Set.of("battery", "battery_3v").contains(string(part, "model")));
            case "releaseRotation" -> {
                require((part.has("free") && bool(part, "free"))
                        || (part.has("studs") && part.getAsJsonArray("studs").isEmpty()));
                double norm = 0;
                for (double v : vector(part, key, 4, 1.001)) norm += v * v;
                require(Math.abs(Math.sqrt(norm) - 1) <= 0.0001);
            }
            case "free" -> require(bool(part, key) && loose(part)
                    && !part.has("boardId") && !part.has("lead") && !part.has("mount")
                    && (Set.of("probe", "hooks", "magnet", "rotor", "battery_cell").contains(string(part, "model"))
                        || CATALOG.get(string(part, "model")).pins.length > 0));
            case "mount" -> {
                JsonObject mount = object(part, key);
                require(!loose(part) && (!part.has("driver") || part.has("joint")));
                if (part.has("joint"))
                    require(MotionMounts.acceptsJoint(string(part, "model")) && !string(part, "joint").equals("spring"));
                require(Set.of("host", "port", "twist", "u", "v", "w").containsAll(mount.keySet()));
                require(ID.matcher(string(mount, "host")).matches());
                require(switch (string(mount, "port")) {
                    case "insert" -> INSERTS.contains(string(part, "model"));
                    case "optic" -> Set.of("adapters", "guide", "holder").contains(string(part, "model"));
                    case "rod" -> "hooks".equals(string(part, "model"));
                    case "face" -> "magnet".equals(string(part, "model"));
                    case "crown" -> "tree".equals(string(part, "model"));
                    case "tray" -> "cover".equals(string(part, "model"));
                    case "cellA", "cellB" -> "battery_cell".equals(string(part, "model"));
                    case "shaft" -> "rotor".equals(string(part, "model"));
                    default -> MotionMounts.required(string(part, "model")) || MotionMounts.deckLoad(string(part, "model")); // Paired after resolving host IDs.
                });
                for (String coord : List.of("u", "v", "w", "twist"))
                    if (mount.has(coord)) number(mount.get(coord), -1e6, 1e6);
            }
            case "grab" -> {
                JsonObject grab = object(part, key);
                require(grab.size() == 3); // hasBody is checked after all stud references.
                vector(grab, "target", 3, 1e6);
                vector(grab, "local", 3, 1e6);
                integer(grab, "turn", 0, 3);
            }
            case "loose", "motor", "empty", "reset" -> bool(part, key);
            case "pan" -> number(value, -90, 90);
            case "tilt" -> number(value, -60, 60);
            case "color" -> require(COLOR.matcher(string(part, key)).matches());
            case "reflectivity", "roughness", "opacity", "absorption" -> number(value, 0, 1);
            case "beamWidth", "sourceSize" -> {
                BeamRange range = beamWidthRange(string(part, "model"));
                if (key.equals("beamWidth")) number(value, range.min, range.max);
                else number(value, .1, 6);
            }
            case "power" -> integer(part, key, -3, 3);
            case "fibre" -> {
                JsonObject fibre = object(part, key);
                String model = string(part, "model");
                require(fibre.size() == 3 && (isLed(model) || FIBRE_SOURCES.contains(model)));
                integer(fibre, "width", 1, 4);
                integer(fibre, "links", 3, 128);
            }
            case "mass" -> number(value, .05, 50);
            case "friction" -> number(value, 0, 2);
            case "restitution" -> number(value, 0, 1);
            case "impulse" -> vector(part, key, 3, 120);
            case "material" -> require(Set.of("plastic", "steel", "rubber", "wood", "glass").contains(string(part, key)));
            case "joint" -> require(Set.of("shaft", "gear", "hinge", "spring").contains(string(part, key)));
            case "driver" -> string(part, key); // Resolve after all parts have been read.
            case "ratio" -> number(value, .05, 20);
            case "axis" -> require(Set.of("x", "y", "z").contains(string(part, key)));
            case "inertia" -> number(value, 1e-6, 100);
            case "load" -> number(value, 0, 10);
            case "stiffness" -> number(value, 0, 100);
            case "magnetic" -> number(value, -5, 5);
            case "coil" -> number(value, 0, 2000);
            case "area" -> number(value, 0, 10);
            case "lift" -> number(value, -4, 4);
            case "filter" -> require(Set.of("red", "green", "blue").contains(string(part, key)));
            case "tint" -> require(Set.of("red", "green", "blue", "white").contains(string(part, key)));
            case "brightness" -> number(value, 0, 2);
            case "refractiveIndex" -> number(value, 1, 2.5);
            case "tripCurrent" -> number(value, 1e-6, 1000);
            default -> throw new IllegalArgumentException("Unknown part property");
        }
    }

    private static void validateFibres(Map<String, JsonObject> parts) {
        Set<String> occupied = new HashSet<>();
        parts.forEach((id, part) -> {
            if (!part.has("fibre")) return;
            String target = string(object(part, "fibre"), "target");
            JsonObject receiver = parts.get(target);
            require(receiver != null && FIBRE_TARGETS.contains(string(receiver, "model")));
            // Each port accepts one end, including bidirectional collimators.
            require(occupied.add(id) && occupied.add(target));
        });
    }

    // Follow each driver chain once, without recursing on untrusted board depth.
    private static void validateDrivers(Map<String, JsonObject> parts) {
        Set<String> checked = new HashSet<>();
        for (String id : parts.keySet()) {
            if (!parts.get(id).has("driver") || checked.contains(id)) continue;
            Set<String> path = new HashSet<>();
            while (!checked.contains(id)) {
                JsonObject part = parts.get(id);
                require(part != null && path.add(id));
                if (!part.has("driver")) break;
                id = string(part, "driver");
            }
            checked.addAll(path);
        }
    }

    static void validateRuntime(JsonObject runtime, JsonObject board, int maxParts) {
        require(string(board, "mode").equals("3d"));
        Map<String, JsonObject> parts = validateBoard(board, maxParts);
        require(runtime != null && Set.of("bodies", "rotors", "reeds", "tripped", "instruments", "cords")
                .containsAll(runtime.keySet()));
        JsonObject bodies = object(runtime, "bodies");
        JsonObject rotors = object(runtime, "rotors");
        JsonObject reeds = object(runtime, "reeds");
        require(bodies.size() <= parts.size() && rotors.size() <= parts.size() && reeds.size() <= parts.size());
        for (String id : bodies.keySet()) {
            JsonObject part = parts.get(id);
            require(part != null && hasBody(part));
            JsonObject body = object(bodies, id);
            require(body.size() == 4);
            vector(body, "position", 3, 1e8);
            vector(body, "velocity", 3, 1e6);
            vector(body, "angular", 3, 1e5);
            double norm = 0;
            for (double q : vector(body, "rotation", 4, 1.001)) norm += q * q;
            require(Math.abs(Math.sqrt(norm) - 1) <= 1e-4);
        }
        for (String id : rotors.keySet()) {
            require(parts.containsKey(id));
            JsonObject rotor = object(rotors, id);
            require(rotor.size() == 3);
            number(rotor.get("angle"), -1e6, 1e6);
            number(rotor.get("speed"), -1e6, 1e6);
            number(rotor.get("torque"), -1e6, 1e6);
        }
        for (String id : reeds.keySet()) {
            require(parts.containsKey(id) && string(parts.get(id), "model").equals("reed"));
            bool(reeds, id);
        }
        if (runtime.has("cords")) {
            JsonObject cords = object(runtime, "cords");
            for (String id : cords.keySet()) {
                require(parts.containsKey(id) && Set.of("wire", "jumper", "audio").contains(string(parts.get(id),"model")));
                integer(cords, id, 0, 48);
            }
        }
        if (runtime.has("tripped")) {
            JsonObject tripped = object(runtime, "tripped");
            require(tripped.size() <= parts.size());
            for (String id : tripped.keySet()) {
                require(parts.containsKey(id) && parts.get(id).has("tripCurrent") && bool(tripped, id));
            }
        }
        if (runtime.has("instruments")) {
            JsonObject instruments = object(runtime, "instruments");
            for (String id : instruments.keySet()) {
                require(parts.containsKey(id));
                JsonObject state = object(instruments, id);
                require(state.size() <= 32);
                state.entrySet().forEach(entry -> {
                    require(ID.matcher(entry.getKey()).matches() && !RESERVED_IDS.contains(entry.getKey()));
                    number(entry.getValue(), -1e12, 1e12);
                });
            }
        }
    }

    private static JsonObject object(JsonObject obj, String key) {
        require(obj.has(key) && obj.get(key).isJsonObject());
        return obj.getAsJsonObject(key);
    }

    private static double[] vector(JsonObject obj, String key, int size, double limit) {
        require(obj.has(key) && obj.get(key).isJsonArray());
        double[] values = numbers(obj, key, size, limit);
        require(values.length == size);
        return values;
    }

    WebCircuit(JsonObject input, Map<String, Double> charges, int maxParts) {
        this(input.getAsJsonObject("board"), input.getAsJsonArray("devices"), charges, maxParts, false);
    }

    /** Only for devices generated by the server's own world worker. */
    static WebCircuit computed(JsonObject board, JsonArray devices, Map<String, Double> charges, int maxParts) {
        return new WebCircuit(board, devices, charges, maxParts, true);
    }

    private WebCircuit(JsonObject board, JsonArray devices, Map<String, Double> charges, int maxParts,
                       boolean computed) {
        this.board = board;
        this.devices = devices;
        Map<String, JsonObject> byId = validateBoard(board, maxParts);
        require(devices.size() >= byId.size() && devices.size() <= (computed ? MAX_BRANCHES : 1) * byId.size());
        Set<String> seen = new HashSet<>();
        Map<String, Integer> branches = new HashMap<>();
        String mode = string(board, "mode");
        if (board.has("temperature")) world.setTemperatureCelsius(board.get("temperature").getAsDouble());
        double ambient = mode.equals("3d") && board.has("ambient") ? board.get("ambient").getAsDouble() : 1;
        // Match the browser's keyed seat in mounting coordinates. A rotor
        // without a manual joint switches the engaged motor to back EMF.
        record Seat(String plane, double x, double y, double z) {
            Seat(JsonObject p, double offset) {
                this(planeOf(p), p.get("x").getAsDouble() + 0., p.get("y").getAsDouble() + offset,
                        p.get("z").getAsDouble() + 0.);
            }
        }
        Set<Seat> hubs = new HashSet<>();
        Map<String, Seat> mountedMotors = new HashMap<>();
        if (mode.equals("3d")) for (JsonObject p : byId.values()) {
            if (string(p, "model").equals("rotor") && !loose(p) && !p.has("joint") && !p.has("driver")
                    && (!p.has("axis") || string(p, "axis").equals("y"))) {
                if (p.has("mount")) {
                    String host = string(object(p, "mount"), "host");
                    mountedMotors.put(host, new Seat(planeOf(byId.get(host)), p.get("x").getAsDouble() + 0.,
                            p.get("y").getAsDouble() + 3.5, p.get("z").getAsDouble() + 0.));
                }
                else hubs.add(new Seat(p, 3.5));
            }
        }
        Set<String> driven = new HashSet<>();
        Map<String, Integer> installedCells = new HashMap<>();
        byId.forEach((id, part) -> {
            if (part.has("mount") && string(part, "model").equals("battery_cell"))
                installedCells.merge(string(object(part, "mount"), "host"), 1, Integer::sum);
            if (part.has("motor") && bool(part, "motor")) driven.add(id);
            if (string(part, "model").equals("slowmotor") && !loose(part)) {
                Seat seat = new Seat(part, 15.5);
                if (seat.equals(mountedMotors.get(id)) || hubs.contains(seat)) driven.add(id);
            }
            if (part.has("joint") && !string(part, "joint").equals("spring")) {
                driven.add(id);
                if (part.has("driver")) driven.add(string(part, "driver"));
            }
        });

        // Core has a single contact plane. Intern per-pin contact keys and
        // ordinary face coordinates in one namespace, including legacy slabs.
        boolean layered = byId.values().stream().anyMatch(p -> p.has("boardId") || p.has("studs"))
                || computed && devices.asList().stream().anyMatch(d -> d.getAsJsonObject().has("nodes"));
        Map<String, Integer> contacts = new HashMap<>();
        var plan = new ArrayList<PhysicalCircuitBuilder.Part>(devices.size());
        int index = 0;
        for (JsonElement item : devices) {
            JsonObject device = item.getAsJsonObject();
            String id = string(device, "id");
            require(seen.add(id));
            int separator = id.indexOf('~');
            String owner = separator < 0 ? id : id.substring(0, separator);
            JsonObject part = byId.get(owner);
            require(part != null && device.size() == 4 + (device.has("optical") ? 1 : 0)
                    + (device.has("emitter") ? 1 : 0) + (computed && device.has("plane") ? 1 : 0)
                    + (computed && device.has("nodes") ? 1 : 0));
            Model model = CATALOG.get(string(part, "model"));
            if (separator >= 0) {
                require(computed && (model.electrical.equals("EXPANSION")
                        || mode.equals("3d") && isFunctional(model.model) || (part.has("lead") && id.equals(owner+"~b")))
                        && !loose(part) && !expansionCapacitor(model)
                        && BRANCH.matcher(id.substring(separator + 1)).matches()
                        && branches.merge(owner, 1, Integer::sum) < MAX_BRANCHES);
            }
            Kind kind = Kind.valueOf(string(device, "kind"));
            double[] coords = numbers(device, "xz", 64, COORD_LIMIT);
            double[] params = numbers(device, "params", 2, 1e12);
            // Only a geometry plan from the trusted worker can augment a
            // sensor's manual background with redirected sunlight.
            Double irradiance = computed && device.has("optical")
                    ? number(device.getAsJsonObject("optical").get("base"), 0, 1) : null;
            validateDevice(model, part, mode.equals("2d"), kind, coords, params, ambient, computed,
                    driven.contains(id), irradiance, installedCells.getOrDefault(id, 0));
            // A loose or tripped capacitor has no native edge, but retains its
            // last committed charge until it is reconnected or explicitly reset.
            if (kind == Kind.NONE && (model.electrical.equals("CAPACITOR") || expansionCapacitor(model))) {
                disconnectedCharges.put(id, charges.getOrDefault(id, 0.0));
            }
            if (kind != Kind.NONE && (model.electrical.equals("LED") || model.electrical.equals("LAMP"))) emitters.put(id, model.model);
            if (computed && model.model.equals("signal") && kind == Kind.DIODE) emitters.put(id, model.model);
            if (device.has("emitter")) {
                require(computed && string(device, "emitter").equals(emitters.get(id)));
            }
            if (device.has("optical")) {
                require(mode.equals("3d") && (kind == Kind.SOLAR || kind == Kind.RESISTOR));
                sensors.put(id, parseSensor(device.getAsJsonObject("optical"), part, params, ambient, computed));
            }
            String plane = planeOf(part);
            if (device.has("plane")) require(string(device, "plane").equals(plane));
            JsonArray nodes = null;
            if (device.has("nodes")) {
                // Only the server's geometry worker can supply terminal identities.
                require(computed && mode.equals("3d") && device.get("nodes").isJsonArray());
                nodes = device.getAsJsonArray("nodes");
                require(nodes.size() * 2 == coords.length);
            }
            float[] xz = new float[coords.length];
            // Quantize as doubles like the browser before narrowing to core floats. A pin
            // just below an odd coordinate could otherwise round up onto a different net.
            for (int i = 0; i < coords.length; i += 2) {
                long x = Math.round(coords[i] / 2), z = Math.round(coords[i + 1] / 2);
                if (layered) {
                    String key;
                    if (nodes == null) {
                        key = (plane.isEmpty() ? "" : plane + "|") + (2 * x) + "," + (2 * z);
                    } else {
                        JsonElement node = nodes.get(i / 2);
                        require(node.isJsonPrimitive() && node.getAsJsonPrimitive().isString());
                        key = node.getAsString();
                        require(!key.isBlank() && key.length() <= 160);
                    }
                    xz[i] = 2 * contacts.computeIfAbsent(key, ignored -> contacts.size());
                } else {
                    xz[i] = 2 * x;
                    xz[i + 1] = 2 * z;
                }
            }
            // The wiper splits one resistive track. Only the first leg has a user-visible reading.
            if (kind == Kind.RESISTOR && xz.length == 6) {
                plan.add(new PhysicalCircuitBuilder.Part(index, new float[]{xz[0], xz[1], xz[4], xz[5]}, kind, params));
                plan.add(new PhysicalCircuitBuilder.Part(~index, Arrays.copyOfRange(xz, 2, 6), kind,
                        new double[]{1010 - params[0]}));
            } else {
                plan.add(new PhysicalCircuitBuilder.Part(index, xz, kind, params));
            }
            index++;
        }
        require(seen.containsAll(byId.keySet()));
        // Sources may follow their sensors. A loose or tripped lamp cannot emit.
        for (Sensor sensor : sensors.values()) require(emitters.keySet().containsAll(sensor.links.keySet()));
        var result = PhysicalCircuitBuilder.build(world, plan);
        result.edges().forEach((key, edge) -> {
            if (key < 0) return;
            String id = string(devices.get(key).getAsJsonObject(), "id");
            if (edge instanceof Capacitor cap) cap.setSolvedCharge(charges.getOrDefault(id, 0.0));
            edges.put(id, edge);
        });
    }

    private record Sensor(String model, double base, Map<String, Double> links) {
        void apply(CircuitEdge edge, double light) {
            if (edge instanceof Resistor photo) photo.get().setResistance(100 + 99900 * (1 - light));
            else ((SolarCell) edge).get().setIrradiance(model.equals("photodiode") ? .01 * light : light);
        }
    }

    private static Sensor parseSensor(JsonObject input, JsonObject part, double[] params, double ambient, boolean computed) {
        String model = string(input, "kind");
        require(input.size() == 3 && model.equals(string(part, "model"))
                && Set.of("photo", "photodiode", "solar_panel").contains(model));
        double base = number(input.get("base"), 0, 1);
        double initial = model.equals("solar_panel") ? params[0]
                : ambient * (part.has("control") ? part.get("control").getAsDouble() : 1);
        require(initial == base || (computed && !model.equals("solar_panel") && base > initial));
        JsonArray links = input.getAsJsonArray("links");
        require(links.size() <= 32);
        Map<String, Double> weights = new LinkedHashMap<>();
        for (JsonElement item : links) {
            JsonObject link = item.getAsJsonObject();
            String id = string(link, "id");
            require(link.size() == 2 && !weights.containsKey(id));
            weights.put(id, number(link.get("weight"), 0, computed ? 320.001 : 1));
        }
        return new Sensor(model, base, weights);
    }

    private static boolean expansionCapacitor(Model spec) {
        return spec.model.equals("trim") || spec.model.equals("crystal");
    }

    private static boolean matchesPin(JsonObject part, double[] pins, int index, double worldX, double worldZ) {
        double x = pins[index], z = pins[index + 1];
        int turn = part.get("turn").getAsInt();
        for (int j = 0; j < turn; j++) {
            double oldX = x;
            x = z;
            z = -oldX;
        }
        if (part.has("yaw")) {
            // Account only for roundoff between Java and browser trig routines.
            double yaw = part.get("yaw").getAsDouble(), c = Math.cos(yaw), s = Math.sin(yaw);
            return Math.abs(worldX - (part.get("x").getAsDouble() + x * c + z * s)) < 1e-8
                    && Math.abs(worldZ - (part.get("z").getAsDouble() + z * c - x * s)) < 1e-8;
        }
        return worldX == part.get("x").getAsDouble() + x && worldZ == part.get("z").getAsDouble() + z;
    }

    // The server worker can select a subset of the part's contacts per branch.
    // Keep every native primitive within the same bounds as a regular device.
    private static void validateBranch(Model spec, JsonObject part, Kind kind, double[] contacts,
                                       double[] coords, double[] params) {
        require(coords[0] != coords[2] || coords[1] != coords[3]);
        for (int i = 0; i < coords.length; i += 2) {
            int pin = 0;
            while (pin < contacts.length && !matchesPin(part, contacts, pin, coords[i], coords[i + 1])) pin += 2;
            require(pin < contacts.length);
        }
        require(switch (kind) {
            case NONE, CONDUCTOR -> params.length == 0;
            case RESISTOR -> params.length == 1 && params[0] >= 1e-12;
            case DIODE -> params.length == 2 && params[0] >= 1e-12 && params[1] >= 1e-12;
            case BATTERY -> params.length == 2 && Math.abs(params[0]) <= 1e6 && params[1] >= 0;
            case CAPACITOR -> expansionCapacitor(spec) && params.length == 2 && params[0] >= 1e-12 && params[1] >= 0;
            default -> false;
        });
    }

    /** A peer must not supply one board for rendering and another for simulation. */
    private static void validateDevice(Model spec, JsonObject part, boolean flat, Kind kind, double[] coords,
                                       double[] params, double ambient, boolean computed, boolean driven,
                                       Double irradiance, int installedCells) {
        if (loose(part) || spec.model.equals("battery_cell") && part.has("mount")) {
            require(!flat && kind == Kind.NONE && params.length == 0 && coords.length == 0);
            return;
        }
        double control = part.has("control") ? part.get("control").getAsDouble() : 0;
        double[] contacts = spec.studs == null ? spec.pins : spec.studs;
        // The client and disconnected parts keep the entire footprint as NONE.
        if (computed && part.has("lead") && coords.length == 4) {
            JsonObject lead = object(part,"lead");
            double resistance = lead.has("ohms") ? number(lead.get("ohms"), 0, 100) : 0;
            require(resistance > 0 ? kind == Kind.RESISTOR && params.length == 1 && params[0] == resistance
                    : kind == Kind.CONDUCTOR && params.length == 0);
            return;
        }
        if (computed && !flat && isFunctional(spec.model) && coords.length == 4 && kind != Kind.NONE) {
            require(kind == Kind.RESISTOR && params.length == 1 && params[0] >= 16 && params[0] <= 1e8);
            validateBranch(spec, part, kind, contacts, coords, params);
            return;
        }
        if (computed && spec.electrical.equals("EXPANSION") && coords.length == 4) {
            validateBranch(spec, part, kind, contacts, coords, params);
            return;
        }
        // A tripped switch retains its complete terminal list. An ordinary open
        // IR switch still uses only its two selected terminals.
        boolean tripped = computed && part.has("tripCurrent") && kind == Kind.NONE && coords.length == contacts.length;
        double[] active = tripped ? contacts : switch (spec.model) {
            case "tilt" -> new double[]{spec.pins[control > .5 ? 2 : 0], spec.pins[control > .5 ? 3 : 1],
                    spec.pins[4], spec.pins[5]};
            case "ir" -> Arrays.copyOf(spec.pins, 4);
            default -> contacts;
        };
        require(coords.length == active.length);
        if (flat) {
            require(Arrays.equals(coords, numbers(part, "pins", 64, COORD_LIMIT)));
        } else {
            require(!spec.model.equals("junction") && !part.has("pins"));
            for (int i = 0; i < coords.length; i += 2) {
                require(matchesPin(part, active, i, coords[i], coords[i + 1]));
            }
        }
        if (tripped) {
            require(params.length == 0);
            return;
        }
        if (part.has("caseCells")) {
            // Case terminals are the only electrical nodes. Both the peer's
            // and the worker's voltage must follow the actual installed cells.
            if (installedCells == 0) require(kind == Kind.NONE && params.length == 0);
            else require(kind == Kind.BATTERY && params.length == 2 && params[0] == 1.5 * installedCells
                    && params[1] == parameters(spec, part)[1]);
            return;
        }
        if (computed && spec.model.equals("reed") && control <= .5) {
            require((kind == Kind.CONDUCTOR || kind == Kind.NONE) && params.length == 0);
            return;
        }
        if (driven && (spec.electrical.equals("MOTOR") || spec.model.equals("generator"))) {
            // The peer sends the static plan (rotor at rest). Only the server's
            // mechanical worker may set a nonzero back EMF.
            double[] ratings = parameters(spec, part);
            double resistance = spec.electrical.equals("MOTOR") ? ratings[0] * .25 : ratings[1];
            require(kind == Kind.BATTERY && params.length == 2 && Math.abs(params[0]) <= 1e6
                    && (computed || params[0] == 0) && params[1] == Math.max(.1, resistance));
            return;
        }
        Kind role = switch (spec.electrical) {
            case "WIRE" -> Kind.CONDUCTOR;
            case "EXPANSION" -> Kind.NONE;
            case "SWITCH" -> spec.model.equals("tilt") || control > .5 ? Kind.CONDUCTOR : Kind.NONE;
            case "MOTOR", "LAMP" -> Kind.RESISTOR;
            case "LED" -> Kind.DIODE;
            default -> Kind.valueOf(spec.electrical);
        };
        if (part.has("ejected")) require(!flat && (spec.model.equals("battery") || spec.model.equals("battery_3v")));
        boolean ejected = part.has("ejected") && bool(part, "ejected");
        require(kind == (ejected ? Kind.NONE : role));
        double[] expected = parameters(spec, part);
        require(params.length == (ejected ? 0 : expected.length));
        if (kind == Kind.SOLAR) require(params[0] >= 0 && params[0] <= 1);
        if (ejected) return; // Holder settings survive ejection, but it contributes no source.
        if (spec.model.startsWith("varres_")) expected[0] = 10 + 990 * control;
        // Only bounded mesh-sampled irradiance enters the native model.
        if (kind == Kind.SOLAR && !flat) expected[0] = params[0];
        double light = irradiance != null ? irradiance : ambient * (part.has("control") ? control : 1);
        switch (spec.model) {
            case "generator", "mic" -> expected[0] *= control;
            case "photo" -> expected[0] = 100 + 99900 * (1 - light);
            case "photodiode" -> expected[0] = .01 * light;
        }
        require(Arrays.equals(params, expected));
    }

    private static boolean isFunctional(String model) {
        return switch (model) {
            case "speaker", "radio", "recording", "amp", "music", "alarm", "space", "digit", "ic" -> true;
            default -> false;
        };
    }

    private static double[] parameters(Model spec, JsonObject part) {
        double[] expected = switch (spec.electrical) {
            case "RESISTOR", "MOTOR" -> new double[]{100};
            case "LAMP" -> new double[]{50};
            case "LED" -> new double[]{220, 1e6};
            case "DIODE" -> new double[]{1, 1e6};
            case "CAPACITOR" -> new double[]{.001, 1};
            case "BATTERY" -> new double[]{5, .01};
            case "SOLAR" -> new double[]{1};
            default -> new double[0];
        };
        if (RATINGS.containsKey(spec.model)) expected = RATINGS.get(spec.model).clone();
        if (part.has("params")) {
            double[] values = numbers(part, "params", expected.length, 1e12);
            System.arraycopy(values, 0, expected, 0, values.length);
        }
        require(switch (spec.electrical) {
            case "SOLAR" -> expected[0] >= 0 && expected[0] <= 1;
            case "RESISTOR", "MOTOR", "LAMP" -> expected[0] >= 1e-12;
            case "DIODE", "LED" -> expected[0] >= 1e-12 && expected[1] >= 1e-12;
            case "BATTERY" -> Math.abs(expected[0]) <= 1e6 && expected[1] >= 0;
            case "CAPACITOR" -> expected[0] >= 1e-12 && expected[1] >= 0;
            default -> true;
        });
        return expected;
    }

    Map<String, Double> charges() {
        Map<String, Double> result = new HashMap<>(disconnectedCharges);
        edges.forEach((id, edge) -> {
            if (edge instanceof Capacitor cap) result.put(id, cap.get().getCharge());
        });
        return result;
    }

    record Reading(double current, double voltage, Double charge, Double light) {}

    static final class SolveFailed extends RuntimeException {}

    Map<String, Reading> step(Map<String, Double> charges, Map<String, Reading> previous) {
        Map<String, Double> lights = new HashMap<>();
        sensors.forEach((id, sensor) -> {
            CircuitEdge edge = edges.get(id);
            if (edge == null) return; // Both terminals shorted onto one net.
            Reading last = previous == null ? null : previous.get(id);
            double light = last != null && last.light != null ? last.light : sensor.base;
            sensor.apply(edge, light);
            lights.put(id, light);
        });
        level.tick();
        if (NgSpice.get().isFatal()) throw new SolveFailed();
        for (var circuit : world.getCircuits()) {
            if (circuit instanceof ServerCircuit sc && sc.lastSolveFailed()) throw new SolveFailed();
        }
        if (!lights.isEmpty()) correctLight(lights, charges);
        Map<String, Reading> readings = new LinkedHashMap<>();
        edges.forEach((id, edge) -> {
            double current = edge.getCurrent().getValue();
            double voltage = edge.getStart().getVoltage().getValue() - edge.getEnd().getVoltage().getValue();
            Double charge = edge instanceof Capacitor cap ? cap.get().getCharge() : null;
            if (!Double.isFinite(current) || !Double.isFinite(voltage)
                    || charge != null && (!Double.isFinite(charge) || Math.abs(charge) > 1e12)) {
                throw new SolveFailed();
            }
            readings.put(id, new Reading(current, voltage, charge, lights.get(id)));
        });
        // Match web/src/sim/spice.ts. Each sensor divider input draws
        // additional current at the primary supply terminal.
        readings.forEach((id, branch) -> {
            if (!id.endsWith("_in")) return;
            int split = id.indexOf('~');
            if (split < 0) return;
            readings.computeIfPresent(id.substring(0, split), (key, supply) ->
                    new Reading(supply.current + branch.current, supply.voltage, supply.charge, supply.light));
        });
        return readings;
    }

    // Same normalized terminal model as web/src/emitterPower.ts.
    static double drive(String model, double current, double voltage) {
        if (isLed(model) || model.equals("rgb")) return Math.min(2, Math.max(0, current / .020));
        return switch (model) {
            case "laser" -> Math.min(2, Math.max(0, (current - .004) / .016));
            case "signal" -> Math.min(1, Math.max(0, current / .020));
            default -> {
                double rated = model.equals("lamp_3v") ? .3 : model.equals("lamp_6v") ? .6 : .5;
                yield Math.min(2, Math.abs(current * voltage) / rated);
            }
        };
    }

    // Sample all emitters together, then correct changed circuits at most once.
    // Replay only their electrical solve from the same charge, never a second level tick.
    private void correctLight(Map<String, Double> lights, Map<String, Double> charges) {
        Set<Circuit> changed = new LinkedHashSet<>();
        lights.replaceAll((id, prior) -> {
            Sensor sensor = sensors.get(id);
            double light = sensor.base;
            for (var link : sensor.links.entrySet()) {
                CircuitEdge source = edges.get(link.getKey());
                if (source != null) {
                    double v = source.getStart().getVoltage().getValue() - source.getEnd().getVoltage().getValue();
                    light += link.getValue() * drive(emitters.get(link.getKey()), source.getCurrent().getValue(), v);
                }
            }
            light = Math.min(1, light);
            if (light != prior) {
                CircuitEdge edge = edges.get(id);
                sensor.apply(edge, light);
                changed.add(edge.getCircuit());
            }
            return light;
        });
        if (changed.isEmpty()) return;
        edges.forEach((id, edge) -> {
            if (edge instanceof Capacitor cap && changed.contains(edge.getCircuit()))
                cap.setSolvedCharge(charges.getOrDefault(id, 0.0));
        });
        for (Circuit c : changed) {
            if (SpiceSolver.solve(c.nodes(), c.edges(), c.components(), world.getTickRate(),
                    world.getTemperatureCelsius()) != SpiceSolver.Result.OK
                    || NgSpice.get().isFatal()) throw new SolveFailed();
        }
    }

    static Map<String, Double> parseCharges(JsonObject input, String key, int maxParts) {
        Map<String, Double> result = new HashMap<>();
        if (input.has(key)) {
            JsonObject charges = input.getAsJsonObject(key);
            require(charges.size() <= maxParts);
            charges.entrySet().forEach(e -> {
                require(ID.matcher(e.getKey()).matches());
                result.put(e.getKey(), number(e.getValue(), -1e12, 1e12));
            });
        }
        return result;
    }

    static boolean bool(JsonObject obj, String key) {
        require(obj.has(key) && obj.get(key).isJsonPrimitive() && obj.getAsJsonPrimitive(key).isBoolean());
        return obj.get(key).getAsBoolean();
    }

    static String string(JsonObject obj, String key) {
        require(obj.has(key) && obj.get(key).isJsonPrimitive() && obj.getAsJsonPrimitive(key).isString());
        return obj.get(key).getAsString();
    }

    static long integer(JsonObject obj, String key, long min, long max) {
        double n = number(obj.get(key), min, max);
        require(n == (long) n);
        return (long) n;
    }

    private static double number(JsonElement value, double min, double max) {
        require(value != null && value.isJsonPrimitive() && value.getAsJsonPrimitive().isNumber());
        double n = value.getAsDouble();
        require(n >= min && n <= max);
        return n;
    }

    private static double[] numbers(JsonObject obj, String key, int limit, double max) {
        JsonArray array = obj.getAsJsonArray(key);
        require(array.size() <= limit);
        double[] values = new double[array.size()];
        for (int i = 0; i < values.length; i++) values[i] = number(array.get(i), -max, max);
        return values;
    }

    static void require(boolean condition) {
        if (!condition) throw new IllegalArgumentException("Invalid board or message");
    }
}
