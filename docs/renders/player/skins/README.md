# D4 player skins

[Three-quarter lineup](lineup.png) · [Front](front.png) · [Back](back.png) · [All eight models and textures](D4-skins.zip)

The owner chose [D4](../D4.glb). Each GLB retains its six separate parts, pivot positions and 31 px standing height. Each uses one embedded 64 × 64 PNG, with one texel per model pixel and nearest-neighbour sampling. All hair and clothing details are painted on the original surfaces.

| Skin | Model | Editable texture |
| --- | --- | --- |
| A · Pine jacket | [GLB](A.glb) | [PNG](A.png) |
| B · Denim bib | [GLB](B.glb) | [PNG](B.png) |
| C · Harbour stripe | [GLB](C.glb) | [PNG](C.png) |
| D · Oatmeal knit | [GLB](D.glb) | [PNG](D.png) |
| E · Clay overshirt | [GLB](E.glb) | [PNG](E.png) |
| F · Sage tee | [GLB](F.glb) | [PNG](F.png) |
| G · Lake hoodie | [GLB](G.glb) | [PNG](G.png) |
| H · Rose pullover | [GLB](H.glb) | [PNG](H.png) |

## Editing and previewing

Edit a PNG at native size and run `python3 -B docs/renders/player/skins/build.py --repack` from the checkout. This keeps the edited PNGs and rebuilds the GLBs, preview sheets and ZIP. Use the Mini2 Python interpreter at `~/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3` with Pillow and NumPy, plus clang++ and Avenir Next.

For permanent generator changes edit the palettes, hair profiles and pixel rows in [outfits.py](outfits.py). Running [build.py](build.py) without `--repack` redraws **all eight PNGs** from that source. The neutral lighting and ground shadows in the sheets come from [studio.cpp](../studio.cpp). The atlas contains only the base colours and painted shading.

## Texture layout

Coordinates start at the top left. The six nets begin at (0, 0) for the head, (0, 22) for the torso, (42, 0) and (0, 40) for the player's left and right arms, and (42, 18) and (20, 40) for the left and right legs. The four vertical faces run from −X through front (+Z), +X and back (−Z). Top and bottom sit over the second and third faces. Every visible texel is opaque. Unused space stays transparent.

The owner accepted all eight D4 skins (A–H) from revision `6fa59ea`. No default skin has been selected. The models are static and have no animation or gameplay behaviour.
