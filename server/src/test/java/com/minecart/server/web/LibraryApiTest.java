package com.minecart.server.web;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import io.netty.handler.codec.http.DefaultHttpHeaders;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.*;

class LibraryApiTest {
    @TempDir Path temp;
    private WebServer server;
    private String origin;
    private final HttpClient http = HttpClient.newHttpClient();
    private static final String BOARD = """
            {"title":"Experiment","cols":8,"rows":8,"mode":"3d","parts":[]}""";
    private static final String SAVE = """
            "id":"test","version":%d,"data":{"history":["private"],"note":null}""";

    @BeforeEach void start() throws Exception {
        server = new WebServer(new InetSocketAddress("127.0.0.1", 0), temp.resolve("rooms"),
                temp.resolve("dist"), 16, 4096);
        origin = "http://127.0.0.1:" + server.port();
    }

    @AfterEach void stop() {
        server.close();
        http.close();
    }

    @Test void rateLimitsUseOnlyOneAddressFromAnEnabledLocalProxy() {
        var local = new InetSocketAddress("127.0.0.1", 4876).getAddress();
        var direct = new InetSocketAddress("192.0.2.1", 1234).getAddress();
        var headers = new DefaultHttpHeaders();
        String key = "X-Forwarded-For";
        assertEquals("127.0.0.1", LibraryApi.rateLimitAddress(local, headers, true));
        headers.set(key, "192.0.2.2");
        assertEquals("127.0.0.1", LibraryApi.rateLimitAddress(local, headers, false));
        assertEquals("192.0.2.1", LibraryApi.rateLimitAddress(direct, headers, true));
        assertEquals("192.0.2.2", LibraryApi.rateLimitAddress(local, headers, true));
        headers.add(key, "192.0.2.3");
        assertEquals("127.0.0.1", LibraryApi.rateLimitAddress(local, headers, true));
        headers.set(key, "192.0.2.2, 192.0.2.3");
        assertEquals("127.0.0.1", LibraryApi.rateLimitAddress(local, headers, true));
        headers.set(key, "2001:db8::1");
        assertEquals("2001:db8:0:0:0:0:0:1", LibraryApi.rateLimitAddress(local, headers, true));
    }

    private class Client {
        private String cookie = "";
        private String user;

        private HttpResponse<String> send(String body, String site, String mime) throws Exception {
            var builder = HttpRequest.newBuilder(URI.create(origin + "/api")).header("Content-Type", mime)
                    .POST(HttpRequest.BodyPublishers.ofString(body));
            if (site != null) builder.header("Origin", site);
            if (!cookie.isEmpty()) builder.header("Cookie", cookie);
            var response = http.send(builder.build(), HttpResponse.BodyHandlers.ofString());
            response.headers().firstValue("Set-Cookie").ifPresent(value -> {
                assertTrue(value.contains("HttpOnly") && value.contains("SameSite=Strict"));
                cookie = value.split(";", 2)[0];
            });
            return response;
        }

        JsonObject call(int status, String action, String fields) throws Exception {
            String body = "{\"action\":\"" + action + "\"" + (fields.isEmpty() ? "" : "," + fields) + "}";
            JsonObject input = JsonParser.parseString(body).getAsJsonObject();
            if (user != null && !input.has("user")) input.addProperty("user", user);
            var response = send(input.toString(), origin, "application/json");
            assertEquals(status, response.statusCode(), action);
            assertEquals("no-store", response.headers().firstValue("cache-control").orElseThrow());
            return JsonParser.parseString(response.body()).getAsJsonObject();
        }

        void signup(String name) throws Exception {
            user = call(200, "signup", credentials(name)).get("user").getAsString();
        }

        String publish(String visibility, String permission, String kind, String source) throws Exception {
            return call(200, "publish", """
                    "id":"test","visibility":"%s","permission":"%s","kind":"%s","description":"Step 1",
                    "board":%s,"source":"%s","history":["private"],"author":"forged"
                    """.formatted(visibility, permission, kind, BOARD, source)).get("token").getAsString();
        }
    }

    private static String credentials(String name) {
        return "\"username\":\"" + name + "\",\"password\":\"temporary fixture\"";
    }

    private static String token(String token) {
        return "\"token\":\"" + token + "\"";
    }

    @Test void originSessionAndAuthentication() throws Exception {
        var client = new Client();
        assertEquals(403, client.send("{}", null, "application/json").statusCode());
        assertEquals(403, client.send("{}", "https://example.org", "application/json").statusCode());
        assertEquals(415, client.send("{}", origin, "text/plain").statusCode());
        assertEquals(400, client.send("{}{}", origin, "application/json").statusCode());
        assertTrue(client.call(200, "me", "").get("user").isJsonNull());
        client.call(401, "save", SAVE.formatted(0));
        assertFalse(Files.exists(temp.resolve("rooms/library")));
        client.signup("Alice");
        assertEquals("alice", client.user);
        assertEquals(403, client.send("{\"action\":\"mine\"}", origin, "application/json").statusCode());
        client.call(403, "mine", "\"user\":\"bob\"");
        client.call(409, "signup", credentials("alice"));
        assertFalse(Files.readString(temp.resolve("rooms/library/accounts/alice.json")).contains("temporary fixture"));
        String old = client.cookie;
        assertTrue(client.call(200, "logout", "").get("user").isJsonNull());
        client.cookie = old;
        client.call(401, "list", "");
        client.call(401, "login", credentials("alice").replace("temporary", "different"));
        client.call(200, "login", credentials("alice"));
        assertNotEquals(old, client.cookie);
        client.call(403, "list", "\"user\":\"bob\"");
        client.call(403, "save", SAVE.formatted(0) + ",\"user\":\"bob\"");
        client.call(400, "save", SAVE.formatted(0).replace("test", "../other"));
    }

    @Test void privateProjectsAreDurableIsolatedAndVersioned() throws Exception {
        var alice = new Client();
        var bob = new Client();
        alice.signup("alice");
        bob.signup("bob");
        assertEquals(1, alice.call(200, "save", SAVE.formatted(0)).get("version").getAsInt());
        alice.call(409, "save", SAVE.formatted(0));
        assertEquals(2, alice.call(200, "save", SAVE.formatted(1)).get("version").getAsInt());
        assertTrue(bob.call(200, "list", "").getAsJsonArray("items").isEmpty());
        bob.call(409, "remove", "\"id\":\"test\",\"version\":2");
        bob.call(200, "save", SAVE.formatted(0).replace("private", "second"));
        server.close();
        start();
        alice.call(401, "list", "");
        alice.call(200, "login", credentials("alice"));
        var found = alice.call(200, "list", "").getAsJsonArray("items");
        assertEquals(1, found.size());
        assertEquals(JsonParser.parseString("{" + SAVE.formatted(2) + "}"), found.get(0));
        alice.call(409, "remove", "\"id\":\"test\",\"version\":1");
        alice.call(200, "remove", "\"id\":\"test\",\"version\":2");
        assertTrue(alice.call(200, "list", "").getAsJsonArray("items").isEmpty());
    }

    @Test void sharingIsExplicitRevocableAndIndependentOfPrivateHistory() throws Exception {
        var alice = new Client();
        var bob = new Client();
        var guest = new Client();
        alice.signup("alice");
        bob.signup("bob");
        alice.call(200, "save", SAVE.formatted(0));
        String hidden = alice.publish("unlisted", "view", "design", "");
        String visible = bob.publish("public", "edit", "challenge", hidden);
        assertTrue(guest.call(200, "gallery", "\"author\":\"alice\"").getAsJsonArray("items").isEmpty());
        assertEquals(1, alice.call(200, "mine", "").getAsJsonArray("items").size());
        var items = guest.call(200, "gallery", "").getAsJsonArray("items");
        assertEquals(1, items.size());
        assertFalse(items.toString().contains(hidden));
        assertFalse(items.toString().contains("private"));
        assertEquals("bob", items.get(0).getAsJsonObject().get("author").getAsString());
        String remix = alice.publish("public", "interact", "lesson", visible);
        assertEquals(visible, guest.call(200, "get", token(remix)).get("source").getAsString());
        String edit = ",\"version\":1,\"board\":" + BOARD.replace("Experiment", "Updated");
        guest.call(401, "update", token(visible) + edit);
        bob.call(403, "update", token(hidden) + edit);
        bob.call(403, "update", token(remix) + edit);
        alice.call(400, "update", token(visible) + edit.replace("\"parts\"", "\"room\":\"key\",\"parts\""));
        alice.call(400, "update", token(visible) + edit.replace("[]", "[{\"history\":[]}]"));
        String invalidPart = """
                [{"id":"r","model":"resistor","params":[-1],"x":0,"y":0,"z":0,"turn":0}]""";
        alice.call(400, "update", token(visible) + edit.replace("[]", invalidPart));
        assertEquals(2, alice.call(200, "update", token(visible) + edit).get("version").getAsInt());
        bob.call(409, "update", token(visible) + edit);
        assertTrue(guest.call(200, "get", token(visible)).toString().contains("Updated"));
        assertFalse(alice.call(200, "list", "").toString().contains("Updated"));
        bob.call(403, "unpublish", token(hidden));
        guest.call(200, "get", token(hidden));
        alice.call(200, "unpublish", token(hidden));
        guest.call(404, "get", token(hidden));
    }

    @Test void assignmentScopeAndResubmission() throws Exception {
        var teacher = new Client();
        var alice = new Client();
        var bob = new Client();
        teacher.signup("teacher");
        alice.signup("alice");
        bob.signup("bob");
        String key = token(teacher.publish("unlisted", "interact", "assignment", ""));
        alice.call(200, "submit", key + ",\"board\":" + BOARD);
        alice.call(200, "submit", key + ",\"board\":" + BOARD.replace("Experiment", "Final"));
        assertTrue(bob.call(200, "submissions", key).getAsJsonArray("items").isEmpty());
        bob.call(200, "submit", key + ",\"board\":" + BOARD);
        assertEquals(2, teacher.call(200, "submissions", key).getAsJsonArray("items").size());
        assertEquals(1, alice.call(200, "submissions", key).getAsJsonArray("items").size());
        assertFalse(teacher.call(200, "get", key).toString().contains("Final"));
        teacher.call(200, "unpublish", key);
        teacher.call(404, "submissions", key);
    }

    @Test void apiAllowsLargeProjectsButStaticAssetsCannotExposeThem() throws Exception {
        server.close();
        server = new WebServer(new InetSocketAddress("127.0.0.1", 0), temp.resolve("rooms"), temp, 16, 4096);
        origin = "http://127.0.0.1:" + server.port();
        var alice = new Client();
        alice.signup("alice");
        String payload = SAVE.formatted(0).replace("private", "circuit ".repeat(4096));
        alice.call(200, "save", payload);
        assertEquals(JsonParser.parseString("{" + payload.replace("\"version\":0", "\"version\":1") + "}"),
                alice.call(200, "list", "").getAsJsonArray("items").get(0));
        var request = HttpRequest.newBuilder(URI.create(origin + "/rooms/library/accounts/alice.json")).build();
        assertEquals(404, http.send(request, HttpResponse.BodyHandlers.ofString()).statusCode());
    }

    @Test void throttlesBeforeExcessiveAuthenticationWork() throws Exception {
        var client = new Client();
        client.signup("alice");
        for (int i = 0; i < 9; i++) client.call(409, "signup", credentials("alice"));
        client.call(429, "login", credentials("alice"));
        client.call(200, "me", "");
    }
}
