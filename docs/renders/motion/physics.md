# CircuitsLib physics addition

**Recommended scope · 60 placeable part types plus board and simulation features.** Players build mechanisms, programmed cars and trains from the same parts. Cargo handling is planned for a separate design. This list describes the proposed addition. The [art catalog](../catalog/README.md) also contains experiments and retired parts.

[All 60 parts in one image](../catalog/physics.png) · [Structure and transmission](../catalog/physics-1.png) · [Mechanisms and vehicles](../catalog/physics-2.png) · [Railways and sensors](../catalog/physics-3.png)

[Current control and support kit](../interfaces/README.md) · [Stud and mount index](../interfaces/index.md) · [Model and texture archive](../interfaces/CircuitsLib-interfaces.zip)

**Structural rule.** Every installed object needs a load path to at least one anchored pillar. A board can distribute support to all the modules attached to it. A 4 × 4 shaft only transmits torque. It cannot carry a wheel, a rotor, a board or any other load. A retained bearing carries the rotor even when the shaft is removed. Structural sockets accept fixed 6 × 6 posts. Rotation belongs to the bearing or joint. The extra fittings in the kit belong to the assemblies and do not change the 60-part inventory.

## Parts

Each named entry counts once. Sizes, finishes, handedness and poses are settings. Compact and heavy-duty servos count as two models. The 60 exclude existing circuit parts, earlier servo variants and the baseboard itself.

| Group | Count | Parts |
| --- | ---: | --- |
| [Structure](frame/README.md) | 5 | Pillar or beam, board foot, elbow, fixed T-joint, swivel T-joint |
| [Joints](mechanics/README.md) | 4 | Cross joint, hinge, ball joint, mechanical turntable |
| [Shafts and fittings](octagon/README.md) | 6 | Square shaft, bearing, wheel hub, shaft coupling, universal joint, motor adapter |
| [Transmission](transmission/README.md) | 5 | Gear, gear rack, worm screw, pulley, flat belt |
| [Rotating mechanisms](shaft/README.md) | 3 | Flywheel, clutch, disc brake |
| [Linkages](linkage/README.md) | 3 | Crank arm, connecting rod, linear slide |
| [Actuation and control](grounded/README.md) | 6 | Geared motor, compact servo, heavy-duty servo, linear actuator, motor driver, program board |
| [Road vehicles](../catalog/page-10.png) | 3 | Road wheel, swivel caster, protective bumper |
| [Rail vehicles and stops](automation/README.md) | 4 | Train wheel, bogie frame, magnetic coupler, buffer stop |
| [Track and supports](railway/README.md) | 7 | Straight track, curved track, incline, turnout, rail crossing, track stand, rail turntable |
| [Rail automation](../catalog/page-11.png) | 2 | Point motor, axle counter |
| [Environment and optics](field/README.md) | 6 | Light colour sensor, optical distance sensor, wind speed sensor, wind vane, air pressure sensor, rain gauge |
| [Motion and contact sensing](../catalog/page-06.png) | 6 | Shaft encoder, line sensor, bumper switch, inertial sensor, Hall sensor, load cell |

Both servos use square shaft outputs. The owner selected [rotating platform D](platform/README.md). The [servo preview](platform/servo.gif) shows a square drive turning the upper board on fixed structural posts. The older comparison sheets preserve the original arms.

The ordinary gear also handles right-angle drives. The worm provides compact reduction. The mechanical turntable rotates an attached assembly, while the rail turntable aligns a section of track with an exit. The protective bumper takes contact and the bumper switch reports it electrically.

## What the simulation adds

- **Boards and ground.** Start with a primary board above a ground plane. Add more boards, join them on the stud grid and allow parts to straddle a seam. Support holes, studs on either face, solid and translucent finishes, and fixed or movable assemblies. A movable board can carry its own circuit and serve as a vehicle frame.
- **Mechanical motion.** Support gravity, mass, contact, friction, rotation, sliding, joint limits and loads on motors. Fixed connections hold their relative positions. Swivels and hinges move on their allowed axes. Gears transfer rotation by ratio, belts link pulleys and linkages turn rotation into linear travel.
- **Programmed cars.** Give each side an independent signed motor command. Equal speeds drive straight, unequal speeds turn and opposite speeds pivot. A caster supports the free end. The [drive animation](grounded/drive.gif) illustrates these cases. Revised board 73G provides three inputs and two signed outputs alongside its supply pair and two-wire bus.
- **Trains.** Constrain wheelsets to the selected path while retaining motion along it. Lock a turnout until the last axle clears. Stop a train before rotating the deck and release it only when the rails align. Use onboard electrical power initially.
- **Sensor readings.** Expose light colour, distance, wind speed and direction, air pressure, rainfall, shaft motion, line position, contact, inertial motion, magnetic field and load to circuits. The environmental readings need corresponding world conditions. Scenery and player skins remain separate artwork.

## Shared dimensions

- One stud pitch is 12 model pixels. A fixed structural post is 6 × 6. A rotating shaft is 4 × 4 and clears a 6 × 6 bearing opening. The motor adapter joins a 2 × 2 pin to the shaft.
- Gear sizes are 8, 16, 24, 32 and 40 teeth. Pulley diameters are 12, 24, 36, 48 and 60 px. Flat belt lengths advance in 2 px steps.
- Road and train wheels retain eight flat faces and use a smooth rolling radius of 12 px. Rail centres are 39 px apart. Use rectangular concrete ties.

## Scope decisions

**Owner direction.** Cargo handling will have a different design. Omit the dedicated wagon chassis, hopper and cargo container (49–51). Use a board on bogies for a wagon. Omit dedicated steering and suspension, driver controls, separate bevel gears and aircraft.

**Recommended deferrals.** Keep the forklift mast, cargo fork, pallet, gripper, hook block and scissor lift with the future handling study. General-purpose motion and load sensing remain available. Revisit the differential, driven axle, chain, sprocket, crawler track, kart rear mount, tow bar and hitch only when they add distinct behavior.

Use track stands and beams for bridges. Defer dedicated bridge spans, third-rail and overhead pickup systems, semaphore, route beacon, radio link, charging dock and dedicated battery pack. Reuse the existing power sources, motors, lights, switches, crossing signals, barrier, bell, winch and magnets where appropriate.

The [turnout](grounded/switchrail.png), [rail turntable](grounded/deck.png) and [worm](grounded/wormdrive.png) are included by function. Their latest artwork recommendations are 42A, 48F and 02A. This list records design scope only. Integration requires a separate selection.
