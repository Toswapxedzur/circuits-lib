# CircuitsLib — Java 21 / Gradle

> 🤖 **AI protocol:** Read `programme/package-info.md` + `../package-info.md` first. Update this file when the project changes. Never delete without owner consent.

- **Type:** Java 21 Gradle multi-module (`physics`, `core`, `protocol`, `client`, `server`, `display`). Snap-Circuits style educational circuit sandbox: 2D + 3D (libGDX) editors over an electrical core (`core/…/logic/ServerCircuit`).
- **Web editor** — [web/](web/README.md) contains the dark-only, full-screen snap board and schematic editor. The [selected artwork](web/art/README.md) supplies the 79-entry 3D catalog used by Power lab and Complete kit. Local ngspice runs in a WebAssembly worker with offline caching. The Java WebSocket service provides optional native and shared rooms. The browser ports the planar solver and uses Jolt WASM for 3D rigid bodies and stud hinges. Build with Node 22.12+ using `cd web && npm ci && npm run build && npm test`, then use `./gradlew :server:runWeb` from the repository root.
- **Desktop electrical solver** — Both desktop editors use ngspice via JNA. Each tick runs a transient and carries capacitor charge into the next tick. The loader checks `NGSPICE_LIB`, the [bundled native library](core/src/main/resources/package-info.md), then the system installation. Missing libraries, unsupported elements and failed solves zero node voltages and branch currents for that tick.
- **Build and test** — Run `./gradlew build` with JDK 21. All six modules use JUnit Jupiter.
- **Repository** — [Toswapxedzur/circuits-lib](https://github.com/Toswapxedzur/circuits-lib). Use the assigned checkout and branch for changes.
- **Agent context:** `AGENTS.md` points to `~/Desktop/agentic/`; `.claude/settings.json` and `.codex/hooks.json` use the shared context hook. Canonical project memory is `~/Desktop/agentic/project-memory/CircuitsLib/INDEX.md`, with exact long specifications in its indexed archive.
