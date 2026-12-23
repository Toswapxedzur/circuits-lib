# D4 player art

The eight GLBs are unchanged copies of [Design’s approved D4 skins](https://github.com/Toswapxedzur/circuits-lib/tree/054979153005836ade0a41e24872cca8e4186603/docs/renders/player/skins). Each has six independent pivots, a standing height of 31 model pixels and an embedded 64 × 64 texture. One model pixel equals one world unit. The renderer controls the poses.

The PNGs here are transparent menu portraits. To reproduce them, fetch the Design branch and run `node scripts/player-portraits.mjs` from `web/` with clang++ installed. The script uses the pinned studio renderer, its lineup camera and the embedded textures. Normal builds use the committed files.
