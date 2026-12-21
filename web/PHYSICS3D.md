# 3D battery physics

Select a battery holder on the snap board and choose **Eject cell**. The positive-Z bay opens and a loose battery pops out. Clicking the loose cell selects the corresponding holder. **Reinsert cell** returns the cell to the holder from anywhere on the board. Pausing the electrical simulation stops motor spin while the loose cell keeps falling.

## How it works

[physics.ts](src/render/physics.ts) ports the desktop [EntityWorld](../display/src/main/java/com/minecart/display/entity/EntityWorld.java) and [WorldClock](../display/src/main/java/com/minecart/display/entity/WorldClock.java) to Bullet through `ammojs3`. The production build includes the JavaScript loader and WebAssembly binary in the offline cache.

- The world advances at 60 Hz with up to five ticks of catch-up per frame. Bullet takes two 1/120-second substeps per tick. Gravity defaults to −30 along Y, friction is 0.9 and cell mass is 1.2. **Environment → World → Gravity** scales that acceleration from 0× to 4×. Changes apply to cells in flight and preserve their velocity.
- The ground is the board plate. Each component has one fixed box from the committed [collision metadata](src/geometry/metadata.json), yawed and translated with the part. Raised decorations and individual board studs do not add extra collision surfaces. The loose cell's box includes its terminal. The renderer corrects the half-unit difference between that box's center and the model origin.
- The launch follows [EntityDemoApp](../display/src/main/java/com/minecart/display/render/engine/EntityDemoApp.java) at 13 units/s along the holder and 9 units/s up. The spawn point clears the real tray. The launch points toward the roomier end of the board so the cell can tip over the edge of the holder.
- [assets.mjs](scripts/assets.mjs) bakes an extra holder mesh by omitting the five elements of one seated cell. The original holder, other bay, and loose cell all retain their committed art. The loose cell shares the opaque battery-cell instance buffer, shadow pass and ray picking. It receives its full rotation and position from Bullet.
- Setting `Part.ejected` disconnects the holder and creates one loose body. The board stores that flag. The flight and resting pose are local to each renderer, so a fresh load of an ejected holder launches the cell again. Reinsertion or deleting the holder removes and frees its body, motion state and shape. Moving other components preserves the loose body's pose and wakes it if its support may have changed.

## Verification

From `web/` run `npm test`. [Bullet tests](tests/render-physics.test.ts) load the installed WebAssembly bytes directly. They check substeps, gravity, a cell settling on a 28° incline, repeated ejection and reinsertion, rotated holders, independent cells and disposal. [Renderer tests](tests/render.test.ts) cover the opened tray, moving cell ray hits, shadow invalidation and motor pause.
