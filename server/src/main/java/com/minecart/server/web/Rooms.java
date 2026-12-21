package com.minecart.server.web;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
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
final class Rooms {
    private static final long RECONNECT_GRACE = TimeUnit.MINUTES.toNanos(5);
    private static final int MAX_IDLE_ROOMS = 64;
    private static final Gson JSON = new GsonBuilder().setStrictness(Strictness.STRICT).create();
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final String SOLVE_ERROR = "ngspice could not solve this circuit. Check the wiring and source values.";
    private static final Set<String> MESSAGE_KEYS = Set.of("type", "room", "shared", "revision", "requestId",
            "board", "devices", "charges", "restore", "running", "tick", "speed", "lights");
    private static final long MAX_INTEGER = 9_007_199_254_740_991L;
    private final Path directory;
    private final int maxParts;
    private final Map<String, Room> active = new HashMap<>();
    private final Map<String, Room> idle = new LinkedHashMap<>();
    private final LongSupplier clock;
    private final Map<Channel, Room> sessions = new HashMap<>();

    Rooms(Path directory, int maxParts) {
        this(directory, maxParts, System::nanoTime);
    }

    Rooms(Path directory, int maxParts, LongSupplier clock) {
        this.clock = clock;
        this.directory = directory;
        this.maxParts = maxParts;
    }

    private record Snapshot(boolean shared, long revision, long tick, boolean running,
                            JsonObject board, JsonArray devices, Map<String, Double> charges,
                            Map<String, Reading> readings, double ms) {}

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
            Snapshot s = snapshot;
            JsonObject state = JSON.toJsonTree(Map.of("type", "state", "room", id, "peers", peers.size(),
                    "shared", s.shared, "board", s.board, "revision", s.revision, "running", s.running,
                    "charges", s.charges, "tick", s.tick)).getAsJsonObject();
            state.addProperty("speed", speed);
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
            return JSON.toJson(Map.of("type", "frame", "revision", s.revision, "tick", s.tick,
                    "readings", s.readings, "ms", s.ms));
        }

        void broadcast(String message) {
            for (Channel peer : peers) send(peer, message);
        }

        // Client-supplied metadata is confined to the cursor and selected part. The
        // server assigns the peer id, and presence never competes for an edit revision.
        void updatePresence(Channel client, JsonObject input) {
            require(snapshot.shared && Set.of("type", "x", "y", "selected").containsAll(input.keySet()));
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
            String message = JSON.toJson(event);
            if (message.equals(presence.put(client, message))) return;
            for (Channel peer : peers) if (peer != client) send(peer, message);
        }

        Set<String> pressedButtons() {
            Set<String> down = new HashSet<>();
            for (var item : snapshot.board.getAsJsonArray("parts")) {
                JsonObject part = item.getAsJsonObject();
                if (Set.of("press", "touch", "vibration").contains(string(part, "model")) && part.has("control")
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
        require(input.has(key) && input.getAsJsonPrimitive(key).isNumber());
        double n = input.get(key).getAsDouble();
        require(n >= 0 && n <= 1);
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
            WebCircuit circuit = new WebCircuit(input, parseCharges(input, "charges", maxParts), maxParts);
            Snapshot initial = new Snapshot(shared, 0, initialTick(input), bool(input, "running"),
                    circuit.board, circuit.devices, circuit.charges(), null, 0);
            require(!active.containsKey(id) && !idle.containsKey(id) && !Files.exists(file(id)));
            room = new Room(id, circuit, initial);
            if (input.has("speed")) room.speed = speed(input);
            if (input.has("lights")) {
                // Retain the accepted local optical feedback for the next native tick.
                var lights = input.getAsJsonObject("lights");
                room.seed = new HashMap<>();
                for (var item : circuit.devices) {
                    JsonObject device = item.getAsJsonObject();
                    String key = string(device, "id");
                    if (device.has("optical") && lights.has(key)) {
                        room.seed.put(key, new Reading(0, 0, null, fraction(lights, key)));
                    }
                }
                require(room.seed.size() == lights.size());
            }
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
                WebCircuit circuit = new WebCircuit(saved, parseCharges(saved, "charges", maxParts), maxParts);
                room = new Room(id, circuit, snapshot);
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
        WebCircuit next = edit ? new WebCircuit(input, charges, maxParts) : room.circuit;
        Snapshot updated = new Snapshot(s.shared, s.revision + 1, reset ? initialTick(input) : s.tick, running,
                next.board, next.devices, next.charges(), edit ? null : s.readings, edit ? 0 : s.ms);
        if (rate) room.speed = speed(input);
        if (edit) room.seed = null;
        if (rate || reset || running != s.running) room.stepsDue = 0;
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
            Map<String, Reading> readings = room.circuit.step(s.charges, s.readings != null ? s.readings : room.seed);
            double ms = (System.nanoTime() - started) / 1e6;
            Snapshot updated = new Snapshot(s.shared, s.revision + (single ? 1 : 0), s.tick + 1, s.running,
                    s.board, s.devices, room.circuit.charges(), readings, ms);
            room.seed = null;
            room.snapshot = updated;
        } catch (RuntimeException failure) {
            // A native tick already mutated the live capacitor objects. Roll them back too.
            JsonObject input = new JsonObject();
            input.add("board", s.board);
            input.add("devices", s.devices);
            room.circuit = new WebCircuit(input, s.charges, maxParts);
            throw failure;
        }
    }

    void tick() {
        expireIdle();
        for (Room room : active.values()) {
            if (!room.snapshot.running) continue;
            try {
                // Preserve 50 ms electrical integration even when playback is faster or slower.
                room.stepsDue += room.speed;
                while (room.stepsDue >= 1) {
                    room.stepsDue--;
                    advance(room, false);
                    room.broadcast(room.frame());
                }
            } catch (RuntimeException failure) {
                Snapshot s = room.snapshot;
                room.snapshot = new Snapshot(s.shared, s.revision + 1, s.tick, false,
                        s.board, s.devices, s.charges, s.readings, s.ms);
                String reason = failure instanceof SolveFailed ? SOLVE_ERROR : "Simulation failed.";
                room.broadcast(error(reason + " Paused at the last complete tick."));
                room.broadcast(room.state());
            }
        }
    }

    private void releaseButtons(Room room, Set<String> released) {
        if (released.isEmpty()) return;
        Snapshot s = room.snapshot;
        JsonObject input = new JsonObject();
        JsonObject board = s.board.deepCopy();
        JsonArray devices = s.devices.deepCopy();
        for (var item : board.getAsJsonArray("parts")) {
            JsonObject part = item.getAsJsonObject();
            if (released.contains(string(part, "id"))) part.addProperty("control", 0);
        }
        for (var item : devices) {
            JsonObject device = item.getAsJsonObject();
            if (released.contains(string(device, "id"))) device.addProperty("kind", "NONE");
        }
        input.add("board", board);
        input.add("devices", devices);
        room.circuit = new WebCircuit(input, s.charges, maxParts);
        room.snapshot = new Snapshot(s.shared, s.revision + 1, s.tick, s.running,
                board, devices, room.circuit.charges(), null, 0);
        room.presses.keySet().removeAll(released);
        room.seed = null;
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
