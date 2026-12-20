# CircuitsLib material studies

[Browse the comparison book](CircuitsLib.pdf). Choose a letter per row. The letter refers to the
drawings on that row. A common steel finish can be chosen separately for all snaps. The 15
rectangular blanks keep BC3b plastic. Each of the four T-board drawings has all 15 colours.

| Preview | Editable artwork |
| --- | --- |
| [Light and sound](light.png) | [Lens, lamp and solar panel](optics.py), [grille](enclosures.py) |
| [Power and motion](power.png) | [Holder, cell, motor and rotor](power.py) |
| [Electronics](electronics.png) | [Resistor, diode, transistors and IC](electronics.py) |
| [Controls](controls.png) | [Switches, sliders, button and dial](controls.py) |
| [Capacitors](capacitors.png) | [Three cans and leads](enclosures.py) |
| [Small parts](details.png) | [Cans](enclosures.py), [controls](controls.py), [unit slab](boards.py) |
| [Short wires](wires-2.png) and [long wires](wires-5.png) | [Six lengths](bridges.py) |
| [Hardware](hardware.png) and [BC3b with four steel finishes](base.png) | [Steel and plastic](boards.py), [BC3b](../base/BC3b.txt), [palettes](../base/colours/palettes.txt) |
| [T-boards](tee.png) | [Full T-shaped drawings](tees.py) |
| [Symbols](symbols.png) | [Seven drawings per style](Symbols.java), with two filenames for the same transistor |

The 3D plates use the default light and resting pose. They show design proposals only.
All model dimensions, connectors, moving part bindings, tint and transparency flags come from the
existing parts. The materials have independent hand-drawn shade grids. Painted pixels follow
the original sprite dimensions and alpha. The socket floor and the overlapping underside use the
same metal pixels. Printed traces retain the original ink. Some hidden faces keep stock textures.

## Rebuild

From the CircuitsLib-design checkout root with the display installation described in
[the gallery guide](../README.md), JDK 21 on macOS, Python 3.9 or later and ReportLab for the PDF, run

```sh
sh docs/renders/collection/render.sh
python3 docs/renders/collection/book.py
python3 docs/renders/collection/pack.py
```

[Stock.java](Stock.java) reads upright reference pixels. [assemble.py](assemble.py) checks grid sizes,
preserves ink and maps the drawings to the engine's texture orientations.
[CollectionPreview.java](CollectionPreview.java) writes PNG sprites and renders the models with
[Artwork.java](../Artwork.java). Each row checks for missing, repeated and clipped views.
[Symbols.java](Symbols.java) exports transparent 512 × 512 PNGs. [book.py](book.py) gives each
plate a bookmark. [pack.py](pack.py) verifies model structure against the original JSON files and
writes the ZIP in `display/build/collection`.

The ZIP includes the comparison book, editable grids, gallery sources, 2D exports under
`symbols/A` through `symbols/D` and the model and sprite folders under `assets`. Each model name
begins with its option letter. Sprites are shared across models and each model lists its own references.
Rebuilding requires the project checkout. Other light directions and in-game testing are outside this preview.
