# Snap baseboards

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
