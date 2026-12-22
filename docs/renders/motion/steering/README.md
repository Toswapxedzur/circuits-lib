# Front steering for a wheeled board

[Selected parts](selected.png) · [Turn the wheels](motion.gif) · [Inspect a turn](assembly.png) · [Previous E/A/F linkage](../linkage/README.md)

The owner selected **wheel B (two spokes), arm G (high yoke) and knuckle F (narrow neck)** from `9607e42`. The assembly and motion preview use these choices. The three strips fasten to a [7 × 3 board](../../baseboard/README.md). The orange mounts are mechanical. No electric terminals are needed.

| Part | What changes | Editable model |
| --- | --- | --- |
| [1 · Steering wheels](handwheel.png) | A has a T, B a straight pair of spokes, C three equally spaced spokes and D a swept pair. E and F have four spokes. G uses a single broad arm. H pairs narrow bars. C and E have wooden grips. | [handwheel.py](handwheel.py) |
| [2 · Steering arms](lever.png) | A and H use a broad lower bar. B and G are forks with different attachment points. C and D compare solid and open plates. E and F enlarge the ends of the arm. | [lever.py](lever.py) |
| [3 · Steering knuckles](knuckle.png) | A and F are straight arms of different widths. B and E leave openings. C is a brass plate. D shifts the arm sideways. G adds two raised ribs. H ends in a broad brass block. Each assembly includes a short square axle for a wheel. | [knuckle.py](knuckle.py) |

## How the parts fit

The handwheel turns a vertical shaft with a 4 × 4 square section. The arm turns with it and moves two copies of [flat rod A](../linkage/rod.py), each 40 model pixels between pins. Each rod pulls or pushes its own knuckle. The wheel axle can spin inside the knuckle while the knuckle turns about the vertical pin. The assembly reuses [road wheel B and hub H](../octagon/README.md). The handwheel sheet shows a 28 px grip across opposite flats. A second diameter of 36 px was checked with the same socket.

The side strips mount three studs either side of the centre strip. The two steering pivots sit one stud farther out, 96 px apart. The steering arm pins sit 8 px either side of centre and 16 px behind the column. Each outer steering arm extends 16 px aft of its pivot. At the centre position both wheels point straight ahead.

The animation sweeps the column through ±22°. Each outer pin follows a circle around its pivot while the rod length stays fixed. At full input the inner wheel turns about 24.8° and the outer wheel about 19.3°. The preview holds the board still. Road contact, steering forces, wheel rotation, rear axle spacing and the turning radius of a complete vehicle remain open. These dimensions are a prototype for this board.

## References

- The [Moto-Lita four-spoke wheel](https://www.moto-lita.co.uk/products/flat-classic-four-spoke-wood) informed the wood grip and polished spokes. [MSW’s banjo wheel](https://www.mswsteeringwheel.com/product/banjo-2-spoke-steering-wheel-for-porsche-356-pre-a/) and the [Citroën DS interior](https://www.topgear.com/car-reviews/citroen/ds/interior) informed H and G.
- The [go-kart steering layout](https://www.diygokarts.com/kart-parts/go-kart-steering.html) and [BMI pitman arm](https://www.bmikarts.com/Pitman-Arm_p_1460.html) informed the centre plate with a shaft opening and two rod pins.
- The [Azusa spindle assemblies](https://azusaeng.com/wp-content/uploads/2019/06/AZCatalogJune2019.pdf#page=33) and [straight spindle arm](https://www.eccarburetors.com/ec-steel-straight-spindle-pitman-arm) informed the vertical pivot, outer arm and horizontal axle.

## Regenerate

Run `sh docs/renders/motion/steering/render.sh` in the design checkout with JDK 21 and the installed display distribution. Append `still` to skip the GIF. [build.py](build.py) checks distinct models, shaft openings, moving clearances and both tie lengths at 441 column angles. [Steering.java](Steering.java) draws the comparison sheets and the 48-frame steering cycle. Intermediate files live in `display/build/steering`.
