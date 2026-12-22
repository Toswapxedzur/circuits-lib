# Slider-crank linkage

[Watch one full turn](motion.gif) · [Inspect the assembly](assembly.png)

The owner selected **crank E (T weight), rod A (flat bar) and slide F (wide guide)** from `8fd4102`. All three parts work together to turn shaft rotation into straight, back-and-forth motion. The preview combines crank E, rod A and slide F on [shaft A and bearing C](../octagon/README.md).

| Part | Differences | Editable model |
| --- | --- | --- |
| [1 · Crank arms](crank.png) | A and B are short arms. C spreads the load over a plate. D extends beyond the shaft. E and F have counterweights of different widths. G and H put the offset pin on a solid or open wheel. | [crank.py](crank.py) |
| [2 · Connecting rods](rod.png) | A has a flat bar. B and F turn the flanges in different directions. C narrows toward the carriage. D opens the beam near the crank. E has a slim centre, G has through holes and H has a centre sleeve. | [rod.py](rod.py) |
| [3 · Linear slides](slide.png) | A and D ride a single guide. B and G run between upper and lower bars. C and H split the carriage into two shoes. E hangs from above. F wraps around a broad rail. | [slide.py](slide.py) |

## Geometry and movement

- The shaft has a 4 × 4 square end. It turns the crank at the same 16 px axis height as bearing C. The offset pin sits 8 px from the shaft. A complete rotation moves the carriage 16 px out and 16 px back.
- Each link has two orange bushings with 6 px between opposite flats. The square pivot pins turn freely inside them. Their diagonal is about 5.66 px. Removable square heads retain the link, with 1 px of axial clearance on each side. The mechanism is passive and the two snaps on the slide secure it to the board.
- The sample rod spans 36 px between pin centres. Lengthening the rod extends the beam on the original grid and leaves the eyes unchanged. The comparison uses one length. The generator also checks 24, 48 and 60 px rods in isolation. Recheck the support positions and moving clearances before using another length in an assembly.
- In the preview the slide centre is three stud pitches to the right of the crank axis. The bearing strip sits one pitch behind it. For crank angle θ the moving pin is at (8 cos θ, 8 sin θ) relative to the shaft. The carriage pin runs along the horizontal axis at x = 8 cos θ + √(36² − (8 sin θ)²). The animation uses a prescribed input speed. The rod stays rigid as its angle changes. Load, friction, play in the bushings and torque transfer remain open for simulation.

## Physical references

- [MK1 crank](https://www.steves-workshop.co.uk/mk1crank.html) and [Stuart Progress engines](https://stuartturnersteam.com/Horizon/Progress/Progress.html) informed the offset pin, full disc and counterweight.
- [Model engine rods](https://modelenginenews.org/etw/2s/index.html), [connecting rod sections](https://www.musclecardiy.com/performance/how-to-blueprint-engines-connecting-rods-guide/) and [adjustable linkages](https://www.mcgillmotorsport.com/adjustable-linkages-c-96) informed the two bushed ends, flanged beams and central sleeve.
- [Model Engineer’s locomotive crosshead](https://www.model-engineer.co.uk/wp-content/uploads/sites/4/documents/model-mech-1-10.pdf#page=49) informed the upper and lower guides. [Igus drylin W](https://www.igus.com/linear-bearings/linear-guides-drylin-w-overview) informed the single and double rails with sliding shoes.

## Regeneration

Run `sh docs/renders/motion/linkage/render.sh` from the design checkout with JDK 21 and the display distribution installed. Append `still` for stills only. The intermediate models and textures go to `display/build/linkage`.

[build.py](build.py) checks eight distinct shapes per family, socket fit, crank sweep, rod openings and the complete volume swept by each carriage against its stationary guide. It samples 721 crank positions across a turn. [Linkage.java](Linkage.java) renders at a fixed camera scale within each family and moves the individual pieces in a 48-frame loop.
