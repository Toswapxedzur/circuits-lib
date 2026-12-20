// ammojs3 ships types for its asm.js entry. The WASM build exposes the same
// Bullet API, with Emscripten's optional loader configuration.
declare module 'ammojs3/dist/ammo.wasm.js' {
  import type Ammo from 'ammojs3'
  const factory: (
    this: object,
    options: {
      wasmBinary?: Uint8Array
      locateFile?: (file: string) => string
    },
  ) => Promise<typeof Ammo>
  export default factory
}
