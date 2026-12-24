# CircuitsLib web editor

Open [CircuitsLib](https://circuit.blopybox.net/) or the [local editor](http://127.0.0.1:4876/) on Mini2. Home shows personal designs with whole-board previews, search, sorting, folders, favorites and trash. Hover a thumbnail to run an isolated preview. A fresh library starts empty. Use **New design** for a blank snap board or import a file. Existing schematics still open.

## Baseboards

Choose 8 × 5, 12 × 8, 16 × 9 or 24 × 14, or type the column and row counts. The default is a translucent 12 × 8 plate. Each side accepts 1–4,096 posts, up to 100,000 total. The live preview shows the plate and its finish. The 15 opaque finishes use the same colors as the rectangular component bases.

Click a plate with the cursor to edit it, or choose **Parts → Baseboard** to place another. A glued board has studs on top. A free board can have studs on both sides. **Both sides** makes a glued board free. Selecting **Glued** switches back to top studs. The cut grid toggles individual cells, rows or columns. The first post stays at the design origin during resizing. Clear occupied studs before removing them. Opposite faces have independent electrical connections. Each cable clip can use a different board or face. After the original plate is converted into a part, select it directly to change the size or finish.

### Connect boards

Drag the body of a part to pull at the point you grabbed. A free board can move or turn with it. Pulling hard can release a socket. Hold **M** before dragging to reposition a part directly. To reconnect a loose part, drag its socket near a stud and release, or use the terminal controls. Parts that drift past each other stay separate.

Choose an ordinary part and drag its preview around the blue stud. Aim the other end toward a post on either board. A green marker shows a seated terminal. A hollow ring shows an open terminal. With one post connected the part can swing. A second post on the same board fixes its angle. On separate boards each post remains a pivot, so a free board can turn while a glued board stays put.

Automatic alignment looks within **6 scene units** in 3D, half the spacing between studs. The distance is measured from the moving terminal, even when the pointer is farther away. The nearest fit that preserves existing connections wins. A movable board can turn around an earlier wire to accept a second one. Amber markers preview an adjustment. If the second end cannot fit, you can keep just the first pivot wherever the part clears its neighbors.

With the cursor (**0**), select a component and click a terminal marker. Click a stud within **one stud spacing** to connect or retarget it, choose **Disconnect** to release that terminal, or press **Esc** to cancel. Releasing the last terminal leaves a loose part. Select it again to reconnect. Long wires have mounting sockets at the ends and extra top posts for stacking.

Scroll to rotate continuously or drag around the pivot. Both snap near compatible studs. Open **Esc → Controls** to change wheel and trackpad rotation speed or turn off **Automatic snap**. These settings stay in this browser. Hold **Alt/Option** during a drag to skip assistance. Use **M** while dragging to reposition a board or lift a part for a new placement. You can also bring a board up to an open terminal.

## Placement settings

Open the sliders on a component in **Parts** or press **,** while holding it. **Equip** applies the settings to future placements. Editing an occupied hotbar slot saves its own preset in this browser. With all nine slots full, a newly configured part can still be held temporarily. LED colors change the lens and emitted light together.

Place an empty optical base and fit a mirror, lens or beam splitter. A panel or tube stand set to **Empty** accepts separate inserts. Select the fitted optic to change its settings or take it out. Preassembled optics remain available.

Hold the generator handle with the left mouse button for a steady 90 rpm. Repeated clicks drive it at a rate determined by the interval between clicks, up to 120 rpm. Voltage follows crank speed.

## Language

Choose **Automatic**, **English** or **简体中文** from the language control above sign-in on Home or in the editor’s **Design** menu. The choice applies immediately to open tabs on this site and stays in this browser. Search the parts drawer in either language. Design names, branch names and saved history remain as written.

Automatic selects Simplified Chinese for a Chinese browser language or a network registered in mainland China, Hong Kong, Macao or Taiwan. Other users see English. Without a network hint, the browser time zone supplies the regional fallback. The [site](deploy/README.md) checks address ranges locally without GPS, cookies or a third-party visitor lookup. A VPN or mobile carrier can change the inferred region.

## Storage and branches

Guest designs stay in IndexedDB in this browser. On first use, the library copies older browser saves without altering the originals. A signed-in user can choose device or cloud storage per project and move a project from the **…** menu. Device projects are shared by anyone using this browser profile. Cloud projects have a local offline cache under the signed-in name. Changes retry on reconnect or on opening Home. If two tabs or devices change the same branch differently, the later edit goes to a new branch such as `main-conflict-1` in the same project. Export important work before clearing browser data. Account sessions and limits are in [Accounts](ACCOUNTS.md).

Open **Esc → Branches** or press **B**. Each branch saves structural changes as you edit the circuit. Running the simulation, operating a switch or moving the camera leaves the saved design unchanged. **+** creates a branch from the current circuit, including unfinished edits. A commit records the board, components and environment. Select any commit to compare, branch there or restore as a new commit. Restore commits pending edits first. New branches, merges and restores start paused with fresh simulation state. Switch branches to open their saved designs.

To merge, commit both branches, switch to the destination, then open **Merge**. Review the differences and choose a side for each conflict. If independent changes produce an impossible layout, choose a complete board. The merge commit retains both parents. The editor protects active, dirty and unmerged branches from deletion. **Design menu → All branches & history** exports the entire project without room access keys.

## Workshop

- **I** opens the instruments. Compare two probes, choose a visualization, record and replay readings, or export CSV or JSON. The Heat overlay reports estimated resistive power loss and field markers show the local direction around a branch. Replay displays recorded readings over the live workbench. Pause local simulation to rewind to a recent sample. Loose-body motion is outside the electrical timeline.
- The rolling timeline holds up to 600 samples or 120,000 part-samples. An experiment holds up to 3,600 samples or 240,000 part-samples. Export before leaving a branch, switching projects or starting another recording.
- **Environment** controls temperature, sunlight, ambient illumination, air clarity, pressure, gravity, wind, water level and flow. Temperature ranges from −40 to 125 °C and the modeled resistances use a shared 100 ppm/°C coefficient around 27 °C. Graphics options, camera bookmarks, keyboard shortcuts, part collections and reusable modules stay in this browser.
- **Environment → Graphics → Open Bay** offers Morning, Sunset, Night, Mist, Rain and Snow. Choose **Horizon** for a low view of the mountains and islands, or use Fit to return to the board. Adjust cloud cover, the sea-glass pattern or weather motion. Plain backdrop keeps your chosen solid color. Presets are visual preferences in this browser. They leave the simulation's light, wind and water settings alone. An explicit World sun also directs the sky and reflections. The artwork comes from CircuitsLib Design’s Open Bay study at `f0b8c6c`.
- **Esc** opens the game menu. Select a setting and use **Esc** to go back a level. Back to game closes the menu. Quit world returns to the library. On touchscreens, tap the scene with two fingers or hold the cursor slot.
- **F1** toggles the inventory. **F2** pauses or resumes simulation for the whole room. Opening the menu leaves time alone. Step advances one tick while paused.
- **F4** picks one of the eight D4 characters from Design revision `0549791`. **F5** cycles first person, behind, front and side. The camera keeps the same player position. Live collaborators see your character when in view. Skins are saved in this browser and poses are transient.
- **P** hides the editor controls for presentation. Press Escape to return. The design menu lets you reassign shortcuts.
- **Share or publish** creates a separate snapshot from a cloud design. Publish an unlisted link or a public design, tutorial, challenge or assignment. Select an author to browse their public work. Remix creates a device copy with attribution for public originals. Use **Community** to manage publications and review submissions. Use **Simulation → Live** for simultaneous editing.

## Mechanics and environment

**Fitting parts**. Select a light, battery, shaft or rod and choose a compatible accessory from its popover, or pick one from Parts. Move near a marker to snap to the nearest clear fitting. The preview follows the pointer between sockets. Gray markers indicate a busy or blocked fit. The holder grips the sides of the light’s plate and turns with it. A fitted tree, guide or fibre carries the source color and brightness. Use **Tab** to cycle overlapping targets. Adapters fit optical ports, the tree fits a holder over a lamp or LED, and a battery cover keeps the cell in its tray. Remove the fittings before releasing the host as a loose body.

**Battery cases** start empty. Fit a 1.5 V cell into either bay for 1.5 V or fill both for 3 V. Remove the lid before adding or moving a cell. Previously saved fixed-voltage packs retain their ratings.

Drag a metal hook along a probe or light guide to slide it. Scroll while dragging to roll around the rod, or press **R** for a quarter turn. The hook keeps that setting until moved. Pull it clear and drop it to release it. A magnet can also slide and turn on a yellow plate set to steel. Loose tools fall and collide while time runs. Drag the point you want to hold, scroll to change depth away from mounts and release to let go. The maze probe has physical contact and no scoring circuit.

Select a 3D part and expand **Mechanical link**, **Body** or **Magnetism & flow**. Use **Environment → World → Show fields** to see drives and sampled fields. The [physics guide](PHYSICS3D.md) covers materials, release, linked shafts, fans, current trips, magnetic switches, water and the simulation limits.

## Optics

- All component emitters use the same [ray tracer](src/lightPaths.ts). At each intersection, reflected, transmitted and diffuse rays start at the actual hit point. A mirror reflects only the incident rays that clear its frame. Rays passing the edge continue straight. Poses include moving shutters, blades, lenses, mirrors, loose bodies and ejected cells.
- Select an emitter to see **Light output** as a percentage of rated output. **Brightness** multiplies the [electrical response](src/emitterPower.ts). Lamps and spotlights use terminal power divided by 0.5 W, or 0.3 W and 0.6 W for the 3 V and 6 V lamps. LEDs use forward current relative to 20 mA. The laser starts above 4 mA and reaches rated output at 20 mA. Drive saturates at twice rated output, or once for signal lenses. These are normalized circuit models. Relative flux at rated drive is 160 for a bulb, 48 for an LED, 40 for a spotlight and 1 for a laser.
- Adjust tint, emission angle and **Source half-width**. The lit area follows each part’s opening. Older designs keep their saved sizes, with emission limited to the physical opening. The spotlight uses its full 9 × 9 face by default. Its beam width is measured between opposite sides. Rays fill the corners and clear the recessed rim. The beam has soft edges, and an oblique surface stretches its footprint. Bulbs default to 360°, spotlights to 42° and LEDs to a 120° full width at half maximum. The laser's 0.5-unit core emits a pencil ray by default. Increasing the half-width beyond the core spreads the launch positions. Beam width adds divergence. A mirror returns 92% by default, a lens transmits 94% and a splitter divides 90% between its outputs. Glass uses Snell's law and interface reflections. Air extinction accumulates over successive legs in haze and fog.
- [Sampling](src/raySampler.ts) is deterministic. A broad source normally launches 1,024 directions with additional samples around optical windows, receivers and their virtual images. Overlapping proposals share the launch power. Dense boards divide the sample budget. A path can interact up to 16 times and terminates at the range, energy or queue limit. Very small targets can fall between samples. A sensor sums individual active-face hits through its color filter, using up to 32 electrical source links. One correction per solve means long feedback chains may take several ticks to settle.
- Solar panels sample the direct solar image at nine positions. Parallel sunlight entering optical windows also follows the tracer, including redirection to photodiodes and photoresistors. Ambient illumination and the direct sky shadow pass remain environmental inputs. The renderer accumulates scattering along the traced segments and surface hits, using half-float targets where supported. Screen-space reflections and contact shading are visual finishing passes. Graphics quality does not change detector readings.
- On dense displays the editor can reduce supersampling when frames consistently take too long. The chosen quality sets the ceiling. Resizing the window or changing quality resets the scale. The controls and board coordinates keep their size.
- Local simulation sends the traced light and detector colors with the solved pose. Moving optics on multi-core devices can trace independent sources in parallel against the complete scene. Mirror and lens placement previews run separately. Until the trace for the current placement is ready, the board shows the committed lighting. Preview rays never enter sensor feedback.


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

Switching simulation keeps the design, elapsed time, charge and physical checkpoint. Joining another live session creates an independent saved design once the invite is accepted. The browser draws the editor in every mode. Shared rooms exchange committed edits and authoritative motion. Concurrent edits use server revisions. A disconnected client can work on a local copy. Look for a recovered world if an unacknowledged board edit was interrupted. Only connected rooms run. See [server configuration and access limits](SERVER.md) before using a non-loopback network. Localhost links work on the same machine only.

The first offline cache contains about 33 MB of raw files, including the embedded ngspice worker and Jolt. Updates activate after a complete download. Open editors stay running. Choose **Reload to update** on the library screen to load a new release. For older installations stuck on cached HTML, open [/update.html](https://circuit.blopybox.net/update.html) while online. It opens the current application on the same origin without clearing local designs. Browser data and caches may be cleared or evicted. Export worlds you want to keep. Web JSON stores board, configuration, motion, trips, charge, elapsed steps and run state, excluding room credentials. The 3D importer also reads desktop physical placement arrays. That format retains only models and matrices. Import infers dimensions starting at 8 by 8 and restores default settings. Desktop binary saves are separate.

## Controls

| Action | Mouse, touch or keyboard |
| --- | --- |
| Inventory | **E** opens Parts. Search and press **Enter** to equip the first result. Hover over a part and press **1–9** to assign a slot. **0** returns to the cursor. Hold **Q** for a temporary cursor. |
| Place | Click a stud. Scroll for fine rotation or press **R** for a quarter turn and use **[** or **]** to change the anchored terminal. While placing or dragging, **R** or the wheel turns the part, group or cable end. **Tab** cycles available depths and Alt-scroll changes layers. Hold **M** and drag a straight wire to draw a run. |
| Edit | Drag a part to pull it. Hold **M** and drag to reposition. Drag a cable end to reconnect it. With an empty hand, Option/Alt-click picks a part and Option/Alt-drag copies it. With a part in hand, Option/Alt-click replaces a compatible part. |
| Select | Command/Ctrl-click toggles a part. Command/Ctrl-drag selects every part the box touches. Delete removes selected parts. Undo with Command/Ctrl + Z and redo with Command/Ctrl + Y. Group with Command/Ctrl + G and ungroup with Command/Ctrl + U. |
| Navigate | Left-drag empty space to look around in place and Alt-drag empty space to pan. The editor has a 50° vertical field of view. **WASD** moves horizontally. **Space** rises and **Shift** descends. Hold **Z** for a fixed 2× view. Release to return without moving the camera. On touchscreens hold the zoom button in the Camera menu. **F** focuses the selection or fits the board. **T** switches to top view. |
| Simulate | With board focus, **Enter** toggles playback in 3D. Legacy schematics use Space. Pause to step by 50 ms. Reset clears time, motion, trips and stored charge. |
| Wire a schematic | Drag from a terminal or use Wire. Hold Shift for a diagonal. Use Junction for an explicit tap. Alt-drag to detach. Set Motion in the inspector or switch a wire between rigid and flexible. |

## Kit behavior

The 3D drawer groups parts by family, including rating variants. The 21 original IDs still work in schematics, saved worlds and desktop layout files. Use **Export** for boards containing new parts. A long wire mounts by its two ends and conducts at each top stud. Leave room for the crank, fan, magnetic head, crossing barrier and optical stands to turn.

The analog meters use 0–6 V and 0–100 mA scales. Hover the moving scale or hold the meter for the signed value. The T resistor divides a 1,010 Ω track at its center contact. The generator models voltage proportional to crank speed. The reed responds to magnets and manual input. The microphone, tilt, touch, vibration and IR controls use simulated inputs. The PNP uses the desktop NPN approximation.

In 3D, open **Connections and physics → Pin layout** to wire the following simplified models. Connect **+** and **GND** to a supply of at least 1.5 V. Logic inputs go high at 1.5 V.

- The digit shows the selected number when powered. Raise BCD to use the four input pins weighted 1, 2, 4 and 8. Codes 10–15 blank the display. The IC computes A AND B. Raise INV for NAND.
- **Circuit sound** starts muted. Unmute for a local synthesized preview. The 32 Ω speaker clicks on voltage changes. The piezo buzzes under sustained positive voltage. Music, alarm and space sounds play manually or via PLAY, with ALT raising pitch. The radio offers three simulated stations. No broadcast or microphone access is used.
- The circuit samples at 20 Hz. Tone modules put a slow pitch-dependent voltage on OUT. The amplifier scales positive IN voltage up to its supply limit, with BOOST doubling gain. The recorder loops its latest second of positive IN samples after you release REC or stop manual recording. The monitor maps these voltages to pitch. Connect a load from OUT to GND to see the voltage drop and supply current change.

[Selected art and regeneration](art/README.md) documents the offline model and texture intake. The [planar solver](PHYSICS2D.md) supports continuous poses and the four lock modes. [Jolt physics](PHYSICS3D.md) uses 60 Hz mechanical steps. Reloading a design restores its loose parts.

### Physics kit

Choose **New design → Start with → Switch and gears** to run a motor and two meshing gears. Toggle the lime switch. Press **E** and filter by **Physics kit** to browse all 60 parts. Hover for a fitting hint, or open the sliders on the program board to choose a control mode. The [workbench guide](PHYSICS3D.md#building-a-working-assembly) covers gear spacing, supports, wiring, trains and simulation limits.

### New snap components

- **Pin layout · top view** follows a part through quarter turns. Read its pin labels before connecting a supply. The relay changes COM between NC and NO. The fuse and breaker open above 0.25 A by default. Clear the fault before replacing the fuse or resetting the breaker. Bell sound starts muted.
- **Instruments** includes a square-wave generator, a pulse counter, a compass and a two-channel oscilloscope. Select the scope to see the last four seconds sampled while selected. Its green case artwork is fixed. Use the inspector or the Instruments panel for live values. Auxiliary channels have their own probes and CSV rows.
- **Sensors** includes the following powered instruments and the new motion sensors. The upward color receiver splits incident light between R, G and B. The rangefinder traces invisible pulses and checks the return at its other window. It reports half the round trip in posts. A missing echo and a target at ten posts both give full output. The wind rotor measures flow along its shaft, coasts and reaches full output at 100 units/s. The pressure sensor maps 30–120 kPa to the supply range. Set atmospheric pressure under **Environment**. Air density affects drag and spin-up. Submerged wind and pressure probes stop reporting.
- **Motion** includes compact and heavy-duty servos with +, SIG and GND in that order. A signal between ground and supply commands 0–90°. The compact drive is faster and the heavy-duty drive tolerates more load. Both reuse the existing simulated drive ratings. Legacy Servo F keeps its original pin order and rotation direction.
- **Panels** offers horizontal, vertical and dual-axis stands. **Optics** includes dual-axis lens tubes. Both accept seven glass sizes from 6 to 24 pixels. Set pan and tilt by hand or power the stand and drive H or V. Large plates use four columns of posts. Removing an insert leaves the mount in place.
- A panel reflects the chosen fraction first. Opacity blocks that fraction of the remainder. Tint filters both paths. Set reflectivity to 100% for a mirror. Signed lens power ranges from −3 to +3. Zero is a flat window. The working focus is 96 model pixels divided by power.
- **Clear fibre** includes adapters, cable and compatible devices. Fit an adapter to each endpoint, select optical fibre and click the two sockets in either order. A collimator already has a socket. Drag a connected adapter to reroute that end, or hold **M** while dragging to move the fitting itself. **Fibre to** and **Fibre from** in the inspector can also fit both adapters and the cable in one step. Choose a 1–4 pixel jacket and **Fit length**. Each link is four pixels long. Sharp bends and unreachable fittings interrupt the path. Removing the lens tube preserves the assignment for reinsertion. Place a collimator on a single stud extender to raise the optical axis.
- The 3D view blends solved poses between updates. At normal speed this adds about 50 ms of display delay. On slower connections or heavily loaded boards, the delay adapts up to 160 ms at normal speed. At quarter speed a tick takes 200 ms. Pause and single-step show the solved pose. Loose parts and cables in a newly created, stopped layout can settle before the first run. An explicit pause freezes motion. The system reduced-motion preference disables these transitions.
- The 20 Hz circuit uses approximate component models. The inductor uses a 5 H winding with 25 Ω loss, the transformer approximates a 1∶2 AC step-up, and the crystal models shunt capacitance and loss without high-frequency resonance. The servo variants have different torque limits. The winch rotates its drum with a fixed hook. Pump flow requires submerged ports. The motion sensor checks moving objects in view. Cable routing checks length, self-spacing and board clearance but cannot avoid all obstructions. Light pickup and coupling are estimates.

The [render checks](../docs/renders/README.md#selected-expansion) show the assembled parts. [Expansion circuits](src/expansion.ts) and [fibre geometry](src/fibre.ts) run in both simulation modes. The test boards are outside the app.

## Verification

- `npm test` exercises placement, JSON and desktop import, electrical results, worker and room recovery, mesh packing, light selection, Jolt and Java planar fixtures.
- With the Java service running, `npm run parity` compares both ngspice backends using the fibre bench, waveform and winding transitions, clear and blocked Optics lab circuits, Power lab, Complete kit, the original snap and schematic examples, transistor, solar panel and an edited RC circuit over 100 steps. It creates a private test room. A separate test server can use `CIRCUITSLIB_ROOMS` to isolate its files.
- In development, open [the worker benchmark](http://127.0.0.1:4875/benchmark.html) and [the renderer benchmark](http://127.0.0.1:4875/benchmark.html?render). The latter times 120 animation frame intervals after 30 warmup frames. Its mixed grids use synthetic readings to exercise lights, motors and shadows separately from solving. WebGL draws are instanced. Above 16 sources, each spatial cell retains up to 32 local lights.
- On Mini2 in Chrome the 17-part example took 7.2 ms median and 8.8 ms at the 95th percentile per warmed worker round trip. A 1920 × 1080 canvas averaged about 60 frames/s for the example and for grids of 100, 1,000 and 10,000 parts in the rendering benchmark. The 20 Hz electrical target depends on circuit topology. A native cold solve with 1,001 devices took about 665 ms.
- [Reference captures and reproduction steps](../docs/renders/README.md) cover the drawer, fan, mobile layouts and both physics paths.
