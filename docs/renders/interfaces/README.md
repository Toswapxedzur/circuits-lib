# CircuitsLib control and support kit

[Controls](controls.png) · [Shaft-free assemblies](supports.png) · [Circuit changes](circuits.png) · [Mounting](mounts.png) · [Index](index.md) · [Registration data](interfaces.json)

Design revision based on `e97f7eb`. The owner selected deck D and requires a structural path to a pillar for each installed object. Shafts transmit torque only. These new pin assignments, fittings and control modes are design proposals. Integration and simulation remain with the implementer.

## Import

Extract the archive. The two resource directories are relative to the display resource root. Load the named JSON models and referenced PNGs without regenerating artwork at runtime. The `view_` prefix keeps the proposed models separate from stock IDs. Map the chosen IDs in the part registry. Each of the 60 primary entries has `physics: true`. Include its referenced supports, including the separate `platform_top` on frame 14. Do not offer examples, state pictures or size and material presets as additional inventory items.

Use the committed contact map. The model's `connectors` supply the numbered ports consumed by the existing engine. Each terminal has one node, even when it has both a top stud and an underside socket. `stud` is the base of the metal cap, `socket` the inner contact plane, in local X,Y,Z pixels. Y is up. Stud pitch is 12. Wire from underneath when `wideTop` is false. That field checks local box clearance for a 9 px strip and reserves the optical sweep. Check adjacent parts, angled surfaces and motion separately. Keep joined boards electrically isolated except where wired. Do not short equal X,Z positions on different decks.

- The two compass studs are isolated fixing points. Mechanical snaps and 6 × 6 post seats never become electrical terminals. A loose cell has two axial holder pads. The holder includes the seated cell artwork. Swap states when inserting or removing cells. Likewise s4 shows s5 already installed.
- On flexible leads snap each endpoint independently. The drawing poses do not constrain cable length on the board. A wire joins all its taps. The jumper pair has two isolated colour circuits. A probe touches the wire only at its tip. Dock loose tools and magnets with their matching clips when placed.
- The digit uses seven contacts. Enable and 8,4,2,1 select the numeral. The six-pin IC is a carrier. Bind the six existing pins to the selected chip definition. Manual knobs, laser, spotlight and electromagnet aiming use local interaction. The pan and tilt stands use powered position commands.
- The three scalar inputs on 73 accept the three colour channels or three line readings together. Both signed outputs and the clock/data bus remain available. Connect OUT1 and OUT2 to CMD on separate 31 drivers. Give each its own motor pair. Share V+ and GND. Use a driver for reversible loads. Drive a coil through a switched supply. Do not power a motor from a signal terminal. Power loss releases the brake and clutch, stops powered drives and leaves all captured parts retained.

## Support and motion

Each `requires` list specifies a supported installation. Repeated entries require distinct fittings. Each list in `alternativeSupports` is a complete substitute for `requires`. A journal built into a clutch, brake or bogie can locate a shaft. On D the two seated ends can locate it together. `board` means an already supported board. A board can sit on an inverted F foot on an anchored A pillar, or on D backed by its four posts. Anchor the first pillars to the foundation or vehicle structure. For a mobile assembly count the chassis pillar as the structural root in the vehicle frame. Never count the shaft, a wire, a belt, a contact, the ground plane touching a loose object or a loop of unanchored parts as a root. For a carrier attached to a bogie use the integrated journals in 21. The [bearing guide](carrier.md) gives the local transforms for each driven part.

Use journal_8 for both worm ends and journal_9 for both universal yokes. Turn the far bearing 180° about Y. Each of the four bogie hub seats accepts one hub. For the ball joint, snap ball_foot to an already supported board. Lower model 13 by 3 px in the foot frame. Its lower tenon occupies the shoe. Only the top mouth receives a new post.

Use the declared pillar mouths with the matching square post, inserting opposite the outward normal to the given depth. Mechanical studs are separate from the wire map. The rigid square post itself has no rotational degree of freedom. At a swivel or hinge constrain the two structural halves at the specified joint. Retain D with a thrust bearing at Y26. A shaft through the central opening drives the deck. It can be withdrawn without moving the frame or dropping the load.

Motion groups identify moving geometry on the revised drives. Indices are zero-based half-open ranges in the JSON element and quad arrays. Rotate around the specified local pivot, keeping the complementary case fixed. Translate pads 1 px inward to brake. For the actuator move the eye from X24 to X12 and shorten the exposed rod (element 26) from its fixed X8 face. For the turnout retract the shoulder and throw rod together by 6 px along −Z, shortening motor element 16 at its end. Keep the points locked until the last axle clears. Fit 27 on the dedicated shelf at the same origin. Use 28 in place of 36 px of rail. Lock 48 before releasing a train.

The assets include static fits and example poses. Implement the electrical components, state transitions and physical constraints in the game. Bounds are for selection and broad-phase tests. A solid bounding box would fill bores and block moving parts. Use the specified seats, fitted journals and clearances for attachment. The rail motor's internal gearing is schematic.

## Acceptance checks

1. Match each registered contact to its capped stud and, where present, its bottom seat. Place the IC and optical stands on prewired positions. Confirm under-board access. Verify the RGB channels and isolated generator supply independently.
2. Read three channels on 73 while commanding left and right motors separately and polling an inertial sensor. Reverse the actuator at each end stop. Cycle clutch and brake independently with their shafts removed and reinserted.
3. Refuse a shaft-only wheel, unsupported gear, one-ended belt, unsupported upper board and cyclic support graph. Remove a shaft from a supported drive. Its rotor stays captive. Release the last pillar and invalidate the affected structure. Check all four distinct posts on D.
4. Turn both servos through 45° with a 4 × 4 shaft inside the 6 × 6 clearance. Keep electrical strips fixed. Check brake and clutch wiring through the full turn. Check track gauge, turnout interlock and deck alignment with an occupied train.

From the checkout root with the display distribution installed, run `sh docs/renders/interfaces/render.sh` using JDK 21. Run `python3 -B docs/renders/interfaces/pack.py --check` to independently recheck the saved archive. Build-time tests cover contact hardware, indexed model resources, selected joint clearances and support dependencies. In-game acceptance tests above remain for integration.
