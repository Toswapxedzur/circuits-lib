# CircuitsLib web editor

Open [CircuitsLib](http://127.0.0.1:4876/) on Mini2. Home shows personal designs with whole-board previews, search, sorting, folders, favorites and trash. Hover a thumbnail to run an isolated preview. A fresh library starts empty. Use **New design** for a blank snap board or schematic, or import a file.

## Storage and branches

Guest designs stay in IndexedDB in this browser. On first use, the library copies older browser saves without altering the originals. A signed-in user can choose device or cloud storage per project and move a project from the **…** menu. Device projects are shared by anyone using this browser profile. Cloud projects have a local offline cache under the signed-in name. Changes retry on reconnect or on opening Home. Concurrent changes are preserved as separate copies. Export important work before clearing browser data. Account sessions and limits are in [Accounts](ACCOUNTS.md).

Select the branch beside the design name or press **B**. Each branch has its own autosaved work. **+** creates a branch from the current circuit, including unfinished edits. A commit records the board, components and environment. Select any commit to compare, branch there or restore as a new commit. Restore commits pending edits first. New branches, merges and restores start paused with fresh simulation state. Switch between existing branches to resume their separate state.

To merge, commit both branches, switch to the destination, then open **Merge**. Review the differences and choose a side for each conflict. If independent changes produce an impossible layout, choose a complete board. The merge commit retains both parents. The editor protects active, dirty and unmerged branches from deletion. **Design menu → All branches & history** exports the entire project without room access keys.

## Workshop

- **I** opens the instruments. Compare two probes, choose a visualization, record and replay readings, or export CSV or JSON. Heat estimates resistive loss and field markers show the local direction around a branch. Replay displays recorded readings over the live workbench. Pause local simulation to rewind to a recent sample. Loose-body motion is outside the electrical timeline.
- The rolling timeline holds up to 600 samples or 120,000 part-samples. An experiment holds up to 3,600 samples or 240,000 part-samples. Export before leaving a branch, switching projects or starting another recording.
- **Environment** controls temperature, sunlight, ambient illumination and loose-cell gravity. Temperature ranges from −40 to 125 °C and the modeled resistances use a shared 100 ppm/°C coefficient around 27 °C. Graphics options, camera bookmarks, keyboard shortcuts, part collections and reusable modules stay in this browser.
- **P** hides the editor controls for presentation. Press Escape to return. The design menu lets you reassign shortcuts.
- **Share or publish** creates a separate snapshot from a cloud design. Publish an unlisted link or a public design, tutorial, challenge or assignment. Select an author to browse their public work. Remix creates a device copy with attribution for public originals. Use **Community** to manage publications and review submissions. Use **Simulation → Live** for simultaneous editing.

## Optics

- A laser travels a total of 20 post spacings across its path. It stops at obstructions, reflects off mirrors, refracts through focusing lenses and divides at splitters. The ray model keeps 92% of power at a mirror, 94% at a lens and 90% across both outputs of a splitter. Each source traces up to 64 segments and drops paths below 0.1% power. Select an optical part to adjust it or drag the head to aim.
- A beam must hit the active area of a detector to drive it. Spotlights cast a soft cone up to 10 spacings away. Bulbs emit in all directions and LEDs favor the side facing out of the lens.
- The 3D solver tests sight lines against the board, posts and placed part geometry. It uses fixed envelopes for momentary buttons, excludes cosmetic rotation and does not track loose cells in flight. The **Shadows** switch affects rendering only.
- New photoresistors and photodiodes start with zero background light. Older parts retain their background setting. Reduce it if the sensor is already saturated. A solar panel combines its sunlight setting, shade and nearby sources. The percentages are normalized gameplay inputs.
- Each sensor samples up to 32 direct source paths. Each tick checks which sources draw over 0.1 mA in magnitude, then corrects changed illumination once from the same starting charge. Chains and feedback loops can take multiple ticks to settle.
- The renderer uses dim ambient light, normal emission, wider spill, ray-marched spotlight volumes and up to four local shadow maps with spotlights first. Contact shading and reflections are screen-space effects. Only the simulated optical paths drive sensors. Screen-space reflections are visual.

## Run from source

Use Node 22.12 or newer to build. The Java server uses JDK 21. From the repository root run

```sh
(cd web && npm ci && npm run build && npm test)
./gradlew --max-workers=3 build
./gradlew --max-workers=3 :server:runWeb
```

The standalone Java service listens on 127.0.0.1 port 4876 by default. It serves the contents of `web/dist` and accepts WebSocket connections at `/ws`. For development, run `npm run dev` in `web/` and open [Vite](http://127.0.0.1:4875/). Vite proxies the library API and server simulations to the Java service. The desktop launch tasks remain independent.

Local simulation also works with just the production files hosted at the root of a secure origin or localhost. Use `npm run preview` after building to try it on port 4877. Opening the HTML directly as a file will not work. There are no external font, mesh or solver requests.

## Choose where to simulate

| Mode | Execution | Storage and sharing |
| --- | --- | --- |
| Local | ngspice 45.2 in a WebAssembly worker | The browser stores this world on this origin. Wait for **Ready for offline use** in Simulation before disconnecting. |
| Cloud | Native ngspice in Java | Temporary private session with one connected client. Storage stays independent. |
| Live | Native ngspice in Java | Everyone with the link can edit and control playback. Open the invite and choose **Join**. |

Switching simulation keeps the same design, elapsed time and capacitor charge. Joining another live session creates an independent saved design once the invite is accepted. The physical editor runs in the browser in all modes. Shared rooms exchange committed edits. Concurrent edits use server revisions. A disconnected client can work on a local copy. Look for a recovered world if an unacknowledged board edit was interrupted. Only connected rooms run. See [server configuration and access limits](SERVER.md) before using a non-loopback network. Localhost links work on the same machine only.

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

The 3D drawer groups 82 entries by family, including rating variants. The 21 original IDs still work in schematics, saved worlds and desktop layout files. Use **Export** for boards containing new parts. A long wire mounts by its two ends and conducts at each top stud. The crank and fan need clearance to turn.

The analog meters use 0–6 V and 0–100 mA scales. Hover the moving scale or hold the meter for the signed value. The T resistor divides a 1,010 Ω track at its center contact. The generator models voltage proportional to crank speed. The microphone, tilt, reed, touch, vibration and IR controls use simulated inputs. A digit is set manually and the piezo acts as a resistive load. Audio modules, speaker, generic IC, blank plate and loose accessories are placeable models without audio or circuit behavior. The PNP uses the desktop NPN approximation.

[Selected art and regeneration](art/README.md) documents the offline model and texture intake. The [planar solver](PHYSICS2D.md) supports continuous poses and the four lock modes. [Bullet physics](PHYSICS3D.md) runs on a separate 60 Hz clock. Each browser simulates its own loose cell. Reloading an ejected holder launches it again.

## Verification

- `npm test` exercises placement, JSON and desktop import, electrical results, worker and room recovery, mesh packing, light selection, Bullet and Java planar fixtures.
- With the Java service running, `npm run parity` compares both ngspice backends using clear and blocked Optics lab circuits, Power lab, Complete kit, the original snap and schematic examples, transistor, solar panel and an edited RC circuit over 100 steps. It creates a private test room. A separate test server can use `CIRCUITSLIB_ROOMS` to isolate its files.
- In development, open [the worker benchmark](http://127.0.0.1:4875/benchmark.html) and [the renderer benchmark](http://127.0.0.1:4875/benchmark.html?render). The latter times 120 animation frame intervals after 30 warmup frames. Its mixed grids use synthetic readings to exercise lights, motors and shadows separately from solving. WebGL draws are instanced. Above 16 sources, each spatial cell retains up to 32 local lights.
- On Mini2 in Chrome the 17-part example took 7.2 ms median and 8.8 ms at the 95th percentile per warmed worker round trip. A 1920 × 1080 canvas averaged about 60 frames/s for the example and for grids of 100, 1,000 and 10,000 parts in the rendering benchmark. The 20 Hz electrical target depends on circuit topology. A native cold solve with 1,001 devices took about 665 ms.
- [Reference captures and reproduction steps](../docs/renders/README.md) cover the drawer, fan, mobile layouts and both physics paths.
