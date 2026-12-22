# Gear, pulley and belt studies

## Selected designs

[Gear E with eight spokes](selected-gears.png) · [Pulley A and flat rubber belt A](selected-belts.png) · [Motion preview](selected.gif) · [Editable drawings](selected.py)

The five sizes count teeth for gears and measure the distance between opposite drum flats for pulleys. All use the same 4 × 4 square shaft. Each gear has eight straight rectangular spokes spaced 45° apart. The pixel grid turns with each spoke, so the diagonal edges stay straight. The gear pitch radius is 1.5 pixels per tooth. Add the two pitch radii to find the shaft spacing.

The pulley guides rise 3 px above the drum on either side of a 5 px lane. The five drum diameters measure one to five stud spacings, giving a 1∶2∶3∶4∶5 ratio. Each uses the standard orange hub. The rubber cross section is 5 × 2 px throughout. These examples pair equal pulleys on parallel shafts.

| Gear teeth | Pitch radius | Pulley drum | Shaft spacing for belt | Resting inside length | Fitted inside length |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 8 | 12 px | 12 px | 3 studs | 110 px | 111.76 px |
| 16 | 24 px | 24 px | 4 studs | 174 px | 175.53 px |
| 24 | 36 px | 36 px | 5 studs | 238 px | 239.29 px |
| 32 | 48 px | 48 px | 6 studs | 302 px | 303.06 px |
| 40 | 60 px | 60 px | 7 studs | 366 px | 366.82 px |

Use **2 px increments** for the resting inside length. For equal octagonal drums turning in phase, two straight runs and eight flats give a fitted length of `2C + 8D(√2 − 1)`, where C is shaft spacing and D is drum diameter in pixels. Round down to the nearest even pixel for a snug fit. Each example stretches less than 1.7%. One more stud between shafts adds 12 px to each run, or 24 px to the loop.

All 15 gear pairs were checked for clearance over one tooth pitch. All five belt paths were checked at 25 angles. The preview drives a 16-tooth gear against a 24-tooth gear and shows a 238 px belt on two 36 px pulleys. Rotation is prescribed. Tooth contact, belt tension, slip and unequal pulley pairs remain open for physics work.

## Earlier comparisons

The [size comparison](sizes.png) illustrates gear C, pulley C and belt F. The original sheets below show the smallest examples from the three-size study. Gear E here has the original six spokes.

| Part | Differences | Editable models |
| --- | --- | --- |
| [1 · Gears](gear.png) | A is a plain steel disc. B and D have four arms, C and F have openings, E and G have six and five spokes, and H has raised ribs. C is the thinnest and D is the widest. | [Tooth and rim](gear.py) · [Additional webs](centres.py) |
| [2 · Pulleys](pulley.png) | A and B have paired guides. C and H have one guide each. D has four windows. E has a bare drum. F has a recessed disc and G has unequal lips. | [Drums and guides](pulley.py) |
| [3 · Belts](belt.png) | A is flat rubber, B is leather, C has two bands, D has transverse notches, E has longitudinal ribs, F has cleats, G is narrow woven fabric and H has raised grip pads. The textured surfaces face outwards. All run on smooth drums. | [Belt path and surfaces](belt.py) |

[Front and side views](profiles.png) · [Shaft and bearing assemblies](fit.png) · [Motion comparison](drive.gif)

## Scaling the same drawing

[All gear sizes](gear-sizes.png) · [All pulley sizes](pulley-sizes.png) · [All belt sizes](belt-sizes.png) · [Mixed gear motion](ratios.gif)

The three columns use the same camera scale within each sheet. The examples are proposed sizes for comparison. Each letter keeps its material, socket, face design and working details. The 4 × 4 shaft opening stays fixed. The [baseboard](../../baseboard/README.md) and [square optics](../../square/README.md) use the same pixel scale across sizes.

| Dimension | Small | Medium | Large |
| --- | --- | --- | --- |
| Gear teeth | 8 | 16 | 24 |
| Gear pitch radius | 12 px | 24 px | 36 px |
| Pulley diameter across the drum flats | 20 px | 32 px | 44 px |
| Belt example, shaft spacing | 3 studs | 4 studs | 5 studs |

- **Gears.** The size parameter in `gear.draw` sets the number of teeth to 8, 16 or 24. Each tooth is four pixels wide. Its tip sits one pixel beyond the pitch radius. The roots extend into the eight-sided rim. Shaft spacing is the sum of the two pitch radii. All six size pairings were checked over one tooth pitch. In [the loop](ratios.gif), B turns once, C turns half a revolution the other way, and E turns one third of a revolution in B’s direction. The train then reverses. These are example letters.
- **Pulleys.** The radius argument to `pulley.draw` changes the drum. Flange height, belt lane and socket dimensions stay fixed within a letter. The openings and spokes are redrawn on the model grid.
- **Belts.** The `radius` and `pitch` arguments to `belt.draw` set the radius of two equal drums and the distance between their axes independently. The three examples pair the drum and spacing in the same column. Longer loops repeat ribs, pads or cleats at their original scale. The path assumes parallel shafts and equally phased octagons. Unequal drums need a separate wrap and tension study.
- **Clearance.** The size sheets show loose parts. When a drive extends over a board the supports must raise the shaft enough to clear the full swept outline. For example, allow more than 37 pixels below the 24-tooth gear axis. The bearing assembly below demonstrates the small case.

## Fit and motion

The orange [mechanical socket](socket_art.py) has a 4 × 4 opening for [shaft A](../octagon/README.md). Each drive fits directly on that shaft. The belts have no mount and keep their material colours. The octagonal rims reuse the selected wheel's unit texel grid. The belt uses whole texels across each straight section and clips the end columns at the bends.

- **Gears B and C** turn in opposite directions. They have eight straight teeth each. At two stud pitches (24 model pixels) between axes, the second gear starts half a tooth out of phase (22.5°). The 4 × 3 rectangular teeth interleave with clearance. The two bearing C strips are staggered by one stud along the shafts to leave room for both bases.
- **Pulleys A and C with belt A** turn in the same direction. The drums measure 20 pixels between flats. The shaft spacing is three stud pitches (36 pixels). Each belt fits within a 5 pixel lane. The two pale marks show travel. For each frame the inner belt follows the outer boundary of both octagons and their common tangents. Both drums rotate together and the inner loop length stays constant.
- The animation drives both pairs through a half turn and back at a 1∶1 ratio. The shafts extend behind the parts. The [assembly sheet](fit.png) adds the stationary bearings. These are visual prototypes. The motion is prescribed, with no tooth contact solver, tension, slip, power transfer or game integration. A physical drive would need a rotation constraint or a revised contact profile for the square teeth.

## Physical references

- [VEX spur gears](https://kb.vex.com/hc/en-us/articles/360035952751-Using-Spur-Gears-with-the-V5-Motor) informed the square insert and the different face widths. [KHK plastic gears](https://khkgears.net/pdf/2025/spur-gears.pdf#page=68) informed the separate hub and polymer web. [Gear drawing conventions](https://www.zpag.net/Machine_Drafting/principles_gear_drawings.html), [clock wheels](https://www.kensclockclinic.com/wp-content/uploads/2020/10/SWC-Repair-Tips-2-Updates-Sept-2020.pdf#page=40) and [moulded gear ribs](https://patents.google.com/patent/US6000295A/en) informed the open spokes and reinforcing ribs.
- [Don Dye flat idlers](https://www.finerpt.com/site/DefaultSite/filesystem/documents/Finer%20Catalogue%20Files/Idler%20Pulleys%20and%20Sprockets/Flat%20Idlers%20DON-DYE%20Single%20Row.pdf#page=1) informed the raised guides around the belt lane. [FLOHR flat pulleys](https://www.flohr-industrietechnik.de/en/products/drive-pulleys-cast-products/drive-pulleys-and-accessories/02-flat-belt-pulleys.php) informed the solid and spoked centres and rubber contact surface.
- [Forbo transmission belts](https://www.forbo.com/movement/en-gl/industries-applications/textile-industry/yarn-manufacturing/power-transmission-belts/pg2d3k) informed the rubber and leather surfaces. [Gates belt constructions](https://www.gates.com/content/dam/documents-library/catalogs/power-transmission-catalog.pdf#page=43) informed the textured backing. [Habasit cleats](https://www.habasit.com/-/media/Project/Habasit/PublicWebSite/Documents/English/Products/Monolithic/4299BRO-en1017-web.pdf?hash=E2AE05AE100BB863B1A94D13A306D556&sc_lang=en-AU#page=14) informed the transverse bars in F.

## Rebuild and checks

Run `sh docs/renders/motion/transmission/render.sh selected` in the design checkout with JDK 21 and the display distribution installed. Omit `selected` to regenerate the earlier comparisons or replace it with `still` to skip their GIFs. Intermediate assets live under `display/build/transmission`.

[models.py](models.py) checks distinct geometry, shaft fit, bearing placement, lane widths and tooth separation across one repeating pitch. [belt.py](belt.py) checks the supporting tangents and loop length at each displayed angle. [Transmission.java](Transmission.java) renders the comparison sheets and the 48-frame and 72-frame motion loops using the project renderer.
