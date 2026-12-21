# Magnetic components

The owner selected [relay A, adjustable electromagnet C and solenoid H](trio.png) for the artwork. C is the [tilting broad blade](pivot-C.gif) from the pivot revision. Its 13 × 7 × 7 copper winding and broad steel pole faces move together around the axle at y = 12.5. The selected relay has a straight blade and the solenoid has a twin plunger with a common crosshead. This folder contains art and motion studies only.

## Adjustable electromagnets

[Head designs A–H](pivot.png) • [Animated tilt comparison](pivot.gif) • [Editable geometry](pivot.py)

The 1 × 3 strip and the two slotted axle caps stay still. The entire winding and iron core pitch as one rigid part. A proposed drag on the head aims the pole faces up or down and leaves the head at the chosen angle, independent of coil power. The loop uses the laser preview range of 25° down to 40° up. The final limits and controls are open.

The generator checks the swept volume of the head against the stationary mount. The head can extend beyond the front and back of the strip. Check nearby parts and stacked wires before integration. The art does not specify field strength or electrical behaviour.

## Original options

[Comparison book](magnetics.pdf) • [Relay motion](relay.gif) • [Solenoid motion](solenoid.gif)

| Designs | Proposed board | What to compare |
| --- | --- | --- |
| [Relays](relay.png) | Red 2 × 3, rear pair for the coil and front three for changeover | The silver armature moves between two gold contacts. E moves sideways and F moves toward the rear. |
| [Electromagnets](magnet.png) | Teal 1 × 3, two coil terminals | Compare the exposed iron faces from the [lower angle](magnet-side.png). The core stays fixed under power. |
| [Solenoids](solenoid.png) | White 1 × 3, two coil terminals | A–F retract horizontally. G and H pull down. The spring on D compresses and the brass stop on E moves inside the frame. |

Letters restart for each component. The large sheets show the rest pose. The GIFs alternate between two model poses with fixed framing. Their timing is for viewing only. The models describe appearance and travel, without electrical or mechanical simulation.

## Editing and regeneration

Each family's `_a.py` holds A–D and `_e.py` holds E–H. The modules use the existing 6688 board and stud geometry. Edit the shared winding palettes and groove highlights in `generate.py`. This generator checks the grid and solid overlaps, then stages models and textures under `display/build/magnetics`. A preview-only shader softens the cast shadows there.

From the checkout root with JDK 21 and the existing display distribution in `display/build/install/display`, run the following. The second command uses a Python interpreter with ReportLab.

```sh
sh docs/renders/magnetics/render.sh
python3 -B docs/renders/magnetics/book.py
```

For a single proof, pass `relay`, `magnet`, `solenoid` or `pivot` to the render script. The pivot proof also renders the [original pair](selected.png), the selected trio and the close-up of C. Run the full set before binding the book.
