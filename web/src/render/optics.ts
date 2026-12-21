import * as T from 'three'
import type { Board, Part, Reading, Readings } from '../types'
import { elevation } from './models'

export const powered = (r?: Reading) => Math.abs(r?.current ?? 0) > 1e-4

// Artwork frames use the measured magnitude, just like the strip in the
// handoff. Exact signed readings remain available on the instrument.
const strip = (value: number) => Math.min(8, Math.round(Math.abs(value) * 8))
const frames = new Map<string, (p: Part, r?: Reading) => string>([
  ['ammeter', (_p, r) => 'strip' + strip((r?.current ?? 0) / 0.1) + '_A'],
  ['voltmeter', (_p, r) => 'strip' + strip((r?.voltage ?? 0) / 6) + '_V'],
  ['digit', (p) => 'digit_' + Math.round((p.control ?? 8 / 9) * 9)],
])
for (const name of ['led', 'led_green', 'lamp', 'lamp_3v', 'lamp_6v'])
  frames.set(name, (p, r) => (powered(r) ? 'lit_' + p.model : p.model))

export function appearance(p: Part, r?: Reading) {
  return frames.get(p.model)?.(p, r)
}

const heights = new Map<string, number>([
  ['led', 10],
  ['led_green', 10],
  ['rgb', 10],
  ['lamp', 8],
  ['lamp_3v', 8],
  ['lamp_6v', 8],
  ['laser', 11.5],
  ['spotlight', 15.5],
])

export function sourcePose(p: Part, out: T.Matrix4) {
  const height = heights.get(p.model) ?? 0
  out.makeRotationY((p.turn * Math.PI) / 2).setPosition(p.x, p.y + height, p.z)
  if (p.model === 'laser' || p.model === 'spotlight') {
    out.multiply(tilt.makeRotationX((-elevation(p) * Math.PI) / 180))
    out.multiply(offset.makeTranslation(0, 0, p.model === 'laser' ? 3.5 : 6.5))
  }
  return out
}

const tilt = new T.Matrix4(),
  offset = new T.Matrix4()
const red = [1, 0.15, 0.1],
  green = [0.18, 1, 0.32],
  gold = [1, 0.72, 0.28]
const rgb = new T.Color()
export function emission(p: Part) {
  if (!heights.has(p.model)) return
  if (p.model === 'rgb') return rgb.setHSL(p.control ?? 0, 1, 0.55).toArray()
  if (p.model === 'led_green') return green
  if (p.model === 'laser' || p.model === 'led') return red
  return gold
}

// Instanced screen-blended billboards recreate the selected soft halo and
// short, fading beam. Depth testing keeps them behind opaque foreground parts.
// No rays, quads or light volumes enter the physical or selectable scene.
function material(beam: boolean) {
  return new T.ShaderMaterial({
    defines: beam ? { BEAM: 1 } : {},
    transparent: true,
    depthWrite: false,
    blending: T.CustomBlending,
    blendSrc: T.OneMinusDstColorFactor,
    blendDst: T.OneFactor,
    vertexShader: `
      varying vec2 coord;
      varying vec3 colorOut;
      void main() {
        colorOut = instanceColor;
        vec4 view = viewMatrix * instanceMatrix[3];
        #ifdef BEAM
          vec3 dir = mat3(viewMatrix) * instanceMatrix[2].xyz;
          vec3 across = cross(dir, view.xyz);
          across /= max(length(across), 1.e-5);
          coord = vec2(position.x, (position.y + 1.) * .5);
          view.xyz += dir * (14. * coord.y) + across * (2. * coord.x);
        #else
          coord = position.xy * 6.;
          view.xy += coord;
          view.z += 3.;
        #endif
        gl_Position = projectionMatrix * view;
      }
    `,
    fragmentShader: `
      varying vec2 coord;
      varying vec3 colorOut;
      void main() {
        #ifdef BEAM
          float core = 1. - smoothstep(.17, .29, abs(coord.x));
          float fade = 1. - smoothstep(.58, 1., coord.y);
          vec3 color = mix(vec3(1.,.9,.86), colorOut, smoothstep(0., .58, coord.y));
          vec3 light = (color * core + colorOut * .5 * exp(-5. * coord.x * coord.x)) * fade;
        #else
          float d = dot(coord, coord);
          float k = (.42 * exp(-d/11.5) + .19 * exp(-d/23.)) * (1. - smoothstep(10.,32.,d));
          vec3 light = colorOut * k;
        #endif
        gl_FragColor = vec4(light, 1.);
      }
    `,
  })
}

export class Optics {
  private halo?: T.InstancedMesh
  private beam?: T.InstancedMesh
  private glow = material(false)
  private ray = material(true)
  private pose = new T.Matrix4()
  private color = new T.Color()

  constructor(
    private scene: T.Scene,
    private quad: T.BufferGeometry,
  ) {}

  private batch(mesh: T.InstancedMesh | undefined, count: number, shader: T.ShaderMaterial) {
    if (mesh && mesh.instanceMatrix.count < count) {
      this.scene.remove(mesh)
      mesh.dispose()
      mesh = undefined
    }
    if (!mesh && count) {
      mesh = new T.InstancedMesh(this.quad, shader, T.MathUtils.ceilPowerOfTwo(count))
      mesh.renderOrder = 3
      mesh.frustumCulled = false
      this.scene.add(mesh)
    }
    if (mesh) {
      mesh.count = 0
      mesh.visible = count > 0
    }
    return mesh
  }

  update(board: Board, readings: Readings) {
    const lit = board.parts.filter((p) => heights.has(p.model) && powered(readings[p.id]))
    this.halo = this.batch(this.halo, lit.length, this.glow)
    this.beam = this.batch(this.beam, lit.filter((p) => p.model === 'laser').length, this.ray)
    for (const p of lit) {
      sourcePose(p, this.pose)
      this.color.fromArray(emission(p)!)
      this.halo!.setColorAt(this.halo!.count, this.color)
      this.halo!.setMatrixAt(this.halo!.count++, this.pose)
      if (p.model === 'laser') {
        this.beam!.setColorAt(this.beam!.count, this.color)
        this.beam!.setMatrixAt(this.beam!.count++, this.pose)
      }
    }
    for (const mesh of [this.halo, this.beam])
      if (mesh?.count) {
        mesh.instanceMatrix.needsUpdate = true
        mesh.instanceColor!.needsUpdate = true
      }
  }

  dispose() {
    this.halo?.dispose()
    this.beam?.dispose()
    this.glow.dispose()
    this.ray.dispose()
  }
}
