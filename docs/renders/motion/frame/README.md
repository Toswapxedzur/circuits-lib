# Structural supports

The owner selected **pillar and beam A, board foot F, elbow B, fixed T-joint D and swivelling T-joint E** from `fac3790`. [View the five selected designs](selected.png). The comparison sheets retain all eight alternatives in each family.

The blue mount denotes a structural part. Shafts, wheels and bearings keep their [orange mechanical mounts](../octagon/README.md). The metal on loose posts stays exposed. Each surface uses one texel per model pixel.

| Sheet | Design decision | Physical reference |
| --- | --- | --- |
| [1 · Pillars and beams](column.png) | One post can stand vertically or span a gap. The section between the square ends changes. | [80/20 slotted profiles](https://8020.net/1010-s.html) and [REV channel](https://www.revrobotics.com/duo/structure/channel/) |
| [2 · Board feet](foot.png) | Two snaps anchor the blue strip. The shoe holds a single post upright. | [80/20 base plates](https://8020.net/floortoframecomponents/baseplates.html) and [square post bases](https://www.steelsupplylp.com/ornamental-iron/store/collars-bases/square-bases) |
| [3 · Right-angle joints](elbow.png) | Two sockets hold a rigid corner. | [K0616 two-way square tube connectors](https://www.maxiloc.com.au/wp1905/wp-content/uploads/2021/09/K0616_Datasheet_2055_Square_tube_connectors_two-way-en.pdf#page=1) |
| [4 · Fixed T-joints](tee.png) | The horizontal beam and both vertical sections hold their orientation. The letters match the corner designs for coordinated frames. | [VKF square-tube T-piece](https://www.vkf-renzel.com/t-piece-construct-black-for-square-tubing-40-x-40-x-2-mm-51-0254-2.html) |
| [5 · Swivelling T-joints](pivot.png) | The centre sleeve carries the side socket around a fixed pin. The upper and lower sockets stay put. | [Kee Klamp swivel fittings](https://www.keesafety.com/media/yzrnpaas/safety_components_catalogue_v10_0623_s2.pdf#page=13) |

The square sockets and the vertical swivel arrangement are CircuitsLib proposals. All lengths below are model pixels.

## Assembly and movement

- The [rigid frame](span.png) uses feet F, uprights A, elbow joints B and beam A on the selected [clouded baseboard](../../baseboard/README.md). The support centres are 36 pixels apart, or three stud pitches.
- The [fixed and swivelling examples](swing.gif) use feet F, pillars A and beam A. Compare fixed D on the left with swivel E on the right. The [eight moving joints](pivots.gif) show the rotating section in isolation. The illustrated sweep is a viewing choice. The joint permits a full turn when the attached beam has room.
- A post is 24 pixels long. Each end seats 4 pixels into a 6 × 6 socket. The exposed span is 16 pixels. Each joint centre is 6 pixels from the end of a seated post. These structural posts are distinct from the 4 × 4 square drive shafts.
- The previews demonstrate rigid connections and a single rotation axis. The lock lever and pin are visual alternatives. Physical latching, load limits, game connectors and collisions with nearby builds remain outside this artwork study.

## Editable files and verification

Run `sh docs/renders/motion/frame/render.sh` from the checkout root with JDK 21 and the display distribution installed. Append `still` to skip the two animation loops. Intermediate models go to `display/build/frame`.

Edit `column.py`, `foot.py` and `joints.py` for the three types of geometry. `models.py` checks solid connections, overlap, texture dimensions, eight distinct options per family and the pillar fit in all 72 sockets. For every swivel the rotating pieces stay between the two fixed plates and clear the corners of the spindle. `Frames.java` draws the sheets and motion comparisons.
