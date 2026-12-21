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
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.IOException;
import java.io.StringReader;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.SecureRandom;
import java.util.HashMap;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import static com.minecart.server.web.WebCircuit.*;
import static java.nio.file.StandardCopyOption.ATOMIC_MOVE;
import static java.nio.file.StandardCopyOption.REPLACE_EXISTING;

/** Owned by one simulation executor. Message order, native solves and checkpoint order agree. */
final class Rooms {
    private static final Logger LOG = LoggerFactory.getLogger(Rooms.class);
    private static final Gson JSON = new GsonBuilder().setStrictness(Strictness.STRICT).create();
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final String SOLVE_ERROR = "ngspice could not solve this circuit. Check the wiring and source values.";
    private static final Set<String> MESSAGE_KEYS = Set.of("type", "room", "shared", "revision", "requestId",
            "board", "devices", "charges", "restore", "running", "tick");
    private static final long MAX_INTEGER = 9_007_199_254_740_991L;
    private final Path directory;
    private final int maxParts;
    private final Map<String, Room> active = new HashMap<>();
    private final Map<Channel, Room> sessions = new HashMap<>();

    Rooms(Path directory, int maxParts) throws IOException {
        this.directory = Files.createDirectories(directory);
        this.maxParts = maxParts;
    }

    private record Snapshot(boolean shared, long revision, long tick, boolean running,
                            JsonObject board, JsonArray devices, Map<String, Double> charges,
                            Map<String, Reading> readings, double ms) {}

    private static final class Room {
        final String id;
        final Set<Channel> peers = new HashSet<>();
        final Map<String, Channel> presses = new HashMap<>();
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
            require(MESSAGE_KEYS.containsAll(input.keySet()));
            String type = string(input, "type");
            require(!input.has("restore") || ("edit".equals(type) && !input.has("charges")));
            if (room == null) {
                require("open".equals(type));
                open(client, input);
                return;
            }
            if (integer(input, "revision", 0, MAX_INTEGER) != room.snapshot.revision) {
                send(client, error("Another edit arrived first. Restored the latest board."));
            } else if ("step".equals(type) && room.snapshot.running) {
                send(client, error("Pause before stepping."));
            } else {
                String requestId = input.has("requestId") ? string(input, "requestId") : null;
                require(requestId == null || requestId.matches("[a-zA-Z0-9_-]{1,64}"));
                change(room, type, input);
                if ("edit".equals(type)) room.recordPresses(client);
                room.broadcast(room.state(requestId));
                if (room.snapshot.readings != null) room.broadcast(room.frame());
                return;
            }
        } catch (SolveFailed failure) {
            send(client, error(SOLVE_ERROR));
        } catch (IOException failure) {
            send(client, error("Could not read or save this room."));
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
            require(!Files.exists(file(id)));
            save(id, initial);
            room = new Room(id, circuit, initial);
            room.recordPresses(client);
        } else {
            String id = string(input, "room").toLowerCase(Locale.ROOT);
            require(id.matches("[a-f0-9]{32}"));
            room = active.get(id);
            if (room == null && Files.isRegularFile(file(id))) {
                JsonObject saved = parse(Files.readString(file(id)));
                Snapshot snapshot = JSON.fromJson(saved, Snapshot.class);
                WebCircuit circuit = new WebCircuit(saved, parseCharges(saved, "charges", maxParts), maxParts);
                room = new Room(id, circuit, snapshot);
            }
            if (room == null || room.snapshot.shared != shared) {
                send(client, error("Room not found. Check the invite code and session type."));
                return;
            }
            if (!shared && !room.peers.isEmpty()) {
                send(client, error("Private session already connected. Close its other tab first."));
                return;
            }
            // No physical hold survives a process restart.
            if (room.peers.isEmpty() && releaseButtons(room, room.pressedButtons())) save(room.id, room.snapshot);
        }
        active.put(room.id, room);
        sessions.put(client, room);
        room.peers.add(client);
        room.broadcast(room.state());
        if (room.snapshot.readings != null) send(client, room.frame());
    }

    private void change(Room room, String type, JsonObject input) throws IOException {
        if ("step".equals(type)) {
            advance(room, true);
            return;
        }
        Snapshot s = room.snapshot;
        boolean running = bool(input, "running");
        boolean edit = "edit".equals(type);
        require(edit || "run".equals(type));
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
        save(room.id, updated);
        room.circuit = next;
        room.snapshot = updated;
    }

    private static long initialTick(JsonObject input) {
        return input.has("tick") ? integer(input, "tick", 0, MAX_INTEGER) : 0;
    }

    private void advance(Room room, boolean single) throws IOException {
        Snapshot s = room.snapshot;
        try {
            long started = System.nanoTime();
            Map<String, Reading> readings = room.circuit.step(s.charges, s.readings);
            double ms = (System.nanoTime() - started) / 1e6;
            Snapshot updated = new Snapshot(s.shared, s.revision + (single ? 1 : 0), s.tick + 1, s.running,
                    s.board, s.devices, room.circuit.charges(), readings, ms);
            if (single || updated.tick % 100 == 0) save(room.id, updated);
            room.snapshot = updated;
        } catch (IOException | RuntimeException failure) {
            // A native tick already mutated the live capacitor objects. Roll them back too.
            JsonObject input = new JsonObject();
            input.add("board", s.board);
            input.add("devices", s.devices);
            room.circuit = new WebCircuit(input, s.charges, maxParts);
            throw failure;
        }
    }

    void tick() {
        for (Room room : active.values()) {
            if (!room.snapshot.running) continue;
            try {
                advance(room, false);
                room.broadcast(room.frame());
            } catch (RuntimeException | IOException failure) {
                Snapshot s = room.snapshot;
                room.snapshot = new Snapshot(s.shared, s.revision + 1, s.tick, false,
                        s.board, s.devices, s.charges, s.readings, s.ms);
                String reason = failure instanceof SolveFailed ? SOLVE_ERROR : "Simulation or checkpoint failed.";
                room.broadcast(error(reason + " Paused at the last complete tick."));
                room.broadcast(room.state());
            }
        }
    }

    private boolean releaseButtons(Room room, Set<String> released) {
        if (released.isEmpty()) return false;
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
        return true;
    }

    void leave(Channel client) {
        Room room = sessions.remove(client);
        if (room == null) return;
        room.peers.remove(client);
        Set<String> released = new HashSet<>();
        room.presses.forEach((id, owner) -> {
            if (owner == client) released.add(id);
        });
        boolean changed = releaseButtons(room, released);
        if (!room.peers.isEmpty()) {
            room.broadcast(room.state());
            if (!changed) return;
        } else {
            active.remove(room.id);
        }
        try {
            save(room.id, room.snapshot);
        } catch (IOException failure) {
            LOG.error("Could not save disconnected room. Previous checkpoint retained.");
        }
    }

    private Path file(String id) {
        return directory.resolve(id + ".json");
    }

    private void save(String id, Snapshot snapshot) throws IOException {
        Path tmp = Files.createTempFile(directory, "room-", ".tmp");
        try {
            Files.writeString(tmp, JSON.toJson(snapshot));
            Files.move(tmp, file(id), ATOMIC_MOVE, REPLACE_EXISTING);
        } finally {
            Files.deleteIfExists(tmp);
        }
    }
}
