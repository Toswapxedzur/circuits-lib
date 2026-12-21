package com.minecart.server.web;

import com.google.gson.JsonObject;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import static com.minecart.server.web.LibraryApi.*;
import static com.minecart.server.web.WebCircuit.*;
import static io.netty.handler.codec.http.HttpResponseStatus.*;
import static java.nio.charset.StandardCharsets.UTF_8;

/** Accessed only on the library worker. Publications never read the private project document. */
final class DesignStore {
    private static final int MIB = 1024 * 1024;
    private static final String TOKEN = "[a-f0-9]{48}";
    private final Path projects;
    private final Path publications;
    private final Path submissions;
    private final int maxParts;

    DesignStore(Path root, int maxParts) {
        projects = root.resolve("projects");
        publications = root.resolve("publications");
        submissions = root.resolve("submissions");
        this.maxParts = maxParts;
    }

    Object apply(String action, JsonObject input, String user) throws IOException {
        if (action.equals("gallery")) {
            String author = input.has("author") ? string(input, "author").toLowerCase(Locale.ROOT) : null;
            return gallery(author, false);
        }
        if (action.equals("get")) return publication(input);
        if (user == null) throw new Problem(UNAUTHORIZED, "Sign in to continue.");
        if (!input.has("user") || !user.equals(string(input, "user")))
            throw new Problem(FORBIDDEN, "Account changed. Reload the editor.");

        return switch (action) {
            case "list" -> list(projects.resolve(user));
            case "save", "remove" -> changeProject(input, user, action.equals("remove"));
            case "publish" -> publish(input, user);
            case "mine" -> gallery(user, true);
            case "unpublish", "update", "submit", "submissions" -> changePublication(action, input, user);
            default -> throw new Problem(BAD_REQUEST, "Unknown action.");
        };
    }

    private Object changeProject(JsonObject input, String user, boolean remove) throws IOException {
        String id = designId(input);
        // Preserve case-sensitive IDs even on a case-insensitive file system.
        Path file = projects.resolve(user).resolve(HexFormat.of().formatHex(id.getBytes(UTF_8)) + ".json");
        long version = Files.exists(file) ? version(read(file)) : 0;
        if (version != version(input) || remove && version == 0) throw conflict();
        if (remove) {
            Files.delete(file);
            return Map.of("ok", true);
        }
        require(input.has("data") && input.get("data").isJsonObject());
        save(file, Map.of("id", id, "version", version + 1, "data", input.get("data")), 8 * MIB);
        return Map.of("version", version + 1);
    }

    private Object publish(JsonObject input, String user) throws IOException {
        JsonObject item = new JsonObject();
        String token = random(24);
        String id = designId(input);
        // A room code or another publication's capability must never become a public ID.
        require(!id.matches("(?i)[0-9a-f]{32}|[0-9a-f]{48}"));
        item.addProperty("id", id);
        item.addProperty("author", user);
        item.addProperty("token", token);
        item.addProperty("version", 1);
        item.addProperty("visibility", choice(input, "visibility", "public", "unlisted"));
        item.addProperty("permission", choice(input, "permission", "view", "interact", "edit"));
        item.addProperty("kind", choice(input, "kind", "design", "challenge", "lesson", "assignment"));
        String description = string(input, "description");
        require(description.length() <= 2000);
        item.addProperty("description", description);
        if (input.has("source")) {
            String source = string(input, "source");
            // An unlisted link can be used to make a private copy. It must not travel with a remix.
            if (source.matches(TOKEN) && Files.exists(file(source)) && isPublic(read(file(source))))
                item.addProperty("source", source);
        }
        item.add("board", board(input));
        save(file(token), item, 2 * MIB);
        return Map.of("token", token);
    }

    private JsonObject board(JsonObject input) {
        JsonObject board = input.getAsJsonObject("board");
        validateBoard(board, maxParts);
        return board;
    }

    private Object changePublication(String action, JsonObject input, String user) throws IOException {
        JsonObject item = publication(input);
        boolean owner = user.equals(string(item, "author"));
        String token = string(item, "token");
        Path answers = submissions.resolve(token);
        if (action.equals("unpublish")) {
            if (!owner) throw new Problem(FORBIDDEN, "Only the author can withdraw a publication.");
            Files.delete(file(token)); // Revoke access before removing any associated submissions.
            if (Files.isDirectory(answers)) {
                for (Path path : entries(answers)) Files.delete(path);
                Files.delete(answers);
            }
            return Map.of("ok", true);
        }
        if (action.equals("update")) {
            if (!"edit".equals(string(item, "permission"))) throw new Problem(FORBIDDEN, "Editing is disabled.");
            long version = version(item);
            if (version(input) != version) throw conflict();
            item.add("board", board(input));
            item.addProperty("version", version + 1);
            save(file(token), item, 2 * MIB);
            return Map.of("version", version + 1);
        }
        if (!"assignment".equals(string(item, "kind"))) throw new Problem(BAD_REQUEST, "Expected assignment.");
        Path answer = answers.resolve(user + ".json");
        if (action.equals("submit")) {
            save(answer, Map.of("author", user, "board", board(input)), 2 * MIB);
            return Map.of("ok", true);
        }
        if (owner) return list(answers);
        return Map.of("items", Files.exists(answer) ? List.of(read(answer)) : List.of());
    }

    private JsonObject publication(JsonObject input) throws IOException {
        String token = string(input, "token");
        if (!token.matches(TOKEN) || !Files.exists(file(token)))
            throw new Problem(NOT_FOUND, "Publication unavailable.");
        return read(file(token));
    }

    private Path file(String token) {
        return publications.resolve(token + ".json");
    }

    private static boolean isPublic(JsonObject item) {
        return "public".equals(string(item, "visibility"));
    }

    private Object gallery(String author, boolean mine) throws IOException {
        var items = new ArrayList<JsonObject>();
        for (Path path : entries(publications)) {
            JsonObject item = read(path);
            if ((mine || isPublic(item)) && (author == null || author.equals(string(item, "author"))))
                items.add(item);
        }
        return Map.of("items", items);
    }

    private static String designId(JsonObject input) {
        String id = string(input, "id");
        require(id.matches("[a-zA-Z0-9_-]{1,96}"));
        return id;
    }

    private static String choice(JsonObject input, String key, String... options) {
        String value = string(input, key);
        require(Set.of(options).contains(value));
        return value;
    }

    private static long version(JsonObject input) {
        return integer(input, "version", 0, Integer.MAX_VALUE);
    }

    private static Problem conflict() {
        return new Problem(CONFLICT, "This version is out of date. Reload or save a copy.");
    }

    private static JsonObject read(Path file) throws IOException {
        return JSON.fromJson(Files.readString(file), JsonObject.class);
    }

    private static List<Path> entries(Path directory) throws IOException {
        if (Files.notExists(directory)) return List.of();
        try (var stream = Files.list(directory)) {
            return stream.filter(p -> p.getFileName().toString().endsWith(".json")).sorted().toList();
        }
    }

    private static Object list(Path directory) throws IOException {
        var items = new ArrayList<JsonObject>();
        for (Path file : entries(directory)) items.add(read(file));
        return Map.of("items", items);
    }

    private static void save(Path file, Object item, int maxBytes) throws IOException {
        String json = JSON.toJson(item);
        long bytes = json.getBytes(UTF_8).length;
        if (bytes > maxBytes) throw new Problem(REQUEST_ENTITY_TOO_LARGE, "Item too large to save.");
        int count = 1;
        for (Path other : entries(file.getParent())) {
            if (file.equals(other)) continue;
            count++;
            bytes += Files.size(other);
        }
        if (count > 256 || bytes > 32 * MIB)
            throw new Problem(INSUFFICIENT_STORAGE, "Storage limit reached for this collection.");
        write(file, json);
    }
}
