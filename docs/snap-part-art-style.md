# Snap-part art style & the model preview

This is the art direction for the 3D snap-circuit mode's parts and the reasoning behind it. It is the
reference for building every future part so they read as one set. Written after building the first part —
the **capacitor** — from scratch.

> **⚠️ Tooling status (updated 2026-09-15).** The standalone `com.minecart.display.preview` package and its
> `./gradlew :display:preview` viewer described below are **RETIRED** — that whole package no longer exists.
> The live pipeline is the engine's **offline datagen**: parts are defined as pure data in
> `render/engine/Parts.java`, then `./gradlew :display:seedtextures` bakes the per-face sprite PNGs (via
> `SeedPartTextures` + `PaletteDither` — the pixel-exact successor of the old `PreviewTextures.litFace`) and
> `./gradlew :display:genmodels` writes the model JSON; both outputs are committed under
> `display/src/main/resources/{textures,models}/parts/`. Browse the results with `./gradlew :display:modelworld`,
> `:display:modelgallery`, or `:display:enginedemo`. **The art *rules* below (palette, dither, plastic look,
> pixel-perfection, z-fighting, plate/quad rules) are all still current** — only the preview-app tooling and
> a couple of exact dimensions are historical; treat `Parts.java` + the committed models as the source of truth
> for geometry, and see the project memory `snap-part-art-style` for the up-to-date grid spec (studs at ±12).

## Drawing real components

Before drawing, check a real counterpart for each part. Record the reference and the features that explain what the part does. Use the same mount colour for every member of a functional class, across variants and sizes. Preserve the material colours of working surfaces and any functional markings. Record exceptions alongside the artwork. See the [proposed class colours and first mechanical studies](renders/motion/README.md).

Start with the simplest familiar form of the real part. Apply this to **every option** and include it in briefs for independent artists. Keep the features a player needs to recognize the part, connect it and see what changes. Check that the part still reads at board scale with its name hidden.

- Prefer a compact rectangular body, exposed terminals and a clear working feature. Use a flat face or zero-thickness lead where it reads clearly. Add a support, rim, screw or grille only when it explains the construction or the function.
- For a part that comes in several sizes, build each option from one size-aware drawing. Keep the pixel grid, material treatment and shared connections fixed. Change the working dimensions and regenerate the features that depend on them, such as the teeth on a gear or cleats on a belt. Show one representative size per option during selection. Render the chosen design across the requested sizes at one camera scale and check the fit at each size. See the [selected gears, pulleys and belts](renders/motion/transmission/README.md#selected-designs).
- Vary proportions, orientation, mounting or the working feature. Keep later options as simple as earlier ones. Letters identify alternatives and carry no ranking. A request for eight designs can be met with eight close variations of familiar hardware.
- Keep the texture quiet. Group highlights and shadows according to the material and the upper-left light. Preserve the selected board and snap geometry. Reserve elaborate inventions for fictional parts or an explicit request.
- Compare the [power selections](renders/power/selected.png) and [operating states](renders/power/selected-states.png). The fuse is identifiable from its glass, two end caps and thin link. The break in that link shows the fault without another indicator.

## The journey (how we got here)

1. **Engine pivot.** An earlier attempt chased photoreal "Complementary-shader" visuals in a separate
   jMonkeyEngine window (see `docs/3d-renderer-jme-attempt.md`). The art direction then changed to the
   opposite — a simple, bright, plastic LEGO look — so jME was retired and the **libGDX** renderer became the
   single 3D path. The in-game scene will be lit **only by light emitted from electrical components** (no sun,
   no environment light) via a raycast-style shader — that renderer is still to come.
2. **Model-first.** Rather than build the renderer first, we built a standalone **model preview app** to nail
   the look of one part, then will reuse the model + texture code in the real renderer.
3. **The capacitor** was the first part. It went through many small iterations on colour, band shape, noise,
   and shading — the distilled result is the "Art preferences" section below.

## The model viewers (current tooling)

The retired `:display:preview` app has been replaced by engine-backed viewers that render the **committed
models straight from the atlas** — what you see is exactly what ships:
- `./gradlew :display:enginedemo` — every part laid out in one row (the whole series at a glance).
- `./gradlew :display:modelworld` / `:display:modelgallery` — every committed model in a footprint-packed grid;
  press **R** in-window to re-scan after regenerating.

**Workflow rule — show variants, not one result.** When iterating on a look, render **several parameter
variants side by side**, each labelled with its params, so a good candidate is picked at a glance instead of
one slow round-trip at a time. (See the project memory `show-param-variants`.)

Where the code lives now (all under `display/src/main/java/com/minecart/display/render/engine/`):
- `Parts.java` — **the part library, pure data** (geometry + per-box `PaletteDither.Paint` texture recipe).
  This is where a new part is authored. Uses the unit system of `com.minecart.snap.SnapSceneGeometry`
  (1 texel = 1 world unit) so models drop straight into the renderer.
- `SeedPartTextures` + `PaletteDither` — bake the per-face lit sprite PNGs (the palette + procedural texture
  generation described below; `PaletteDither.litFace` is the pixel-exact port of the old `PreviewTextures.litFace`).
- `GenModels` + `ModelJson` — serialise the models to the committed JSON the runtime loads.

## The capacitor model (and the standard base)

The capacitor is the archetype for the whole series; its base is the shared **standard body** every part
reuses (`Parts.base(...)`). Current dimensions (source of truth: `Parts.java`; the first capacitor was
originally a smaller `25×4×9` / studs-±8 bar, since standardised):
- **Body**: a `33 × 4 × 9` bar (length × height × footprint) that **spans 3 snap posts** (grid points
  −12/0/+12). Sliced in height so a **white label band wraps all four sides from y=1 to y=3**: coloured rim
  `[0,1]` · white band `[1,3]` · coloured rim `[3,4]`. Top and bottom stay the body colour.
- **Snap studs**: a metallic `3 × 1 × 3` stud on top of the **two end posts (x = ±12)** — the middle post is
  covered but unstudded, exactly like a multi-cell Snap-Circuits part. These are the LEGO-style press-studs.
  Each stud has a matching underside **female socket** (`Parts.socket`), and **every socket is a declared
  connector** at the real stud position (ports are data, never derived at runtime — owner rule 2026-09-10).
- The capacitor ships in **three sizes** (`capacitor_small/medium/big`, teal) distinguished by the printed
  two-plate trace on the top face.

## Texture & shading system

Everything is a **small conserved palette** drawn per face at **1 texel = 1 world unit** (crisp, non-tiling).
Continuous random noise (TV static) and continuous colour multiplies are both avoided.

- **Palette conservation.** Only the palette's exact colours ever appear. Body = 7-shade lime; white band =
  6 near-white greys; steel studs = 5 steel-blue shades.
- **Shading via palette bias (not colour multiply).** Each texel is generated in world space; its local *lit
  value* (how much the point faces the light) **shifts which palette shade it is likely to pick** — brighter
  light → higher probability of a brighter shade. So light dithers across the fixed palette instead of
  blending colours off-palette. The gradient is normalised by the part's extent **along the light direction**,
  so it spans the part whatever the direction (a vertical light shades over the short height, etc.).
- **Grain (body/band): random, subtle, independent.** A medium-offset per-pixel grain on top of the lit shade.
  Chosen independently per pixel (a neighbour-relative walk was tried and rejected — it diffused into big
  blobs). `zeroWeight` controls how much: higher = calmer/more lighting-driven.
- **Grain (metal studs): ordered (Bayer) dithering.** Random grain on the small studs looked either
  salt-and-pepper (bright next to dark) or, when calmed, formed a hard band. A 4×4 **Bayer dither** of the lit
  gradient fixes both: neighbours differ by at most one shade (no bright-next-to-dark) and shade bands break
  into a fine interleave (no clusters), while still strictly following the light.
- **Repeated instances share a texture.** The two studs are shaded in their **own local frame** (centre = the
  stud), so both come out with an **identical** texture regardless of the global light direction, and use the
  same seed. Duplicate parts should look identical, not randomly different.

## Art preferences (the rules, distilled)

Follow these for every part:

- **Vibe:** LEGO-snap plastic pieces that look satisfying to snap together — "Minecraft, but even simpler."
  Bright, low-poly, **plastic** (matte, *not* glossy/metallic) for bodies; metal only where it's really metal
  (the snap studs). No shader gloss on plastic.
- **Colour:** vanilla-Minecraft-wool style. The capacitor body is **lime-wool green** — bright, a touch
  yellow, saturated but not neon. Push a target colour a little *brighter* than the reference because the
  noise + ambient dim it slightly.
- **The brightest shade should read genuinely bright** — bake the colour into the palette (RGB) rather than a
  grayscale multiplier, so the top shade can go above the base toward a pale highlight.
- **Palette:** small (5–7 shades), hand-tuned, **not** linearly interpolated (avoid muddy mid-tones), **low
  contrast** — the shades sit close together with only the top shade reaching a highlight.
- **Noise:** subtle, quantised to the palette, **no large clusters**, **no salt-and-pepper**. Variation should
  *follow the lighting* — a bright pixel should not sit next to a dark pixel (except across a top→side face
  seam, which is a different face and may jump).
- **Lighting:** soft and fairly **uniform** — do **not** let one face (e.g. the top) pop much brighter than
  the sides. A gentle **top-lit** gradient so the bottom is *a little* darker than the top is good; keep it
  subtle. The chosen capacitor light is top-lit, direction ≈ `(0.5, 0.7, 0.4)`, `shift` 3.5.
- **White = white plastic** (bright, near-white, only lightly shaded), not grey/off-white.
- **Metal = steel-blue** (light-blue highlight → grey steel), clearly lit, ordered-dithered.
- **Duplicated parts look identical** to each other.

## Chosen capacitor parameters (original lime tuning — historical)

These were the first capacitor's values (it was lime then; the shipped capacitor is now teal). The technique
still stands; the live paints live per-box in `Parts.java` and the palette helpers are now on `PaletteDither`:
- Light: top-lit `(0.5, 0.7, 0.4)`, `shift` 3.5.
- Body: a 7-shade lime ramp (now `PaletteDither.rampHsv(85, .92, .80)`), white diffuse, random grain `grainMax` 2 / `zeroWeight` 0.3.
- Band: `PaletteDither.grays(6, 0.85, 1.0)` × diffuse `(0.97, 0.97, 0.96)`, random grain `grainMax` 1.
- Studs: `PaletteDither.steelBlue()` (5 shades), white diffuse + metallic specular, **ordered** dither, local-frame shading,
  shared seed → identical studs.

## Plastic colour set

The capacitor is the **archetype for the whole plastic series** — other parts reuse its body/band/stud
material and are just recoloured. Any base colour becomes a 7-shade body ramp via
`PaletteDither.rampHsv(h, s, v)` (HSV: darker+richer lows → base at index 3 → brighter pastel highlight, hue
preserved). Colours were picked from an HSV matrix (hue sweep × a pale→vivid→dark saturation/value set). Note:
brightness variants of a hue should also move **saturation and hue**, not brightness alone (deeper = richer +
cooler, brighter = paler + warmer), so a family scatters across the colour map instead of stacking as one hue.

The chosen set lives in `Parts.PLASTIC_HSV` / `Parts.PLASTIC_NAME` (source of truth), one colour per hue —
mostly "standard" (S 0.92, V 0.80), with yellow/blue/violet at "vivid":

| name | H | S | V | | name | H | S | V |
|---|---|---|---|---|---|---|---|---|
| red | 0 | .92 | .80 | | azure | 210 | .92 | .80 |
| orange | 30 | .92 | .80 | | blue | 235 | .85 | .93 |
| yellow | 45 | 1.0 | .93 | | violet | 265 | .85 | .93 |
| lime | 85 | .92 | .80 | | purple | 295 | .92 | .80 |
| teal | 160 | .92 | .80 | | pink | 330 | .92 | .80 |
| cyan | 185 | .92 | .80 | | | | | |

Yellow was pulled warmer (toward red) and saturation-boosted so it reads golden, not lemon.

## Building parts — modeling style

Parts are `ComponentModel`s authored in `Parts.java` (the capacitor is the archetype; the switch was the
second); a movable sub-part kind is a `PartType`. Every part:
- is assembled from `box(...)` calls — axis-aligned boxes with per-face 1:1 lit-palette textures (the shading
  system above), so a new part is just a arrangement of boxes plus which palette each uses;
- **shares the series DNA**: the recolourable plastic body, the white band, and the metallic snap studs (via
  `Parts.base`/`studs`, always identical to each other). Reuse these; don't reinvent the material per part;
- gives each part a distinct silhouette. The capacitor's identity is its wrapping white band; the switch adds
  a raised, metal-framed mechanism. Keep parts distinguishable at a glance.

**The switch (slide switch).** Lime body + full white band + studs, with a centre **slide-switch mechanism**:
a 1px-deep well whose **sides are steel** (a 1px-thick metal fence that stands 1px proud of the top), whose
**floor is a flat 4×2 black plate**, and a **2×2 black stem** rising from that floor to 1px above the fence,
pushed to one end (the slide position). Floor + stem are one black piece.

**The press switch (momentary).** A snap-circuit leaf-spring: lime body + band + studs, two metal contact
**bulges** (2×5×1) with centres **9 apart**, and a **steel leaf spring** shown in its normal state. The spring
is two **flat, 0-thickness, steel-textured plates** (`plate(...)` — a double-sided quad textured with the same
`steelBlue` `litFace` dither as the studs, so it matches the metal): **plate 1** rises straight off the anchor
bulge at an angle (integer length) and extends **past** the contact bulge to the joint; **plate 2** (length 2)
folds back **inward** at the **30° interior crook** (a real hook) and hooks down onto the contact bulge's top.
Pressing flattens the crook 30°→15°. The "angle between the plates" is the *interior* crook, not a gentle
deviation — the plates are NOT nearly collinear.

**Rules that matter when modeling (learned the hard way):**
- **PIXEL PERFECT is a hard requirement — nothing overrides it.** Every surface is **exactly 1 texel = 1 world
  unit** (no mixels), on an integer grid. For the angled spring plates this means their **length must be an
  integer** (then `litFace` makes an integer-texel texture at 1:1). The **angle itself never causes mixels** —
  only a non-integer length does. So an angled plate is fine; a length-4.72 plate is not. Never make a plate
  horizontal "for pixel-perfection" — give it an integer length instead.
- **Use common sense on proportions before building.** Work out the pixel steps and make sure they line up —
  well depth, fence height, the knob stack, the plate lengths and the angles must be consistent and reachable.
  Don't mechanically translate numbers that don't physically fit; sanity-check the profile first.
- **Prevent z-fighting: never leave two faces coplanar.** There is no boolean geometry, so stacked/adjacent
  boxes are made to **interpenetrate** — sink one into the other. Prefer a **whole-pixel** overlap (keeps
  pixel-perfection); a sub-pixel epsilon works too but isn't pixel-aligned. Coincident faces flicker; overlap
  does not.
- **Recessed features (holes) are cut by strips.** A layer with a rectangular hole is built as four border
  boxes around the hole (`layerWithHole`), since geometry can't be subtracted. A shallow well only needs the
  top layer cut — everything below (e.g. the band) stays a full box.
- **Angled / non-axis-aligned parts** are flat double-sided quads via `plate(...)`, textured with `litFace`
  over the quad's world corners (so shading + dither match the axis-aligned parts). Don't fake them with a
  rotated box + flat colour.
- **Repeated sub-parts must be identical** (the two studs share a seed + local-frame shading).
