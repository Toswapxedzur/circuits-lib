# Snap baseboards

## A · Clouded plastic

[24 × 14 board in blue and translucent plastic](cloud-large.png) · [10 × 7 and joined plates](cloud.png)

The owner selected texture A from `ae2a41f` and requested less repetition at larger sizes. [cloud.py](cloud.py) reuses the original hand-drawn shapes, varying the location, length, height, lean and tone of each patch by its position. Enlarging the board reveals more of the same pattern at its original pixel scale. The translucent version has a 30% opacity field, with brighter moulded edges and studs. The diagonal strip sits behind the board to demonstrate the transparency.

The generator checks the 24 × 14 sample for duplicate 36 × 24 pixel blocks before applying any lighting. All 56 blocks differ. Joined plates use a shared origin and lighting span. Their edge highlights stay visible while the pattern continues across both seams. Each edge remains 6 pixels from the nearest stud centre.

The first command rebuilds the previews. The second exports both finishes for a custom column and row count to `display/build/baseboard/cloud_16x9/`.

```sh
sh docs/renders/baseboard/render.sh --cloud
sh docs/renders/baseboard/render.sh --cloud 16 9
```

## Earlier surface options for the selected joinable plate

[Blue](patterns-blue.png) · [Translucent](patterns-clear.png) · [Diode and resistor across joins](patterns-joined.png)

All eight options use the shape of board A. The letters on these sheets identify only the surface artwork. A uses broad patches, B uses short diagonal reflections, C frames the posts and D follows stepped contours. E–H use offset bars, a square weave, broken traces and ripples. The pattern stays at one texel per model pixel at every size. The lighting varies gently over the plate while the marks around each post stay subdued.

[patterns.py](patterns.py) and [pattern_alt.py](pattern_alt.py) define the pixel clusters. The joined examples use the layout coordinates of each plate as offsets into the same pattern. The plates keep their own edge highlights. For a translucent plate the pattern changes the colour value at a constant 30% face opacity.

Run the first command to redraw all three contact sheets. The second exports texture A in both finishes for an 8 × 5 board under `display/build/baseboard/A_8x5/`. Substitute any letter A–H and positive stud counts.

```sh
sh docs/renders/baseboard/render.sh --patterns
sh docs/renders/baseboard/render.sh --pattern A 8 5
```

## Selected shape A · Joinable plates

[Blue and translucent plates](plain-A.png) · [Separate and joined, top view](plain-fit.png)

The owner selected plain A from the comparison at `8be3c8e` and requested pixel shading, variable dimensions, a half-pitch edge and greater transparency. The new sample uses a 13-shade upper-left gradient baked across each complete plate. The translucent surface uses about 30% opacity (77/255), with stronger edge and stud highlights. The pale band behind it belongs to the comparison sheet.

A plate with C columns and R rows measures 12C × 12R model pixels. Stud centres measured from a corner are (6 + 12i, 6 + 12j) for zero-based column i and row j. The slab is 2 pixels thick. The 3 × 3 posts rise 1 pixel. Flush plates at the same height share the grid when their corners align on the same 12-pixel lattice.

The proof combines 6 × 7, 4 × 4 and 4 × 3 plates into the same 70 sites as a single 10 × 7. The diode and resistor each have their two sockets on different plates. [plain.py](plain.py) checks centre distances, coverage, socket ownership and physical clearance. This is an artwork and placement prototype. Game placement across separate board objects still needs implementation and play testing.

### Generate a size

The first command rebuilds the comparison. The second takes columns and rows in studs and exports both finishes into `display/build/baseboard/8x5/`. Run from the checkout root with JDK 21 and the display distribution available.

```sh
sh docs/renders/baseboard/render.sh --plain
sh docs/renders/baseboard/render.sh --plain 8 5
```

The custom folder contains model JSON and the referenced PNG textures. For sizes within the preview camera and mesh limits it also contains `blue.png` and `clear.png`. The generator works offline. Rebuild each desired size before using it. The single-plate JSON describes geometry and artwork only.

## Earlier A–H comparison

[Designs A–D](A-D.png) · [Designs E–H](E-H.png) · [Colour from above](colour.png) · [Translucent from above](translucent.png) · [Mounted diode and resistor](mounted.png)

Each design pairs coloured plastic with the same shape in translucent plastic. The pale diagonal strip sits behind the translucent sample to show what remains visible through it. The two top views show the boards against a uniform background. Colours are examples and can be exchanged independently of the layout.

The sample uses the 10 × 7 post count from the [6688 board](../6688/supports.png) and the spacing and outer margin from [SnapBaseBoard](../../../display/src/main/java/com/minecart/display/render/engine/SnapBaseBoard.java). The 144 × 108 slab is 2 model pixels thick. Each of its 70 posts is 3 × 3 and stands 1 pixel high. Centres are 12 pixels apart. The plain field of the translucent plate uses 55% opacity, with lighter studs and edges.

| Design | Distinguishing feature |
| --- | --- |
| A | A plain blue plate with a narrow edge highlight |
| B | A green lattice with 54 square openings between the posts |
| C | A sand-coloured plate with columns 1–10 and rows A–G along both pairs of edges |
| D | An orange board with side grips and stepped corners |
| E | A navy frame with ticks beside each post and a longer tick every fifth position |
| F | A violet plate with six slots for cable routing between rows |
| G | An amber plate with a fine square around each position and four corner holes |
| H | A turquoise frame with long open bays separated by two crossbars |

[draw.py](draw.py) defines the palette, markings, cutouts and post geometry. [Boards.java](Boards.java) renders the paired views and mounted details. From the design checkout with JDK 21 and the display distribution available, run `sh docs/renders/baseboard/render.sh`.

The generator checks that each pair has matching geometry, all studs have supporting material and the existing diode and resistor seat without intersecting the posts. The mounted examples show fit only. The openings are cut through the artwork. Routing, board collision and electrical behaviour remain unchanged in the game.
