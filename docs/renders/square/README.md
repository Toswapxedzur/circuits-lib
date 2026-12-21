# Square glass and lens tubes

[Eight panels](glass.png) · [Eight tubes](tubes.png) · [Material settings](settings.png) · [Seven sizes](sizes.png) · [Motion](motion.gif)

These studies keep the [servo stand pin layout](../stands/swaps.png) and revise the shape, surface and mounting height. Each letter is an artwork choice. Pick a panel and a tube independently. The A–H finishes are alternatives for review.

## Glass

A mirror is a setting on a single square panel. Changing the material keeps the same panel, holder, size and pose. Each pair shows the same design with a green tint on the left and a silver mirror setting on the right. The six mounted examples use F to show how the same artwork responds to the controls.

- **Colour** sets the tint of the glass and its reflections.
- **Reflectivity** sets the fraction reflected first.
- **Opacity** sets how much of the remaining light is blocked. In this proposal, transmission before tint is `(1 − reflectivity) × (1 − opacity)`.

With both controls at zero the panel is clear. At 50% reflectivity and zero opacity it passes half the light. At 100% reflectivity it behaves as a mirror. Ordinary panels have no band or bending setting. The preview paints highlights to suggest reflections. Live rendering of reflected objects and a player-facing editor remain outside this art study.

## Lens tubes

Each sleeve encloses a full square of glass at each end. A plus identifies a convex lens and a minus identifies a concave lens. The inner curve stays hidden. Size and concavity are the only lens properties. H appears on the stands in the dimension and movement examples.

| Preset | Clear glass | Outer square | Depth |
| --- | --- | --- | --- |
| XXS | 6 × 6 | 8 × 8 | 9 |
| XS | 7 × 7 | 9 × 9 | 11 |
| S | 8 × 8 | 10 × 10 | 12 |
| M | 9 × 9 | 11 × 11 | 14 |
| L | 10 × 10 | 12 × 12 | 15 |
| XL | 11 × 11 | 13 × 13 | 17 |
| XXL | 12 × 12 | 14 × 14 | 18 |

Depth is 1.5 times the glass width, rounded up to a whole model pixel. The largest glass spans one stud pitch. The one-pixel walls sit outside that width. Flat panels use the same seven glass sizes and are one pixel thick.

The longer tubes need clearance at full tilt. The largest tube sweeps a radius of 11.40 pixels around the horizontal axle. With its axle at 17.5 and the bridge top at 5, the gap stays above 1 pixel. All tube sizes share this centre height. The tube may extend beyond the front or back of the board during a turn. Allow space for adjacent parts. The flat panels retain the earlier 11.5-pixel centre. A level laser at that height needs a 6-pixel lift to aim through a level tube's centre, or the laser can be aimed upwards. This height choice is provisional.

## Editable artwork

Change the RGB values and the two 0–1 settings in [materials.json](materials.json). Keep the sample names for the comparison renderer. The name of a sample identifies a preview state only. [panels.py](panels.py) and [light.py](light.py) draw the panel surfaces. [barrels.py](barrels.py) and [sleeves.py](sleeves.py) draw the tubes. [studies.py](studies.py) checks the shape, both windows, the open bore, contact count and clearance while generating the models. [Square.java](Square.java) poses the three servo mechanisms.

Run from the design checkout with JDK 21 and the existing display distribution.

```sh
sh docs/renders/square/render.sh
```
