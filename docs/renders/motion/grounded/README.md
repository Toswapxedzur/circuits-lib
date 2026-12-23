# Programmed cars and trains

[Physics addition](../physics.md) · [Art catalog](../../catalog/CircuitsLib.pdf) · [Surface comparison](../../catalog/page-20.png) · [Drive example](drive.gif)

The owner chose independent wheel motors and general joints. Use the ordinary gear for a right-angle drive as a simulation rule. Keep dedicated bevel gears, steering hardware, pedals, suspension and aircraft outside the current set. The earlier drawings remain in the comparison archive. The five recommendations below are design studies pending owner selection.

## What earns a place

| Design | Job in the simulation | Recommendation |
| --- | --- | --- |
| [42A turnout](switchrail.png) | A choice of path at a junction | Keep. Mirror the same piece for the opposite branch. A and B turn 30°, C and D 22.5°, E and F 37.5°, G and H 45°. |
| [48F rail turntable](deck.png) | Turn a whole wagon around or align it to a depot road | Optional. F leaves the bridge clear. [H](curb.png) adds walks and guards inside the same octagon. Reversing the motor already handles ordinary return travel. |
| [02A worm screw](wormdrive.png) | A large reduction in a short space | Optional. In the proposed rule one turn advances the driven gear by one tooth. A 24-tooth gear gives 24 to 1. Leave backdriving open. |
| [04A differential](splitdrive.png) and 17 driven axle | Drive two wheels at unequal speeds from one motor | Hold both. Independent left and right drives already give separate speeds. A differential alone cannot command a turn. |
| [08B sprocket](chainwheel.png) and 07 chain | Teeth pull a chain at the rollers, as on a bicycle | Hold both unless the simulation distinguishes a slipping belt from a positive chain drive. [One tooth between rollers](engagement.png) shows the 12 px pitch. |

A car needs a board, power, a program, two driven wheels and a freely swivelling support. Use ordinary frame members and joints. Add a bumper only when it gives a useful contact surface, a hitch for towing, a sensor for feedback or a crawler track for distinct ground contact. A train can start with onboard power, a motor, a board serving as its frame, wheels and track. The owner plans a different cargo system, so the dedicated wagon chassis, hopper and cargo container (49–51) stay in the art archive. Add a bogie for a long frame, couplers for more wagons and supports for an elevated line. Third rail and overhead collection are alternative supply systems. Neither is needed with onboard power. Signals and counters are useful for automation. They can wait until multiple trains share routes.

## Control and fit checks

- **Car.** Proposed dual drive mode uses one 73G, two 31A drivers and two 16H motors. Give the board and drivers a common return. Keep supply and return on 73G, use its direct output for left speed, reuse the bus data contact for right speed, and leave the clock contact idle. Disable bus traffic in this mode. Each 31A receives one signed command and has its own motor pair. The mode requires a new pin assignment in the simulator. Normal bus mode retains only one direct output.
- **Drive illustration.** [Straight, bend and pivot](drive.gif) show target wheel velocities in diagram pixels per second. The 30 px track width is illustrative. Equal speeds give straight travel. The faster outer wheel covers a longer arc. Opposite speeds of equal magnitude keep the axle midpoint fixed. The caster follows the tangent. This is a steady rolling illustration without slip, acceleration or motor response.
- **Fittings.** The 2 × 2 geared motor pin takes adapter 18C to drive a 4 × 4 square shaft. Use separate shafts on the two sides. Each runs through bearing C and drives road wheel B through the 6 × 6 shank of hub H. The bearing’s 6 × 6 opening clears the rotating diagonal of the shaft. Structural posts stay separate. Use 12 px between studs.
- **Turnout.** Select a branch before the first axle arrives and retain the route through the last axle. Constrain motion to distance along that route. Use the same centreline for both rails with offsets of ±19.5 px. The previews show the diverging position. Check entry and exit tangents, the crossing gap and the mirror direction.
- **Turntable.** For the original clearance example, centre a 156 px wagon on the 168 px deck for 6 px at either end. Lock movement during rotation, align both rails to the exit, then release the wagon. Interior flats are 178 px apart. Guarded variants shorten the walkways for rotation. Vehicle body overhang still needs a separate sweep test.
- **Art.** Inspect [the octagon](curb.png) at native size. Each flat has its own square pixel grid. The casting joint meets the coping and both walls. Only the last pixels meet the mitre. The comparison sheets show options at a common scale within each family.

## Editable studies

Run `sh docs/renders/motion/grounded/render.sh` from the checkout with the display distribution installed and JDK 21 available. `python3 -B docs/renders/motion/grounded/generate_set.py --check` checks the five families using the fleet generator after the stock export exists. Regenerate the car diagram with `java -Djava.awt.headless=true docs/renders/motion/grounded/Drive.java`. The catalog render script can replay the packed models separately. No gameplay, wiring or physics was integrated.

[Drive control](https://docs.wpilib.org/en/latest/docs/software/hardware-apis/motors/wpi-drive-classes.html) · [Worm geometry](https://khkgears.net/pdf/2025/worm-gears.pdf#page=17) · [Axle differential](https://www.eaton.com/content/dam/eaton/products/differentials-traction-control/eaton-ebook-5-things-differentials-epdl200-0617.pdf#page=4) · [Chain and sprocket](https://www.ustsubaki.com/products/sprockets/) · [Rail switches](https://railwayengineering.no/chapters/16-switches-and-crossings/) · [Rail turntables](https://handling.com/products/rail-maintenance-equipment/turn-tables/)
