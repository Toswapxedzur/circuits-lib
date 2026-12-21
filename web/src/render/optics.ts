import * as T from 'three'
import type { Board, Part, Reading, Readings } from '../types'
import { emission, powered, sourcePose, paths } from '../lightPaths'
export { emission, powered, sourcePose } from '../lightPaths'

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

// Each beam quad has the same endpoints and power as one electrical ray.
// An extra billboard at each surface marks the impact.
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
      varying float marker;
      void main() {
        colorOut = instanceColor;
        marker = length(instanceMatrix[0].xyz);
        vec4 view = viewMatrix * instanceMatrix[3];
        #ifdef BEAM
          vec3 dir = mat3(viewMatrix) * instanceMatrix[2].xyz;
          vec3 across = cross(dir, view.xyz);
          across /= max(length(across), 1.e-5);
          coord = vec2(position.x, (position.y + 1.) * .5);
          view.xyz += dir * coord.y + across * (2. * coord.x);
        #else
          coord = position.xy * 6.;
          view.xy += coord;
          view.z += marker > 1.5 ? .4 : 3.;
        #endif
        gl_Position = projectionMatrix * view;
      }
    `,
    fragmentShader: `
      varying vec2 coord;
      varying vec3 colorOut;
      varying float marker;
      void main() {
        #ifdef BEAM
          float core = 1. - smoothstep(.17, .29, abs(coord.x));
          float fade = marker > 1.5 ? 1. : 1. - smoothstep(.58, 1., coord.y);
          vec3 color = mix(vec3(1.,.9,.86) * colorOut.r, colorOut, smoothstep(0., .58, coord.y));
          vec3 light = (color * core + colorOut * .5 * exp(-5. * coord.x * coord.x)) * fade;
        #else
          float d = dot(coord, coord);
          float k = (.42 * exp(-d/11.5) + .19 * exp(-d/23.)) * (1. - smoothstep(10.,32.,d));
          vec3 light = colorOut * k;
          if (marker > 1.5) light = colorOut * exp(-d/7.) + vec3(colorOut.r) * exp(-d/1.2);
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
  private span = new T.Vector3()

  constructor(
    private scene: T.Scene,
    private quad: T.BufferGeometry,
    private trace = true,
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
    const lit = board.parts.filter((p) => powered(readings[p.id]) && emission(p))
    const lasers = lit.filter((p) => p.model === 'laser')
    const guide = this.trace && lasers.length ? paths(board) : undefined
    const count = guide ? lasers.reduce((n, p) => n + guide.segments(p).length, 0) : lasers.length
    this.halo = this.batch(this.halo, lit.length + count, this.glow)
    this.beam = this.batch(this.beam, count, this.ray)
    for (const p of lit) {
      sourcePose(p, this.pose)
      this.color.fromArray(emission(p)!)
      this.halo!.setColorAt(this.halo!.count, this.color)
      this.halo!.setMatrixAt(this.halo!.count++, this.pose)
      if (p.model !== 'laser') continue
      if (!guide) {
        this.pose.scale(this.span.set(1, 1, 14))
        this.beam!.setColorAt(this.beam!.count, this.color)
        this.beam!.setMatrixAt(this.beam!.count++, this.pose)
        continue
      }
      for (const hit of guide.segments(p)) {
        // The billboard shader consumes column 0 as the surface marker,
        // column 2 as displacement and column 3 as the segment origin.
        this.span.subVectors(hit.point, hit.origin)
        this.pose.identity().setPosition(hit.origin)
        this.pose.elements[0] = hit.surface ? 2 : 1
        this.span.toArray(this.pose.elements, 8)
        this.color.fromArray(emission(p)!).multiplyScalar(hit.power)
        this.beam!.setColorAt(this.beam!.count, this.color)
        this.beam!.setMatrixAt(this.beam!.count++, this.pose)
        if (hit.surface) {
          this.halo!.setColorAt(this.halo!.count, this.color)
          this.halo!.setMatrixAt(this.halo!.count++, this.pose.setPosition(hit.point))
        }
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
