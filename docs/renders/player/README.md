# Player proportions

The owner selected [D4](D4.glb) for the player. [Eight skin options](skins/README.md) use this exact geometry. Skin selection and integration remain open.

## D4 · Longer arms and legs

The owner chose the original D torso for this revision. [Compare D and D4](limbs.png) or open the [editable D4 model](D4.glb). The head remains 10 × 10 × 10 and the torso stays 8 × 10 × 5. Each arm and leg grows from 4 × 10 × 5 to 4 × 11 × 5. The player stands 31 px tall and the arms extend 1 px below the waist.

## D torso study

The owner chose D as the starting shape and requested a slightly larger torso. [Compare D with three revisions](torso.png). All retain the 10 px cube head and 4 × 10 × 5 limbs. Dimensions below are width × height × depth in model pixels.

| Model | Torso | Shoulder span | Standing height |
| --- | --- | --- | --- |
| [D](D.glb) | 8 × 10 × 5 | 16 | 30 |
| [D1](D1.glb) | 9 × 10 × 5 | 17 | 30 |
| [D2](D2.glb) | 8 × 11 × 5 | 16 | 31 |
| [D3](D3.glb) | 9 × 11 × 5 | 17 | 31 |

Widening the torso moves each arm out by half a pixel. Increasing its height raises the head and arms by one pixel. The feet stay on the same baseline. D1–D3 remain available for comparison.

## First comparison

[Three-quarter comparison](shapes.png) · [Front and side](orthographic.png) · [Stride study](stride.png)

Each figure has six independent cuboids. Dimensions are width × height × depth in model pixels. The arm and leg measurements are for one limb. Each row of the comparison sheets uses a shared orthographic camera and scale.

| Editable model | Head | Torso | Arm | Leg | Height |
| --- | --- | --- | --- | --- | --- |
| [A](A.glb) | 9 × 9 × 9 | 8 × 11 × 4 | 4 × 11 × 4 | 4 × 11 × 4 | 31 |
| [B](B.glb) | 9 × 9 × 9 | 8 × 10 × 4 | 4 × 10 × 4 | 4 × 10 × 4 | 29 |
| [C](C.glb) | 10 × 9 × 9 | 8 × 10 × 4 | 3 × 10 × 4 | 4 × 11 × 4 | 30 |
| [D](D.glb) | 10 × 10 × 10 | 8 × 10 × 5 | 4 × 10 × 5 | 4 × 10 × 5 | 30 |

The GLBs store the standing shapes with the feet on Y = 0, facing +Z. One coordinate unit represents one model pixel. World scale is open. The files have separate head, torso, arm and leg pivots and no textures, materials, vertex colours, facial detail or animation. Thin joint lines and neutral lighting appear only in the drawings.

The stride is a static check of the silhouettes. For this pose the arms swing 22° and the legs 23° in opposition. Each limb moves down just enough to keep its upper edge in contact with its joint plane without cutting through the head or torso. This offset is part of the pose study, outside the standing models.

## Editing

Edit `shapes` or `revisions` in [player.py](player.py) and run `python3 docs/renders/player/player.py` from the design checkout with Pillow, clang++ and the macOS Avenir Next font available. On Mini2 the Python interpreter at `~/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3` includes Pillow. [studio.cpp](studio.cpp) renders the same dimensions using a soft upper-left light. Temporary files stay in `display/build/player/`.

This is a shape proposal. Character appearance, locomotion, gameplay scale and integration remain open.
