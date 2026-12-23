package com.minecart.server.web;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import io.netty.channel.embedded.EmbeddedChannel;
import io.netty.handler.codec.http.websocketx.TextWebSocketFrame;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.WebSocket;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.concurrent.CompletionStage;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.*;

class WebServerTest {
    @TempDir Path temp;
    private WebServer server;
    private final HttpClient http = HttpClient.newHttpClient();

    // 5 V driving 100 ohm + 1 mF (and 1 ohm internal) in series.
    private static final String CREATE = """
            {"type":"open","shared":true,"running":false,"charges":{},
             "board":{"title":"RC","cols":24,"rows":20,"mode":"2d","parts":[
              {"id":"b","model":"battery","x":12,"y":0,"z":0,"turn":0,"pins":[0,0,24,0],"params":[5,0]},
              {"id":"r","model":"resistor","x":6,"y":0,"z":0,"turn":0,"pins":[0,0,12,0]},
              {"id":"c","model":"capacitor_small","x":18,"y":0,"z":0,"turn":0,"pins":[12,0,24,0]}]},
             "devices":[{"id":"b","kind":"BATTERY","xz":[0,0,24,0],"params":[5,0]},
                        {"id":"r","kind":"RESISTOR","xz":[0,0,12,0],"params":[100]},
                        {"id":"c","kind":"CAPACITOR","xz":[12,0,24,0],"params":[0.001,1]}]}
            """;

    @BeforeEach void start() throws Exception {
        server = new WebServer(new InetSocketAddress("127.0.0.1", 0), temp.resolve("rooms"),
                temp.resolve("dist"), 16, 4096);
    }

    @AfterEach void stop() {
        server.close();
        http.close();
    }

    private class Peer implements WebSocket.Listener, AutoCloseable {
        private final LinkedBlockingQueue<JsonObject> inbox = new LinkedBlockingQueue<>();
        private final StringBuilder fragments = new StringBuilder();
        private final WebSocket socket = http.newWebSocketBuilder()
                .header("Origin", "http://127.0.0.1:" + server.port())
                .buildAsync(URI.create("ws://127.0.0.1:" + server.port() + "/ws"), this).join();

        @Override public CompletionStage<?> onText(WebSocket ws, CharSequence data, boolean last) {
            fragments.append(data);
            if (last) {
                inbox.add(JsonParser.parseString(fragments.toString()).getAsJsonObject());
                fragments.setLength(0);
            }
            ws.request(1);
            return null;
        }

        void send(String text) {
            socket.sendText(text, true).join();
        }

        JsonObject expect(String type) throws InterruptedException {
            long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(5);
            JsonObject msg;
            // Loose objects may continue moving between paused electrical commands.
            do {
                msg = inbox.poll(deadline - System.nanoTime(), TimeUnit.NANOSECONDS);
                assertNotNull(msg, "Missing " + type);
            } while (msg.get("type").getAsString().equals("physics") && !type.equals("physics"));
            assertEquals(type, msg.get("type").getAsString(), msg.toString());
            return msg;
        }

        @Override public void close() {
            socket.sendClose(WebSocket.NORMAL_CLOSURE, "").join();
        }
    }

    private static String join(String id, boolean shared) {
        return """
                {"type":"open","room":"%s","shared":%b,"board":{},"running":true}
                """.formatted(id, shared);
    }

    private static final String OPTICAL = """
            {"type":"open","shared":true,"running":false,"charges":{},
             "board":{"title":"Light","cols":24,"rows":20,"mode":"3d","parts":[
              {"id":"b","model":"battery","x":12,"y":0,"z":6,"turn":0,"params":[5,0]},
              {"id":"c","model":"capacitor_small","x":12,"y":5,"z":0,"turn":0,"params":[1,1]},
              {"id":"p","model":"photo","x":12,"y":10,"z":0,"turn":0,"control":0},
              {"id":"d","model":"photodiode","x":12,"y":0,"z":24,"turn":0,"control":0},
              {"id":"r","model":"resistor","x":12,"y":5,"z":24,"turn":0,"params":[10]},
              {"id":"s","model":"solar_panel","x":12,"y":0,"z":30,"turn":0},
              {"id":"load","model":"resistor","x":12,"y":5,"z":48,"turn":0,"params":[10]},
              {"id":"lamp","model":"lamp","x":12,"y":15,"z":0,"turn":2},
              {"id":"led","model":"led","x":12,"y":20,"z":0,"turn":0}]},
             "devices":[{"id":"b","kind":"BATTERY","xz":[0,0,24,0],"params":[5,0]},
              {"id":"c","kind":"CAPACITOR","xz":[0,0,24,0],"params":[1,1]},
              {"id":"p","kind":"RESISTOR","xz":[0,0,24,0],"params":[100000],
               "optical":{"kind":"photo","base":0,"links":[{"id":"lamp","weight":0.7},{"id":"led","weight":0.4}]}},
              {"id":"d","kind":"SOLAR","xz":[0,24,24,24],"params":[0],
               "optical":{"kind":"photodiode","base":0,"links":[{"id":"lamp","weight":0.5}]}},
              {"id":"r","kind":"RESISTOR","xz":[0,24,24,24],"params":[10]},
              {"id":"s","kind":"SOLAR","xz":[0,48,24,48],"params":[0.25],
               "optical":{"kind":"solar_panel","base":0.25,"links":[{"id":"lamp","weight":0.5}]}},
              {"id":"load","kind":"RESISTOR","xz":[0,48,24,48],"params":[10]},
              {"id":"lamp","kind":"RESISTOR","xz":[24,0,0,0],"params":[50]},
              {"id":"led","kind":"DIODE","xz":[0,0,24,0],"params":[220,1000000]}]}
            """;

    @Test void serverGeometryOverridesClientLightLinksAndSurvivesReconnectAndReset() throws Exception {
        String id;
        JsonObject first;
        try (Peer peer = new Peer()) {
            peer.send(OPTICAL);
            id = peer.expect("state").get("room").getAsString();
            peer.send("{\"type\":\"step\",\"revision\":0}");
            assertEquals(1, peer.expect("state").get("tick").getAsInt());
            first = peer.expect("frame").getAsJsonObject("readings");
            assertEquals(-.1, first.getAsJsonObject("lamp").get("current").getAsDouble(), 1e-6);
            assertFalse(first.getAsJsonObject("lamp").has("light"));
            // The submitted weights claim full illumination at p and a quarter-lit panel.
            // The board actually blocks the photoresistor and exposes six of nine samples.
            assertEquals(.00005, first.getAsJsonObject("p").get("current").getAsDouble(), 1e-6);
            double light = first.getAsJsonObject("d").get("light").getAsDouble();
            assertTrue(light > 0 && light <= 1);
            assertEquals(.001 * light / 1.011, first.getAsJsonObject("r").get("current").getAsDouble(), 1e-6);
            // The panel also receives light from the powered lamp.
            double panel = first.getAsJsonObject("s").get("light").getAsDouble();
            assertTrue(panel > 6. / 9 && panel < .7);
            assertEquals(.1 * panel / 1.011, first.getAsJsonObject("load").get("current").getAsDouble(), 1e-6);
            assertEquals(5 * (1 - Math.exp(-.05)), first.getAsJsonObject("c").get("charge").getAsDouble(), 1e-4);
        }
        try (Peer peer = new Peer()) {
            peer.send(join(id, true));
            peer.expect("state");
            assertEquals(first, peer.expect("frame").getAsJsonObject("readings"));
            peer.send("{\"type\":\"step\",\"revision\":1}");
            peer.expect("state");
            JsonObject next = peer.expect("frame").getAsJsonObject("readings");
            assertEquals(5 * (1 - Math.exp(-.1)), next.getAsJsonObject("c").get("charge").getAsDouble(), 1e-4);
            peer.send(OPTICAL.replace("\"type\":\"open\"", "\"type\":\"edit\",\"revision\":2")
                    .replace("[5,0]", "[0,0]"));
            assertEquals(0, peer.expect("state").get("tick").getAsInt());
            peer.send("{\"type\":\"step\",\"revision\":3}");
            peer.expect("state");
            JsonObject off = peer.expect("frame").getAsJsonObject("readings");
            assertEquals(0, off.getAsJsonObject("p").get("current").getAsDouble(), 1e-6);
            assertEquals(0, off.getAsJsonObject("d").get("light").getAsDouble());
            assertEquals(.1 * (6. / 9) / 1.011, off.getAsJsonObject("load").get("current").getAsDouble(), 1e-6);
            assertEquals(0, off.getAsJsonObject("c").get("charge").getAsDouble(), 1e-6);
        }
    }

    @Test void rejectsInvalidOpticalLinksAndMismatchedSensors() throws Exception {
        try (Peer peer = new Peer()) {
            for (String bad : new String[]{
                    OPTICAL.replace("\"kind\":\"photo\"", "\"kind\":\"photodiode\""),
                    OPTICAL.replace("\"base\":0.25", "\"base\":0.2"),
                    OPTICAL.replace("\"weight\":0.4", "\"weight\":1.1"),
                    OPTICAL.replace("\"led\",\"weight\"", "\"r\",\"weight\""),
                    OPTICAL.replace("\"led\",\"weight\"", "\"lamp\",\"weight\""),
                    OPTICAL.replace("\"led\",\"weight\"", "\"missing\",\"weight\"")}) {
                peer.send(bad);
                peer.expect("error");
            }
            peer.send(OPTICAL);
            peer.expect("state");
        }
    }

    @Test void trippedBranchOpensInTheSameFrameWithoutAdvancingChargeTwice() throws Exception {
        String input = """
                {"type":"open","shared":true,"running":false,
                 "board":{"title":"Trip","mode":"3d","cols":8,"rows":8,"parts":[
                   {"id":"b","model":"battery","x":12,"y":0,"z":6,"turn":0,"params":[5,0]},
                   {"id":"c","model":"capacitor_small","x":12,"y":5,"z":0,"turn":0,"params":[1,1]},
                   {"id":"r","model":"resistor","x":12,"y":10,"z":0,"turn":0,"tripCurrent":0.025}]},
                 "devices":[{"id":"b","kind":"BATTERY","xz":[0,0,24,0],"params":[5,0]},
                   {"id":"c","kind":"CAPACITOR","xz":[0,0,24,0],"params":[1,1]},
                   {"id":"r","kind":"RESISTOR","xz":[0,0,24,0],"params":[100]}]}
                """;
        try (Peer peer = new Peer()) {
            peer.send(input);
            peer.expect("state");
            for (int i = 0; i < 2; i++) {
                peer.send("{\"type\":\"step\",\"revision\":" + i + "}");
                JsonObject state = peer.expect("state");
                assertTrue(state.getAsJsonObject("runtime").getAsJsonObject("tripped").get("r").getAsBoolean());
                JsonObject frame = peer.expect("frame");
                assertEquals(state.get("runtime"), frame.get("runtime"));
                assertFalse(frame.getAsJsonObject("readings").has("r"));
                double expected = 5 * (1 - Math.exp(-.05 * (i + 1)));
                assertEquals(expected, state.getAsJsonObject("charges").get("c").getAsDouble(), 1e-4);
                assertEquals(expected, frame.getAsJsonObject("readings").getAsJsonObject("c")
                        .get("charge").getAsDouble(), 1e-4);
            }
        }
    }

    @Test void disconnectedCapacitorRetainsChargeThroughTripLooseStepAndRemount() {
        JsonObject input = JsonParser.parseString(OPTICAL).getAsJsonObject();
        JsonObject cap = input.getAsJsonObject("board").getAsJsonArray("parts").get(1).getAsJsonObject();
        JsonObject device = input.getAsJsonArray("devices").get(1).getAsJsonObject();
        JsonObject mounted = device.deepCopy();
        cap.addProperty("tripCurrent", .01);
        input.getAsJsonObject("charges").addProperty("c", .2);
        EmbeddedChannel peer = new EmbeddedChannel();
        try (Rooms rooms = new Rooms(temp, 16)) {
            rooms.receive(peer, input.toString());
            assertEquals(.2, next(peer).getAsJsonObject("charges").get("c").getAsDouble());
            rooms.receive(peer, "{\"type\":\"step\",\"revision\":0}");
            JsonObject tripped = next(peer);
            assertEquals(.2, tripped.getAsJsonObject("charges").get("c").getAsDouble());
            assertTrue(tripped.getAsJsonObject("runtime").getAsJsonObject("tripped").has("c"));
            assertFalse(next(peer).getAsJsonObject("readings").has("c"));

            input.remove("charges");
            input.addProperty("type", "edit");
            input.addProperty("revision", 1);
            cap.remove("tripCurrent");
            cap.addProperty("loose", true);
            device.addProperty("kind", "NONE");
            device.add("xz", new JsonArray());
            device.add("params", new JsonArray());
            rooms.receive(peer, input.toString());
            assertEquals(.2, next(peer).getAsJsonObject("charges").get("c").getAsDouble());
            rooms.receive(peer, "{\"type\":\"step\",\"revision\":2}");
            assertEquals(.2, next(peer).getAsJsonObject("charges").get("c").getAsDouble());
            assertFalse(next(peer).getAsJsonObject("readings").has("c"));

            cap.remove("loose");
            input.getAsJsonArray("devices").set(1, mounted);
            input.addProperty("revision", 3);
            rooms.receive(peer, input.toString());
            assertEquals(.2, next(peer).getAsJsonObject("charges").get("c").getAsDouble());
            rooms.receive(peer, "{\"type\":\"step\",\"revision\":4}");
            assertEquals(5 - 4.8 * Math.exp(-.05),
                    next(peer).getAsJsonObject("charges").get("c").getAsDouble(), 1e-4);
            assertTrue(next(peer).getAsJsonObject("readings").has("c"));
        } finally {
            peer.finishAndReleaseAll();
        }
    }

    @Test void nativeFibreFeedbackComesFromThePoweredEmitterAndSurvivesASeededOpen() throws Exception {
        String input = """
                {"type":"open","shared":true,"running":false,"lights":{"pd":0.25},
                 "board":{"title":"Remote","mode":"3d","cols":40,"rows":40,"parts":[
                   {"id":"b","model":"battery","x":24,"y":0,"z":30,"turn":0},
                   {"id":"laser","model":"laser","x":24,"y":5,"z":24,"turn":0,
                    "fibre":{"target":"pd","width":2,"links":94}},
                   {"id":"pd","model":"photodiode","x":84,"y":0,"z":360,"turn":0,"control":0},
                   {"id":"r","model":"resistor","x":84,"y":15,"z":360,"turn":0}]},
                 "devices":[{"id":"b","kind":"BATTERY","xz":[12,24,36,24],"params":[5,0.01]},
                   {"id":"laser","kind":"DIODE","xz":[12,24,36,24],"params":[220,1000000]},
                   {"id":"pd","kind":"SOLAR","xz":[72,360,96,360],"params":[0]},
                   {"id":"r","kind":"RESISTOR","xz":[72,360,96,360],"params":[100]}]}
                """;
        try (Peer peer = new Peer()) {
            peer.send(input);
            assertEquals(.25, peer.expect("state").getAsJsonObject("lights").get("pd").getAsDouble());
            peer.send("{\"type\":\"step\",\"revision\":0}");
            // At 5 V the laser exceeds rated current and saturates even after 10% fibre loss.
            assertEquals(1, peer.expect("state").getAsJsonObject("lights").get("pd").getAsDouble(), 1e-6);
            assertEquals(.001 / 1.101, peer.expect("frame").getAsJsonObject("readings")
                    .getAsJsonObject("r").get("current").getAsDouble(), 1e-6);
        }
    }

    @Test void expandedPlanSolvesOneTickAndRestoresItsChargeAndInstrumentState() throws Exception {
        String input = """
                {"type":"open","shared":true,"running":false,
                 "board":{"title":"Expansion","mode":"3d","cols":8,"rows":8,"parts":[
                   {"id":"b","model":"battery","x":12,"y":0,"z":6,"turn":0,"params":[5,0]},
                   {"id":"c","model":"trim","x":12,"y":5,"z":0,"turn":0,"control":1},
                   {"id":"s","model":"signal","x":12,"y":10,"z":6,"turn":0},
                   {"id":"f","model":"breaker","x":12,"y":30,"z":0,"turn":0}]},
                 "devices":[{"id":"b","kind":"BATTERY","xz":[0,0,24,0],"params":[5,0]},
                   {"id":"c","kind":"NONE","xz":[0,0,24,0],"params":[]},
                   {"id":"s","kind":"NONE","xz":[0,12,24,12,0,0,24,0],"params":[]},
                   {"id":"f","kind":"NONE","xz":[0,0,24,0],"params":[]}]}
                """;
        JsonObject checkpoint;
        try (Peer peer = new Peer()) {
            peer.send(input);
            peer.expect("state");
            peer.send("{\"type\":\"step\",\"revision\":0}");
            checkpoint = peer.expect("state");
            var instruments = checkpoint.getAsJsonObject("runtime").getAsJsonObject("instruments");
            assertEquals(1, instruments.getAsJsonObject("f").get("tripped").getAsInt());
            assertEquals(.005, checkpoint.getAsJsonObject("charges").get("c").getAsDouble(), 1e-6);
            var readings = peer.expect("frame").getAsJsonObject("readings");
            assertFalse(readings.has("f"));
            assertEquals(5.0 / 220, readings.getAsJsonObject("s~green").get("current").getAsDouble(), 1e-6);
        }
        // Simulate opening a local checkpoint in a fresh room with no worker cache.
        try (Peer peer = new Peer()) {
            JsonObject replay = JsonParser.parseString(input).getAsJsonObject();
            for (String field : new String[]{"runtime", "charges", "tick"}) replay.add(field, checkpoint.get(field));
            peer.send(replay.toString());
            var restored = peer.expect("state");
            assertEquals(checkpoint.get("charges"), restored.get("charges"));
            assertEquals(checkpoint.get("runtime"), restored.get("runtime"));
            peer.send("{\"type\":\"step\",\"revision\":0}");
            assertEquals(2, peer.expect("state").get("tick").getAsInt());
            assertFalse(peer.expect("frame").getAsJsonObject("readings").has("f"));
        }
    }

    @Test void sharedStepConflictEditRejoinAndExpiryOnRestart() throws Exception {
        String id;
        double charge;
        try (Peer a = new Peer()) {
            a.send(CREATE);
            id = a.expect("state").get("room").getAsString();
            assertTrue(id.matches("[0-9a-f]{32}"));
            try (Peer b = new Peer()) {
                b.send(join(id, true));
                JsonObject joined = b.expect("state");
                assertEquals(2, joined.get("peers").getAsInt());
                assertEquals(joined, a.expect("state"));
                a.send("{\"type\":\"step\",\"revision\":0,\"requestId\":\"test_step\"}");
                JsonObject stepped = a.expect("state");
                assertEquals(stepped, b.expect("state"));
                assertEquals(1, stepped.get("revision").getAsInt());
                assertEquals(1, stepped.get("tick").getAsInt());
                assertEquals("test_step", stepped.get("requestId").getAsString());
                JsonObject frame = a.expect("frame");
                assertEquals(frame, b.expect("frame"));
                JsonObject readings = frame.getAsJsonObject("readings");
                double current = 5.0 / 101 * Math.exp(-.05 / .101);
                assertEquals(-current, readings.getAsJsonObject("b").get("current").getAsDouble(), 1e-5);
                assertEquals(current * 100, readings.getAsJsonObject("r").get("voltage").getAsDouble(), .001);
                charge = readings.getAsJsonObject("c").get("charge").getAsDouble();
                assertEquals(.005 * (1 - Math.exp(-.05 / .101)), charge, 1e-6);

                b.send("{\"type\":\"run\",\"revision\":0,\"running\":true,\"requestId\":\"stale\"}");
                assertEquals("stale", b.expect("error").get("requestId").getAsString());
                JsonObject stale = b.expect("state");
                assertFalse(stale.has("requestId"));
                assertFalse(stale.get("running").getAsBoolean());

                JsonObject edit = JsonParser.parseString(CREATE).getAsJsonObject();
                edit.addProperty("type", "edit");
                edit.addProperty("revision", 1);
                edit.remove("charges");
                edit.getAsJsonObject("board").addProperty("title", "Retitled");
                b.send(edit.toString());
                JsonObject accepted = b.expect("state");
                assertEquals(accepted, a.expect("state"));
                assertEquals(charge, accepted.getAsJsonObject("charges").get("c").getAsDouble());
            }
            assertEquals(1, a.expect("state").get("peers").getAsInt());
        }
        try (Peer c = new Peer()) {
            c.send(join(id, true));
            JsonObject restored = c.expect("state");
            assertEquals("Retitled", restored.getAsJsonObject("board").get("title").getAsString());
            assertEquals(charge, restored.getAsJsonObject("charges").get("c").getAsDouble());
            assertEquals(2, restored.get("revision").getAsLong());
            c.send("{\"type\":\"step\",\"revision\":2}");
            assertEquals(2, c.expect("state").get("tick").getAsLong());
            assertTrue(c.expect("frame").getAsJsonObject("readings")
                    .getAsJsonObject("c").get("charge").getAsDouble() > charge);
        }
        assertFalse(Files.exists(temp.resolve("rooms/" + id + ".json")));
        server.close();
        start();
        try (Peer c = new Peer()) {
            c.send(join(id, true));
            assertEquals("expired", c.expect("error").get("code").getAsString());
        }
    }

    @Test void privateRoomAndRunPause() throws Exception {
        try (Peer a = new Peer(); Peer b = new Peer()) {
            a.send(CREATE.replace("true", "false").replace("\"charges\":{}", "\"charges\":{\"c\":0.002}"));
            JsonObject state = a.expect("state");
            String id = state.get("room").getAsString();
            assertEquals(.002, state.getAsJsonObject("charges").get("c").getAsDouble());
            b.send(join(id, true));
            b.expect("error");
            b.send(join(id, false));
            assertEquals("busy", b.expect("error").get("code").getAsString());
            a.send("{\"type\":\"run\",\"revision\":0,\"running\":true}");
            assertTrue(a.expect("state").get("running").getAsBoolean());
            assertTrue(a.expect("frame").getAsJsonObject("readings")
                    .getAsJsonObject("c").get("charge").getAsDouble() > .002);
            a.send("{\"type\":\"run\",\"revision\":1,\"running\":false}");
            JsonObject paused;
            do {
                paused = a.inbox.poll(5, TimeUnit.SECONDS);
                assertNotNull(paused);
            } while (paused.get("type").getAsString().equals("frame"));
            assertFalse(paused.get("running").getAsBoolean());
            assertEquals(paused.get("tick"), a.expect("frame").get("tick"));
            assertNull(a.inbox.poll(150, TimeUnit.MILLISECONDS));
            a.send(CREATE.replace("\"type\":\"open\"", "\"type\":\"edit\",\"revision\":2"));
            JsonObject reset = a.expect("state");
            assertEquals(0, reset.get("tick").getAsInt());
            assertEquals(0.0, reset.getAsJsonObject("charges").get("c").getAsDouble());
        }
    }

    @Test void racingCommandsOnlyAdvanceOnceAndPausedFrameSurvivesReconnect() throws Exception {
        String id;
        JsonObject frame;
        try (Peer a = new Peer(); Peer b = new Peer()) {
            a.send(CREATE);
            id = a.expect("state").get("room").getAsString();
            b.send(join(id, true));
            assertEquals(a.expect("state"), b.expect("state"));
            a.send("{\"type\":\"step\",\"revision\":0,\"requestId\":\"a\"}");
            b.send("{\"type\":\"step\",\"revision\":0,\"requestId\":\"b\"}");
            JsonObject won = a.expect("state");
            assertEquals(won, b.expect("state"));
            frame = a.expect("frame");
            assertEquals(frame, b.expect("frame"));
            Peer stale = won.get("requestId").getAsString().equals("a") ? b : a;
            stale.expect("error");
            won.remove("requestId");
            assertEquals(won, stale.expect("state"));
        }
        try (Peer c = new Peer()) {
            c.send(join(id, true));
            assertEquals(1, c.expect("state").get("tick").getAsInt());
            assertEquals(frame, c.expect("frame"));
            assertNull(c.inbox.poll(120, TimeUnit.MILLISECONDS));
        }
    }

    @Test void presenceIsEphemeralAndSeparateFromRevisionedEdits() throws Exception {
        try (Peer a = new Peer()) {
            a.send(CREATE);
            String room = a.expect("state").get("room").getAsString();
            a.send("{\"type\":\"presence\",\"x\":0.4,\"y\":0.8,\"selected\":\"c\"}");
            int id;
            try (Peer b = new Peer()) {
                b.send(join(room, true));
                assertEquals(a.expect("state"), b.expect("state"));
                JsonObject event = b.expect("presence");
                assertEquals("c", event.get("selected").getAsString());
                assertEquals(.4, event.get("x").getAsDouble());
                b.send("{\"type\":\"presence\",\"x\":2,\"y\":0.2}");
                b.expect("error");
                assertEquals(0, b.expect("state").get("revision").getAsInt());
                b.send("{\"type\":\"presence\",\"selected\":\"b\"}");
                JsonObject other = a.expect("presence");
                assertFalse(other.has("x"));
                id = other.get("id").getAsInt();
                assertNotEquals(id, event.get("id").getAsInt());
                b.send("{\"type\":\"speed\",\"revision\":0,\"speed\":0.5}");
                assertEquals(.5, a.expect("state").get("speed").getAsDouble());
                assertEquals(1, b.expect("state").get("revision").getAsInt());
            }
            assertEquals(id, a.expect("departure").get("id").getAsInt());
            assertEquals(1, a.expect("state").get("peers").getAsInt());
        }
    }

    private static JsonObject next(EmbeddedChannel peer) {
        TextWebSocketFrame frame = peer.readOutbound();
        assertNotNull(frame);
        try {
            return JsonParser.parseString(frame.text()).getAsJsonObject();
        } finally {
            frame.release();
        }
    }

    private static double height(JsonObject message) {
        return message.getAsJsonObject("runtime").getAsJsonObject("bodies")
                .getAsJsonObject("m").getAsJsonArray("position").get(1).getAsDouble();
    }

    @Test void workerExitAfterNativeSolveRollsBackChargeAndRetriesFromCheckpoint() {
        // Fail after observing a solve. A replacement process has no earlier
        // configuration message, so it must be able to resume from that request.
        ProcessBuilder launch = new ProcessBuilder("node", "-e", """
                const devices = JSON.parse(process.argv[1])
                let configured = false
                require('node:readline').createInterface({ input: process.stdin }).on('line', line => {
                  const { readings, runtime } = JSON.parse(line)
                  if (configured && readings?.c.charge > 0) process.exit(3)
                  configured = true
                  console.log(JSON.stringify({devices, runtime:runtime ?? {bodies:{},rotors:{},reeds:{}}}))
                })
                """, JsonParser.parseString(OPTICAL).getAsJsonObject().get("devices").toString());
        EmbeddedChannel peer = new EmbeddedChannel();
        try (Rooms rooms = new Rooms(temp, 16, System::nanoTime, new WorldWorker(launch, Duration.ofSeconds(2)))) {
            rooms.receive(peer, OPTICAL);
            JsonObject initial = next(peer);
            String step = "{\"type\":\"step\",\"revision\":0}";
            rooms.receive(peer, step);
            assertTrue(next(peer).get("message").getAsString().contains("3D"));
            assertEquals(initial, next(peer));
            rooms.receive(peer, step);
            JsonObject recovered = next(peer);
            assertEquals(1, recovered.get("tick").getAsInt());
            assertEquals(5 * (1 - Math.exp(-.05)), recovered.getAsJsonObject("charges").get("c").getAsDouble(), 1e-4);
            assertEquals(recovered.get("runtime"), next(peer).get("runtime"));
        } finally {
            peer.finishAndReleaseAll();
        }
    }

    private static final String DROP = """
                {"type":"open","shared":true,"running":false,"tick":7,"speed":0.25,
                 "board":{"title":"Drop","cols":8,"rows":8,"mode":"3d","parts":[
                  {"id":"m","model":"magnet","x":24,"y":0,"z":24,"turn":0,"loose":true}]},
                 "devices":[{"id":"m","kind":"NONE","xz":[],"params":[]}],
                 "runtime":{"bodies":{"m":{"position":[24,80,24],"rotation":[0,0,0,1],
                    "velocity":[0,0,0],"angular":[0,0,0]}},"rotors":{},"reeds":{}}}
                """;

    @Test void playerMovementIsValidatedAndRelayedOnlyAsPresence() throws Exception {
        String pose = """
                {"x":-40,"y":12.5,"z":103,"yaw":-2.8,"pitch":0.6,"skin":7,"flying":true}
                """;
        String packet = "{\"type\":\"presence\",\"x\":0.5,\"y\":0.8,\"selected\":\"m\",\"player\":%s}";
        try (Peer a = new Peer()) {
            a.send(DROP);
            String room = a.expect("state").get("room").getAsString();
            a.send(packet.formatted(pose));
            // Wait for a response on this socket before the late join.
            a.send("{\"type\":\"run\",\"revision\":0,\"running\":false}");
            assertEquals(1, a.expect("state").get("revision").getAsInt());
            int id;
            try (Peer b = new Peer()) {
                b.send(join(room, true));
                assertEquals(a.expect("state"), b.expect("state"));
                JsonObject initial = b.expect("presence");
                assertEquals(JsonParser.parseString(pose), initial.get("player"));
                assertEquals("m", initial.get("selected").getAsString());
                for (String invalid : new String[]{pose.replace("-40", "1e300"), pose.replace("0.6", "2"),
                        pose.replace(":7", ":8"), pose.replace(":7", ":1.5"), pose.replace("true", "1"),
                        pose.replace("\"yaw\"", "\"id\""), pose.replace("{", "{\"extra\":0,")}) {
                    b.send(packet.formatted(invalid));
                    b.expect("error");
                    assertEquals(1, b.expect("state").get("revision").getAsInt());
                }
                b.send(packet.formatted(pose));
                JsonObject other = a.expect("presence");
                id = other.get("id").getAsInt();
                assertNotEquals(initial.get("id"), other.get("id"));
                String moved = pose.replace("-40", "22").replace("true", "false");
                b.send(packet.formatted(moved));
                JsonObject update = a.expect("presence");
                assertEquals(other.get("id"), update.get("id"));
                assertEquals(JsonParser.parseString(moved), update.get("player"));
            }
            assertEquals(id, a.expect("departure").get("id").getAsInt());
            JsonObject state = a.expect("state");
            assertEquals(1, state.get("revision").getAsInt());
            assertEquals(7, state.get("tick").getAsInt());
            assertFalse(state.has("player"));
        }
    }

    @Test void explicitPauseFreezesRoomMotionBetweenSteps() {
        EmbeddedChannel a = new EmbeddedChannel();
        try (Rooms rooms = new Rooms(temp.resolve("freeze"), 16)) {
            rooms.receive(a, DROP.replace("\"running\":false", "\"running\":true"));
            next(a);
            rooms.receive(a, "{\"type\":\"run\",\"revision\":0,\"running\":false}");
            JsonObject paused = next(a);
            assertTrue(paused.get("frozen").getAsBoolean());
            rooms.tick();
            assertNull(a.readOutbound());
            rooms.receive(a, "{\"type\":\"step\",\"revision\":1}");
            JsonObject step = next(a);
            assertTrue(height(step) < height(paused));
            assertEquals(8, next(a).get("tick").getAsInt());
            rooms.tick();
            assertNull(a.readOutbound());
            rooms.receive(a, "{\"type\":\"run\",\"revision\":2,\"running\":true}");
            next(a);
            next(a);
            for (int i = 0; i < 4; i++) rooms.tick();
            assertTrue(height(next(a)) < height(step));
        } finally {
            a.finishAndReleaseAll();
        }
    }

    @Test void pausedGravityAndSingleStepsShareOneRuntimeWithoutAcceptingPeerPoses() {
        JsonObject open = JsonParser.parseString(DROP).getAsJsonObject();
        EmbeddedChannel a = new EmbeddedChannel();
        EmbeddedChannel b = new EmbeddedChannel();
        try (Rooms rooms = new Rooms(temp.resolve("drop"), 16)) {
            rooms.receive(a, open.toString().replace("[0,0,0,1]", "[0,0,0,0]"));
            assertEquals("error", next(a).get("type").getAsString());
            rooms.receive(a, open.toString());
            JsonObject initial = next(a);
            assertEquals(open.get("runtime"), initial.get("runtime"), initial.toString());
            String id = initial.get("room").getAsString();
            rooms.receive(b, join(id, true));
            assertEquals(next(a), next(b));
            rooms.tick();
            JsonObject falling = next(a);
            assertEquals(falling, next(b));
            assertEquals("physics", falling.get("type").getAsString());
            assertEquals(0, falling.get("revision").getAsInt());
            assertEquals(7, falling.get("tick").getAsInt());
            assertTrue(height(falling) < 80);

            JsonObject edit = open.deepCopy();
            edit.addProperty("type", "edit");
            edit.addProperty("revision", 0);
            edit.remove("speed");
            edit.getAsJsonObject("board").addProperty("title", "Still falling");
            rooms.receive(b, edit.toString());
            assertEquals("error", next(b).get("type").getAsString());
            assertEquals(falling.get("runtime"), next(b).get("runtime"));
            edit.getAsJsonObject("board").add("runtime", edit.remove("runtime"));
            rooms.receive(b, edit.toString());
            assertEquals("error", next(b).get("type").getAsString());
            assertEquals(falling.get("runtime"), next(b).get("runtime"));
            edit.getAsJsonObject("board").remove("runtime");
            rooms.receive(b, edit.toString());
            JsonObject edited = next(a);
            assertEquals(edited, next(b));
            assertEquals(falling.get("runtime"), edited.get("runtime"));
            rooms.receive(a, "{\"type\":\"step\",\"revision\":1}");
            JsonObject step = next(a);
            assertEquals(step, next(b));
            assertEquals(8, step.get("tick").getAsInt());
            JsonObject frame = next(a);
            assertEquals(frame, next(b));
            assertEquals(step.get("runtime"), frame.get("runtime"));
            assertTrue(height(frame) < height(falling));
            rooms.leave(a);
            next(b);
            rooms.leave(b);
            rooms.tick();
            rooms.receive(a, join(id, true));
            assertEquals(step.get("runtime"), next(a).get("runtime"));
            assertEquals(frame, next(a));
            rooms.tick();
            assertTrue(height(next(a)) < height(frame));
            edit.addProperty("revision", 2);
            edit.remove("tick");
            edit.add("charges", new JsonObject());
            edit.add("runtime", open.get("runtime"));
            rooms.receive(a, edit.toString());
            JsonObject reset = next(a);
            assertEquals(0, reset.get("tick").getAsInt());
            assertEquals(80, height(reset));
        } finally {
            a.finishAndReleaseAll();
            b.finishAndReleaseAll();
        }
    }

    @Test void idleRoomsExpireWithoutDiskOrTicksAndLiveSpeedKeepsFixedSteps() {
        AtomicLong time = new AtomicLong();
        Path path = temp.resolve("no-files");
        Rooms rooms = new Rooms(path, 16, time::get);
        EmbeddedChannel a = new EmbeddedChannel();
        try {
            rooms.receive(a, CREATE.replace("\"running\":false", "\"running\":true,\"speed\":0.25"));
            String id = next(a).get("room").getAsString();
            rooms.tick();
            rooms.tick();
            rooms.tick();
            assertNull(a.readOutbound());
            rooms.tick();
            assertEquals(1, next(a).get("tick").getAsInt());
            rooms.receive(a, "{\"type\":\"speed\",\"revision\":0,\"speed\":3}");
            assertEquals("error", next(a).get("type").getAsString());
            assertEquals(.25, next(a).get("speed").getAsDouble());
            rooms.receive(a, "{\"type\":\"speed\",\"revision\":0,\"speed\":4}");
            assertEquals(4, next(a).get("speed").getAsInt());
            assertEquals(1, next(a).get("tick").getAsInt());
            rooms.tick();
            for (int tick = 2; tick <= 5; tick++) assertEquals(tick, next(a).get("tick").getAsInt());
            rooms.leave(a);
            time.addAndGet(TimeUnit.MINUTES.toNanos(4));
            rooms.tick();
            rooms.receive(a, join(id, true));
            assertEquals(5, next(a).get("tick").getAsInt());
            assertEquals(5, next(a).get("tick").getAsInt());
            rooms.leave(a);
            time.addAndGet(TimeUnit.MINUTES.toNanos(5));
            rooms.receive(a, join(id, true));
            assertEquals("expired", next(a).get("code").getAsString());
            assertFalse(Files.exists(path));
        } finally {
            a.finishAndReleaseAll();
        }
    }

    @Test void rejectsBadInputWithoutOpeningOrPoisoningRoom() throws Exception {
        try (Peer a = new Peer()) {
            for (String bad : new String[]{"bad json", join("../file", true), CREATE + "[]",
                    CREATE.replace("RESISTOR", ".control"), CREATE.replace("[100]", "[1e999]"),
                    CREATE.replace("[100]", "[\"100\"]"), CREATE.replace("\"r\"", "\"b\""),
                    CREATE.replace("\"shared\"", "\"netlist\":\"deck\",\"shared\""),
                    CREATE.replace("\"xz\":[0,0,24,0]", "\"xz\":[0,0,12,0]"),
                    CREATE.replace("[100]", "[200]"),
                    CREATE.replace("resistor", "../resistor"), CREATE.replace("[0.001,1]", "[0,1]")}) {
                a.send(bad);
                a.expect("error");
            }
            a.send(CREATE);
            JsonObject state = a.expect("state");
            a.send("{\"type\":\"edit\",\"revision\":0,\"running\":true,\"devices\":[]}");
            a.expect("error");
            assertEquals(state, a.expect("state"));
            a.send("{\"type\":\"step\",\"revision\":0,\"requestId\":\"bad id\"}");
            a.expect("error");
            assertEquals(state, a.expect("state"));
        }
    }

    private static final String PRESSED = """
                {"type":"open","shared":true,"running":false,"tick":10,
                 "board":{"title":"Button","cols":9,"rows":6,"mode":"3d","sun":[1,1,1],"parts":[
                  {"id":"b","model":"battery","x":12,"y":0,"z":6,"turn":0},
                  {"id":"r","model":"resistor","x":12,"y":0,"z":24,"turn":2},
                  {"id":"p","model":"press","x":0,"y":5,"z":12,"turn":3,"control":1},
                  {"id":"s","model":"switch","x":24,"y":5,"z":12,"turn":3,"control":1}]},
                 "devices":[{"id":"b","kind":"BATTERY","xz":[0,0,24,0],"params":[5,0.01]},
                            {"id":"r","kind":"RESISTOR","xz":[24,24,0,24],"params":[100]},
                            {"id":"p","kind":"CONDUCTOR","xz":[0,0,0,24],"params":[]},
                            {"id":"s","kind":"CONDUCTOR","xz":[24,0,24,24],"params":[]}]}
                """;

    @Test void aWorkerCrashDuringDisconnectStillReleasesTheButtonAndPrivateSlot() {
        ProcessBuilder launch = new ProcessBuilder("node", "-e", """
                const devices = JSON.parse(process.argv[1])
                require('node:readline').createInterface({ input: process.stdin }).on('line', line => {
                  if (JSON.parse(line).previous) process.exit(3)
                  console.log(JSON.stringify({devices, runtime:{bodies:{},rotors:{},reeds:{}}}))
                })
                """, JsonParser.parseString(PRESSED).getAsJsonObject().get("devices").toString());
        EmbeddedChannel peer = new EmbeddedChannel();
        try (Rooms rooms = new Rooms(temp, 16, System::nanoTime, new WorldWorker(launch, Duration.ofSeconds(2)))) {
            rooms.receive(peer, PRESSED.replace("\"shared\":true", "\"shared\":false"));
            String id = next(peer).get("room").getAsString();
            rooms.leave(peer);
            rooms.receive(peer, join(id, false));
            JsonObject state = next(peer);
            assertEquals(1, state.get("revision").getAsInt());
            assertEquals(0, state.getAsJsonObject("board").getAsJsonArray("parts")
                    .get(2).getAsJsonObject().get("control").getAsInt());
        } finally {
            peer.finishAndReleaseAll();
        }
    }

    @Test void disconnectStopsHeldCranksAndPreservesAuthoredGeneratorSettings() throws Exception {
        try (Peer observer = new Peer()) {
            try (Peer owner = new Peer()) {
                owner.send("""
                        {"type":"open","shared":true,"running":false,"tick":10,
                         "board":{"title":"Cranks","cols":10,"rows":6,"mode":"3d","parts":[
                          {"id":"a","model":"generator","x":12,"y":0,"z":6,"turn":0,"control":1,"cranking":true},
                          {"id":"b","model":"generator","x":84,"y":0,"z":6,"turn":0,"control":0.5}]},
                         "devices":[{"id":"a","kind":"BATTERY","xz":[0,12,24,12],"params":[6,1]},
                                    {"id":"b","kind":"BATTERY","xz":[72,12,96,12],"params":[3,1]}]}
                        """);
                observer.send(join(owner.expect("state").get("room").getAsString(), true));
                observer.expect("state");
            }
            var parts = observer.expect("state").getAsJsonObject("board").getAsJsonArray("parts");
            assertFalse(parts.get(0).getAsJsonObject().has("cranking"));
            assertEquals(0, parts.get(0).getAsJsonObject().get("control").getAsDouble());
            assertEquals(.5, parts.get(1).getAsJsonObject().get("control").getAsDouble());
        }
    }

    @Test void disconnectReleasesHeldExpansionLimitSwitch() throws Exception {
        try (Peer observer = new Peer()) {
            try (Peer owner = new Peer()) {
                owner.send(PRESSED.replace("\"press\"", "\"limit\"").replaceFirst("CONDUCTOR", "NONE"));
                observer.send(join(owner.expect("state").get("room").getAsString(), true));
                observer.expect("state");
                observer.send("{\"type\":\"step\",\"revision\":0}");
                observer.expect("state");
                assertEquals(-5 / 100.01, observer.expect("frame").getAsJsonObject("readings")
                        .getAsJsonObject("r").get("current").getAsDouble(), 1e-6);
            }
            var state = observer.expect("state");
            assertEquals(0, state.getAsJsonObject("board").getAsJsonArray("parts")
                    .get(2).getAsJsonObject().get("control").getAsInt());
            observer.send("{\"type\":\"step\",\"revision\":2}");
            observer.expect("state");
            assertEquals(0, observer.expect("frame").getAsJsonObject("readings")
                    .getAsJsonObject("r").get("current").getAsDouble(), 1e-6);
        }
    }

    @Test void disconnectReleasesOnlyTheOwnersButtonsAndReloadClearsOrphans() throws Exception {
        String id;
        JsonObject checkpoint;
        try (Peer b = new Peer()) {
            try (Peer a = new Peer()) {
                a.send(PRESSED);
                id = a.expect("state").get("room").getAsString();
                b.send(join(id, true));
                assertEquals(a.expect("state"), b.expect("state"));
                JsonObject edit = JsonParser.parseString(PRESSED).getAsJsonObject();
                edit.addProperty("type", "edit");
                edit.addProperty("revision", 0);
                edit.getAsJsonObject("board").getAsJsonArray("parts").add(JsonParser.parseString("""
                        {"id":"q","model":"press","x":60,"y":0,"z":24,"turn":0,"control":1}
                        """));
                edit.getAsJsonArray("devices").add(JsonParser.parseString("""
                        {"id":"q","kind":"CONDUCTOR","xz":[48,24,72,24],"params":[]}
                        """));
                b.send(edit.toString());
                assertEquals(a.expect("state"), b.expect("state"));
                b.send("{\"type\":\"step\",\"revision\":1}");
                checkpoint = b.expect("state");
                checkpoint.add("devices", edit.get("devices"));
                assertEquals(-5 / 100.01, b.expect("frame").getAsJsonObject("readings")
                        .getAsJsonObject("r").get("current").getAsDouble(), 1e-6);
            }
            JsonObject state = b.expect("state");
            assertEquals(3, state.get("revision").getAsInt());
            assertEquals(11, state.get("tick").getAsInt());
            var parts = state.getAsJsonObject("board").getAsJsonArray("parts");
            assertEquals(0, parts.get(2).getAsJsonObject().get("control").getAsInt());
            assertEquals(1, parts.get(3).getAsJsonObject().get("control").getAsInt()); // switch
            assertEquals(1, parts.get(4).getAsJsonObject().get("control").getAsInt()); // b still holds q
            b.send("{\"type\":\"step\",\"revision\":3}");
            b.expect("state");
            assertEquals(0, b.expect("frame").getAsJsonObject("readings")
                    .getAsJsonObject("r").get("current").getAsDouble(), 1e-6);
        }
        server.close();
        // A legacy checkpoint with held buttons is importable but must remain untouched.
        Path legacy = Files.createDirectories(temp.resolve("rooms")).resolve(id + ".json");
        Files.writeString(legacy, checkpoint.toString());
        start();
        try (Peer c = new Peer()) {
            c.send(join(id, true));
            JsonObject restored = c.expect("state");
            assertEquals(3, restored.get("revision").getAsInt());
            assertEquals(11, restored.get("tick").getAsInt());
            var parts = restored.getAsJsonObject("board").getAsJsonArray("parts");
            assertEquals(0, parts.get(2).getAsJsonObject().get("control").getAsInt());
            assertEquals(1, parts.get(3).getAsJsonObject().get("control").getAsInt());
            assertEquals(0, parts.get(4).getAsJsonObject().get("control").getAsInt());
            c.send("{\"type\":\"step\",\"revision\":3}");
            c.expect("state");
            assertEquals(0, c.expect("frame").getAsJsonObject("readings")
                    .getAsJsonObject("r").get("current").getAsDouble(), 1e-6);
        }
        assertEquals(checkpoint.toString(), Files.readString(legacy));
    }

    @Test void kitPinsAndGeneratorDriveAreValidatedBeforeBuildingNativeDivider() throws Exception {
        String divider = """
                {"type":"open","shared":false,"running":false,
                 "board":{"title":"Crank","cols":9,"rows":8,"mode":"3d","parts":[
                  {"id":"b","model":"generator","x":24,"y":0,"z":54,"turn":0,"control":0.5},
                  {"id":"r","model":"varres_tee","x":24,"y":0,"z":24,"turn":0,"control":0.5},
                  {"id":"p","model":"wire_4","x":12,"y":5,"z":42,"turn":3},
                  {"id":"s","model":"wire_4","x":36,"y":5,"z":42,"turn":3},
                  {"id":"t","model":"magnet","x":72,"y":0,"z":24,"turn":0}]},
                 "devices":[{"id":"b","kind":"BATTERY","xz":[12,60,36,60],"params":[3,1]},
                            {"id":"r","kind":"RESISTOR","xz":[12,24,36,24,24,12],"params":[505]},
                            {"id":"p","kind":"CONDUCTOR","xz":[12,24,12,36,12,48,12,60],"params":[]},
                            {"id":"s","kind":"CONDUCTOR","xz":[36,24,36,36,36,48,36,60],"params":[]},
                            {"id":"t","kind":"NONE","xz":[],"params":[]}]}
                """;
        try (Peer a = new Peer()) {
            for (String bad : new String[]{
                    divider.replace("[3,1]", "[6,1]"),
                    divider.replace("12,36,12,48,", ""),
                    divider.replace("[505]", "[1000]"),
                    divider.replace("24,12]", "24,24]"),
                    divider.replace("\"xz\":[]", "\"xz\":[72,24]")}) {
                a.send(bad);
                a.expect("error");
            }
            a.send(divider);
            a.expect("state");
            a.send("{\"type\":\"step\",\"revision\":0}");
            a.expect("state");
            var readings = a.expect("frame").getAsJsonObject("readings");
            assertEquals(2, readings.size());
            assertEquals(3. / 1011, readings.getAsJsonObject("r").get("current").getAsDouble(), 1e-8);
            assertEquals(3. * 505 / 1011, readings.getAsJsonObject("r").get("voltage").getAsDouble(), 1e-6);
        }
    }

    @Test void snapTerminalRotationAndButtonRelease() throws Exception {
        String pressed = PRESSED;
        try (Peer a = new Peer()) {
            a.send(pressed.replace("[24,24,0,24]", "[0,24,24,24]"));
            a.expect("error");
            a.send(pressed);
            assertEquals(10, a.expect("state").get("tick").getAsInt());
            a.send("{\"type\":\"step\",\"revision\":0}");
            assertEquals(11, a.expect("state").get("tick").getAsInt());
            assertEquals(-5 / 100.01, a.expect("frame").getAsJsonObject("readings")
                    .getAsJsonObject("r").get("current").getAsDouble(), 1e-6);
            a.send(pressed.replace("\"type\":\"open\"", "\"type\":\"edit\",\"revision\":1")
                    .replaceFirst("\"control\":1", "\"control\":0")
                    .replaceFirst("CONDUCTOR", "NONE"));
            assertEquals(11, a.expect("state").get("tick").getAsInt());
            a.send("{\"type\":\"step\",\"revision\":2}");
            assertEquals(12, a.expect("state").get("tick").getAsInt());
            assertEquals(0, a.expect("frame").getAsJsonObject("readings")
                    .getAsJsonObject("r").get("current").getAsDouble(), 1e-6);
        }
    }

    @Test void fractionalPinsAndConstraintsRoundTripAndSolveOnTheSameNetsAsWasm() throws Exception {
        String fractional = CREATE
                .replace("\"model\":\"battery\"", "\"model\":\"battery\",\"locked\":true,\"oriented\":false")
                .replace("\"model\":\"resistor\"", "\"model\":\"resistor\",\"rigid\":true,\"oriented\":true,\"angle\":-1.24")
                .replace("\"model\":\"capacitor_small\"", "\"model\":\"capacitor_small\",\"locked\":false,\"pivot\":[3.45,-8.9]")
                .replace("[0,0,12,0]", "[0.9999999999,-1,12.9999999999,0.8]");
        try (Peer peer = new Peer()) {
            peer.send(fractional);
            JsonObject state = peer.expect("state");
            assertEquals(JsonParser.parseString(fractional).getAsJsonObject().get("board"), state.get("board"));
            peer.send("{\"type\":\"step\",\"revision\":0}");
            peer.expect("state");
            assertEquals(5.0 / 101 * Math.exp(-.05 / .101), peer.expect("frame").getAsJsonObject("readings")
                    .getAsJsonObject("r").get("current").getAsDouble(), 1e-5);
            // Move a hair below the negative tie. Math.round(-1 / 2) is zero, but this pin is now on -2.
            peer.send(fractional.replace("\"type\":\"open\"", "\"type\":\"edit\",\"revision\":1")
                    .replace(",-1,12.999", ",-1.0000000001,12.999"));
            peer.expect("state");
            peer.send("{\"type\":\"step\",\"revision\":2}");
            peer.expect("state");
            assertEquals(0, peer.expect("frame").getAsJsonObject("readings")
                    .getAsJsonObject("r").get("current").getAsDouble(), 1e-6);
        }
    }

    @Test void ejectedHolderKeepsSettingsAndOnlyPowersOnceReinserted() throws Exception {
        String empty = """
                {"type":"open","shared":true,"running":false,
                 "board":{"title":"Holder","cols":9,"rows":6,"mode":"3d","parts":[
                  {"id":"b","model":"battery","ejected":true,"x":12,"y":0,"z":6,"turn":0,"params":[5,0]},
                  {"id":"c","model":"capacitor_small","x":12,"y":5,"z":0,"turn":0}]},
                 "devices":[{"id":"b","kind":"NONE","xz":[0,0,24,0],"params":[]},
                            {"id":"c","kind":"CAPACITOR","xz":[0,0,24,0],"params":[0.001,1]}]}
                """;
        try (Peer peer = new Peer()) {
            for (String bad : new String[]{empty.replace("\"battery\"", "\"battery_cell\""),
                    CREATE.replace("\"model\":\"battery\"", "\"model\":\"battery\",\"ejected\":false"),
                    empty.replace("\"turn\":0", "\"turn\":0,\"pivot\":[0,0]"),
                    empty.replace("\"turn\":0", "\"turn\":0,\"oriented\":false"),
                    empty.replace("\"turn\":0", "\"turn\":0,\"angle\":0"),
                    empty.replace("\"params\":[]", "\"params\":[5,0]"),
                    empty.replace("\"params\":[5,0]", "\"params\":[5,-1]"),
                    empty.replace("\"ejected\":true", "\"ejected\":false"),
                    empty.replace("\"ejected\":true", "\"ejected\":1")}) {
                peer.send(bad);
                peer.expect("error");
            }
            peer.send(empty);
            assertEquals(JsonParser.parseString(empty).getAsJsonObject().get("board"), peer.expect("state").get("board"));
            peer.send("{\"type\":\"step\",\"revision\":0}");
            peer.expect("state");
            JsonObject readings = peer.expect("frame").getAsJsonObject("readings");
            assertFalse(readings.has("b"));
            assertEquals(0, readings.getAsJsonObject("c").get("charge").getAsDouble(), 1e-10);
            peer.send(empty.replace("\"type\":\"open\"", "\"type\":\"edit\",\"revision\":1")
                    .replace("\"ejected\":true", "\"ejected\":false")
                    .replace("\"NONE\"", "\"BATTERY\"").replace("\"params\":[]", "\"params\":[5,0]"));
            peer.expect("state");
            peer.send("{\"type\":\"step\",\"revision\":2}");
            peer.expect("state");
            assertEquals(5, peer.expect("frame").getAsJsonObject("readings")
                    .getAsJsonObject("b").get("voltage").getAsDouble(), 1e-6);
        }
    }

    @Test void aFailedIslandRollsBackTheWholeTickUntilRepaired() throws Exception {
        JsonObject invalid = JsonParser.parseString(CREATE).getAsJsonObject();
        invalid.getAsJsonObject("charges").addProperty("c", .002);
        invalid.addProperty("tick", 37);
        // A separate island drives two unequal ideal sources in parallel.
        for (int volts : new int[]{3, 5}) {
            var part = JsonParser.parseString("""
                    {"id":"v%d","model":"battery","x":12,"y":0,"z":36,"turn":0,"params":[%d,0],"pins":[0,36,24,36]}
                    """.formatted(volts, volts));
            var device = JsonParser.parseString("""
                    {"id":"v%d","kind":"BATTERY","params":[%d,0],"xz":[0,36,24,36]}
                    """.formatted(volts, volts));
            invalid.getAsJsonObject("board").getAsJsonArray("parts").add(part);
            invalid.getAsJsonArray("devices").add(device);
        }
        try (Peer peer = new Peer()) {
            peer.send(invalid.toString());
            JsonObject state = peer.expect("state");
            peer.send("{\"type\":\"step\",\"revision\":0}");
            assertTrue(peer.expect("error").get("message").getAsString().contains("ngspice"));
            assertEquals(state, peer.expect("state"));
            peer.send("{\"type\":\"run\",\"revision\":0,\"running\":true}");
            assertTrue(peer.expect("state").get("running").getAsBoolean());
            peer.expect("error");
            JsonObject paused = peer.expect("state");
            assertFalse(paused.get("running").getAsBoolean());
            assertEquals(state.get("tick"), paused.get("tick"));
            assertEquals(state.get("charges"), paused.get("charges"));
            JsonObject repair = JsonParser.parseString(CREATE).getAsJsonObject();
            repair.remove("charges");
            repair.addProperty("type", "edit");
            repair.addProperty("revision", 2);
            peer.send(repair.toString());
            assertEquals(state.get("charges"), peer.expect("state").get("charges"));
            peer.send("{\"type\":\"step\",\"revision\":3}");
            assertEquals(38, peer.expect("state").get("tick").getAsInt());
            assertEquals(.005 - .003 * Math.exp(-.05 / .101), peer.expect("frame").getAsJsonObject("readings")
                    .getAsJsonObject("c").get("charge").getAsDouble(), 1e-6);
        }
    }

    @Test void undoRestoresOnlyRemovedCapacitorsWithoutRewindingLiveChargeOrTime() throws Exception {
        JsonObject original = JsonParser.parseString(CREATE).getAsJsonObject();
        original.getAsJsonObject("board").getAsJsonArray("parts").add(JsonParser.parseString("""
                {"id":"removed","model":"capacitor_small","x":12,"y":0,"z":36,"turn":0,"pins":[0,36,24,36]}
                """));
        original.getAsJsonArray("devices").add(JsonParser.parseString("""
                {"id":"removed","kind":"CAPACITOR","params":[0.001,1],"xz":[0,36,24,36]}
                """));
        original.getAsJsonObject("charges").addProperty("removed", -.003);
        original.getAsJsonObject("charges").addProperty("c", 0);
        try (Peer peer = new Peer()) {
            peer.send(original.toString());
            JsonObject previous = peer.expect("state");
            JsonObject remove = JsonParser.parseString(CREATE).getAsJsonObject();
            remove.addProperty("type", "edit");
            remove.addProperty("revision", 0);
            remove.remove("charges");
            peer.send(remove.toString());
            assertFalse(peer.expect("state").getAsJsonObject("charges").has("removed"));
            peer.send("{\"type\":\"step\",\"revision\":1}");
            JsonObject live = peer.expect("state");
            peer.expect("frame");
            double solved = live.getAsJsonObject("charges").get("c").getAsDouble();
            assertTrue(solved > 0);
            original.addProperty("type", "edit");
            original.addProperty("revision", 2);
            original.add("restore", previous.get("charges"));
            peer.send(original.toString()); // Ambiguous full reset plus restore.
            peer.expect("error");
            assertEquals(live, peer.expect("state"));
            original.remove("charges");
            peer.send(original.toString());
            JsonObject restored = peer.expect("state");
            assertEquals(live.get("tick"), restored.get("tick"));
            assertEquals(-.003, restored.getAsJsonObject("charges").get("removed").getAsDouble());
            assertEquals(solved, restored.getAsJsonObject("charges").get("c").getAsDouble());
        }
    }

    @Test void rejectsConflictingAndInvalidLocksWithoutChangingTheBoard() throws Exception {
        try (Peer peer = new Peer()) {
            peer.send(CREATE);
            JsonObject state = peer.expect("state");
            for (String bad : new String[]{"\"locked\":true,\"oriented\":true",
                    "\"locked\":true,\"pivot\":[1,1]", "\"oriented\":true,\"pivot\":[1,1]",
                    "\"oriented\":1", "\"rigid\":1", "\"pivot\":[1]", "\"pivot\":[1,2,3]",
                    "\"pivot\":[0,1000001]", "\"pivot\":[1,\"0\"]", "\"angle\":-1000001",
                    "\"angle\":1e999", "\"ejected\":true"}) {
                peer.send(CREATE.replace("\"type\":\"open\"", "\"type\":\"edit\",\"revision\":0")
                        .replace("\"model\":\"resistor\"", "\"model\":\"resistor\"," + bad));
                peer.expect("error");
                assertEquals(state, peer.expect("state"));
            }
        }
    }

    @Test void staticFilesAndOriginCheck() throws Exception {
        Path dist = Files.createDirectory(temp.resolve("dist"));
        Files.writeString(dist.resolve("index.html"), "web-app");
        Files.writeString(dist.resolve("solver.wasm"), "wasm");
        Files.writeString(temp.resolve("secret"), "no");
        Files.createSymbolicLink(dist.resolve("link"), temp.resolve("secret"));
        String root = "http://127.0.0.1:" + server.port();
        assertEquals("web-app", get(root + "/").body());
        assertEquals("application/wasm", get(root + "/solver.wasm?v=1").headers().firstValue("content-type").orElseThrow());
        assertEquals(404, get(root + "/%2e%2e/secret").statusCode());
        assertEquals(404, get(root + "/link").statusCode());
        var request = HttpRequest.newBuilder(URI.create(root + "/ws")).header("Origin", "https://elsewhere.test").build();
        assertEquals(403, http.send(request, HttpResponse.BodyHandlers.ofString()).statusCode());
    }

    private HttpResponse<String> get(String url) throws Exception {
        return http.send(HttpRequest.newBuilder(URI.create(url)).build(), HttpResponse.BodyHandlers.ofString());
    }
}
