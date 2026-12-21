package com.minecart.server.web;

import com.google.gson.JsonObject;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

import static org.junit.jupiter.api.Assertions.*;

class WorldWorkerTest {
    @Test void reusesOneWorkerAndDiscardsBrokenPipesBeforeNextRequest() throws Exception {
        var launch = new ProcessBuilder("node", "-e", """
                const lines = require('node:readline').createInterface({ input: process.stdin })
                lines.on('line', line => {
                  switch (JSON.parse(line).type) {
                    case 'hang': return
                    case 'malformed': return console.log('{')
                    default: console.log(JSON.stringify({pid: process.pid}))
                  }
                })
                """);
        var input = new JsonObject();
        ProcessHandle last;
        try (var worker = new WorldWorker(launch, Duration.ofSeconds(1))) {
            var first = worker.call(input);
            assertEquals(first, worker.call(input));
            input.addProperty("type", "hang");
            var failure = assertThrows(WorldWorker.Failed.class, () -> worker.call(input));
            assertInstanceOf(TimeoutException.class, failure.getCause());
            input.remove("type");
            var restarted = worker.call(input);
            assertNotEquals(first, restarted);
            input.addProperty("type", "malformed");
            assertThrows(WorldWorker.Failed.class, () -> worker.call(input));
            input.remove("type");
            var recovered = worker.call(input);
            assertNotEquals(restarted, recovered);
            last = ProcessHandle.of(recovered.get("pid").getAsLong()).orElseThrow();
        }
        last.onExit().get(2, TimeUnit.SECONDS);
        assertFalse(last.isAlive());
    }
}
