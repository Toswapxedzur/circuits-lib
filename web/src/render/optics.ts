import { drive } from '../emitterPower'
import { airOf, sourceSize } from '../illumination'
import * as T from 'three'
import type { Board, Part, Reading, Readings } from '../types'
import { brightness, onDetector, paths } from '../lightPaths'
import { activeSources, ambientResponse, exposure, type RadiantSource } from './lights'
export { emission, sourcePose } from '../lightPaths'

// Artwork frames use the measured magnitude, just like the strip in the
// handoff. Exact signed readings remain available on the instrument.
const strip = (value: number) => Math.min(8, Math.round(Math.abs(value) * 8))
const frames = new Map<string, (p: Part, r?: Reading) => string>([
  ['ammeter', (_p, r) => 'strip' + strip((r?.current ?? 0) / 0.1) + '_A'],
  ['voltmeter', (_p, r) => 'strip' + strip((r?.voltage ?? 0) / 6) + '_V'],
  ['digit', (p) => 'digit_' + Math.round((p.control ?? 8 / 9) * 9)],
])
for (const name of ['led', 'led_green', 'lamp', 'lamp_3v', 'lamp_6v'])
  frames.set(name, (p, r) => (drive(p.model, r) * brightness(p) > 0.01 ? 'lit_' + p.model : p.model))

export function appearance(p: Part, r?: Reading) {
  return frames.get(p.model)?.(p, r)
}

// Tag packed vertices once in their local coordinates. Mounts and studs
// keep normal per-pixel lighting even on a heavily filtered sensor.
export function detectorMask(geometry: T.BufferGeometry, model: string) {
  if (geometry.hasAttribute('sensor')) return
  const position = geometry.getAttribute('position')
  const active = new Float32Array(position.count)
  const p = new T.Vector3()
  for (let i = 0; i < position.count; i++) {
    if (onDetector(p.fromBufferAttribute(position, i), model)) active[i] = 1
  }
  geometry.setAttribute('sensor', new T.BufferAttribute(active, 1))
}

// The active face receives the same selected paths as the electrical model,
// including its wavelength filter, solar incidence and combined saturation.
export function detectorColor(board: Board, part: Part, readings: Readings) {
  const guide = paths(board)
  const base = guide.background(part, true)
  const links = guide.receiver(part, guide.background(part), true)?.links ?? []
  const light = new T.Color(0, 0, 0)
  const tint = new T.Color()
  let total = 0
  if (part.model !== 'solar_panel' && base < 1)
    for (const ray of guide.skyRoutes(part)) {
      light.add(tint.fromArray(ray.color).multiplyScalar(ray.weight))
      total += ray.weight
    }
  for (const { id, weight } of links) {
    const gain = drive(guide.model(id), readings[id])
    if (!gain) continue
    const rays = guide.routes(part, id)
    const flux = rays.reduce((sum, ray) => sum + ray.weight, 0)
    if (!flux) continue
    for (const ray of rays) {
      light.add(tint.fromArray(ray.color).multiplyScalar((ray.weight * weight * gain) / flux))
    }
    total += weight * gain
  }
  if (total > 1 - base) light.multiplyScalar((1 - base) / total)
  return light.addScalar(ambientResponse * base)
}

// Each beam quad has the same endpoints and power as one electrical ray.
// An extra billboard at each surface marks the impact.
// No rays, quads or light volumes enter the physical or selectable scene.
function material(beam: boolean) {
  return new T.ShaderMaterial({
    uniforms: { scattering: { value: 0.007 }, extinction: { value: 0 } },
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
      varying float travel;
      uniform float scattering;
      uniform float extinction;
      void main() {
        colorOut = instanceColor;
        marker = length(instanceMatrix[0].xyz);
        float radius=length(instanceMatrix[1].xyz);
        travel=0.;
        vec4 view = viewMatrix * instanceMatrix[3];
        #ifdef BEAM
          vec3 dir = mat3(viewMatrix) * instanceMatrix[2].xyz;
          vec3 across = cross(dir, view.xyz);
          across /= max(length(across), 1.e-5);
          coord = vec2(position.x, (position.y + 1.) * .5);
          travel=length(dir)*coord.y;
          view.xyz += dir * coord.y + across * ((1.+radius*2.) * coord.x);
        #else
          coord = position.xy * 6.;
          view.xy += coord * (marker>1.5 ? 1. : .85+radius*.38);
          view.z += marker > 1.5 ? .4 : max(2.,radius+1.);
        #endif
        gl_Position = projectionMatrix * view;
      }
    `,
    fragmentShader: `
      varying vec2 coord;
      varying vec3 colorOut;
      varying float marker;
      varying float travel;
      uniform float scattering;
      uniform float extinction;
      void main() {
        #ifdef BEAM
          float core = 1. - smoothstep(.17, .29, abs(coord.x));
          float fade = marker > 1.5 ? 1. : 1. - smoothstep(.58, 1., coord.y);
          vec3 color = colorOut * (1. + .22 * (1. - smoothstep(0., .58, coord.y)));
          vec3 light = (color * core + colorOut * (scattering*70.) * exp(-5. * coord.x * coord.x))
            * fade * exp(-extinction*travel);
        #else
          float d = dot(coord, coord);
          float k = (.42 * exp(-d/11.5) + .19 * exp(-d/23.)) * (1. - smoothstep(10.,32.,d));
          vec3 light = (1.-exp(-colorOut)) * k * (.72+scattering*16.);
          if (marker > 1.5) light = colorOut * exp(-d/7.) + colorOut * exp(-d/1.2);
        #endif
        gl_FragColor = vec4(light * ${exposure}, 1.);
      }
    `,
  })
}

export class Optics {
  private previous?: RadiantSource[]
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
    const active = activeSources(board, readings)
    if (active === this.previous) return
    this.previous = active
    const air = airOf(board)
    for (const { uniforms } of [this.glow, this.ray]) {
      uniforms.scattering.value = air.scattering
      uniforms.extinction.value = air.extinction
    }
    const lit = active
    const beams = active.map((s) => s.segments.filter((h) => h.pencil))
    const count = this.trace
      ? beams.reduce((n, b) => n + b.length, 0)
      : active.filter((s) => s.kind === 'laser').length
    this.halo = this.batch(this.halo, lit.length + count, this.glow)
    this.beam = this.batch(this.beam, count, this.ray)
    for (const [i, source] of lit.entries()) {
      const size = sourceSize(source.part)
      this.pose.copy(source.pose).scale(this.span.set(1, size, 1))
      this.color.fromArray(source.color).multiplyScalar(source.power * source.gain)
      this.halo!.setColorAt(this.halo!.count, this.color)
      this.halo!.setMatrixAt(this.halo!.count++, this.pose)
      if (!this.trace) {
        if (source.kind !== 'laser') continue
        this.pose.scale(this.span.set(1, 1, 14))
        this.beam!.setColorAt(this.beam!.count, this.color)
        this.beam!.setMatrixAt(this.beam!.count++, this.pose)
        continue
      }
      for (const hit of beams[i]) {
        // The billboard shader consumes column 0 as the surface marker,
        // column 2 as displacement and column 3 as the segment origin.
        this.span.subVectors(hit.point, hit.origin)
        this.pose.identity().setPosition(hit.origin)
        this.pose.elements[0] = hit.surface ? 2 : 1
        this.pose.elements[5] = size
        this.span.toArray(this.pose.elements, 8)
        this.color.fromArray(hit.color).multiplyScalar(hit.startPower * source.gain)
        this.beam!.setColorAt(this.beam!.count, this.color)
        this.beam!.setMatrixAt(this.beam!.count++, this.pose)
        if (hit.surface) {
          this.color.fromArray(hit.color).multiplyScalar(hit.power * source.gain)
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
