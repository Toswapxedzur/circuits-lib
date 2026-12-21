# Model crossing

[Selected parts](selected.png) · [Selected sequence](selected.gif) · [Eight designs per part](crossing.pdf)

The owner selected traffic light G with twin feet, barrier H with a cast counterweight and bell C with an underside hammer. The [original example](crossing.gif) uses F, A and E. The light changes from green to amber to red. The hammer strikes as the arm lowers. The light returns to green after the arm rises. The timing is for a silent visual comparison.

| Family | Proposed connections | Compare |
| --- | --- | --- |
| [Traffic lights](signal.png) | White 2 × 3 board, three lamp inputs and a common return | [Off, red, green and amber](signal.gif). A–F stack the lenses. G and H put red on the left and green on the right. |
| [Lifting barriers](gate.png) | White 1 × 3 strip, two motor connections | [Full lift and return](gate.gif). A–D use short cabinets. E–H use metal posts. F and H have a counterweight. |
| [Electric bells](bell.png) | White 1 × 3 strip, two coil connections | [Rest and strike](bell.gif). A–D have upright red gongs. E–H have upward-facing metal gongs. |

Each sheet uses the same scale and camera for all eight options. The boards and snap positions stay fixed between states. The designs cover appearance and motion only. Pin assignments, motor controls, simulated behaviour and sound remain open.

## Editing

The drawing modules for each part end in `_a.py` for A–D and `_e.py` for E–H. [studies.py](studies.py) supplies the shared lens and stripe artwork. [Crossing.java](Crossing.java) renders the models, holds the framing steady and times the example. The generated models and matching textures stay under `display/build/crossing`.

The generator checks geometry, texture dimensions and the separation of the movable arm from the post. It checks the entire quarter turn above the studs. Leave room above the strip and check nearby tall parts before using a barrier in a layout.

From the checkout root with JDK 21 and the existing display distribution, run the following. The book uses ReportLab.

```sh
sh docs/renders/crossing/render.sh
python3 -B docs/renders/crossing/book.py
```

Pass `signal`, `gate` or `bell` to the shell script for one family. The full run produces both sequences and the selected lineup.
