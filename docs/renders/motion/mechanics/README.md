# Mechanical parts 01–20

Use the [current connection kit](../../interfaces/README.md) for stud locations, control assignments and pillar supports. The original comparison drawings below preserve earlier designs.

[Fillable comparison book](mechanics.pdf) · [01–08](batch-1.png) · [09–16](batch-2.png) · [17–20](batch-3.png)

Click a row in the PDF to compare that part at a larger scale. The eight letters identify shapes within a row. The designer pick appears in gold. The circles are blank so the owner can mark a different combination and save a copy. All recommendations are provisional.

| Part and editable model | Designer pick | Reason |
| --- | --- | --- |
| 01 [Bevel gear](bevel.py) | G · Eight spokes | Carries the eight straight spokes of the earlier spur gear into the cone. |
| 02 [Worm screw](worm.py) | A · Single start | One thread is easy to follow from end to end. |
| 03 [Gear rack](rack.py) | G · Guide rail | A light runner under the teeth echoes linear slide F. |
| 04 [Differential](differential.py) | A · Open carrier | The two outputs and small brass gears are visible together. |
| 05 [Clutch](clutch.py) | C · Disc pack | The stacked discs distinguish it from the shaft coupling. |
| 06 [Universal joint](universal.py) | A · Open fork | Both pivots stay in view between two straight yokes. |
| 07 [Drive chain](chain.py) | A · Waisted plates | A waist makes each narrow link easy to count. |
| 08 [Sprocket](sprocket.py) | G · Eight spokes | Repeats the square orange bore and eight-spoke web, with deeper gaps for rollers. |
| 09 [Compression spring](spring.py) | A · Cylinder | Constant pitch and a bright upper edge keep the turns legible. |
| 10 [Shock absorber](shock.py) | B · Coilover | The rod, spring and two eyes are all visible. |
| 11 [Suspension arm](wishbone.py) | A · Wishbone | Two straight rails lead from the bushes to the orange socket. |
| 12 [Hinge](hinge.py) | B · Lap joint | A single pivot stands out between two blue ends. |
| 13 [Ball joint](balljoint.py) | A · Open cup | The angled pin shows the available direction of travel. |
| 14 [Turntable](turntable.py) | E · Geared table | Four studs sit over an exposed drive gear. |
| 15 [Cross joint](cross.py) | B · Cast block | The central metal block separates the four blue post sockets. |
| 16 [Geared motor](gearmotor.py) | H · Two stages | A small brass seam separates the reducer from the motor can. |
| 17 [Driven axle](liveaxle.py) | C · Offset gear | An offset drive leaves the middle of the shaft accessible. |
| 18 [Motor adapter](adapter.py) | C · Split clamp | The split and bolt recall the selected clamp coupling. |
| 19 [Accelerator](accelerator.py) | C · Twin strips | Two long rubber strips emphasise the narrow pedal. |
| 20 [Brake pedal](brakepedal.py) | B · Twin ribs | The horizontal pair contrasts with the accelerator's vertical pair. |

## Fit and limits

Each drawing module names its real hardware references. The plate, socket and shaft sizes follow the [CircuitsLib mechanical set](../octagon/README.md). The motor adapter steps from a 2 × 2 output pin to a 4 × 4 square shaft. The chain uses 12 px between rollers. Chain H pairs with sprocket H for a double row. Hinge and cross sockets take 6 × 6 structural posts. The pedals use lime control strips with two exposed snaps. Electrical response and terminal behaviour remain open.

These are visual studies at one size per option. A common camera and scale apply within each family. The parts can differ in scale between rows. The gear teeth, screw thread, ball and spring are stylised. Meshing, chain motion, loads, full joint travel, pedal response and the vehicle simulation still need engineering work.

- Use the 5 px radius version of spring 09A in the 10 × 10 pocket of arm 11C. The pictured 10 px radius sample is too large.
- The tabs on arm 11H take a single eye such as 10A. The fork of shock 10E conflicts with those tabs.
- Pulley 17F needs extra clearance under the shaft. The sample axle illustrates drive layouts independently of the earlier passive kart.

## Regenerate

From the checkout root with the installed display distribution, JDK 21, Python with ReportLab and pypdf, and Poppler on the path, run

```sh
sh docs/renders/motion/mechanics/render.sh
python3 -B docs/renders/motion/mechanics/book.py
```

[build.py](build.py) accepts `--check` for geometry checks without rendering. [Mechanics.java](Mechanics.java) renders the individual views into `display/build/mechanics`. [book.py](book.py) holds the designer picks and checks all 160 form controls. Set `PDFTOPPM` to supply a separate executable path.

The first render showed that the long rack and chain samples lost individual details in the overview. The second used five teeth and three links, straightened the wishbone bars and opened up the view of the differential. The final pass raised the reflected light under the worm thread, tilted the exposed ball stud and cleared the hinge cheeks under accelerator D. The working drafts are in `display/build/mechanics/draft1` and `draft2`.
