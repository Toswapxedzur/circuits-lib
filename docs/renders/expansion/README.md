# CircuitsLib expansion

[Open the comparison book](expansion.pdf) · [View the 24 samples](overview.png)

Choose a part on the first page of the PDF to see its options. **All 24 parts** returns to the index. The number identifies the part and the letter identifies a drawing. For example, 13G is the optical interrupter with two upright windows. The sample letters carry no ranking or approval.

The [6688 collection](../6688/README.md), [magnetics](../magnetics/README.md), [power components](../power/README.md) and [model crossing](../crossing/README.md) already have comparison sheets. This expansion adds 24 proposed parts. Twelve have eight options, nine have four and three have two. The smaller sets cover familiar packages, mounting choices and port orientations.

| Sheet | Parts and number of options | State comparisons |
| --- | --- | --- |
| [Controls](controls.png) | 01 Knife switch (8), 02 Limit switch (8), 03 Rocker switch (4), 04 Rotary selector (4) | [Switch positions](controls.gif) · [First](controls-start.png) · [Second](controls-end.png) |
| [Power](power.png) | 05 Coin cell (4), 06 9 V battery (4), 07 USB power input (2), 08 DC barrel jack (2) | |
| [Electronics](electronics.png) | 09 Inductor (8), 10 Variable capacitor (8), 11 Bridge rectifier (4), 12 Quartz crystal (2) | |
| [Sensors](sensors.png) | 13 Optical interrupter (8), 14 PIR motion sensor (8), 15 Ultrasonic sensor (4), 16 Water sensor (4) | |
| [Motion](motion.png) | 17 Servo (8), 18 Water pump (8), 19 Winch (8), 20 Conveyor (8) | [Servo and conveyor](motion.gif) · [First](motion-start.png) · [Second](motion-end.png) |
| [Instruments](instruments.png) | 21 Oscilloscope (8), 22 Signal generator (8), 23 Pulse counter (4), 24 Compass (4) | [Needle deflection](instruments.gif) · [First](instruments-start.png) · [Second](instruments-end.png) |

## Owner selections

[Selected artwork](selected.png) · [Alternate positions](selected.gif) · [Editable selection](picks.py)

| Group | Artwork retained |
| --- | --- |
| Controls | 01 C with D’s T-handle and C’s seven-unit contact spacing, 02 D, 03 B, 04 D |
| Power | 05 B, 08 A. The 9 V battery (06) is deferred. USB input (07) has no selection. |
| Electronics | 09 H, 10 F, 11 C with a solid centre, 12 B |
| Sensors | 13 F, 14 C, 15 A, 16 D |
| Motion | 17 B and F for different servo types or capacities, 18 H, 19 A. The conveyor (20) is deferred. |
| Instruments | 21 A, 22 B, 23 A, 24 A |

These are art choices. Some may never enter the game. Servo ratings and the assignment of B and F to capacities remain open. The current priority is [lighting and optics](../optics/README.md). The owner plans a complete kinetic system later, including trains and cars, with helicopters and planes if feasible. The movement studies here are examples for that future work. No vehicle or mechanism is required for this lighting pass.

Run `sh docs/renders/expansion/render.sh picks` for the selection alone. It preserves the original drawings and comparison book.

## Drawing and verification

[studies.py](studies.py) maps each number to a drawing module, board and camera. For example, the servo uses [servo_a.py](servo_a.py) for A–D and [servo_e.py](servo_e.py) for E–H. A smaller set uses one file such as [coin.py](coin.py). Each module defines the names, geometry and surface artwork. The board, studs and sockets reuse the existing library.

The 1 × 3 strip has two snaps. The 2 × 3 panels have either three in front or four at the corners. All 138 options are visual studies. The 44 alternate poses share their primary view's framing. The GIFs alternate between endpoints. The displays, load, controls, pin assignments and instrument readings illustrate appearance only. Electrical behaviour, clearance throughout motion and interactions with adjacent parts remain open for integration.

From the repository root on Mini2 with JDK 21 and the display distribution available, run the following. The PDF step uses ReportLab.

```sh
sh docs/renders/expansion/render.sh
python3 -B docs/renders/expansion/book.py
```

For one sheet, append its title to the first command, for example `Motion`. Run the full set before binding the book. [Expansion.java](Expansion.java) renders at 11 pixels per model unit and records the coordinates used by [book.py](book.py). Intermediate models and textures stay under `display/build/expansion`. Generation checks box alignment, dimensions, mounting contact, solid overlap, distinct geometry and changed poses. The renderer checks for clipping. Angled faces also need visual inspection.
