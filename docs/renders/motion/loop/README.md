# Two long carriages

The current study uses a low coach and a bare studded board. Each has a freely swivelling four-wheel bogie at each end. Keep the board rigid between its two pivots and carry the load through the bearing seats and pillars. The five-car example below is the earlier test fixture.

[Tracking animation](bogies.gif) · [Full lap](two.gif) · [Tracking video](bogies.mp4) · [On the straight](low.png) · [On the bend](both.png) · [Flat board detail](swivel.png)

Each 15 × 3 board spans 180 model pixels. Its underside sits at height 44, down from 65, leaving 2.847 pixels above the swept flange tips. The 120-pixel pivot spacing and 36-pixel wheelbase stay fixed. Each of four bogies has four independently rolling wheels, a short 6 × 6 pillar and a free bearing under the deck. The lower bearing plate turns with the bogie, the upper one stays with the board. A 42-pixel drawbar joins the decks.

The offline [motion study](twin.py) samples 15,360 positions over one lap. Maximum relative swivel is 16.35° at each end and the deck rectangles stay at least 12.92 pixels apart. The stage uses the same oval without the gantry so all four bogies stay visible. The rolling contact and replay adjustment described below still apply. The short pillar, passive pivot, hitch and coach are prototype geometry. The bearing joint is a prescribed rotation, with no simulated retention, motor, friction or derailment.

Run `sh docs/renders/motion/loop/twin.sh /path/to/ffmpeg` with the dependencies below to regenerate both views and check the replay seam. The [renderer](Twin.java) produces 480 video frames for the 16-second lap. Each GIF has 240 frames. The uncropped source videos remain in `display/build/loop`.

# Five cars under a signal gantry

[Watch one lap](lap.gif) · [Full resolution video](lap.mp4) · [Overview](oval.png) · [On the bend](turn.png) · [Under the gantry](clearance.png) · [Passing train](passage.png) · [Empty structure](tower.png)

Offline fixture for the [selected control and support kit](../../interfaces/README.md) at `f04e093`. The 12.8 s lap uses the display renderer with prescribed motion. The two cab shells, three coaches and four pivoting links are demonstration geometry. They are outside the inventory. The signal and wind sensor are mounted examples with no wiring or simulated electrical behaviour. The prototype applies no engine torque.

## Track and train

Ten straight sections and sixteen curved sections form a 2,064 model pixel oval. Each sits on one A stand with a structural pillar and a grounded board. The 22.5° section keeps the seven ties, rail profile and paint of curve B. Doubling the original radius to 213.904 px gives the rigid bogie room on the inside. This wider preset is specific to the study.

Each 5 × 3 car board sits on an inverted F foot and a 6 × 6 pillar seated in bogie 21. Four captured journals carry the hubs and rail wheels. There are no support edges through drive shafts. The fixed 36 px wheelbase spans the chord through the two axle centres. A 30 px drawbar joins pivots 24 px either side of the car centre. Test the shorter 24 px link by changing `LINK` in [route.py](route.py). Its adjacent wheel bounds overlap by 2.31 px even though the car bodies clear. This conservative test alone does not establish solid penetration.

| Check | Result in model pixels |
| --- | --- |
| Five cars sampled at 24,576 positions each | 122,880 car poses plus the closure check |
| Wheelbase and drawbar length error | Below 0.000001 |
| All 26 joints, both edges of both rail heads | Maximum mismatch below 0.00001 |
| Minimum separating gap between car rectangles | 11.485 |
| Minimum gap between adjacent wheel bounds | 3.123 |
| Flange sweep at original radius | −0.471 before chord allowance |
| Flange sweep at wider radius | +0.151 before a 0.023 chord allowance |
| Highest roof below the lowest part inside the track corridor | 2 |

The clearance tests use swept wheel bounds and sampled poses. They do not exhaustively intersect all triangles. As in the [straight track study](../railway/README.md), the constrained wheel uses a circular 12 px rolling radius. The visible octagonal tread corners can enter the rail surface by 0.99 px. Each wheel integrates its own longitudinal travel. A constant rate adjustment of up to 1.22% closes the visual rotation at replay without changing the axle paths.

## Load paths

Eight F feet lock to two foundation boards. Four levels of fixed elbows and T joints join the two towers and twin overhead beams. Four posts above the beams meet inverted feet under a 6 × 6 board. The 111 instances include 58 vertical and horizontal pillar pieces. [Contact checks](check.py) reconstruct all solid boxes and verify mating faces, socket degrees, clearances and access to the ground. Removing one pillar or one foundation at a time preserves a route from deck to ground in all 60 cases. Cutting an entire level of vertical supports, both roots or all posts breaks the connection. A surviving path alone says nothing about allowable weight.

**Lock the outer feet.** With a centred unit downward load the simplified frame gives about +0.321 vertical reaction per inner foot and −0.071 per outer foot. Each outer connection must resist uplift. A loose contact on the foundation cannot supply that force.

[Static checks](load_cases.py) idealize each pillar and its socket extensions as one uniform 6 × 6 Euler–Bernoulli member between joint centres. The deck is rigid, the joints are fixed, and all eight base feet are clamped. The elastic modulus is normalized to one with Poisson ratio 0.3. Fifteen unit loads along three axes at the centre and four corner stud positions exercise the full frame and each of 58 single-member removals. All 885 solves check positive stiffness, force and moment balance. The worst single removal increases compliance to 3.016 times the intact value. Cutting all four deck supports leaves zero deck stiffness. Real joint flex, gravity, material strength, snap pull-out, impact and live game physics remain untested.

## Reproduce

From the design checkout root use JDK 21, the installed display distribution and Python with NumPy. Run `sh docs/renders/motion/loop/render.sh` for the tests and stills. Append a path to FFmpeg with libx264 for the silent MP4 and looping GIF. Set `PYTHON` to select a Python executable. Keep assertions enabled. Generated meshes and motion tables stay in `display/build/loop`. [scene.py](scene.py) reads the actual kit archive and generates the assembly. [Loop.java](Loop.java) applies the poses to the selected models.

[Playback checks](playback.py) verify the extra closing pose before encoding, decode all 384 MP4 frames and 256 GIF frames and track the red paint around the oval. They check for stalled frames, large replay discontinuities and an unlimited GIF repeat flag. The closing pose is excluded from the video to avoid a duplicated frame.
