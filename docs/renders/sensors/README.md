# Sensor studies
The four modules describe the parts above the existing BC3b base. Each defines
`NAMES` (eight short display names in A–H order), and `draw(b, v)`, v = 0..7.

- b.box(x,y,z,w,h,d,material, **faces) places an axis-aligned cuboid centered on x,z, bottom y. Use whole units. One dimension can be zero for a double-sided sheet. For top art use up=..., for front use south=..., also north/east/west/down. Camera at (+23,+100,+100), front is +z. Board top y=4, x from -16.5 to 16.5, z from -4.5 to 4.5, studs at x ±12 z0. Keep the component within x ±9.5, z ±8.5, top y ≤20. Avoid coincident exposed surfaces. Prefer integer y, half unit x,z bounds.
- Materials are names steel, iron, copper, gold, cream, white, black, blue, teal, red, amber, green, glass. Each is a shaded 7-colour palette from 0 darkest to 6 brightest. Glass is translucent pale cyan. A custom material may instead be a space-separated string of 7 RRGGBB or RRGGBBAA colours in that order.
- All faces get default directional shading per material. For hand-painted overrides, pass a face as a list of upright digit strings, or one whitespace-separated string of rows (top view goes back to front, front view top to bottom). '.' preserves default. To mix colours pass a tuple (rows, dict) mapping extra letters to 6 or 8 digit hex strings. Example b.box(0,4,0,5,2,3,'cream',up=('..x.. .xxx. ..x..',{'x':'852932'}),south='55543 33322').

## Preview set

[Photoresistors](photo.png) · [Thermistors](thermo.png) · [Reed switches](reed.png) · [Touch sensors](touch.png) · [All 32 from above](top.png)

Run `sh docs/renders/sensors/render.sh` from the checkout root on macOS with JDK 21, Python 3 and a graphical session. Prepare the existing display libraries with `./gradlew --max-workers=3 :display:installDist` first if absent. The renderer uses a hidden OpenGL window. The angled sheets use 18 pixels per unit with elevation adjusted per family. The overhead comparison uses 11 pixels per unit throughout.

The yellow resistor boards and lime switch boards reuse the BC3b drawing with B studs and A sockets. The short printed traces are part of the board art. These are static design studies. Wider housings can extend beyond the nine-unit strip. Check clearance, connections and moving geometry when developing a selection for use on the board. No device behaviour is included.

`compose.py` packs the four drawing modules into preview geometry and a separate texture set in `display/build/sensors/assets`. Keep each render set with its own textures because the study sprite names are local to that set.

## Series 02

[Photoresistors](simple/photo.png) · [Thermistors](simple/thermo.png) · [Reed switches](simple/reed.png) · [Touch sensors](simple/touch.png) · [Overhead](simple/top.png) · [Low angles](simple/profiles.png)

Use `sh docs/renders/sensors/render.sh --simple` with the same prerequisites. Artwork in `simple/` has its own outputs in `display/build/sensors/simple/assets`. The original studies and their letters remain separate.

The second set uses rectangular packages and the exposed elements of the real devices. Photoresistor E uses six oriented faces for a true 45° rotation. Photoresistor H has a single transparent pane spanning its recess. The reed contacts, thin leads, thermistor G's film and the folded touch contacts use zero-thickness, double-sided geometry. A sheet uses one zero extent in `b.box` and two opposing faces. It vanishes when seen perfectly edge-on. Printed pads share the underlying texture to avoid overlapping surfaces. For each module, `STOPS` gives the horizontal distance to the ends of the printed traces in A–H order.

These are design alternatives only. All use the two standard connectors and the same BC3b base. No electrical behaviour, motion or game assets changed.
