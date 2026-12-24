# Shaft couplings, flywheels and disc brakes

Use the [current connection kit](../../interfaces/README.md) for stud locations, control assignments and pillar supports. The original comparison drawings below preserve earlier designs.

The owner selected **coupling C (twin clamps), flywheel C (six spokes) and brake A (cast block)** from `db532b4`. The third coupling is C. [View the selected parts](selected.png) · [Watch them turn and stop](motion.gif) The three families fit [shaft A](../octagon/README.md) and can share a drive with [the selected gears and pulleys](../transmission/README.md). Orange identifies the mechanical mounts. The two red calipers are painted castings on the same orange strip.

| Study | What to compare | Editable model |
| --- | --- | --- |
| [1 · Shaft couplings](coupling.png) | A and B are square sleeves. C grips each end separately. D joins two flanges. E–H show a rubber sleeve, interlocking jaws, a folded bellows and a keyed centre disc. | [coupling.py](coupling.py) |
| [2 · Flywheels](flywheel.png) | A and F use four broad bars. C, E and G have six, eight and five straight spokes. B is a solid brass disc. D has four windows. H has a recessed face and the deepest rim. | [flywheel.py](flywheel.py) |
| [3 · Disc brakes](brake.png) | A and E use red castings. B has two piston caps. C and G expose the windings. D is narrow, F has bolted side lugs and H leaves more of the disc visible. | [brake.py](brake.py) |

## Fit and motion

The [motion study](motion.gif) shows three synchronized detail views. Coupling C joins two shaft ends. Flywheel C turns with the shaft. Brake A closes its pads, slows the shaft to rest, holds it and releases. Motion is prescribed. The prototype leaves inertia, torque, friction and coil current to the physics implementation.

- **Couplings** accept two aligned 4 × 4 square ends meeting halfway through a common bore. The shells range from 14 to 22 model pixels long including the orange liners. The flexible types currently turn as one rigid unit. Angular and lateral offsets are outside this study.
- **Flywheels** measure 32 px across flats in the comparison. Each has a raised rim 6–12 px deep. The rectangular spokes carry their own pixel grids. The radius parameter also supports a 48 px diameter with the socket unchanged. Allow 18 px of radial clearance for the 32 px wheel. With bearing C at a height of 16 px, place the flywheel beyond the board edge with space below, over an opening or on a raised drive.
- **Brakes** share the 16 px axis of bearing C. The 18 px octagonal disc turns between two fixed actuator housings. Each pad moves 1 px toward its face of the 2 px disc. The strip spans three stud positions. The proposed two terminals energize the brake directly. Removing power releases it. The winding and return mechanism are schematic. The housings on C and G extend 12 px to either side along the shaft, so leave space before the next bearing. The snaps are artwork only.

## Physical references

- [Lovejoy sleeve](https://www.lovejoy-inc.com/products/specialty-products/rigid-sleeve-coupling/), [coupling handbook](https://www.lovejoy-inc.com/resources/the-lovejoy-coupling-handbook/) and [Ruland coupling examples](https://www.ruland.com/media/wysiwyg/PDF/Rigid-Couplings-for-Packaging-Applications.pdf#page=2) informed the clamping bands, jaws, bellows and sliding disc.
- [Martin Model straight-spoke flywheel](https://littlemachineshop.com/products/flywheel-2-diameter-5-straight-spokes) and [PM Model Engines castings](https://pmmodelengines.com/flywheel-castings/) informed the broad rim, recessed centre and metal finishes.
- [Twiflex industrial calipers](https://www.twiflex.com/-/media/project/altramotion/shared/files/literature/line-cards/p-8829-tf-a4.pdf?rev=336c4c1a40fc4d779023709fc3a7ddcf#page=1) informed the mounting bridge and caliper profiles. [TRP Spyre](https://trpcycling.com/products/spyre) informed the opposed moving pads. The two-terminal control is a proposal for CircuitsLib.

## Rebuild

Run `sh docs/renders/motion/shaft/render.sh` in the design checkout with JDK 21 and the installed display distribution. Append `still` to skip the 60-frame loop. [build.py](build.py) checks distinct models, shaft fit, both ends of each coupling, flywheel fit at two diameters and brake clearance through five pad positions. [Shaft.java](Shaft.java) renders at one camera scale per family. Intermediate files live under `display/build/shaft`.
