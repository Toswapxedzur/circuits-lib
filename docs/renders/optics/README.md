# Lighting studies · Optics 25–32

The [servo stand revision](../stands/README.md) supersedes the passive mirror mount and exposed lens sections below. It adds independent position inputs, removable panels and seven sizes of enclosed lens tubes.

[Comparison book](optics.pdf) · [Turning mirror](reflection.gif) · [Converging and diverging rays](rays.png) · [Earlier expansion choices](../expansion/selected.png)

The optics share the white BC3b strip. Both studs hold the part in place. These passive studies use no electrical terminals. The centre of each working area lines up with the [level laser](../crank-laser/tilt.png) at 11.5 units above the bottom of the strip.

| Part | What to compare |
| --- | --- |
| [25 · Plane mirrors](mirrors.png) | A–D use a plate or small clips. E–H add a rim, rails or side pivots. The proposed control turns the head about a vertical axis while the strip stays fixed. |
| [26 and 27 · Lens pairs](lenses.png) | The same letter uses the same mount. A–D are upright optical blocks, E–H are discs and a clipped square. [Sections through the beam](profiles.png) show the solid centre of the converging lens and the thinner centre of its diverging partner. |
| [28 and 29 · Prisms and splitters](accessories.png) | The prism has a small spectrum along its foot. The beam splitter uses either a transparent plate angled at 45° or a cube with a diagonal coating. |
| [30 · Colour filters](accessories.png) | Each mounting can take any of the four tints. The colours distinguish the sample panes. |
| [31 and 32 · Apertures and screens](accessories.png) | Open slits, a pinhole or a variable gap shape the beam. A matte surface with optional registration marks makes the projected spot easy to locate. The variable gap is shown three pixels wide. |

## Preview limits

The [mirror study](reflection.png) uses 25E as an example. The normal rotates with the mesh, and the reflection point tracks the silvered front face. The red beam is an overlay. The surface highlight is painted. The [lens diagrams](rays.png) use parallel rays and an illustrative thin-lens focal distance of 17 units with opposite signs. These are unranked art studies. Material response, dispersion, the full lighting simulation, controls and neighbouring part clearance remain open.

## Editable artwork

[studies.py](studies.py) builds each part and measures the lens sections. [Mirrors A–D](mirror_a.py), [mirrors E–H](mirror_e.py), [block lenses](lens_a.py), [disc lenses](lens_e.py), [prisms, splitters and filters](glass.py), [apertures](mask.py) and [screens](screen.py) contain the geometry and surface art. [Optics.java](Optics.java) draws the comparisons. [Rays.java](Rays.java) projects the light paths into the same camera. The angled prism faces use painted opaque quads. The panes and lens bodies use translucent boxes.

From the checkout root with JDK 21 and the display distribution available, run the following. The book uses ReportLab.

```sh
sh docs/renders/optics/render.sh
python3 -B docs/renders/optics/book.py
```
