# Selected CircuitsLib series

[Design revision e6f0125](https://github.com/Toswapxedzur/circuits-lib/tree/e6f01253eb0ea24caab9435dbe6b66241028073c/docs/renders/6688/picks) defines the full series against 9093eed6. This directory carries only the selections and required poses. Compare the [live board capture](../../docs/renders/complete-kit.png) and the [powered example](../../docs/renders/power-lab.png).

- `selection.json` records the revision and names. The original rotor stays on the motor. The white fan and fluorescent rotor are separate models. The press switch covers the momentary key.
- `models.json` holds the selected boxes, oriented faces, connectors, bounds, bindings, powered LED and lamp states, nine meter positions per instrument and ten digits. The audio cases use the drawn three or five snap sites without assuming a signal pinout. Loose accessories rest on top of board posts and have no connectors.
- `sprites.json` stores deduplicated RGBA rows in atlas order. Each hand-drawn face keeps the same pixels as the sun changes. Shadows and local light still respond in the shader.
- `optical-models.json` and `optical-sprites.json` add the mirror, lens and beam splitter for the web board. Regenerate them from the web directory with `node scripts/optical-art.mjs` followed by `npm run assets`. The rotating frame and active aperture share one yaw pivot. The optical solver traces the glass at its mid-plane.
- [Kit variants](../scripts/catalog.mjs) reuse the selected shapes for electrical ratings, the green LED and resistor bands. The matching A wire finish extends from the chosen one-stud snap through length seven. The tee uses board B. [Motion](../scripts/motion.mjs) separates the moving parts at their bearings. [Metadata](../scripts/metadata.mjs) verifies desktop bounds and sockets and registers all upper wire studs. [Asset baking](../scripts/assets.mjs) packs the final atlas and indexed geometry. Gameplay loads the results directly.

Normal builds use the committed files. To reproduce the selection from the original drawing programs, use Python 3.9 or later and set JAVA_HOME to JDK 21. From the repository root run

```sh
git fetch origin codex/circuitslib-design
sh web/scripts/import-series.sh
(cd web && npm run assets && npm test)
```

The importer extracts the pinned drawing sources into a disposable build directory. It reads the original desktop resources, runs the selection generators without opening a window and uses [series.py](../scripts/series.py) to package only the selected models and their dependencies. Changes to desktop geometry or sprites require reviewing the source comparison first.

## Selected expansion

[Design revision d06bea4](https://github.com/Toswapxedzur/circuits-lib/tree/d06bea420d7d257702303bc865c77a694d56fd9d/docs/renders) supplies the next 60 catalogue entries. Each family has committed labels, models and sprites. From the repository root, fetch the design branch as above, run `sh web/scripts/import-expansion.sh`, then run the assets and tests command above. Ordinary builds require no access to the design checkout.

- [Expansion importer](../scripts/expansion.py) reads 31 selected entries from magnetics, power, crossing and expansion studies. It registers actual connector positions, alternate poses, moving assemblies, the combination knife switch and both servos.
- [Square importer](../scripts/square.py) preserves the F panel highlights and H tube rims across 28 stand and size combinations. The glass material supplies runtime tint and alpha. The seven lens powers use the selected red, gray and blue markings.
- [Fibre importer](../scripts/fibre.py) bakes the collimator, clear C jacket links, ribbed grips and device-specific adapters. The renderer positions the fittings and spans each adjacent pair of joint rings. The original fixed coil and adapters remain available for older designs.

The 9 V battery and conveyor remain deferred. The USB input, prism, aperture and projection screen have no selected artwork in this handoff.

## Clouded baseboard

Design revision `7546a49` provides the selected joinable plate A, the varied cloud field from `docs/renders/baseboard/cloud.py` and the BC3b palettes from `docs/renders/base/colours/palettes.txt`. The [offline generator](cloud.py) includes its original run profiles. From web, run `python3 art/cloud.py` to rebuild [cloud.png](../public/cloud.png). Its grayscale values 0–6 encode shade offsets −3 through +3. The generator checks all 56 old tile locations on the 24 × 14 study for distinct patches.

The [plate shader](../src/render/baseboard.ts) reads one texel per model pixel, mirrors the sheet beyond 128 posts per axis and applies the selected whole-plate lighting ramp, contact shadows and moulded rim. The translucent top uses alpha 77/255. The [item palettes](../src/baseboard.ts) supply the solid variants. The slab is 2 units thick with one 3 × 1 × 3 raised post per 12 × 12 cell.

## Environmental sensors and servos

[Design revision 30c6b78](https://github.com/Toswapxedzur/circuits-lib/tree/30c6b781c76e5a7f4f649b64e367ffef4f984488/docs/renders/motion/field) records the selected color A, optical distance A, wind F, pressure A, compact servo B and heavy-duty servo F. Run `sh web/scripts/import-field.sh` at the repository root with the design revision available locally. The importer checks all six stud patterns and uses the designer’s separated rotor meshes, pivots and axes. Rebuild the assets and run tests as above. The older servo IDs remain distinct for saved circuits.

## Motion and railway kit

[Design revision 16553e6](https://github.com/Toswapxedzur/circuits-lib/tree/16553e6c33f8d5eb103eb166c6ecc8fab4d93b6d/docs/renders/interfaces) supplies 60 selected entries. The [motion importer](../scripts/import-motion.py) adds 54 under `motion_` IDs and replaces the two servo drawings with square outputs while preserving their IDs and socket positions. The four environmental sensors retain their existing drawings. Normal builds use the committed JSON files.

To refresh from the pinned revision, run the following from `web` after fetching the design branch and installing dependencies. The importer also accepts a local copy of `CircuitsLib-interfaces.zip` as its first argument and checks its digest.

```sh
python3 scripts/import-motion.py
npm run assets
```

`src/motionKit.json` preserves the original interface coordinates. The importer translates mounted geometry into the editor frame, where sockets sit at Y 0 and posts start at Y 4. Bearings, journals and other captive fittings follow the assembly drawings in `carrier.md`. Separate hub and crank variants fit the bogie and bearing. Only entries with electrical contacts register as electrical devices. The caster has upper posts only.

The rail turntable, axle counter and buffer stop use captive terminal risers. Their lower sockets follow the board grid while `studs` and the contact height locate the original upper posts. The turntable includes the four selected feet and pillars. The counter's half-pitch offset aligns its 36-pixel rail segment with the ends of straight track at Y 54. A four-pixel socket extension aligns the rack saddle with a gear on a second pillar. A second bottom plate raises the shaft encoder to Y 21 for alignment with a bearing one layer higher.
