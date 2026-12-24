import * as T from 'three'
import { opticYaw } from '../opticalParts'
import { elevation } from '../partState'
import type { Part, Reading } from '../types'

interface Segment {
  byteOffset: number
  count: number
  indices: number
}
export interface Binding {
  part: string
  at: [number, number, number]
  channel: string
  bindingType: 'translate' | 'rotate' | 'scale'
  axis?: [number, number, number]
  pivot?: [number, number, number]
  degPerUnit: number
}
interface Model<T> {
  solid?: T
  glass?: T
  movables: Binding[]
}
export type Models = Map<string, Model<T.BufferGeometry>>

export function decodeModels(manifest: Record<string, Model<Segment>>, bytes: ArrayBuffer): Models {
  const geometry = ({ byteOffset, count, indices }: Segment) => {
    const g = new T.BufferGeometry()
    const data = new T.InterleavedBuffer(new Float32Array(bytes, byteOffset, count * 8), 8)
    const Index = count > 65535 ? Uint32Array : Uint16Array
    g.setAttribute('position', new T.InterleavedBufferAttribute(data, 3, 0))
    g.setAttribute('normal', new T.InterleavedBufferAttribute(data, 3, 3))
    g.setAttribute('uv', new T.InterleavedBufferAttribute(data, 2, 6))
    g.setIndex(new T.BufferAttribute(new Index(bytes, byteOffset + count * 32, indices), 1))
    g.computeBoundingBox()
    g.computeBoundingSphere()
    return g
  }
  return new Map(
    Object.entries(manifest).map(([id, m]) => [
      id,
      {
        solid: m.solid && geometry(m.solid),
        glass: m.glass && geometry(m.glass),
        movables: m.movables,
      },
    ]),
  )
}

export async function loadAssets() {
  const base = import.meta.env.BASE_URL + (import.meta.env.VITE_KIT_ROOT ?? '') + 'generated/'
  async function resource(path: string) {
    const response = await fetch(base + path)
    if (!response.ok) throw Error('Unable to load ' + path + ' (' + response.status + ')')
    return response
  }
  const [manifest, bytes, atlas] = await Promise.all([
    resource('parts.json').then((r) => r.json()),
    resource('parts.bin').then((r) => r.arrayBuffer()),
    new T.TextureLoader().loadAsync(base + 'atlas.png'),
  ])
  // Pixmap's first row is V=0. Textures contain the final display RGB values.
  atlas.flipY = false
  atlas.generateMipmaps = false
  atlas.minFilter = atlas.magFilter = T.NearestFilter
  atlas.colorSpace = T.NoColorSpace
  return { models: decodeModels(manifest, bytes), atlas }
}

// Registered channel semantics from ComponentBehaviours and InteractiveBehaviours.
// Easing belongs to stored charge. A dragged handle follows the cursor exactly.
type Behaviour = (value: number, part: Part, reading: Reading | undefined, dt: number) => number
const swell: Behaviour = (v, _p, r, dt) => {
  const target = Math.min(0.4, 0.15 * Math.log1p(Math.abs(r?.charge ?? 0) / 1e-3))
  return v + T.MathUtils.clamp(target - v, -8 * dt, 8 * dt)
}
const turn =
  (speed: number): Behaviour =>
  (v, _p, r, dt) =>
    (v + Math.abs(r?.current ?? 0) * speed * dt) % 1
export { elevation }
const behaviour = new Map<string, Behaviour>([
  ['switch', (_v, p) => (p.control ?? 0) * 4 - 2],
  ['press', (_v, p) => p.control ?? 0],
  ['motion_34', (_v, p) => p.control ?? 0],
  ['motion_42', (_v, p) => p.control ?? 0],
  ['varres_bar', (_v, p) => (p.control ?? 0) * 2],
  ['varres_clock', (_v, p) => p.control ?? 0],
  ['varres_tee', (_v, p) => (p.control ?? 0) * 2 - 1],
  ['motor', turn(90)],
  ['fan', turn(90)],
  ['slowmotor', turn(20)],
  // The smaller gear makes 1½ reverse turns per crank turn. Wrap after
  // two full turns so all three moving assemblies return to their origin.
  ['generator', (v, p, _r, dt) => (v + (p.control ?? 0) * 2 * dt) % 2],
  ['mirror', (_v, p) => opticYaw(p)],
  ['splitter', (_v, p) => opticYaw(p)],
  ['lens', (_v, p) => opticYaw(p)],
  ['laser', (_v, p) => elevation(p)],
  ['spotlight', (_v, p) => elevation(p)],
  ['electromagnet', (_v, p) => elevation(p)],
  ['capacitor_small_10', swell],
  ['capacitor_medium_100', swell],
  ['capacitor_big_470', swell],
  ['capacitor_small', swell],
  ['capacitor_medium', swell],
  ['capacitor_big', swell],
])
export function animate(v: number, p: Part, r: Reading | undefined, dt: number) {
  return behaviour.get(p.model)?.(v, p, r, dt) ?? 0
}

const motion = new T.Matrix4()
const axis = new T.Vector3()
export function bind(out: T.Matrix4, root: T.Matrix4, m: Binding, v: number, swivel = 0) {
  out.copy(root)
  // The tire rotates in the steering fork's local frame.
  if (swivel && m.part === '$head_motion_29') out.multiply(motion.makeRotationY(swivel))
  out.multiply(motion.makeTranslation(...m.at))
  if (m.channel === 'telescope') {
    // The cylinder stays fixed. Stretch only the rod along its travel axis
    // around its seated end, leaving the separate tip at full thickness.
    const [x, y, z] = m.pivot!
    const [dx, dy, dz] = m.axis!
    // At full retraction keep a sub-skin sliver inside the clevis so
    // inverse ray and normal transforms stay finite.
    const length = (d: number) => Math.max(0.001, 1 + v * d)
    return out
      .multiply(motion.makeTranslation(x, y, z))
      .multiply(motion.makeScale(length(dx), length(dy), length(dz)))
      .multiply(motion.makeTranslation(-x, -y, -z))
  }
  if (m.bindingType === 'scale') return out.multiply(motion.makeScale(1 + v, 1 + v, 1 + v))
  axis.fromArray(m.axis!)
  if (m.bindingType === 'translate') return out.multiply(motion.makeTranslation(axis.multiplyScalar(v)))
  const [x, y, z] = m.pivot!
  return out
    .multiply(motion.makeTranslation(x, y, z))
    .multiply(motion.makeRotationAxis(axis.normalize(), (v * m.degPerUnit * Math.PI) / 180))
    .multiply(motion.makeTranslation(-x, -y, -z))
}
