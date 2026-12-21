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
