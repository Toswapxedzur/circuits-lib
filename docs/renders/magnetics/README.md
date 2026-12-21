# Magnetic components

These are editable design proposals. The board colours, snap assignments and moving poses are provisional. No option has been selected for integration.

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

For a single proof, pass `relay`, `magnet` or `solenoid` to the render script. Run the full set before binding the book.
