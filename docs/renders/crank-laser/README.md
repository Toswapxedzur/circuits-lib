# Hand-crank generators and lasers

[Cranks at rest](crank.png) · [Full turn](crank.gif) · [Laser on](laser.png) · [Laser off](laser-off.png)

Each letter identifies one design within its family. The original options use the 33 × 9 BC3b strip with two studs on a 12-unit grid. The red generator base and white laser base follow the existing source and light parts. These are editable artwork and motion studies. The electrical response, controls and beam interactions are open.

## Hand crank

### D · 2 × 3 generator

[Motion preview](dynamo.gif) · [Covered and open views](dynamo.png) · [Editable artwork](dynamo.py)

The revised generator occupies two rows and three columns. The 33 × 21 base has two active terminals at the front corners. The clear housing contains a silver motor with the original motor D surface pattern and two ivory gears. The grip is 18 pixels from the spindle, up from 11 in the original D. It rises eight pixels above the arm including the metal collar.

The loop shows two turns of the handle and three reverse turns of the smaller gear. Both gears use the same animation channel as the handle. The generator samples the pixel teeth at half-degree steps to check for overlap. The rotation is illustrative and uses no contact solver. The uncovered view omits the handle and cover to reveal the motor.

Allow space above neighboring parts for the long lever. Its outer corners sweep a radius of about 20.65 pixels around (4, −4.5) in the board plane, starting at y = 22. The assembly is shown in isolation. Run `sh docs/renders/crank-laser/render.sh dynamo` to regenerate just this preview.

### Original options

The handle turns around the vertical spindle. Dragging the grip around that spindle would be the intended gesture. The preview uses a constant speed to show the full sweep. D has stationary gear details inside the clear housing. H carries the flywheel around with the handle.

| Option | Construction | Axis x | Swept radius |
| --- | --- | ---: | ---: |
| A | Steel strap | −3 | 12.59 |
| B | Slotted arm | −2 | 11.60 |
| C | Raised crank | −2 | 11.60 |
| D | Clear gearbox | −3 | 12.59 |
| E | Copper spool | 0 | 9.62 |
| F | Side dynamo | −4 | 12.59 |
| G | Twin coils | 0 | 9.62 |
| H | Flywheel | 0 | 9.62 |

Every spindle sits at z = 0. The radii include the outer corners of the grip and arm. All handles reach outside the strip when turned. Check nearby tall components and stacked wires against the full sweep before integration. The generator verifies the moving boxes against the stationary parts at each height. The resting bounds alone cannot serve as the swept collision volume.

Edit [A–D](gear.py) or [E–H](open_crank.py). Each drawing returns the first moving box and the spindle coordinates. The preview keeps the rotating boxes together as a separate part bound to the engine’s spin channel.

## Laser

### Green hood on a pivot

[Moving head](tilt.gif) · [Off, level, down and up](tilt.png)

The owner chose E with G’s pivot. The green hood, white chevron and recessed lens rotate together about the left-to-right axle. The mount stays fixed. Its axle is one pixel higher than G’s so the corners of the 7 × 7 × 9 head clear the crossbar. The beam uses the same rotation as the head.

The preview sweeps from 25° down to 40° up. These angles illustrate the movement. The final stops and input behaviour remain open. To regenerate only this study, run `sh docs/renders/crank-laser/render.sh tilt`.

### Original options

The emitter faces the front edge of the board along positive z. Each lit state uses the same geometry as its unlit partner. Lens pixels provide the glow, and a projected red line starts at the centre of the aperture. The fade illustrates direction only. C and G show pivot hardware in a fixed position.

Edit [A–D](barrel.py) or [E–H](laser_cases.py). Each drawing returns the light centre in board coordinates. The beam and glow are preview effects in [PartsStudy.java](PartsStudy.java).

## Regenerate

Run `sh docs/renders/crank-laser/render.sh` from the project root with the local JDK 21, Python 3 and display libraries prepared. Add `stills` to skip the GIF. [generate.py](generate.py) checks texture dimensions, shaft clearance and matching laser geometry. The preview builds its own model files and textures under `display/build/crank-laser/assets`. Keep each atlas with its own models.
