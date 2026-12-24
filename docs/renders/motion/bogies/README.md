# Swivelling train bogies

The requested family has two, four or six wheels, each with small, medium or large train wheels and a choice of passive or powered drive. These 18 configurations share the low deck and independent swivel principle from the [two-carriage study](../loop/README.md). The power connection is a design choice delegated to this study.

[Powered comparison](powered.png) · [Passive comparison](passive.png) · [Motor and studs](drive.png) · [Six-wheel curve test](bend.gif) · [Baked assets](Bogie-kit.zip)

## Selection and assembly

Offer wheel count, wheel size and drive as three choices. A configuration includes its own frame, bearing inserts, post and swivel. Each wheel has a separate hub and a captured journal. Each driven pair adds one geared motor with a differential. The orange end cap and copper case mark the motor between the wheels. The internal gears, electrical paths and differential are schematic. This study is based on design commit `65c77c4` and leaves the original 21 frame intact.

| Size | Diameter across running flats | Flange diameter | Pair pitch | Deck underside over rail | Clearance above flange tip |
| --- | ---: | ---: | ---: | ---: | ---: |
| Small | 16 | 20 | 30 | 22 | 3.18 |
| Medium | 24 | 28 | 36 | 30 | 2.85 |
| Large | 32 | 36 | 44 | 38 | 2.52 |

All dimensions are model pixels. The two running surfaces remain 39 apart on the same rails. Each wheel has eight flats and the same hub. No sprite scaling is used. The 30-pixel small pitch leaves room for the gearmotor. Use equal sizes at both ends of a level carriage. For mixed sizes, raise the shorter mount by the difference in deck heights. Allow for the larger frame overhang when choosing a board, pivot spacing and coupler length. The long-car study tested its original four-wheel bogies only.

**Support.** The blue head accepts two underside board studs at X ±12, Z 0. The mating 3 × 3 studs project one pixel below a board with underside attachments. The head stays fixed to the deck. Its bearing bears on the 6 × 6 structural post and the spine. Bearing bridges carry the wheel journals. Drive stubs transmit torque only. Invalidate an unsupported mount even if a wire remains. The animation omits the deck, leads and track stands so the swivel is visible.

**Drive.** One two-terminal motor branch per wheel pair, wired in parallel inside the powered assembly. M1 and M2 are the only electrical nodes. An open supply gives no drive and lets the wheels coast. Motor voltage polarity chooses traction direction. Actual speed depends on load. Use the existing driver 31 for independent signed commands from controller 73. Connect its M1 and M2 outputs to the matching bogie studs and give its CMD input a common reference with the controller. Driver capacity must cover the combined motor load. Electrical ratings, gearing and torque limits still need simulation parameters.

The orange strip stays on the board side of the bearing. Propose two insulated contacts through the swivel and flexible internal leads on the steering pairs. Reserve one 12-pixel lane beside a three-row board. In deck coordinates M1 and M2 are at X −12 and +12, Z −24. Both top studs and bottom sockets are present. A nine-pixel strap has 1.5 pixels beside the board. The structural sockets have no electrical function. With a wider deck, provide an opening or offset mount before using this strip. The passive version has zero electrical nodes.

## Motion and checks

The upper swivel turns the entire frame relative to the deck. On a two-wheel unit the wheel pair follows the track tangent directly. On the four- and six-wheel units, place the end pivots on the centreline at the fixed chord spacing, then align each pair with its local tangent. Solve the six-wheel middle pair at the intersection of the centreline and the perpendicular bisector of the chord. Its saddle permits ±5 pixels of travel. Give the individual pairs ±12° of yaw relative to the spine. Reject curves exceeding those limits or violating wheel clearance.

The model origin is at X 0, Y 0, Z 0 with the axle centres at Y 20. Translate by railhead height plus tread radius minus 20 in Y. In the ZIP, `registry.json` maps each model ID to `models/parts/ID.json`. The groups use absolute rest pivots and half-open ranges for elements and quads. Compose transforms from parent to child. The deck is the root, the spine turns below it, each pair steers about its own pivot after any slide, and each wheel spins on its local Z axis. Use a circular rolling constraint with the specified radius. As in the earlier prototype the visual corners can enter the railhead, by up to 1.32 pixels on large wheels. Bounds are for broad-phase use only.

The [checks](verify.py) sample 24,576 stations per configuration on the 2,064-pixel oval with radius 213.904. The largest steering angle is 11.87° and the largest centre travel is 4.575 pixels. The smallest longitudinal gap between adjacent projected pair envelopes is 1.74 pixels. The study checks connector positions, nominal box overlaps, group coverage, texture dimensions, rail and deck clearances and the packaged resources. The bench animation shows prescribed motion through the transition and back. Live current draw, load capacity, derailment, full-car collisions and game integration are outside this test.

## Sources and regeneration

The single-pair layout takes its independently rolling wheels from [Talgo’s running gear](https://www.talgo.com/en/technological-principles). The [JRTR illustrated bogie guide](https://www.ejrcf.or.jp/jrtr/jrtr18/f52_technology.html) informed the two-pair support and motor placement. A [three-axle steering study](https://railknowledgebank.com/Presto/content/GetDoc.axd?attchmnt=True&ctID=MTk4MTRjNDUtNWQ0My00OTBmLTllYWUtZWFjM2U2OTE0ZDY3&pID=Nzkx&rCFU=&rID=NDYxNA%3D%3D&rIdx=NDYxNA%3D%3D) informed the steering end pairs. The sliding centre, drive packaging and dimensions are CircuitsLib proposals.

From the design checkout, run `sh docs/renders/motion/bogies/render.sh /path/to/ffmpeg` using JDK 21, the installed display distribution and a Python environment with Pillow and NumPy. Set `PYTHON` to override python3. Omit FFmpeg for stills and the asset archive alone. [Family geometry](family.py), [bend poses](bend.py) and [rendering](Bend.java) are editable. The ZIP contains the baked models, textures, registry, checks and selected source files. Regeneration uses the rest of the checkout.
