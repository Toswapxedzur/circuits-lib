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
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/** The wire boundary. Only bounded coordinates, numbers and core kinds reach PhysicalCircuitBuilder. */
final class WebCircuit {
    private static final Pattern ID = Pattern.compile("[a-zA-Z0-9_-]{1,64}");
    private static final Set<String> PART_KEYS = Set.of("id", "model", "x", "y", "z", "turn",
            "control", "beamWidth", "focalLength", "splitRatio", "rigid", "locked", "oriented", "pivot", "angle", "ejected", "pins", "params");
    private static final Set<String> BOARD_KEYS = Set.of("title", "cols", "rows", "mode", "parts", "sun",
            "ambient", "gravity", "temperature");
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
        return Map.copyOf(models);
    }

    private static final double COORD_LIMIT = 1_000_000;
    private final ServerLevel level = new ServerLevel();
    private final ServerWorld world = level.createWorld();
    private final Map<String, CircuitEdge> edges = new LinkedHashMap<>();
    private final Map<String, Sensor> sensors = new LinkedHashMap<>();
    final JsonObject board;
    final JsonArray devices;

    static Map<String, JsonObject> validateBoard(JsonObject board, int maxParts) {
        String title = string(board, "title");
        require(BOARD_KEYS.containsAll(board.keySet()) && !title.isBlank() && title.length() <= 256);
        String mode = string(board, "mode");
        require(Set.of("2d", "3d").contains(mode));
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
        for (JsonElement item : parts) {
            JsonObject part = item.getAsJsonObject();
            String id = string(part, "id");
            require(PART_KEYS.containsAll(part.keySet()) && ID.matcher(id).matches()
                    && !RESERVED_IDS.contains(id));
            require(byId.put(id, part) == null);
            Model model = CATALOG.get(string(part, "model"));
            require(model != null);

            for (String key : new String[]{"x", "y", "z"}) number(part.get(key), -COORD_LIMIT, COORD_LIMIT);
            integer(part, "turn", 0, 3);
            if (part.has("control")) number(part.get("control"), 0, 1);
            if (part.has("beamWidth")) {
                require(model.model.equals("spotlight"));
                number(part.get("beamWidth"), 16, 64);
            }
            if (part.has("focalLength")) {
                require(model.model.equals("lens"));
                number(part.get("focalLength"), 12, 120);
            }
            if (part.has("splitRatio")) {
                require(model.model.equals("splitter"));
                number(part.get("splitRatio"), 0, 1);
            }
            if (part.has("params")) parameters(model, part);
            if (part.has("ejected")) {
                require(mode.equals("3d") && (model.model.equals("battery") || model.model.equals("battery_3v")));
                bool(part, "ejected");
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
        return byId;
    }

    WebCircuit(JsonObject input, Map<String, Double> charges, int maxParts) {
        board = input.getAsJsonObject("board");
        devices = input.getAsJsonArray("devices");
        Map<String, JsonObject> byId = validateBoard(board, maxParts);
        require(devices.size() == byId.size());
        String mode = string(board, "mode");
        if (board.has("temperature")) world.setTemperatureCelsius(board.get("temperature").getAsDouble());
        double ambient = mode.equals("3d") && board.has("ambient") ? board.get("ambient").getAsDouble() : 1;
        Set<String> emitters = new HashSet<>();
        byId.forEach((id, part) -> {
            Model model = CATALOG.get(string(part, "model"));
            if (model.electrical.equals("LED") || model.electrical.equals("LAMP")) emitters.add(id);
        });

        var plan = new ArrayList<PhysicalCircuitBuilder.Part>(devices.size());
        int index = 0;
        for (JsonElement item : devices) {
            JsonObject device = item.getAsJsonObject();
            String id = string(device, "id");
            JsonObject part = byId.remove(id);
            require(part != null && device.size() == (device.has("optical") ? 5 : 4));
            Kind kind = Kind.valueOf(string(device, "kind"));
            double[] coords = numbers(device, "xz", 64, COORD_LIMIT);
            double[] params = numbers(device, "params", 2, 1e12);
            validateDevice(part, mode.equals("2d"), kind, coords, params, ambient);
            if (device.has("optical")) {
                require(mode.equals("3d"));
                sensors.put(id, parseSensor(device.getAsJsonObject("optical"), part, params, emitters, ambient));
            }
            float[] xz = new float[coords.length];
            // Quantize as doubles like the browser before narrowing to core floats. A pin
            // just below an odd coordinate could otherwise round up onto a different net.
            for (int i = 0; i < coords.length; i++) xz[i] = 2 * Math.round(coords[i] / 2);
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

    // The browser samples visibility. Validate each link against the complete board,
    // including emitters that occur after their sensors in the device list.
    private static Sensor parseSensor(JsonObject input, JsonObject part, double[] params, Set<String> emitters,
                                      double ambient) {
        String model = string(input, "kind");
        require(input.size() == 3 && model.equals(string(part, "model"))
                && Set.of("photo", "photodiode", "solar_panel").contains(model));
        double base = number(input.get("base"), 0, 1);
        double initial = model.equals("solar_panel") ? params[0]
                : ambient * (part.has("control") ? part.get("control").getAsDouble() : 1);
        require(initial == base);
        JsonArray links = input.getAsJsonArray("links");
        require(links.size() <= 32);
        Map<String, Double> weights = new LinkedHashMap<>();
        for (JsonElement item : links) {
            JsonObject link = item.getAsJsonObject();
            String id = string(link, "id");
            require(link.size() == 2 && emitters.contains(id) && !weights.containsKey(id));
            weights.put(id, number(link.get("weight"), 0, 1));
        }
        return new Sensor(model, base, weights);
    }

    /** A peer must not supply one board for rendering and another for simulation. */
    private static void validateDevice(JsonObject part, boolean flat, Kind kind, double[] coords, double[] params,
                                       double ambient) {
        Model spec = CATALOG.get(string(part, "model"));
        require(spec != null && !(flat && spec.web));
        double control = part.has("control") ? part.get("control").getAsDouble() : 0;
        double[] active = switch (spec.model) {
            case "tilt" -> new double[]{spec.pins[control > .5 ? 2 : 0], spec.pins[control > .5 ? 3 : 1],
                    spec.pins[4], spec.pins[5]};
            case "ir" -> Arrays.copyOf(spec.pins, 4);
            default -> spec.studs == null ? spec.pins : spec.studs;
        };
        require(coords.length == active.length);
        if (flat) {
            require(Arrays.equals(coords, numbers(part, "pins", 64, COORD_LIMIT)));
        } else {
            require(!spec.model.equals("junction") && !part.has("pins"));
            int turn = part.get("turn").getAsInt();
            for (int i = 0; i < coords.length; i += 2) {
                double x = active[i], z = active[i + 1];
                for (int j = 0; j < turn; j++) {
                    double oldX = x;
                    x = z;
                    z = -oldX;
                }
                require(coords[i] == part.get("x").getAsDouble() + x
                        && coords[i + 1] == part.get("z").getAsDouble() + z);
            }
        }
        Kind role = switch (spec.electrical) {
            case "WIRE" -> Kind.CONDUCTOR;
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
        // The browser samples mesh shadows. Only its bounded irradiance enters the native model.
        if (kind == Kind.SOLAR && !flat) expected[0] = params[0];
        double light = ambient * (part.has("control") ? control : 1);
        switch (spec.model) {
            case "generator", "mic" -> expected[0] *= control;
            case "photo" -> expected[0] = 100 + 99900 * (1 - light);
            case "photodiode" -> expected[0] = .01 * light;
        }
        require(Arrays.equals(params, expected));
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
        Map<String, Double> result = new HashMap<>();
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
        return readings;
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
                if (source != null && Math.abs(source.getCurrent().getValue()) > 1e-4) light += link.getValue();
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
        require(obj.has(key) && obj.getAsJsonPrimitive(key).isBoolean());
        return obj.get(key).getAsBoolean();
    }

    static String string(JsonObject obj, String key) {
        require(obj.has(key) && obj.getAsJsonPrimitive(key).isString());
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
