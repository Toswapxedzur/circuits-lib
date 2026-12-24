package com.minecart.server.web;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import com.google.gson.JsonPrimitive;
import com.google.gson.Strictness;
import com.google.gson.stream.JsonReader;
import com.minecart.server.web.WebCircuit.Reading;
import io.netty.channel.Channel;
import io.netty.handler.codec.http.websocketx.TextWebSocketFrame;

import java.io.IOException;
import java.io.StringReader;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.SecureRandom;
import java.util.HashMap;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.TimeUnit;
import java.util.function.LongSupplier;

import static com.minecart.server.web.WebCircuit.*;

/** One simulation executor owns all live rooms. Legacy room files are read-only. */
final class Rooms implements AutoCloseable {
    private static final long RECONNECT_GRACE = TimeUnit.MINUTES.toNanos(5);
    private static final int MAX_IDLE_ROOMS = 64;
    private static final Gson JSON = new GsonBuilder().setStrictness(Strictness.STRICT).create();
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final String SOLVE_ERROR = "ngspice could not solve this circuit. Check the wiring and source values.";
    private static final String WORLD_ERROR = "The server could not simulate this 3D world.";
    private static final Set<String> MESSAGE_KEYS = Set.of("type", "room", "shared", "revision", "requestId",
            "board", "devices", "charges", "restore", "running", "frozen", "tick", "speed", "lights", "runtime");
    private static final long MAX_INTEGER = 9_007_199_254_740_991L;
    private final Path directory;
    private final int maxParts;
    private final Map<String, Room> active = new HashMap<>();
    private final Map<String, Room> idle = new LinkedHashMap<>();
    private final LongSupplier clock;
    private final Map<Channel, Room> sessions = new HashMap<>();
    private final WorldWorker worker;

    Rooms(Path directory, int maxParts) {
        this(directory, maxParts, System::nanoTime);
    }

    Rooms(Path directory, int maxParts, LongSupplier clock) {
        this(directory, maxParts, clock, new WorldWorker());
    }

    Rooms(Path directory, int maxParts, LongSupplier clock, WorldWorker worker) {
        this.clock = clock;
        this.directory = directory;
        this.maxParts = maxParts;
        this.worker = worker;
    }

    private record Snapshot(boolean shared, long revision, long tick, boolean running,
                            JsonObject board, JsonObject runtime, JsonArray devices, Map<String, Double> charges,
                            Map<String, Reading> readings, double ms) {}

    @Override public void close() {
        worker.close();
    }

    private static final class Room {
        final String id;
        final Set<Channel> peers = new HashSet<>();
        final Map<String, Channel> presses = new HashMap<>();
        final Map<Channel, Integer> ids = new HashMap<>();
        final Map<Channel, String> presence = new HashMap<>();
        int nextId;
        long emptySince;
        double speed = 1;
        double stepsDue;
        boolean settled;
        boolean frozen;
        Map<String, Reading> seed;
        WebCircuit circuit;
        Snapshot snapshot;

        Room(String id, WebCircuit circuit, Snapshot snapshot) {
            this.id = id;
            this.circuit = circuit;
            this.snapshot = snapshot;
        }

        String state() {
            return state(null);
        }

        String state(String requestId) {
            return state(requestId, false);
        }

        String state(String requestId, boolean released) {
            Snapshot s = snapshot;
            JsonObject state = JSON.toJsonTree(Map.of("type", "state", "room", id, "peers", peers.size(),
                    "shared", s.shared, "board", s.board, "revision", s.revision, "running", s.running,
                    "charges", s.charges, "tick", s.tick)).getAsJsonObject();
            state.addProperty("speed", speed);
            if (released) state.addProperty("released", true);
            if (frozen) state.addProperty("frozen", true);
            if (s.runtime != null) state.add("runtime", s.runtime);
            Map<String, Reading> feedback = s.readings != null ? s.readings : seed;
            if (feedback != null) {
                JsonObject lights = new JsonObject();
                feedback.forEach((key, reading) -> {
                    if (reading.light() != null) lights.addProperty(key, reading.light());
                });
                if (!lights.isEmpty()) state.add("lights", lights);
            }
            if (requestId != null) state.addProperty("requestId", requestId);
            return JSON.toJson(state);
        }

        String frame() {
            Snapshot s = snapshot;
            return JSON.toJson(new Frame("frame", s.revision, s.tick, s.readings, s.ms, s.runtime));
        }

        private record Frame(String type, long revision, long tick, Map<String, Reading> readings,
                             double ms, JsonObject runtime) {}

        void broadcast(String message) {
            for (Channel peer : peers) send(peer, message);
        }

        // The server assigns the peer id. Avatars never enter runtime or edit history.
        void updatePresence(Channel client, JsonObject input) {
            require(snapshot.shared && Set.of("type", "x", "y", "selected", "player").containsAll(input.keySet()));
            JsonObject event = new JsonObject();
            event.addProperty("type", "presence");
            event.addProperty("id", ids.get(client));
            if (input.has("x") || input.has("y")) {
                event.addProperty("x", fraction(input, "x"));
                event.addProperty("y", fraction(input, "y"));
            }
            if (input.has("selected")) {
                String selected = string(input, "selected");
                require(selected.matches("[a-zA-Z0-9_-]{1,64}"));
                event.addProperty("selected", selected);
            }
            if (input.has("player")) {
                JsonObject pose = input.getAsJsonObject("player");
                require(pose.size() == 7);
                JsonObject avatar = new JsonObject();
                for (String axis : new String[]{"x", "y", "z"})
                    avatar.addProperty(axis, bounded(pose, axis, -1e8, 1e8));
                avatar.addProperty("yaw", bounded(pose, "yaw", -1e6, 1e6));
                avatar.addProperty("pitch", bounded(pose, "pitch", -Math.PI / 2, Math.PI / 2));
                avatar.addProperty("skin", integer(pose, "skin", 0, 7));
                avatar.addProperty("flying", bool(pose, "flying"));
                event.add("player", avatar);
            }
            String message = JSON.toJson(event);
            if (message.equals(presence.put(client, message))) return;
            for (Channel peer : peers) if (peer != client) send(peer, message);
        }

        Set<String> pressedButtons() {
            Set<String> down = new HashSet<>();
            for (var item : snapshot.board.getAsJsonArray("parts")) {
                JsonObject part = item.getAsJsonObject();
                if (part.has("grab") || part.has("cranking")
                        || Set.of("press", "touch", "vibration", "limit").contains(string(part, "model")) && part.has("control")
                        && part.get("control").getAsDouble() > 0) {
                    down.add(string(part, "id"));
                }
            }
            return down;
        }

        void recordPresses(Channel client) {
            // Edits contain a full board. Only a new press belongs to the sender.
            Set<String> down = pressedButtons();
            presses.keySet().retainAll(down);
            for (String id : down) presses.putIfAbsent(id, client);
        }
    }

    private static double fraction(JsonObject input, String key) {
        return bounded(input, key, 0, 1);
    }

    private static double bounded(JsonObject input, String key, double min, double max) {
        require(input.has(key) && input.getAsJsonPrimitive(key).isNumber());
        double n = input.get(key).getAsDouble();
        require(n >= min && n <= max);
        return n;
    }

    private static double speed(JsonObject input) {
        require(input.has("speed") && input.getAsJsonPrimitive("speed").isNumber());
        double speed = input.get("speed").getAsDouble();
        require(Set.of(.25, .5, 1., 2., 4.).contains(speed));
        return speed;
    }

    private static void send(Channel peer, String message) {
        // A stalled receiver can reconnect to the latest snapshot. Don't queue unbounded frames.
        if (!peer.isWritable()) peer.close();
        else peer.writeAndFlush(new TextWebSocketFrame(message));
    }

    private static String error(String message) {
        return JSON.toJson(Map.of("type", "error", "message", message));
    }

    private static JsonObject parse(String json) throws IOException {
        try (JsonReader reader = new JsonReader(new StringReader(json))) {
            reader.setNestingLimit(12);
            JsonObject obj = JSON.fromJson(reader, JsonObject.class);
            require(obj != null && reader.peek() == com.google.gson.stream.JsonToken.END_DOCUMENT);
            return obj;
        }
    }

    void receive(Channel client, String text) {
        if (!client.isActive()) return;
        Room room = sessions.get(client);
        try {
            JsonObject input = parse(text);
            String type = string(input, "type");
            if (room != null && "presence".equals(type)) {
                room.updatePresence(client, input);
                return;
            }
            require(MESSAGE_KEYS.containsAll(input.keySet()));
            require(!input.has("runtime") || type.equals("open") && !input.has("room")
                    || type.equals("edit") && input.has("charges"));
            require(!input.has("lights") || type.equals("open"));
            require(!input.has("speed") || type.equals("open") || type.equals("speed"));
            require(!input.has("restore") || ("edit".equals(type) && !input.has("charges")));
            if (room == null) {
                require("open".equals(type));
                open(client, input);
                return;
            }
            String requestId = input.has("requestId") ? string(input, "requestId") : null;
            require(requestId == null || requestId.matches("[a-zA-Z0-9_-]{1,64}"));
            if (integer(input, "revision", 0, MAX_INTEGER) != room.snapshot.revision) {
                // A competing broadcast may already have allowed a newer edit on this socket.
                var rejection = new JsonObject();
                rejection.addProperty("type", "error");
                rejection.addProperty("message", "Another edit arrived first. Restored the latest board.");
                if (requestId != null) rejection.addProperty("requestId", requestId);
                send(client, JSON.toJson(rejection));
            } else if ("step".equals(type) && room.snapshot.running) {
                send(client, error("Pause before stepping."));
            } else {
                change(room, type, input);
                if ("edit".equals(type)) room.recordPresses(client);
                room.broadcast(room.state(requestId));
                if (room.snapshot.readings != null) room.broadcast(room.frame());
                return;
            }
        } catch (SolveFailed failure) {
            send(client, error(SOLVE_ERROR));
        } catch (WorldWorker.Failed failure) {
            send(client, error(WORLD_ERROR));
        } catch (IOException failure) {
            send(client, error("Could not read this room."));
        } catch (RuntimeException failure) {
            send(client, error("Invalid message, board or device parameters."));
        }
        if (room != null) send(client, room.state());
    }

    private void open(Channel client, JsonObject input) throws IOException {
        boolean shared = bool(input, "shared");
        Room room;
        if (!input.has("room")) {
            byte[] token = new byte[16];
            RANDOM.nextBytes(token);
            String id = HexFormat.of().formatHex(token);
            require(!active.containsKey(id) && !idle.containsKey(id) && !Files.exists(file(id)));
            room = create(id, input, shared, 0, null, 0);
            room.recordPresses(client);
        } else {
            String id = string(input, "room").toLowerCase(Locale.ROOT);
            require(id.matches("[a-f0-9]{32}"));
            room = active.get(id);
            expireIdle();
            if (room == null) room = idle.get(id);
            if (room == null && Files.isRegularFile(file(id))) {
                JsonObject saved = parse(Files.readString(file(id)));
                Snapshot snapshot = JSON.fromJson(saved, Snapshot.class);
                if (snapshot.shared == shared) {
                    room = create(id, saved, shared, snapshot.revision, snapshot.readings, snapshot.ms);
                }
            }
            if (room == null || room.snapshot.shared != shared) {
                send(client, JSON.toJson(Map.of("type", "error", "code", "expired",
                        "message", "Room expired or unavailable. Check the invite or ask for a new link.")));
                return;
            }
            if (!shared && !room.peers.isEmpty()) {
                send(client, JSON.toJson(Map.of("type", "error", "code", "busy",
                        "message", "Private session is still connected. Retrying…")));
                return;
            }
            // No physical hold survives a process restart.
            if (room.peers.isEmpty()) releaseButtons(room, room.pressedButtons());
            idle.remove(id);
        }
        active.put(room.id, room);
        sessions.put(client, room);
        room.peers.add(client);
        room.ids.put(client, ++room.nextId);
        room.broadcast(room.state());
        if (room.snapshot.readings != null) send(client, room.frame());
        for (String presence : room.presence.values()) send(client, presence);
    }

    private Room create(String id, JsonObject input, boolean shared, long revision,
                        Map<String, Reading> readings, double ms) {
        boolean running = bool(input, "running");
        long tick = initialTick(input);
        double rate = input.has("speed") ? speed(input) : 1;
        try {
            Setup setup = configure(id, input, parseCharges(input, "charges", maxParts), null);
            WebCircuit circuit = setup.circuit;
            Snapshot initial = new Snapshot(shared, revision, tick, running, circuit.board, setup.runtime,
                    circuit.devices, circuit.charges(), readings, ms);
            Room room = new Room(id, circuit, initial);
            room.speed = rate;
            room.frozen = !running && input.has("frozen") && bool(input, "frozen");
            if (input.has("lights")) {
                // Retain the accepted local optical feedback for the next native tick.
                var lights = input.getAsJsonObject("lights");
                room.seed = new HashMap<>();
                // A moving blocker can remove a sensor's last path after its last reading.
                require(lights.isEmpty() || setup.runtime != null);
                for (var item : circuit.board.getAsJsonArray("parts")) {
                    JsonObject part = item.getAsJsonObject();
                    String key = string(part, "id");
                    if (lights.has(key) && Set.of("photo", "photodiode", "solar_panel").contains(string(part, "model"))) {
                        room.seed.put(key, new Reading(0, 0, null, fraction(lights, key)));
                    }
                }
                require(room.seed.size() == lights.size());
            }
            return room;
        } catch (RuntimeException failure) {
            worker.dispose(id);
            throw failure;
        }
    }

    private record Setup(WebCircuit circuit, JsonObject runtime) {}

    private Setup configure(String id, JsonObject input, Map<String, Double> charges, Snapshot previous) {
        // Validate the submitted design and terminal list before passing anything to Node.
        WebCircuit design = new WebCircuit(input, charges, maxParts);
        if ("2d".equals(string(design.board, "mode"))) {
            require(!input.has("runtime"));
            return new Setup(design, null);
        }
        JsonObject runtime = previous == null ? input.getAsJsonObject("runtime") : previous.runtime;
        if (input.has("runtime")) validateRuntime(runtime, design.board, maxParts);
        var plan = worker.compute(id, design.board, runtime, previous == null ? null : previous.board, null, false);
        WebCircuit circuit = plan.devices().equals(design.devices) ? design
                : WebCircuit.computed(design.board, plan.devices(), charges, maxParts);
        return new Setup(circuit, plan.runtime());
    }

    private static boolean onlyHandChanged(JsonObject oldBoard, JsonObject nextBoard) {
        if (!hasGrab(oldBoard) && !hasGrab(nextBoard)) return false;
        return withoutGrab(oldBoard).equals(withoutGrab(nextBoard));
    }

    private static boolean hasGrab(JsonObject board) {
        for (var item : board.getAsJsonArray("parts"))
            if (item.getAsJsonObject().has("grab")) return true;
        return false;
    }

    private static JsonObject withoutGrab(JsonObject board) {
        var out = board.deepCopy();
        for (var item : out.getAsJsonArray("parts")) item.getAsJsonObject().remove("grab");
        return out;
    }

    private void change(Room room, String type, JsonObject input) {
        if ("step".equals(type)) {
            advance(room, true);
            return;
        }
        Snapshot s = room.snapshot;
        boolean rate = "speed".equals(type);
        boolean running = rate ? s.running : bool(input, "running");
        boolean edit = "edit".equals(type);
        require(edit || rate || "run".equals(type));
        boolean reset = edit && input.has("charges");
        Map<String, Double> charges = reset ? parseCharges(input, "charges", maxParts) : s.charges;
        if (input.has("restore")) {
            // Undo can bring a deleted capacitor back. A history entry must never rewind a
            // capacitor that is still on the board, even if its terminals are currently shorted.
            charges = parseCharges(input, "restore", maxParts);
            for (var item : s.devices) {
                JsonObject device = item.getAsJsonObject();
                if ("CAPACITOR".equals(string(device, "kind"))) charges.remove(string(device, "id"));
            }
            charges.putAll(s.charges);
        }
        long tick = reset ? initialTick(input) : s.tick;
        Setup setup = edit ? configure(room.id, input, charges, reset ? null : s) : new Setup(room.circuit, s.runtime);
        WebCircuit next = setup.circuit;
        Snapshot updated = new Snapshot(s.shared, s.revision + 1, tick, running, next.board, setup.runtime,
                next.devices, next.charges(), edit ? null : s.readings, edit ? 0 : s.ms);
        if (rate) room.speed = speed(input);
        if (edit) {
            if (s.runtime != null && setup.runtime == null) worker.dispose(room.id);
            if (!reset && onlyHandChanged(s.board, next.board)) {
                if (s.readings != null) room.seed = s.readings;
            } else room.seed = null;
            room.settled = false;
        }
        if (rate || reset || running != s.running) room.stepsDue = 0;
        if ("run".equals(type) || running != s.running) room.frozen = !running;
        room.circuit = next;
        room.snapshot = updated;
    }

    private static long initialTick(JsonObject input) {
        return input.has("tick") ? integer(input, "tick", 0, MAX_INTEGER) : 0;
    }

    private void advance(Room room, boolean single) {
        Snapshot s = room.snapshot;
        try {
            long started = System.nanoTime();
            Map<String, Reading> previous = s.readings != null ? s.readings : room.seed;
            Map<String, Reading> readings = room.circuit.step(s.charges, previous);
            Setup next = motion(room, readings, false);
            // Correct at the final pose from the same starting charge. Only the
            // corrected solve is committed, and the physical world advances once.
            boolean corrected = next.circuit != room.circuit;
            if (corrected) readings = next.circuit.step(s.charges, previous);
            JsonObject layout = next.circuit.board;
            if (needsSample(layout, next.runtime, corrected)) {
                var sample = worker.compute(room.id, layout, next.runtime, null, readings, false, true);
                WebCircuit plan = sample.devices().equals(next.circuit.devices) ? next.circuit
                        : WebCircuit.computed(layout, sample.devices(), next.circuit.charges(), maxParts);
                next = new Setup(plan, sample.runtime());
            }
            double ms = (System.nanoTime() - started) / 1e6;
            Snapshot updated = new Snapshot(s.shared, s.revision + (single || layout != s.board ? 1 : 0), s.tick + 1, s.running,
                    layout, next.runtime, next.circuit.devices, next.circuit.charges(), readings, ms);
            room.seed = null;
            room.settled = false;
            room.circuit = next.circuit;
            room.snapshot = updated;
        } catch (RuntimeException failure) {
            // A failed correction can leave both the native capacitors and the
            // cached collision world ahead of the last committed checkpoint.
            if (s.runtime != null) worker.dispose(room.id);
            room.circuit = WebCircuit.computed(s.board, s.devices, s.charges, maxParts);
            throw failure;
        }
    }

    // Keep the companion model at its starting current until the corrected
    // voltage is known. Re-sample displays without advancing the clock.
    private static boolean needsSample(JsonObject board, JsonObject runtime, boolean corrected) {
        if (runtime == null || !runtime.has("instruments")) return false;
        for (var entry : board.getAsJsonArray("parts")) {
            String model = entry.getAsJsonObject().get("model").getAsString();
            if (model.equals("inductor") || corrected && (model.equals("scope") || model.equals("signal")))
                return true;
        }
        return false;
    }

    // Reuse the native circuit when its netlist and sensor links remain unchanged.
    private Setup motion(Room room, Map<String, Reading> readings, boolean paused) {
        Snapshot s = room.snapshot;
        if (s.runtime == null) return new Setup(room.circuit, null);
        var plan = worker.compute(room.id, s.board, s.runtime, null, readings, paused);
        JsonObject layout = plan.released() == null ? s.board : plan.released();
        WebCircuit next = layout == s.board && plan.devices().equals(s.devices) ? room.circuit
                : WebCircuit.computed(layout, plan.devices(), s.charges, maxParts);
        return new Setup(next, plan.runtime());
    }

    private void settle(Room room) {
        Snapshot s = room.snapshot;
        if (room.settled || s.runtime == null || (s.runtime.getAsJsonObject("bodies").isEmpty() && !s.runtime.has("cords") && !hasGrab(s.board))) return;
        if (room.frozen) return;
        Setup next = motion(room, s.readings, true);
        room.settled = next.runtime.get("bodies").equals(s.runtime.get("bodies"))
                && java.util.Objects.equals(next.runtime.get("cords"), s.runtime.get("cords"));
        if (next.circuit.board != s.board) {
            room.circuit = next.circuit;
            room.snapshot = new Snapshot(s.shared, s.revision + 1, s.tick, false, next.circuit.board, next.runtime,
                    next.circuit.devices, s.charges, null, 0);
            room.settled = false;
            room.broadcast(room.state(null, true));
            return;
        }
        if (next.runtime.equals(s.runtime)) return;
        room.circuit = next.circuit;
        room.snapshot = new Snapshot(s.shared, s.revision, s.tick, false, s.board, next.runtime,
                next.circuit.devices, s.charges, s.readings, s.ms);
        room.broadcast(JSON.toJson(Map.of("type", "physics", "revision", s.revision,
                "tick", s.tick, "runtime", next.runtime)));
    }

    void tick() {
        expireIdle();
        for (Room room : active.values()) {
            try {
                if (!room.snapshot.running) {
                    settle(room);
                    continue;
                }
                // Preserve 50 ms electrical integration even when playback is faster or slower.
                room.stepsDue += room.speed;
                while (room.stepsDue >= 1) {
                    room.stepsDue--;
                    long revision = room.snapshot.revision;
                    advance(room, false);
                    if (revision != room.snapshot.revision) room.broadcast(room.state(null, true));
                    room.broadcast(room.frame());
                }
            } catch (RuntimeException failure) {
                Snapshot s = room.snapshot;
                room.settled = true;
                room.snapshot = new Snapshot(s.shared, s.revision + 1, s.tick, false,
                        s.board, s.runtime, s.devices, s.charges, s.readings, s.ms);
                String reason = failure instanceof SolveFailed ? SOLVE_ERROR
                        : failure instanceof WorldWorker.Failed ? WORLD_ERROR : "Simulation failed.";
                room.broadcast(error(reason + " Paused at the last complete tick."));
                room.broadcast(room.state());
            }
        }
    }

    private void releaseButtons(Room room, Set<String> released) {
        if (released.isEmpty()) return;
        Snapshot s = room.snapshot;
        JsonObject board = s.board.deepCopy();
        Set<String> buttons = new HashSet<>();
        for (var item : board.getAsJsonArray("parts")) {
            JsonObject part = item.getAsJsonObject();
            String id = string(part, "id");
            if (!released.contains(id)) continue;
            part.remove("grab");
            if (part.remove("cranking") != null || Set.of("press", "touch", "vibration", "limit").contains(string(part, "model"))) {
                part.addProperty("control", 0);
                buttons.add(id);
            }
        }
        Setup next = buttons.isEmpty() ? new Setup(WebCircuit.computed(board, s.devices, s.charges, maxParts), s.runtime)
                : releasePlan(room.id, s, board, buttons);
        room.circuit = next.circuit;
        room.snapshot = new Snapshot(s.shared, s.revision + 1, s.tick, s.running,
                board, next.runtime, next.circuit.devices, next.circuit.charges(), null, 0);
        room.presses.keySet().removeAll(released);
        room.seed = null;
        room.settled = false;
    }

    private Setup releasePlan(String id, Snapshot s, JsonObject board, Set<String> released) {
        if (s.runtime != null) {
            try {
                // A moving button can cast a different shadow after its owner leaves.
                var plan = worker.compute(id, board, s.runtime, s.board, null, false);
                return new Setup(WebCircuit.computed(board, plan.devices(), s.charges, maxParts), plan.runtime());
            } catch (RuntimeException failure) {
                // Still open the contacts if the worker fails during channel teardown.
                // The next successful motion pass will refresh visibility.
                worker.dispose(id);
            }
        }
        JsonArray devices = s.devices.deepCopy();
        for (var item : devices) {
            JsonObject device = item.getAsJsonObject();
            if (!released.contains(string(device, "id"))) continue;
            // A released hand crank remains a generator with zero applied EMF.
            if (string(device, "kind").equals("BATTERY")) {
                device.getAsJsonArray("params").set(0, new JsonPrimitive(0));
            } else device.addProperty("kind", "NONE");
        }
        return new Setup(WebCircuit.computed(board, devices, s.charges, maxParts), s.runtime);
    }

    void leave(Channel client) {
        Room room = sessions.remove(client);
        if (room == null) return;
        room.peers.remove(client);
        Set<String> released = new HashSet<>();
        room.presses.forEach((id, owner) -> {
            if (owner == client) released.add(id);
        });
        releaseButtons(room, released);
        int id = room.ids.remove(client);
        if (room.presence.remove(client) != null) {
            room.broadcast(JSON.toJson(Map.of("type", "departure", "id", id)));
        }
        if (!room.peers.isEmpty()) {
            room.broadcast(room.state());
        } else {
            active.remove(room.id);
            if (room.snapshot.runtime != null) worker.dispose(room.id);
            room.emptySince = clock.getAsLong();
            idle.put(room.id, room);
            expireIdle();
        }
    }

    private void expireIdle() {
        long now = clock.getAsLong();
        var rooms = idle.values().iterator();
        while (rooms.hasNext()) {
            Room oldest = rooms.next();
            if (idle.size() <= MAX_IDLE_ROOMS && now - oldest.emptySince < RECONNECT_GRACE) break;
            rooms.remove();
        }
    }

    private Path file(String id) {
        return directory.resolve(id + ".json");
    }
}
