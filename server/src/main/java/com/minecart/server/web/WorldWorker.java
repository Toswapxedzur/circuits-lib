package com.minecart.server.web;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import com.google.gson.Strictness;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.time.Duration;
import java.util.Map;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.FutureTask;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

/** One lazy Node worker per simulation executor. Only Java holds the room checkpoints. */
final class WorldWorker implements AutoCloseable {
    private static final Gson JSON = new GsonBuilder().setStrictness(Strictness.STRICT).create();
    private final ProcessBuilder launch;
    private final Duration timeout;
    private Process process;

    WorldWorker() {
        this(new ProcessBuilder("node", "--import", "tsx", "scripts/worldServer.ts")
                .directory(Path.of(System.getProperty("circuitslib.web", "web")).toFile())
                .redirectError(ProcessBuilder.Redirect.INHERIT), Duration.ofSeconds(4));
    }

    WorldWorker(ProcessBuilder launch, Duration timeout) {
        this.launch = launch;
        this.timeout = timeout;
    }

    static final class Failed extends RuntimeException {
        Failed(Throwable cause) {
            super("World simulation worker failed", cause);
        }
    }

    record Plan(JsonObject runtime, JsonArray devices, JsonObject released) {}

    Plan compute(String room, JsonObject board, JsonObject runtime, JsonObject previous,
                 Map<String, WebCircuit.Reading> readings, boolean physics) {
        return compute(room, board, runtime, previous, readings, physics, false);
    }

    Plan compute(String room, JsonObject board, JsonObject runtime, JsonObject previous,
                 Map<String, WebCircuit.Reading> readings, boolean physics, boolean sample) {
        JsonObject request = new JsonObject();
        request.addProperty("room", room);
        request.add("board", board);
        if (sample) request.addProperty("sample", true);
        if (runtime != null) request.add("runtime", runtime);
        if (previous != null) request.add("previous", previous);
        if (readings != null) request.add("readings", JSON.toJsonTree(readings));
        if (physics) request.addProperty("physics", true);
        JsonObject reply = call(request);
        if (!reply.has("runtime") || !reply.get("runtime").isJsonObject()
                || !reply.has("devices") || !reply.get("devices").isJsonArray()) {
            if (!reply.has("error")) close();
            throw new Failed(new IOException("World simulation did not return a plan"));
        }
        return new Plan(reply.getAsJsonObject("runtime"), reply.getAsJsonArray("devices"),
                reply.getAsJsonObject("released"));
    }

    void dispose(String room) {
        if (process == null || !process.isAlive()) return;
        JsonObject request = new JsonObject();
        request.addProperty("room", room);
        request.addProperty("dispose", true);
        try {
            if (!call(request).has("ok")) close();
        } catch (Failed ignored) {
            // Losing a cache must not interrupt channel teardown. call() killed the worker.
        }
    }

    JsonObject call(JsonObject request) {
        try {
            if (process == null || !process.isAlive()) process = launch.start();
            Process child = process;
            // Include a blocked pipe write in the deadline. Never read a late reply
            // as the response to a different room's request.
            var exchange = new FutureTask<>(() -> {
                var writer = child.outputWriter(StandardCharsets.UTF_8);
                writer.write(JSON.toJson(request));
                writer.newLine();
                writer.flush();
                String line = child.inputReader(StandardCharsets.UTF_8).readLine();
                JsonObject response = JSON.fromJson(line, JsonObject.class);
                if (response == null) throw new IOException("No world simulation response");
                return response;
            });
            Thread.startVirtualThread(exchange);
            return exchange.get(timeout.toMillis(), TimeUnit.MILLISECONDS);
        } catch (IOException | ExecutionException | TimeoutException | InterruptedException failure) {
            close();
            if (failure instanceof InterruptedException) Thread.currentThread().interrupt();
            throw new Failed(failure);
        }
    }

    @Override public void close() {
        if (process != null) {
            process.destroyForcibly();
            process = null;
        }
    }
}
