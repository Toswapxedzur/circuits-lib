# Java simulation server

The editor can run ngspice in a browser worker or connect to the Java service. A private cloud session and a shared room both run the existing Java `ServerLevel` and native ngspice. The server is independent of the desktop TCP server.

## Local use

Use Java 21. From the repository root, build the editor once if you want Java to serve it directly.

```sh
(cd web && npm ci && npm run build)
./gradlew --max-workers=3 :server:runWeb
```

Open [the editor](http://127.0.0.1:4876/). For development, run `npm run dev` from `web/` alongside Java and open [Vite](http://127.0.0.1:4875/). Vite proxies `/api` and `/ws` to Java, so a production editor build is optional during development. Java loads the committed terminal metadata at build time. Rebuild Java after changing `web/src/geometry/metadata.json`.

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

Connect to `/ws` and send one JSON object per text message. The editor types are in [types.ts](src/types.ts). [devices(board)](src/board.ts) expands a board into terminal coordinates, electrical kinds and numeric parameters. The server validates the expansion against the board and committed model pins. In 3D the browser supplies solar shade and optional optical paths on sensor devices. The server checks the sensor model, background level, source roles, unique IDs and weights in [0, 1] for up to 32 sources per sensor. It trusts the client for geometric visibility. Native ngspice determines which emitters are powered and returns the applied light level in sensor readings. The protocol accepts no raw SPICE commands or netlists.

| Client type | Fields and effect |
| --- | --- |
| `open` to create | Send `shared`, `board`, `devices`, `running`, optional `charges` in coulombs, `lights`, `speed` and `tick`. Defaults are zero charge and tick 0. The server returns a random 32-hex-character room code and revision 0. |
| `open` to join or reconnect | Only `room` and the matching `shared` flag are needed. The saved server state wins. A missing room never creates a new one. Use a new socket to switch rooms. |
| `edit` | Send `revision`, `board`, `devices` and `running`. Capacitors keep their solved charge by part ID, and ticks continue. An explicit `charges` map replaces the charges and sets the tick to optional `tick` or 0. Use an empty map for reset. |
| `run` | Send `revision` and `running`. Pausing keeps the last readings and advances no time. |
| `presence` | Share normalized pointer coordinates and a selected part ID in a live room. |
| `speed` | Supply a revision and a speed of 0.25, 0.5, 1, 2 or 4. Each step advances 50 ms. |
| `step` | Send `revision` while paused. Advance exactly one 50 ms tick and stay paused. |

For undo and redo, an `edit` may include a `restore` map keyed by capacitor ID with charge in coulombs. Only capacitors added back by this edit receive those values. Existing capacitors keep their live charges, and the tick stays unchanged. An edit containing both `restore` and `charges` is rejected.

Only schematic parts in 2D accept `angle`, `oriented` or `pivot`. A part may have just one active lock among `locked`, `oriented` and `pivot`. Only a 3D battery holder accepts `ejected`. An empty holder keeps its settings on the board and sends its device as `kind: "NONE"` with `params: []`.

Each command after opening may include a unique `requestId` matching `[a-zA-Z0-9_-]{1,64}`. Send one outstanding command at a time. Only a matching accepted state acknowledges it. Queue later changes locally until that reply. A peer membership update can carry the same revision without acknowledging the outstanding command.

| Server type | Response |
| --- | --- |
| `state` | Includes `room`, `shared`, `peers` including self, `revision`, `board`, `running`, `charges`, `tick`. Every accepted edit, run or step increments the revision once and broadcasts the new state to everyone, including the optional request ID. Joins and leaves broadcast state without changing revision. |
| `frame` | Includes `revision`, `tick`, `readings` keyed by device ID, and `ms` for elapsed simulation work. Current is positive from start to end in amperes. Voltage is start minus end in volts. Capacitors include `charge`. Transistors use the collector edge. A step broadcasts state then frame. Running ticks send only frames. A join or run change can replay the last frame without advancing time. A board edit clears old readings. |
| `error` | Includes `message`. A stale revision, invalid edit or step while running returns an error followed by the current state to that client, without a request ID. Discard pending edits and resynchronize before trying again. Failed opens return only an error. |

If ngspice fails on any connected component, the server rolls back the whole tick, including capacitor charges, and sends no frame for that attempt. A failed manual step returns an error and unchanged state to the caller. During continuous simulation the server pauses, advances the revision once and broadcasts the error and paused state to all peers. Correct the circuit before stepping or resuming.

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
