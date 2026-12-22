# Octagonal wheels and square shafts

The owner selected **road wheel B, train wheel A, shaft A, bearing C and hub H** from revision `f96eb0f` for the design set. See the [assembled choices](fit.png) and [rotation preview](turn.gif). Each family has eight independent options. Letters are local to this revision. The [earlier four-option study](../README.md) records the previous geometry and physical references.

[Road wheels](road.png) · [Train wheels](rail.png) · [Square shafts](axle.png) · [Bearings](bearing.png) · [Wheel hubs](hub.png)

## Design references

The owner specified eight straight flats around the wheel and a square shaft. The [Create Aeronautics tyre comparison](https://moddium.com/minecraft/aeronautics/tires) shows separate tyres on a common mount. Here every wheel shares a socket. The [Create shaft model](https://github.com/Creators-of-Create/Create/blob/mc1.20.1/dev/src/main/resources/assets/create/models/block/shaft.json) uses a four-unit square with distinct end and side textures. The original artwork here uses a square steel end, lengthwise highlights and orange attachment points. [Create bogeys](https://moddium.com/minecraft/create/bogey) informed the train family.

The [VEX shaft guide](https://kb.vex.com/hc/en-us/articles/360035591372-Using-V5-Shafts) informed the stops, rings, collar and lock bar. [REV pillow blocks](https://www.revrobotics.com/15mm-Pillow-Blocks/) and [SKF split housings](https://www.skf.com/uk/products/mounted-bearings/bearing-housings/split-pillow-block-housings-snl-30-31-32-series/std-housing-design) informed the bearings. The [Pololu hub](https://www.pololu.com/product/1203) and [goBILDA clamp](https://www.gobilda.com/classic-clamping-hubs) informed the bolt and clamp plates.

## Pixel scale

Keep one texture pixel per model pixel. The only partial pixels are the cuts where two of the eight rim sections meet. Each section has a square grid on its face and tread. At a joint, clip the last column at the 22.5° cut. Keep all other columns at full size. The generator checks the dimensions of each panel and requires every cut to touch a joint.

The spokes, discs, vents and counterweight use whole pixels on the same grid as the square socket. Diagonal spokes step across that grid. Road C uses eight rectangular vents. Compare the [front faces](faces.png) to judge the pixel spacing without perspective.

## Scale and checks

- Both tyre and rail tread measure 24 model pixels between opposite flats. The inboard rail flange measures 28. In [front view](faces.png) every outer contour has eight straight edges. An octagon extends farther at its corners. Allow approximately 13 px of radial clearance for the tyre and 15.2 for the flange.
- The orange wheel socket takes a 6 × 6 hub shank. The 4 × 4 opening runs through the hub and fits the 48 px shaft. The stationary bearing opening is 6 × 6. The rotating shaft spans at most 5.66 px across it.
- The [assembled examples](fit.png) use road B and train A with plain shaft A, split bearing C and two-bolt hub H. In the [loop](turn.gif), the complete wheel, hub and shaft rotate together about the fixed bearing centre.
- These are visual prototypes. For smooth travel, use a circular rolling radius of 12 px for contact and preserve the octagon in the artwork. Rail constraint, contact physics and joint retention remain design decisions for implementation.

## Editable models

Run `sh docs/renders/motion/octagon/render.sh` from the checkout root with JDK 21 and the installed display distribution. Pass `still` for the PNG sheets alone. Outputs in `display/build/octagon` are intermediate files.

Edit the oriented panels in `rims.py`, square shafts in `drive.py`, bearings in `support.py` and hub fittings in `caps.py`. The [shared palette](../materials.py) preserves the mechanical orange. `models.py` validates shape counts, facet endpoints and mating clearances. `Octagon.java` uses the engine's DynamicEntity for the rotor so angled panels and boxes share the same transform. The bearing stays in the static scene.
