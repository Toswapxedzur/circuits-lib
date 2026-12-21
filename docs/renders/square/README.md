# Square glass and lens tubes

The owner selected **F · Twin glints** for the glass panel and **H · Nickel rims** for the lens tube. The seven widths below replace the earlier 6–12 range. This is an artwork selection and fit study. The footprint threshold and pivot heights are proposed dimensions.

[Seven power markings](power.png) · [Panel sizes](panel-sizes.png) · [Tube sizes](sizes.png) · [Terminal layout](bases.png) · [XXL movement](motion.gif) · [Material settings](settings.png)

The [original panels](glass.png) and [original tubes](tubes.png) show the eight artwork alternatives at 12 pixels. The size sheets show the selected designs at the same camera scale across all seven widths. Each final cell shows another state of the 24-pixel part.

## Glass

A mirror is a setting on a single square panel. Changing the material keeps the same panel, holder, size and pose. Each pair shows the same design with a green tint on the left and a silver mirror setting on the right. The six mounted examples use F to show how the same artwork responds to the controls.

- **Colour** sets the tint of the glass and its reflections.
- **Reflectivity** sets the fraction reflected first.
- **Opacity** sets how much of the remaining light is blocked. In this proposal, transmission before tint is `(1 − reflectivity) × (1 − opacity)`.

With both controls at zero the panel is clear. At 50% reflectivity and zero opacity it passes half the light. At 100% reflectivity it behaves as a mirror. Ordinary panels have no band or bending setting. The preview paints highlights to suggest reflections. Live rendering of reflected objects and a player-facing editor remain outside this art study.

## Lens tubes

Each sleeve encloses a full square of glass at each end. A plus identifies a convex lens and a minus identifies a concave lens. The inner curve stays hidden. The two lens properties are size and signed power. H appears on the stands in the dimension and movement examples.

The [power study](power.png) shows the 12-pixel tube with seven proposed settings. The badge darkens as the strength increases. From −3 to +3 the colours are dark red, red, light red, grey, light blue, blue and dark blue. The white sign shows direction, with a white zero for flat glass. Only the five-pixel square on the roof and the existing mark on each lip change colour. The enlarged marks below the models are sampled from their actual textures. These are relative levels. Focal distances remain open.

| Preset | Clear glass | Tube exterior | Base positions | Panel pivot | Tube pivot |
| --- | --- | --- | --- | --- | --- |
| XXS | 6 × 6 | 8 × 8 × 9 | 3 × 2 | 11.5 | 17.5 |
| XS | 8 × 8 | 10 × 10 × 12 | 3 × 2 | 11.5 | 17.5 |
| S | 10 × 10 | 12 × 12 × 15 | 3 × 2 | 11.5 | 17.5 |
| M | 12 × 12 | 14 × 14 × 18 | 3 × 2 | 11.5 | 17.5 |
| L | 16 × 16 | 18 × 18 × 24 | 4 × 2 | 13.5 | 21.5 |
| XL | 20 × 20 | 22 × 22 × 30 | 4 × 2 | 15.5 | 25.5 |
| XXL | 24 × 24 | 26 × 26 × 36 | 4 × 2 | 17.5 | 28.5 |

Dimensions and axle heights above the board bottom use model pixels. The depth is 1.5 times the clear glass width. Each wall adds one pixel outside that opening. Flat panels are one pixel thick. The 12-pixel glass spans one stud pitch and 24 spans two.

## Bases and clearance

A 3 × 2 base measures 33 × 21 pixels. On the 16-pixel dual stand its rotating bridge would pass within 0.02 pixels of a five-pixel socket footprint. The 16, 20 and 24 sizes therefore share a 45 × 21 base, extended by one full pitch. The 4 × 2 layout has eight possible positions. The middle columns stay clear for the mechanism.

Both footprints retain V+ at front left and GND at front right. On a small single-axis stand the position input sits at front centre. On a wide single-axis stand H sits at rear left or V at rear right. Dual stands use both rear inputs on either base. Changing the insert leaves the pin count at three for one axis and four for two.

The XXL tube swings through a radius of 22.20 pixels in pitch. The 28.5-pixel axle clears the bridge top by 1.30 pixels at the closest angle. When level, it projects 7.5 pixels past each end of the board along the beam. A conservative full-turn envelope extends 26 pixels horizontally from the centre in any direction. The base fixes the attachment footprint only. Keep neighbouring tall parts outside the sweep and aim the laser to match the axle height. The prototype checks its own geometry and leaves external wire routing and adjacent collisions for integration.

## Editable artwork

Change the RGB values and the two 0–1 settings in [materials.json](materials.json). Keep the sample names for the comparison renderer. The name of a sample identifies a preview state only. [panels.py](panels.py) and [light.py](light.py) draw the panel surfaces. [barrels.py](barrels.py) and [sleeves.py](sleeves.py) draw the tubes. [wide.py](wide.py) extends the plastic and relocates each stud with its socket. [studies.py](studies.py) checks the shape, both windows, the open bore, contact count and clearance while generating the models. [Square.java](Square.java) poses the three servo mechanisms.

Run from the design checkout with JDK 21 and the existing display distribution.

```sh
sh docs/renders/square/render.sh
```
