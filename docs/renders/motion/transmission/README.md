# Gear, pulley and belt studies

Choose one letter independently from each sheet. The eight gear options share one tooth count, and the eight pulley options share one drum size. That keeps the size and speed ratio constant while comparing the visible designs.

| Part | Differences | Editable models |
| --- | --- | --- |
| [1 · Gears](gear.png) | A is a plain steel disc. B and D have four arms, C and F have openings, E and G have six and five spokes, and H has raised ribs. C is the thinnest and D is the widest. | [Tooth and rim](gear.py) · [Additional webs](centres.py) |
| [2 · Pulleys](pulley.png) | A and B have paired guides. C and H have one guide each. D has four windows. E has a bare drum. F has a recessed disc and G has unequal lips. | [Drums and guides](pulley.py) |
| [3 · Belts](belt.png) | A is flat rubber, B is leather, C has two bands, D has transverse notches, E has longitudinal ribs, F has cleats, G is narrow woven fabric and H has raised grip pads. The textured surfaces face outwards. All run on smooth drums. | [Belt path and surfaces](belt.py) |

[Front and side views](profiles.png) · [Shaft and bearing assemblies](fit.png) · [Motion comparison](drive.gif)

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

Run `sh docs/renders/motion/transmission/render.sh` in the design checkout with JDK 21 and the display distribution installed. Append `still` to skip the GIF. Intermediate assets live under `display/build/transmission`.

[models.py](models.py) checks distinct geometry, shaft fit, bearing placement, lane widths and tooth separation across one repeating pitch. [belt.py](belt.py) checks the supporting tangents and loop length at each displayed angle. [Transmission.java](Transmission.java) renders the comparison sheets and the 48-frame motion loop using the project renderer.
