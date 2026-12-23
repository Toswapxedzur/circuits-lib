# Java simulation server

The editor can run locally in a browser worker or connect to the Java service. Private cloud sessions and shared rooms run Java `ServerLevel` and native ngspice. Java owns the room checkpoints. For 3D rooms it starts one persistent [Node worker](scripts/worldServer.ts) that runs the same physics and optics code as the browser. The desktop TCP server runs independently.

## Local use

Use Java 21 and Node 22.12 or newer. Keep `node` on the server's PATH. Install the web dependencies, including the `tsx` development dependency, before running the server or its integration tests. To serve the editor directly from Java, run these commands from the repository root.

```sh
(cd web && npm ci && npm run build)
./gradlew --max-workers=3 :server:runWeb
```

Open [the editor](http://127.0.0.1:4876/). For development, run `npm run dev` from `web/` alongside Java and open [Vite](http://127.0.0.1:4875/). Vite proxies `/api` and `/ws` to Java, so a production editor build is optional during development. Restart Java after editing shared simulation code. Rebuild Java after changing the committed terminal metadata or ratings in `web/src/geometry/`.

Gradle configures the worker directory automatically. When launching Java directly, set the JVM property `-Dcircuitslib.web=/absolute/path/to/web` if the repository root is not the working directory. Keep the source, scripts and installed dependencies there. The worker starts on the first 3D room request and uses standard input and output, with no additional listening port.

| Setting | Default | Effect |
| --- | --- | --- |
| `:server:runWeb --args='4876'` | 4876 | HTTP and WebSocket port. Use 0 for a free port. |
| `CIRCUITSLIB_HOST` | 127.0.0.1 | Listen address |
| `CIRCUITSLIB_ROOMS` | `server/data/web/rooms` | Private [account library](ACCOUNTS.md) and read-only legacy room files. Relative paths resolve from `server/data/web`. |
| `CIRCUITSLIB_MAX_PARTS` | 2048 | Maximum number of parts in a board, with one device per part |
| `CIRCUITSLIB_MAX_BYTES` | 2097152 | Maximum size of a received UTF-8 JSON message, including fragmented messages |

Use positive integer limits. Set both limits high enough for the largest board and its expanded device list. The browser has its own import limits. The library must load at startup. See [bundled native platforms](../core/src/main/resources/package-info.md) for supported systems.

**Room codes grant access.** Anyone with the code for a shared room can read and edit it. A private code allows one simultaneous connection. Keep codes private. A room exists independently of a saved design. Guest cloud simulation uses temporary server memory.

This service defaults to loopback. For use beyond a trusted machine, put it behind an authenticated HTTPS/WSS proxy with connection, request and storage limits. Preserve the original Host and Origin on WebSocket upgrades. Browser requests must have a matching origin. Native clients can omit Origin. See [accounts and publications](ACCOUNTS.md) for the session API and storage limits. The standalone server does not terminate TLS. Run one process per data directory.

## Protocol

Connect to `/ws` and send one JSON object per text message. The editor types are in [types.ts](src/types.ts). Use [clientDevices(board)](src/board.ts) on the design alone to expand terminal coordinates, electrical kinds and numeric parameters. The server validates that expansion against the design and committed model pins. For 3D it independently computes the device list from the current physical state, including sunlight, optical paths, reed contacts, motor voltages and tripped components. Client-supplied visibility and link weights cannot override those calculations. Native ngspice determines which emitters are powered and returns applied light levels in sensor readings. The protocol accepts no raw SPICE commands or netlists.

| Client type | Fields and effect |
| --- | --- |
| `open` to create | Send `shared`, `board`, `devices`, `running`, optional `charges` in coulombs, `lights`, `runtime`, `speed` and `tick`. Defaults are zero charge and tick 0. The server returns a random 32-hex-character room code and revision 0. |
| `open` to join or reconnect | Only `room` and the matching `shared` flag are needed. The saved server state wins. A missing room never creates a new one. Use a new socket to switch rooms. |
| `edit` | Send `revision`, `board`, `devices` and `running`. Capacitors keep their solved charge by part ID, and ticks continue. An explicit `charges` map replaces the charges and sets the tick to optional `tick` or 0. Use an empty map for reset. |
| `run` | Send `revision` and `running`. Pausing freezes electrical and mechanical simulation between steps. A stopped checkpoint carries optional `frozen: true` in state and on open to preserve this across mode changes. |
| `presence` | Share normalized pointer coordinates and a selected part ID in a live room. Optional player data includes eye position (x, y, z), yaw, pitch, skin index (0–7) and flying status. These transient messages are coalesced at 20 Hz. |
| `speed` | Supply a revision and a speed of 0.25, 0.5, 1, 2 or 4. Each step advances 50 ms. |
| `step` | Send `revision` while paused. Advance exactly one 50 ms tick and stay paused. |

The [3D runtime](src/dynamics.ts) is a top-level field separate from `board`. It contains `bodies`, `rotors`, `reeds` and optional `tripped` maps keyed by part ID. Send a validated checkpoint only when creating a room or explicitly resetting it with an `edit` containing `charges`. Omit `runtime` on reset to initialize from the design. Ordinary edits reconcile the new design with the server's current poses and velocities. Joins, ordinary edits and playback commands reject supplied runtime.

For undo and redo, an `edit` may include a `restore` map keyed by capacitor ID with charge in coulombs. Only capacitors added back by this edit receive those values. Existing capacitors keep their live charges, and the tick stays unchanged. An edit containing both `restore` and `charges` is rejected.

For 3D parts, `studs` records each attached bottom socket by `pin`, design coordinates `x,y,z` and optional panel `boardId` and `under` face. The first entry defines the reference face. The original slab has no board ID. `yaw` adds radians to the quarter-turn `turn`. A panel's `panelOffset` moves its origin in X and Z while keeping its post addresses stable. A lead end can reference its own `face` or a part and top pin. Send the list from `clientDevices(board)`. The server derives per-terminal nodes independently. The worker checks geometry and connectivity before accepting a design.

Only schematic parts in 2D accept `angle`, `oriented` or `pivot`. A part may have just one active lock among `locked`, `oriented` and `pivot`. Only a 3D battery holder accepts `ejected`. An empty holder keeps its settings on the board and sends its device as `kind: "NONE"` with `params: []`.

A loose part sends `kind: "NONE"` with empty `xz` and `params` arrays. A loose or tripped capacitor retains its last committed charge. Its reading returns when it reconnects. Keep the stored charge if a frame omits that reading.

Each command after opening may include a unique `requestId` matching `[a-zA-Z0-9_-]{1,64}`. Send one outstanding command at a time. Only a matching accepted state acknowledges it. Queue later changes locally until that reply. A peer membership update can carry the same revision without acknowledging the outstanding command.

| Server type | Response |
| --- | --- |
| `state` | Includes `room`, `shared`, `peers` including self, `revision`, `board`, `running`, `speed`, `charges`, `tick` and the 3D `runtime` when applicable. Every accepted edit, run, speed change or step increments the revision once and broadcasts state to everyone, including the optional request ID. Membership changes preserve the revision unless a departure releases a pressed button. |
| `frame` | Includes `revision`, `tick`, `readings` keyed by device ID, `ms` for elapsed simulation work and the 3D `runtime` when applicable. Current is positive from start to end in amperes. Voltage is start minus end in volts. Capacitors include `charge`. Transistors use the collector edge. A step broadcasts state then frame. Running ticks send only frames. A join or run change can replay the last frame without advancing time. A board edit clears old readings. |
| `physics` | For initially stopped layouts without an explicit pause, the server sends updated `runtime` with the unchanged `revision` and `tick` as loose bodies move. Apply it only to the matching paused checkpoint. |
| `error` | Includes `message`. A stale revision, invalid edit or step while running returns an error followed by the current state to that client, without a request ID. Discard pending edits and resynchronize before trying again. Failed opens return only an error. |

Each 50 ms electrical step drives three 1/60 s physics steps. If the resulting pose or a tripped component changes the devices, Java solves once more from the same starting charge. The frame reports the result at the final pose, with only 50 ms of charge evolution. Paused motion runs independently of playback speed.

If ngspice or the world worker fails, the server rolls back the whole tick, including capacitor charges and physical state, and sends no frame for that attempt. A failed manual step returns an error and unchanged state to the caller. During continuous simulation the server pauses, advances the revision once and broadcasts the error and paused state to all peers. The server terminates a worker that fails to respond within four seconds and starts a replacement when needed.

The server serializes commands and solves on one worker. It targets 20 ticks per second. Large circuits and simultaneous rooms can reduce wall-clock throughput. Each step always advances simulation time by 0.05 s. Ignore frames from older revisions. The server disconnects slow receivers and connections with more than eight pending messages. Heartbeats run every 15 seconds. An unresponsive connection can hold its private slot until the 45-second read timeout.

New rooms live only in memory. Empty rooms pause and can reconnect for up to five minutes. The server retains at most 64 empty rooms and discards them all on restart. Existing legacy room files remain readable. Changes to a legacy session stay in memory and leave the old file untouched. Durable private storage uses the separate project API.

## Verification

Run the real socket integration tests from the repository root.

```sh
./gradlew --max-workers=3 :server:test --tests 'com.minecart.server.web.*'
```

With the server running, compare native results against the actual browser WASM solver using Node 22+. From `web/`, run the following command. The URL argument is optional.

```sh
npx tsx scripts/parity.ts ws://127.0.0.1:4876/ws
```

The script creates one private test room. It compares both demos, a transistor and a solar load, then checks 100 RC steps including an edit at tick 50. It reports the maximum absolute difference and fails on missing readings or a difference of 0.00001 or more. To isolate these saves from real work, start the test server with `CIRCUITSLIB_ROOMS="$(mktemp -d)"`.
