# Pillar bearing and captive hubs

Pull out the square shaft and the wheel stays on its post, free to turn. All fitted examples in [carrier.py](carrier.py) show the assembly with the shaft removed.

The **rotor** locks to the face of a hollow journal. Two shoulders on the journal trap it in a fixed liner. The liner sits in the split cap of bearing C, which takes the load to a 6 × 6 pillar. The cap and bolts follow the original SKF split housing reference. The wheel retains hub H and its two fasteners. The square drive supplies torque only.

## Installation

1. Anchor the post to a board foot or a retained frame. Push the upper 4 px of the post into the downward socket and lock it. In the local drawing the mouth is at (0,4,0) and the stop is at (0,8,0). The examples show one 24 px post from Y −16 to 8. The lower end remains visible for attachment.
2. Fit the journal between the split liner halves and close the cap. The bearing turns about Z through (0,20,0). Lock the rear face of the accessory socket against the round nose at Z 8.5. This is a rigid face joint. For a wheel, attach the hub shank here and fasten the wheel to its front flange. The hub, nose and thrust shoulders turn together.
3. Align the square openings. Slide in a 4 × 4 shaft along Z. Match its angular position to the journal while engaged. Removing the drive releases torque and leaves the journal and rotor captive.
4. Allow the full swept radius to clear the board, ground and neighbouring assemblies. For large gears extend the support or overhang the edge. Use one retained assembly per pulley and pass the belt over both drums.

## Fitted drawings

All keys below have the prefix `support_`. Dimensions use model pixels. The samples preserve the loose catalog drawings.

| Key suffix | Installation |
| --- | --- |
| carrier | Split bearing with nose and shoulders. The pillar socket is empty. |
| road, rail, hub | Wheel and hub centres at Z 11. The train flange faces the bearing. |
| gear, pulley, flywheel, crank | Centres at Z 11. The gear example has eight teeth. The pulley drum measures 36 across flats. |
| worm | Centre at Z 24. Two posts at Z 0 and 48. Both noses reach 8 inward. |
| universal | Two posts as above with noses reaching 9 inward. The straight pose shows two separate shaft ends stopping at Z 15 and 33. Keep each carrier coaxial with its own yoke when setting a bend. |
| coupling | Centre at Z 18.5. Insert shafts from opposite sides to meet at the centre. |
| adapter | Turn the adapter 180° about Y. The 4 × 4 shaft and 2 × 2 pin stop at the step at Z 15.5. |
| bogie | Link the central 6 × 6 post to a supported vehicle frame. Its lower end seats at Y 24 through the upper mouth at Y 28. Use a separate swivel above the fixed seat for steering. Four short liners replace the plain windows of bogie A. Wheel axes run along Z at X ±18 and Y 20. Journal centres are at Z ±11. Nose faces at Z ±17 hold wheel centres at Z ±19.5. |

## Geometry checks

The 24-sided moving journal has a 3.75 px outer radius. Even at its corners it clears the stationary liner flats by at least `3.825 cos(π/24) − 3.75 ≈ 0.042` px. Both 8 × 8 shoulders extend beyond the liner opening at every angle. Each has 0.125 px of axial play. The nearest pulley guide begins at Z 6.5 and the front shoulder ends at 5.625. The round nose fits inside the smallest guide's 4 px inner radius.

Running `carrier.apply` checks all five gear and pulley sizes, projecting each face onto the shaft cross section to verify a clear withdrawal path at matching phase. It checks the two blind universal sockets separately, checks both adapter sizes and rejects overlapping boxes. The samples are static fit studies. The renderer uses overall bounds for framing. A physics implementation needs a retained revolute joint at each liner and a separate rigid face lock. These drawings do not simulate loads, wear or a universal joint under articulation.
