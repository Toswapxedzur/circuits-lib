// Run from web/ with the Design revision fetched. The studio outputs a face,
// texel and lighting value per sample, shared by all eight D4 outfits.
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { PNG } from 'pngjs'

const revision = '054979153005836ade0a41e24872cca8e4186603'
const studio = 'build/player/studio'
mkdirSync('build/player', { recursive: true })
execFileSync('clang++', ['-std=c++17', '-O3', '-x', 'c++', '-', '-o', studio], {
  input: execFileSync('git', ['show', revision + ':docs/renders/player/studio.cpp']),
})
const width = 108,
  height = 192,
  ss = 3
let samples, faces
for (const key of 'ABCDEFGH') {
  const file = readFileSync('art/player/' + key + '.glb')
  const end = file.readUInt32LE(12) + 20
  const doc = JSON.parse(file.subarray(20, end))
  const bytes = (view) => {
    const { byteOffset, byteLength } = doc.bufferViews[view]
    return file.subarray(end + 8 + byteOffset, end + 8 + byteOffset + byteLength)
  }
  if (!samples) {
    const pose = [[width * ss, 216 * ss, 5.75 * ss, (23 * Math.PI) / 180, (8 * Math.PI) / 180]]
    faces = []
    for (const node of doc.nodes.slice(1)) {
      const { POSITION, TEXCOORD_0 } = doc.meshes[node.mesh].primitives[0].attributes
      const { min, max } = doc.accessors[POSITION]
      const radius = max.map((v, axis) => (v - min[axis]) / 2)
      pose.push([...node.translation, ...min.map((v, axis) => v + radius[axis]), ...radius, 0])
      const uv = bytes(doc.accessors[TEXCOORD_0].bufferView)
      for (let face = 0; face < 6; face++) {
        faces.push(
          [0, 4].map((axis) =>
            Math.min(...[0, 8, 16, 24].map((corner) => uv.readFloatLE(face * 32 + corner + axis) * 64)),
          ),
        )
      }
    }
    samples = execFileSync(studio, ['atlas'], { input: pose.map((row) => row.join(' ')).join('\n') })
  }
  const atlas = PNG.sync.read(bytes(doc.images[0].bufferView))
  const output = new PNG({ width, height })
  for (let pixel = 0; pixel < width * height; pixel++) {
    const rgb = [0, 0, 0]
    let coverage = 0
    for (let k = 0; k < ss * ss; k++) {
      const x = (pixel % width) * ss + (k % ss)
      // studio.cpp anchors the baseline at 85.7% of the frame.
      const y = Math.floor(pixel / width) * ss + Math.floor(k / ss)
      const i = (y * width * ss + x) * 4
      const face = faces[samples[i + 1]]
      if (!face) continue
      const offset = 4 * (face[0] + samples[i + 2] + atlas.width * (face[1] + samples[i + 3]))
      const gain = (samples[i] / 215) ** 0.77
      for (let c = 0; c < 3; c++) rgb[c] += Math.min(255, atlas.data[offset + c] * gain)
      coverage++
    }
    for (let c = 0; c < 3; c++) output.data[pixel * 4 + c] = Math.round(rgb[c] / (coverage || 1))
    output.data[pixel * 4 + 3] = Math.round((255 * coverage) / (ss * ss))
  }
  writeFileSync('art/player/' + key + '.png', PNG.sync.write(output))
}
