# Wheels and axles

See the [physics addition list](physics.md) for the proposed inventory, the [car and train decisions](grounded/README.md) for vehicle behavior and the [painted catalog](../catalog/README.md) for the current surface artwork. The studies below preserve the original comparisons.

The [octagonal revision](octagon/README.md) supersedes these four alternatives per part. Choose independently in each row of the [comparison](options.png). The [front views](faces.png) show the wheel openings. The small shapes below the shafts show each shaft from the end.

## Mount colour

The mount identifies the part's primary job. Keep that colour across sizes, ratings and operating states. Use the existing BC3b shades for the moulded strip and attachment points. Keep the working materials recognizable. For example, a wheel has an orange socket, a dark rubber tyre and a metal or plastic rim. The plain shaft is bare steel because it has no mount. Retain polarity, wire colours and optical markings where they convey a separate property.

![Proposed mount colours](mounts.png)

| Class | Colour | Examples |
| --- | --- | --- |
| Mechanical | Orange | Wheel sockets, bearings, motors, servos, solenoids |
| Structure | Blue | Fixed pillars, joints, track supports |
| Power | Red | Battery holders, solar panels, generators |
| Passives | Yellow | Resistors, capacitors, rectifier diodes |
| Controls | Lime | Buttons, slide switches, potentiometers |
| Sensors | Teal | Photodiodes, colour detectors, tilt switches |
| Meters | Cyan | Voltmeters, ammeters |
| Logic | Violet | ICs, counters |
| Audio | Purple | Speakers, microphones |
| Light and optics | White | LEDs, lamps, lasers, lens holders |

Orange applies to this batch. The rest of the key is proposed for future batches and any recolouring of older selections. Existing selections retain their original colours. For a combined device, use the job the player picks it for. A servo sold on its own is mechanical. A complete powered lens holder belongs with optics.

## Physical references

| Part | Details retained |
| --- | --- |
| Rubber wheel | The [Pololu wheel](https://www.pololu.com/product/1090) separates a soft tyre from a rigid centre. A has a filled face, B and C open the centre with four or six spokes, and D has wide tread blocks. |
| Train wheel | The [railway wheel section in figure 6](https://assets.publishing.service.gov.uk/media/553f5658ed915d15db000044/150428_B022015_Ashburys.pdf#page=6) distinguishes the flange, tread and web. [Slater’s wheelsets](https://slatersplastikard.com/wheels/g3wheels.php) informed the disc openings and square drive. D has an offset pin for a future connecting rod and a weight opposite it. |
| Axle | [VEX shafts and fittings](https://kb.vex.com/hc/en-us/articles/360035591372-Using-V5-Shafts) informed the square drive, collar and lock bar. A is plain at both ends. B has a fixed stop. |
| Bearing | [REV pillow blocks](https://www.revrobotics.com/15mm-Pillow-Blocks/) and [SKF mounted bearings](https://www.skf.com/us/products/mounted-bearings/ball-bearing-units/pillow-block-ball-bearing-units/productid-P2B%2035M-WF) informed the bright sleeve, compact housing and mounting feet. |
| Hub | The mounting pattern of a [Pololu hub](https://www.pololu.com/product/1203) and the split in a [goBILDA clamping hub](https://www.gobilda.com/classic-clamping-hubs) give B and D their identifying features. A is a simple press fit. C has two open ears. |

## Fit and movement

All dimensions are model pixels. The 24 px running diameter spans two stud pitches. Train wheels have a 28 px inboard flange. Leave room for that flange beside the board edge. Each hub fits the 6 × 6 wheel opening and engages a 3 × 3 shaft at its front plate. The 48 px shaft runs in a 5 × 5 opening. Its rotating diagonal spans about 4.24 px. The bearing centre is 12 px above the top of the strip.

The [assembly views](fit.png) and [rotation loop](turn.gif) use B throughout for road and D throughout for rail. The bearing stays still while the shaft, hub and wheel turn together. These previews demonstrate fit and rotation only. Track constraints, wheel contact, torque, fastener retention and game connectors remain outside this study.

## Editable sources and checks

From the checkout root with the display distribution and JDK 21 installed, run `sh docs/renders/motion/render.sh`. Pass `still` to skip the animation. Intermediate models live under `display/build/motion`.

- Edit profiles in `wheels.py`, `axle.py`, `bearing.py` and `hub.py`. Edit material ramps in `materials.py` and the proposed colour key in `studies.py`.
- `studies.py` checks for four distinct models in every family, face contact between solids, interference across mating pairs and clearance throughout rotation. All eight wheels accept all four hubs.
- `Motion.java` renders the comparison, front views, colour key, assemblies and 48-frame loop. Check the visible crank pin, eight separate spokes on train wheel C, shaft end profiles and stationary bearing foot during rotation.
