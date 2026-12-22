# Translucent ground

[Board view](ground.png) · [Horizon](horizon.png) · [Bare ground](detail.png) · [Seamless RGBA material](glass.png)

The 7 × 5 [clouded board](../baseboard/README.md) rests on the plane at y = 0. Each cross marks four stud intervals on each axis. Smaller ticks mark the halfway points. Short stepped patches carry a reflection across the glass without outlining individual cells. The base film has 48/255 opacity (about 19%). The crosses reach 87/255 (34%). The sky and the lower cloud layer are separate from the material.

[Glass.java](Glass.java) paints a 768 × 768 tile at one model pixel per texel. It wraps each whole stroke across the tile boundary. [ground.frag](ground.frag) intersects each viewing ray with the ground, so the plane extends both ways on X and Z. The tile repeats every 64 stud pitches. Filtering softens the small marks in the distance. The far tint fades into the horizon. The board casts a preview shadow sized for the sample plate.

## Preview on Mini2

Run `sh docs/renders/ground/render.sh` from the checkout with the existing display distribution and JDK 21. The render checks that moving one pitch changes the pattern, moving one million tile spans either way on either axis preserves it, and zero opacity reveals the plain test backdrop.

Add `live` for the standalone viewer. Arrow keys move along X and Z. W/S change inclination, Q/E change distance and A/D adjust opacity. B toggles the board, R resets and Escape closes the viewer.

The first study used a plain sky. The second added distant stepped clouds behind the material and tightened the shadow to seat the plate. The final study reduced the contrast of the crosses and ticks and lowered the horizon camera. Local drafts are in `display/build/ground/v1` and `v2`.

This design preview leaves game collision, dynamic shadows and editor integration open.
