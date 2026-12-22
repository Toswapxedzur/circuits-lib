# Open bay

![Daylight with the reference build](horizon.png)

[Sunset](sunset.png) · [Mist](mist.png) · [Empty bay](bay.png) · [Board from above](ground.png) · [Surface detail](detail.png) · [Transparent tile](glass.png)

The morning view leaves a gap between the mountain ranges for tall builds. The default sun sits in the upper left. Its reflection lands beside the board, leaving the parts in the clearest part of the frame. Sunset moves the sun to the right. Mist softens the shadows and hides the disc.

The 7 × 5 [board](../baseboard/README.md) carries solar panel C, wind sensor F and air pressure sensor A for scale and lighting checks. This is a design study. The parts are posed for the screenshot. Weather has no effect on circuit values or physics.

## Standalone preview

From the checkout on Mini2, run `sh docs/renders/ground/render.sh live` with the existing display distribution and JDK 21. The image fills the window. F12 saves a clean PNG in `display/build/ground/shots/`.

| Keys | Action |
| --- | --- |
| 1 / 2 / 3 | Morning, sunset or mist. Each recalls its own sun and cloud settings. |
| Z / X | Decrease or increase cloud cover |
| J / L and I / K | Move the sun left/right and up/down |
| A / D | Decrease or increase ground opacity over the ocean |
| Arrows | Pan along the world X and Z axes |
| W / S and Q / E | Raise/lower the view angle and move farther/closer |
| B / T | Toggle the build and switch between the station and bare board |
| R / Escape | Reset or exit |

## Editable artwork

- [board.py](board.py) wraps the [board's cloud strokes](../baseboard/cloud.py) across all four tile edges. [Glass.java](Glass.java) maps seven tones to sea glass at 48/255 opacity throughout. There are no registration marks. Each texel covers one model pixel. The tile repeats every 56 stud intervals.
- [ground.frag](ground.frag) draws the ocean behind the translucent plane at world Y = 0. The plane extends along both axes. Its texture stays fixed in the world and becomes softer toward the horizon. The sample plate has a contact shadow sized for its footprint.
- [islands.glsl](islands.glsl) defines stepped peaks and sunlit slopes. [clouds.glsl](clouds.glsl) controls cloud shapes and extra banks at high coverage.
- [Ground.java](Ground.java) holds the camera, presets and input. One sun direction drives the sky, water glints, plate shadow direction and component lighting. The preview compiles its lighting changes into temporary renderer copies under `display/build/ground/`. The game renderer is unchanged.

## Verification

Run `sh docs/renders/ground/render.sh` to regenerate all six views and the tile. The render compares the sky, reflected light and panel when moving the sun and changing cloud cover independently. It checks both axes at positive and negative one million tile periods, verifies that a one-stud pan moves the pattern, and checks zero opacity against a plain backdrop.

In the first study the rotor touched the horizon. Raising the camera separated them. A second pass tuned the warm light and cloud height. The final rotor pose exposes the supporting mast. Review the same composition across all three weather presets to check the silhouette and mount colours.
