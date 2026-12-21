# Power and protection

## Owner selections

[Selected parts](selected.png) · [Operating states](selected-states.png) · [Editable drawings](picks.py)

The transformer uses E’s lengthwise coils with B’s smaller left and larger right winding. Fuse A sits directly on the strip. Its body is 13 pixels long, down from 19. Each lead bends down to a printed trace. The two leads and the fusible link are zero-thickness sheets, one pixel wide. Breaker A retains the original single toggle and red trip window.

## Original alternatives

[Comparison book](power.pdf) · [Fuse states](fuse.gif) · [Breaker states](breaker.gif)

These are editable artwork proposals. Letters restart for each component. The footprints, colours and interactions are provisional. This study adds no electrical models, ratings or fault detection.

| Options | Board | Visual and interaction proposal |
| --- | --- | --- |
| [Transformers A–H](transformer.png) | Red 2 × 3 with four corner snaps | Each side has a pair of terminals. The two windings share a dark return path. Compare [the lower view](transformer-side.png) to see the core. Keep the artwork stationary under power. |
| [Fuses A–H](fuse.png) | Orange 1 × 3 with two snaps | A–D use glass cartridges. E–H show other fuse types. The [intact link](fuse-intact.png) leaves a five-pixel gap when [blown](fuse-blown.png). Replacement restores the link. |
| [Circuit breakers A–H](breaker.png) | Lime 1 × 3 with two snaps | Compare [closed](breaker-closed.png) and [tripped](breaker-tripped.png). The control changes position. A manual reset would restore the closed pose once the fault clears. |

The GIFs alternate the two poses for comparison. Their timing and repetition are illustrative. Neither part would reset itself in the proposed interaction.

## Editing and regeneration

For each part, edit the A–D drawings in `_a.py` and E–H in `_e.py`. The second pose is requested with `on=True` in the drawing helpers. In this set that flag means blown or tripped. The shared preview code lives in `../magnetics` and uses the existing BC3b board, hardware and preview lighting. Intermediate model files and their atlas stay together under `display/build/power`.

Run from the checkout root with the installed display distribution and JDK 21. The PDF script needs ReportLab.

```sh
sh docs/renders/power/render.sh
python3 -B docs/renders/power/book.py
```

Pass `picks` for the selected artwork or `transformer`, `fuse` or `breaker` to the shell script for one family. Render the full set before rebuilding the book.
