# CircuitsLib — Java 21 / Gradle

> 🤖 **AI protocol:** Read `programme/package-info.md` + `../package-info.md` first. Update this file when the project changes. Never delete without owner consent.

- **Type:** Java 21 Gradle multi-module (`physics`, `core`, `protocol`, `client`, `server`, `display`). Snap-Circuits style educational circuit sandbox: 2D + 3D (libGDX) editors over an electrical core (`core/…/logic/ServerCircuit`).
- **Electrical solver** — Both editors use ngspice via JNA. Each tick runs a transient and carries capacitor charge into the next tick. The loader checks `NGSPICE_LIB`, the [bundled native library](core/src/main/resources/package-info.md), then the system installation. Missing libraries, unsupported elements and failed solves zero node voltages and branch currents for that tick.
- **Build and test** — Run `./gradlew build` with JDK 21. All six modules use JUnit Jupiter.
- **Repository** — [Toswapxedzur/circuits-lib](https://github.com/Toswapxedzur/circuits-lib). Use the assigned checkout and branch for changes.
- **Agent context:** `AGENTS.md` points to `~/Desktop/agentic/`; `.claude/settings.json` and `.codex/hooks.json` use the shared context hook. Canonical project memory is `~/Desktop/agentic/project-memory/CircuitsLib/INDEX.md`, with exact long specifications in its indexed archive.
