# The 3D workbench

The same [stepping code](src/sim/physicalWorld.ts) drives local, Cloud and Live designs. Local runs Jolt and ngspice in a browser worker. In a room, Java runs native ngspice, calls the [shared world worker](scripts/worldServer.ts) and broadcasts one authoritative checkpoint to all clients. See [server setup](SERVER.md) for the Node dependency.

## Backend choice

Use Jolt Physics for rigid bodies and constraints in both 3D workers. Keep the circuit solver, mounting rules and optics in CircuitsLib. Run `npm run parity -- --benchmark` to time the 42 shared scenarios without network latency. Round zero warms the solvers. The mobile timings include world creation and electrical solves for scenarios with moving bodies.

## Stud joints

[Placement](src/studFit.ts) matches local sockets to face addresses. A single attachment or a part spanning several boards creates a dynamic body. Jolt hinges hold the socket center and normal while leaving yaw free. [Joint projection](src/studPhysics.ts) closes small solver errors. With multiple posts on the same face the fitted part travels with its board. The solver disables collision within a hinge pair, including payload rigidly carried by the host panel.

[Point grabs](src/grab.ts) apply force at the selected surface. A rigid payload transfers force and torque to its board. A part on a single post can swing. Hold **M** before dragging to edit the placement directly. Only deliberate placement, dragging or a terminal edit can seat an open socket.

[Stud loads](src/studRelease.ts) estimate the reaction from applied forces, moments and changes in body velocity. The solver averages each socket’s force vector over 50 ms. Above 6,000 board force units (mass × scene units/s²) the most heavily loaded eligible socket releases. The next tick evaluates the remaining joints. This is an approximation of joint stress. Locked parts, glued plates and dedicated fittings keep their constraints. A release that would invalidate the assembly is skipped.

A socket on a moving post follows its parent through the stack. The electrical connection follows the seated sockets down to the underlying contact. A released stack retains its internal connections. Stacked parts can turn on a centered stud. [Clearance](src/clearance.ts) checks the socket and post share a face, position, height and axis before allowing the four socket walls to sweep past the corners of that post. Jolt uses a cylindrical core for the seated post. The visible stud stays square, and open posts and nearby housings keep their full collision shapes.

[Connection trials](src/studTrial.ts) use current 3D socket distances, then solve the mounting constraints of the affected assembly in a temporary copy. Each panel can translate and turn in the saved board format. Each spanning part keeps its length and pivots. A damped least-squares solve closes the post gaps before solid and cable checks. A failed trial leaves the running world unchanged. This is a positional solve, with Jolt stepping the accepted assembly during play. The final release stores the full orientation for tilted and underside parts.

[Cable limits](src/cableLimits.ts) use the live socket positions. Slack permits relative motion. A taut cable pulls on free boards and applies a turning force to parts on a single stud. The saved route and live route must both fit the cable length.

## Controls

- In the Inspector, expand **Body** to set material, mass, friction, restitution and launch velocity. **Release part** disconnects the terminals and starts the part one post spacing above its mount. Its mounting space stays reserved. Remove any dependent parts first. **Return to board** restores the connection. Use **Environment → World → Return all loose parts** to retrieve everything.
- **Eject cell** opens a battery holder and disconnects it. Selecting the cell opens the holder's Inspector. Moving the empty holder leaves the cell in flight. **Reinsert cell** restores power.
- **Mechanical link** connects a shaft, reversing gear, torsion hinge or spring to another part. Choose a driver by model and mounting coordinates. The ratio is output speed divided by input speed in magnitude. A hinge adds restoring torque. A spring resists changes in separation from the initial offset. Release at least one end for linear motion.
- **Square shaft** engages when the fluorescent rotor is seated on the low-speed motor. Aim at the shaft to place it. The Inspector shows engagement, rpm and torque. Connected selection includes the hub. Lifting it off the shaft or releasing either part disengages it. A manual joint on the rotor takes priority.
- **Motor physics** enables inertia, torque and back EMF. Adding a rotary link enables this automatically. A running motor can turn a mirror or back-drive a generator. Raising the load can stall a drive and increase its current. New motors and fans have this option enabled. Unlinked motors with this option off keep their earlier electrical ratings. Their phase still drives drawing, optical obstruction and collision.
- **Trip current** is an optional instantaneous current limit in amperes. Exceeding it opens the component until you change the limit or reset the simulation. A disconnected capacitor retains charge. There is no thermal model. The existing manual circuit temperature setting is independent.
- **Magnetism & flow** sets signed magnet strength along local X, coil turns, drag area multiplier and lift. Steel responds to magnetic fields. A reed can close from its field or the manual switch.
- **Environment → World** controls gravity, wind, the water surface and current. **Show fields** draws sampled air and water velocities, magnetic directions and mechanical links. It also reveals the water surface. Switching the overlay off leaves the forces active.

## Mechanical contacts

A mounted motor transmits reaction torque to its housing and carrier. A keyed socket locks to shaft phase. Moving heads sweep their oriented collision shapes against mounted obstacles, so a blocked blade stalls its drive until it reverses or the obstruction moves. The solver samples the swept arc and refines the first contact. Fast, very thin geometry can pass between samples. Flexible cord spans are excluded from this mounted sweep. For loose bodies, both Jolt substeps feed estimated normal impulses back to mounted shafts.

[Mechanical interfaces](src/interfaces.ts) are defined by model geometry. The current catalog uses the low-speed motor and fluorescent rotor. Private [tests](tests/hybrid.test.ts) exercise additional interfaces without adding parts to the inventory. Matching gears share a speed ratio and reflect inertia and torque through the train. Inconsistent loops lock. A taut open belt transfers torque up to its friction limit. A bearing allows twist and optional axial travel. A straight guide preserves motion along the rail and stops outward motion at its ends. Wheel traction uses a flat board and a friction limit based on weight. These are idealized constraints. Existing manual links remain available.

## Time and persistence

A 50 ms tick first measures currents and checks current limits. Three mechanical steps at 60 Hz each include two Jolt substeps at 120 Hz. The final pose sets the optical paths, reed contacts and motor voltages. A changed circuit is measured again from the original capacitor charges. Only the final result commits. Pausing time freezes both the electrical and mechanical simulation between steps. A stopped layout without an explicit pause can settle under gravity before its first run.

Structural changes such as a released joint update the working design. Motion and control inputs alone do not trigger saves. Live room state and recorder samples include the physical state. New branches, historical restores and simulation resets start with fresh physical state. Recreating a deleted part through undo starts its motion anew. The rendering camera never advances physics.

## Model and limits

- Positions use 12 units per post, +Y up, gravity −30 at 1×. Jolt uses compound shapes built from modeled boxes and thin faces. Estimated mass and inertia sum rest-pose contributions, so overlapping pieces can overestimate volume. Panels have a 0.04-unit contact skin. The board is a finite slab with a top at Y = 0. The sea glass at Y = −2 extends in every horizontal direction. Free bodies can leave the slab and rise without a ceiling. Changing board size preserves their position, orientation and velocity. Cables and wheel contacts also use the lower surface beyond the slab.
- A rotary tree reflects inertia by the squared speed ratio. Motor windings use one quarter of rated resistance, with a 0.1 Ω minimum. Torques use N·m with a board-scale conversion, and driven speeds are bounded at 500 rad/s. Ideal shaft constraints transmit loads without modeling individual teeth. The electrical contacts of mounted parts stay at their mounting points.
- Magnetic dipoles have a finite core and induced steel attraction. The reed closes at 0.10 and reopens below 0.075 in normalized field units. Fluid forces sample eight points on an equivalent box to model drag, lift, partial immersion and buoyancy. Fans add a spreading wake, thrust and shaft load. Water is a level surface with an imposed flow. There is no free-surface wave or electrical leakage solver.
- [Optics](README.md#optics) uses the same transforms as the renderer. The overlay limits detailed clusters to 32 fans and 24 magnets. All sources still contribute to sampled forces.

## Checks

From `web/`, run `npm test`. [Integrated checks](tests/live.test.ts) cover a motor-driven beam and detector, overload, paused coil current, independent cell motion, high-speed release and module links. [Jolt checks](tests/render-physics.test.ts) use the actual WASM binary. With the [server](SERVER.md) running, `npm run parity` compares the browser solver and server, including rotor angles and contact states.
