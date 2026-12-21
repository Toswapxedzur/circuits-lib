# CircuitsLib web editor

Open [Power lab](http://127.0.0.1:4876/#demo) on Mini2 in a browser with WebGL 2 and WebAssembly. It opens a new editable copy of the 52-part circuit. Reopen a saved copy from **Worlds**. The [Complete kit](http://127.0.0.1:4876/#kit) example lays out all 79 entries for inspection.

![Power lab with the ammeter reading 74.09 mA](../docs/renders/power-lab.png)

- **Left** — Turn the dial beside the solar panel. Watch the motor slow and hover the voltmeter scale to read the voltage across it.
- **Center** — Click the green switch immediately left of the white fan. The ammeter above it drops from about 74 to 41 mA. The lower switch controls the lamp separately. Select the battery holder to eject or reinsert a cell.
- **Right** — Select the hand generator and drag its crank speed to zero. The spotlight, multicolor LED and laser lose power together. Restore the speed, drag a light head to aim it or select the LED to change hue.

**Worlds** also contains the smaller **Light & motion** example and the **Parallel lights** schematic.

## Optics lab

Open [Optics lab](http://127.0.0.1:4876/#optics) or choose **Worlds → Optics lab**. Select the striped photoresistor at the end of the red laser to see received light. Drag the red speaker into the gap halfway along the beam. Its housing stops the beam and the separate green LED goes out. Undo to restore it. Select the spotlight to adjust elevation and beam width, or drag either light head to aim it.

- Lasers stop at the first surface within 20 post spacings. Their impact must touch the active area of a detector to drive it. Spotlights cast a soft cone up to 10 spacings away. Bulbs emit in all directions and LEDs favor the side facing out of the lens.
- The 3D solver tests sight lines against the board, posts and placed part geometry. It uses fixed envelopes for momentary buttons, excludes cosmetic rotation and does not track loose cells in flight. The **Shadows** switch affects rendering only.
- New photoresistors and photodiodes start with zero background light. Older parts retain their background setting. Reduce it if the sensor is already saturated. A solar panel combines its sunlight setting, shade and nearby sources. The percentages are normalized gameplay inputs.
- Each sensor samples up to 32 direct source paths. Each tick checks which sources draw over 0.1 mA in magnitude, then corrects changed illumination once from the same starting charge. Chains and feedback loops can take multiple ticks to settle.
- The renderer uses dim ambient light, normal emission, wider spill, ray-marched spotlight volumes and up to four local shadow maps with spotlights first. Contact shading and reflections are screen-space effects. Reflected light does not drive sensors.

## Run from source

Use Node 22.12 or newer to build. The Java server uses JDK 21. From the repository root run

```sh
(cd web && npm ci && npm run build && npm test)
./gradlew --max-workers=3 build
./gradlew --max-workers=3 :server:runWeb
```

The standalone Java service listens on 127.0.0.1 port 4876 by default. It serves the contents of `web/dist` and accepts WebSocket connections at `/ws`. For development, run `npm run dev` in `web/` and open [Vite](http://127.0.0.1:4875/). Vite proxies server simulations to the Java service. The desktop launch tasks remain independent.

Local simulation also works with just the production files hosted at the root of a secure origin or localhost. Use `npm run preview` after building to try it on port 4877. Opening the HTML directly as a file will not work. There are no external font, mesh or solver requests.

## Choose where to simulate

| Mode | Execution | Storage and sharing |
| --- | --- | --- |
| Local | ngspice 45.2 in a WebAssembly worker | The browser stores this world on this origin. Wait for **Ready for offline use** in Simulation before disconnecting. |
| Server | Native ngspice in Java | A private room permits one connected client. The browser keeps the room key and a local snapshot. |
| Shared | Native ngspice in Java | Everyone with the link can edit and control playback. Open the invite and choose **Join**. |

Switching creates a copy with the same elapsed time and capacitor charge. Previous copies remain in Worlds. The physical editor runs in the browser in all modes. Shared rooms exchange committed edits. Concurrent edits use server revisions. A disconnected client can work on a local copy. Look for a recovered world if an unacknowledged board edit was interrupted. Only connected rooms run. See [server configuration and access limits](SERVER.md) before using a non-loopback network. Localhost links work on the same machine only.

The first offline cache contains about 24 MB of raw files, including the embedded ngspice worker and Bullet. Updates activate after previous tabs close. Browser data and caches may be cleared or evicted. Export worlds you want to keep. Web JSON stores board, configuration, charge, elapsed steps and run state, excluding room credentials. The 3D importer also reads desktop physical placement arrays. That format retains only models and matrices. Import infers dimensions starting at 8 by 8 and restores default settings. Desktop binary saves are separate.

## Controls

| Action | Mouse, touch or keyboard |
| --- | --- |
| Build a hand | **E** opens Parts. Select a model, then add left or right with **[** or **]**, or replace with **Enter**. Double-click to add on the right. Delete removes the held part while Parts is open. |
| Place | Select a card or use the arrow keys. Use **R** to rotate and **[** or **]** to change the anchored terminal. Click or tap a post. **Escape** returns to the cursor. |
| Edit | Select a part to edit values and locks. Drag to move. Use **R** to rotate and Delete to remove. Use Command or Control with **Z** for undo and add Shift for redo. Stacked parts need support. |
| Navigate | Drag empty space to orbit or pan the schematic. Shift-drag pans in 3D. Scroll or pinch to zoom. **F** fits. The cube menu offers top view, lighting and mouse capture for WASD flight. |
| Simulate | Space toggles playback with board focus. Pause to step by 50 ms. Reset clears time and stored charge. Drag a dial or slider, click a switch or hold a push button. Alt-drag moves a control by its body. |
| Wire a schematic | Drag from a terminal or use Wire. Hold Shift for a diagonal. Use Junction for an explicit tap. Alt-drag to detach. Set Motion in the inspector or switch a wire between rigid and flexible. |

## Kit behavior

The 3D drawer groups 79 entries by family, including rating variants. The 21 original IDs still work in schematics, saved worlds and desktop layout files. Use **Export** for boards containing new parts. A long wire mounts by its two ends and conducts at each top stud. The crank and fan need clearance to turn.

The analog meters use 0–6 V and 0–100 mA scales. Hover the moving scale or hold the meter for the signed value. The T resistor divides a 1,010 Ω track at its center contact. The generator models voltage proportional to crank speed. The microphone, tilt, reed, touch, vibration and IR controls use simulated inputs. A digit is set manually and the piezo acts as a resistive load. Audio modules, speaker, generic IC, blank plate and loose accessories are placeable models without audio or circuit behavior. The PNP uses the desktop NPN approximation.

[Selected art and regeneration](art/README.md) documents the offline model and texture intake. The [planar solver](PHYSICS2D.md) supports continuous poses and the four lock modes. [Bullet physics](PHYSICS3D.md) runs on a separate 60 Hz clock. Each browser simulates its own loose cell. Reloading an ejected holder launches it again.

## Verification

- `npm test` exercises placement, JSON and desktop import, electrical results, worker and room recovery, mesh packing, light selection, Bullet and Java planar fixtures.
- With the Java service running, `npm run parity` compares both ngspice backends using clear and blocked Optics lab circuits, Power lab, Complete kit, the original snap and schematic examples, transistor, solar panel and an edited RC circuit over 100 steps. It creates a private test room. A separate test server can use `CIRCUITSLIB_ROOMS` to isolate its files.
- In development, open [the worker benchmark](http://127.0.0.1:4875/benchmark.html) and [the renderer benchmark](http://127.0.0.1:4875/benchmark.html?render). The latter times 120 animation frame intervals after 30 warmup frames. Its mixed grids use synthetic readings to exercise lights, motors and shadows separately from solving. WebGL draws are instanced. Above 16 sources, each spatial cell retains up to 32 local lights.
- On Mini2 in Chrome the 17-part example took 7.2 ms median and 8.8 ms at the 95th percentile per warmed worker round trip. A 1920 × 1080 canvas averaged about 60 frames/s for the example and for grids of 100, 1,000 and 10,000 parts in the rendering benchmark. The 20 Hz electrical target depends on circuit topology. A native cold solve with 1,001 devices took about 665 ms.
- [Reference captures and reproduction steps](../docs/renders/README.md) cover the drawer, fan, mobile layouts and both physics paths.
