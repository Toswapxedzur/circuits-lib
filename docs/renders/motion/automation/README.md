# Automation components 21–40

Use the [current connection kit](../../interfaces/README.md) for stud locations, control assignments and pillar supports. The original comparison drawings below preserve earlier designs.

[Fillable comparison book](automation.pdf) · [Railway hardware](batch-1.png) · [Autonomous vehicles](batch-2.png) · [Lifting and handling](batch-3.png)

Each row uses one view and one scale for A–H. Scale varies between rows. The owner delegated the choice. Gold dashes on the original grids identify the designs collected on the [selection sheet](../fleet/selected-1.png). Click any overview row in the PDF for larger views. Choose a circle and save a copy to record your own selections. All choices start blank.

## Selected artwork

| Part and editable model | Pick | Reason |
| --- | --- | --- |
| 21 [Bogie frame](bogie.py) | A · H frame | Both axle paths and the central pivot stay visible. |
| 22 [Magnetic coupler](magcoupler.py) | A · Straight bar | A narrow bar separates the pivot from the two pole faces. |
| 23 [Buffer stop](bufferstop.py) | C · Centre pad | One dark pad lines up with the central coupler. |
| 24 [Pickup shoe](pickupshoe.py) | B · Twin arms | The gap between the arms makes the broad contact strip easy to see. |
| 25 [Semaphore](semaphore.py) | G · Spectacle | The paired lenses sit beside the pivot and leave the striped arm clear. |
| 26 [Pantograph](pantograph.py) | A · Diamond | The red linkage frames an open diamond below the collector. |
| 27 [Point motor](pointmotor.py) | C · Solenoid | A visible coil explains what drives the rod. |
| 28 [Axle counter](axlecounter.py) | B · Split heads | Separate heads show the order in which a wheel passes them. |
| 29 [Swivel caster](caster.py) | A · Trailing fork | The offset between swivel and axle reads even in a small view. |
| 30 [Crawler track](crawler.py) | D · Raised drive | The orange shaft socket sits above the three road wheels. |
| 31 [Motor driver](hbridge.py) | A · Fin stack | The tall heat sink distinguishes this controller from a small logic chip. |
| 32 [Shaft encoder](shaftencoder.py) | C · Twin feet | The square bore and index marks stand clear of the board. |
| 33 [Line sensor](linearray.py) | F · Pale sockets | Light surrounds make the three optical pairs easy to count. |
| 34 [Bumper switch](bumpwhisker.py) | A · Twin rods | Both plungers show behind one impact bar. |
| 35 [Inertial sensor](inertial.py) | D · Square carrier | The blue carrier frames the orientation mark. |
| 36 [Hall sensor](hallprobe.py) | A · Three leads | A flat black package sits directly on three metal leads. |
| 37 [Parallel gripper](gripper.py) | A · Flat jaws | Rubber pads show exactly which faces grip a block. |
| 38 [Hook block](hookblock.py) | B · Wide throat | The opening is large enough to read beside the pulley. |
| 39 [Linear actuator](ram.py) | E · Parallel motor | The motor is visible above the barrel, leaving the rod unobstructed. |
| 40 [Scissor lift](scissorlift.py) | A · Flat table | A single pair of crossed arms and one bright pivot explain the motion. |

## Use and fit

These are visual proposals. The program commands the motor driver directly. The [earlier pedal drawings](../mechanics/README.md) stay archived outside the proposed vehicle set. Blue mounts indicate structure, orange mechanics, red power, violet logic and teal sensing. Pole markings, signal colours and metal finishes belong to the parts themselves.

- **Railway** — Rail centres are 39 model pixels apart. Place the stop beyond the last sleeper. The shoe assumes a conductor 30 px from the vehicle centre. G and H need side and underside contact respectively. The overhead collector offers another power route. Either route needs a separate return path. The axle counter includes a single rail insert. Its two heads share a proposed direction-encoded output.
- **Vehicle** — The driver has five snaps for supply, return, a signed command and the motor pair. The encoder uses supply, return and two quadrature outputs. Its 4 × 4 insert turns with the shaft at height 20. The five-snap line sensor faces down in use and exposes three signals. The bumper has one normally open contact pair. The inertial board adds clock and data to power and return. The Hall package uses three contacts.
- **Handling** — A 6 × 6 post fits the gripper wrist. The hook block uses the existing double-flange pulley with a 12 px drum. Edit the actuator stroke or lift size in the model to change reach while preserving the fittings and pixel grid. The mobile lift has a tow eye and four octagonal rollers.
- **Open work** — Terminal behaviour, return wiring, powered attachment interfaces, moving clearances, loads, signal timing and vehicle physics remain untested. No simulation or integration changes are included.

## Reproduce

Each model links to the hardware references used for that drawing. With the installed display distribution, JDK 21, Python with ReportLab and pypdf, and Poppler available, run from the checkout root

```sh
sh docs/renders/motion/automation/render.sh
python3 -B docs/renders/motion/automation/book.py
```

[build.py](build.py) checks eight distinct geometries per part and supports `--check` once the stock models are available. [Automation.java](Automation.java) captures the models under `display/build/automation`. [book.py](book.py) assembles the PDF, checks all 160 radio buttons and renders the three sheets. Set `PDFTOPPM` to override the Poppler path.
