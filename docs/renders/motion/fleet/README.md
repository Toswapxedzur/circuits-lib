# Fleet artwork 21–80

Use the [current connection kit](../../interfaces/README.md) for stud locations, control assignments and pillar supports. The original comparison drawings below preserve earlier designs.

[Comparison book](fleet.pdf) · [Four example builds](examples.png) · [21–40](selected-1.png) · [41–56](selected-2.png) · [57–80](selected-3.png)

The owner delegated the design choices. The [previous twenty picks](../automation/README.md) stand. The earlier list ended at 40, so this collection fills gaps in the rail, freight, aircraft and autonomous vehicle designs. It leaves the earlier driver pedals and deferred components outside the set. The aircraft are exploratory.

The book starts with four examples and the 60 selections. Click a new part on pages 3–4 to see its eight options. The selected letter is marked on each detail page. Change a circle and save a copy to keep a different choice. The illustrations and overview labels stay fixed. Scale is constant within each row. The selection plates enlarge smaller hardware for visibility.

## All eight options

[41–48 · Rail routes](batch-1.png) · [49–56 · Freight and towing](batch-2.png) · [57–64 · Fixed-wing aircraft](batch-3.png) · [65–72 · Rotorcraft and power](batch-4.png) · [73–80 · Control and sensing](batch-5.png)

Each editable module links to its hardware references. Blue identifies structure, orange moving mechanisms, red power, violet logic and teal sensors. Working surfaces keep their own materials. The pallet is loose timber. The yellow route marker is a passive tag with a blue structural foot. Red blade tips and the sleeve on the probe are markings.

| Part and source | Selected artwork | Reason |
| --- | --- | --- |
| 41 [Curved track](curve.py) | B · 45 degrees | Two sections make a right angle. Keep the other radii as track settings. |
| 42 [Turnout](turnout.py) | A · Right fork | The short approach keeps the throw bar visible. Mirror it for a left fork. |
| 43 [Rail crossing](diamond.py) | A · Square | A square intersection suits the board grid. |
| 44 [Track incline](grade.py) | C · Single posts | The open gaps show the change in height. |
| 45 [Third rail](conductor.py) | H · Feed lug | The exposed feed lug shows where a wire connects. |
| 46 [Overhead line](overhead.py) | C · Catenary | The short hangers separate the support cable from the contact wire. |
| 47 [Rail bridge](railbridge.py) | H · Side frames | Open sides keep wheels visible as the wagon passes. |
| 48 [Rail turntable](railtable.py) | D · Guard rails | Two guards outline the rotating deck against the stationary pit. |
| 49 [Wagon chassis](flatcar.py) | A · Open frame | The open centre leaves space for either cargo body. |
| 50 [Hopper](hopper.py) | B · Twin bays | Both discharge bays show below the rim. |
| 51 [Cargo container](container.py) | A · Dry box | Vertical corrugations and twin doors read from either end of the bridge. |
| 52 [Trailer hitch](hitch.py) | B · Clevis | A removable pin passes through both cheeks. |
| 53 [Forklift mast](mast.py) | A · Centre ram | One visible cylinder leaves room for the forks. |
| 54 [Cargo fork](fork.py) | F · Low backrest | The backrest keeps the rear edge of the load in view. |
| 55 [Pallet](pallet.py) | A · Five boards | Five plain boards show the grain and the fork openings. |
| 56 [Tow bar](towbar.py) | C · A-frame | The two arms spread from the eye to a broad attachment. |
| 57 [Wing](wing.py) | A · Trainer | One straight spar stripe runs toward a red tip. |
| 58 [Aileron](aileron.py) | A · Straight | The stripe continues across the joint and one horn shows where to connect the rod. |
| 59 [Tailplane](tailplane.py) | A · Split elevator | The centre gap leaves room for the rudder. |
| 60 [Rudder and fin](fin.py) | B · Tapered fin | A stepped leading edge keeps the fin distinct from the straight rudder. |
| 61 [Propeller](airscrew.py) | F · Slim twin | Two narrow blades match the red wing tips. |
| 62 [Landing gear](undercarriage.py) | A · Spring strip | One fork and two octagonal tyres leave the underside open. |
| 63 [Fuselage](airframe.py) | E · Open bay | The open tray exposes the space between the two rails. |
| 64 [Airspeed probe](pitot.py) | D · Red sleeve | The sleeve identifies the base of the silver probe. |
| 65 [Main rotor](mainrotor.py) | C · Three blades | Three blades make the rotor easy to distinguish from the plane propeller. |
| 66 [Tail rotor](tailrotor.py) | A · Twin paddles | Two short paddles fit beside the tail bearing. |
| 67 [Swashplate](swash.py) | A · Twin horns | Two opposing horns leave the central sleeve visible. |
| 68 [Tail boom](boom.py) | B · Pitch rod | Two guides hold the pitch rod alongside the spar. |
| 69 [Landing skids](skids.py) | A · Pipe skids | The raised toes show the front of the frame. |
| 70 [Brushless motor](brushless.py) | A · Open bell | The openings show the copper windings. |
| 71 [Speed controller](esc.py) | B · Short fins | Three visible pads make the phase connections clear. |
| 72 [Flight controller](stabilizer.py) | G · Stacked | The orientation arrow and four sockets stay visible from above. |
| 73 [Program board](computer.py) | G · Reset key | The reset key, chip and pin rows distinguish the board from a sensor. |
| 74 [Radio link](transceiver.py) | A · Whip | A single upright antenna keeps the other snaps accessible. |
| 75 [Charging dock](dock.py) | D · Side guides | White guides lead the vehicle toward both charge pads. |
| 76 [Battery pack](energy.py) | A · Foil pack | A foil pouch, end tape and polarity marks make the pack identifiable. |
| 77 [Load cell](weigh.py) | B · Load plate | A separate plate marks the load end of the beam. |
| 78 [Wind vane](vane.py) | H · Arrow | The red nose and pale tail show which end indicates direction. |
| 79 [Rain gauge](rain.py) | D · Wide mouth | The wide rim exposes the funnel and drain. |
| 80 [Route beacon](beacon.py) | D · Twin clamps | Two clamps hold the yellow marker across one tie. |

## Example builds and clearance

[fit.py](fit.py) assembles the selected geometry at native size. The models use a 12 px stud pitch. No pose includes a driver.

- **Container wagon** — Two 21A bogies sit 84 px apart on the 49A chassis. The four corner pads take 51A or 50B. The render uses the selected 47H bridge at 180 px long. Rail centres are 39 px apart. The loaded wagon measures 156 px long and reaches 88 px above the rail heads. Use a 168 px 48D turntable and 96 px 46C wire clearance for this wagon. The individual comparisons show shorter 120 px tables and a lower 72 px wire. The large settings give 6 px at each end and 8 px overhead in the straight, centred pose. A collector needs to meet the chosen wire height. The side conductor at Z +30 pairs with 24B.
- **Pallet pickup** — 54F sits on the carriage of 53A. Both blades enter 55A. The pallet is 16 px forward of its seated position so the entry remains visible. The previous mobile lift also has an eye for the 52B pin.
- **Trainer** — Mirrored wing and aileron pairs meet 63E at the blue crossbars. The tailplane carries the fin. A simple skid supports the tail when parked. The nose shaft shows how the propeller fits. The open bay is empty.
- **Rotorcraft** — A small block body ties together the landing skids, mast and tail clamp. The main and tail shafts pass through square hubs. The illustrative body, skid and shaft fittings are assembly fixtures. The drawings omit power transmission, pitch linkages and servo routing.

The curve, grade and track lengths can vary independently. Grades are exaggerated for comparison. A full route still needs vertical transitions, track clearance on curves and moving switch geometry. Turning, loads, airflow, flight, electrical response and controller software have not been simulated. These selections cover artwork only.

## Proposed connections

| Parts | Connections |
| --- | --- |
| 64, 77–79 | Supply, reading or pulse, return |
| 70 | Three motor phases and a 4 × 4 mechanical output |
| 71 | Two supply snaps, three phase snaps and a separate command socket |
| 72, 74 | Two supply and two serial connections |
| 73 | Revised G has a supply pair, three inputs, two outputs and a two-wire bus. The original illustration has five studs. |
| 75, 76 | Positive and negative. The dock also has two exposed mating pads. |
| 80 | Passive route ID for a compatible reader on the vehicle |

## Reproduce

From the checkout root use JDK 21, the installed display distribution, Python with ReportLab and pypdf, and Poppler. The first command supplies the previous selection images and is only needed when those intermediates are absent.

```sh
sh docs/renders/motion/automation/render.sh
sh docs/renders/motion/fleet/render.sh
python3 -B docs/renders/motion/fleet/build.py --check
python3 -B docs/renders/motion/fleet/book.py
```

[build.py](build.py) checks dimensions, box overlap, contact for box-only parts and eight distinct geometries per family. The full check includes the larger wagon settings. [Fleet.java](Fleet.java) captures the previews and rejects clipped views. [book.py](book.py) generates the PDF and nine PNGs, verifies the 320 controls and changes all 40 answers in a temporary copy to check saving. Set `PDFTOPPM` if Poppler is outside the search path. Individual renders stay under `display/build/fleet`.
