import { ledLens, ledModels } from '../ledColors'
import { drive } from '../emitterPower'
import { airOf, sourceSize } from '../illumination'
import * as T from 'three'
import type { Board, Part, Reading, Readings } from '../types'
import { brightness, onDetector, paths } from '../lightPaths'
import { activeSources, ambientResponse, emittedExposure, type RadiantSource } from './lights'
export { emission, sourcePose } from '../lightPaths'

// Artwork frames use the measured magnitude, just like the strip in the
// handoff. Exact signed readings remain available on the instrument.
const strip = (value: number) => Math.min(8, Math.round(Math.abs(value) * 8))
const frames = new Map<string, (p: Part, r?: Reading) => string>([
  ['ammeter', (_p, r) => 'strip' + strip((r?.current ?? 0) / 0.1) + '_A'],
  ['voltmeter', (_p, r) => 'strip' + strip((r?.voltage ?? 0) / 6) + '_V'],
  ['digit', (p) => 'digit_' + Math.round((p.control ?? 8 / 9) * 9)],
])
for (const name of [...ledModels, 'lamp', 'lamp_3v', 'lamp_6v'])
  frames.set(name, (p, r) => {
    const lens = ledLens(p.model, p.tint)
    return drive(p.model, r) * brightness(p) > 0.01 ? 'lit_' + lens : lens
  })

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
// Surfaces and the emitting artwork are shaded on their own geometry.
// No rays, quads or light volumes enter the physical or selectable scene.
function material() {
  return new T.ShaderMaterial({
    uniforms: { scattering: { value: 0.007 }, extinction: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: T.CustomBlending,
    blendSrc: T.OneFactor,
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
        vec4 view = viewMatrix * instanceMatrix[3];
        vec3 dir = mat3(viewMatrix) * instanceMatrix[2].xyz;
        vec3 across = cross(dir, view.xyz);
        across /= max(length(across), 1.e-5);
        coord = vec2(position.x, (position.y + 1.) * .5);
        travel=length(dir)*coord.y;
        view.xyz += dir * coord.y + across * ((1.+radius*2.) * coord.x);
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
        float core = 1. - smoothstep(.17, .29, abs(coord.x));
        float fade = marker > 1.5 ? 1. : 1. - smoothstep(.58, 1., coord.y);
        vec3 color = colorOut * (1. + .22 * (1. - smoothstep(0., .58, coord.y)));
        vec3 light = (color * core + colorOut * (scattering*70.) * exp(-5. * coord.x * coord.x))
          * fade * exp(-extinction*travel);
        // Limit an overbright core before additive blending. Normalizing
        // the combined image would dim the paint underneath a colored ray.
        vec3 energy = light * ${emittedExposure};
        float peak = max(energy.r, max(energy.g, energy.b));
        gl_FragColor = vec4(energy / max(1., peak), 1.);
      }
    `,
  })
}

export const beamStride = 19
export type LightSpan = {
  start: number
  end: number
  laser?: boolean
  firstBeam: number
  hits: { part?: string; pane: boolean; depth: number; impact: number }[]
}

export function packBeams(active: RadiantSource[], spans?: LightSpan[]) {
  let count = 0,
    volume = 0
  // Record indices during the existing count pass. An escaping pencil
  // has a visible beam but no corresponding impact in packVolume.
  for (const s of active) {
    const start = volume,
      firstBeam = count
    const hits: LightSpan['hits'] = []
    for (const hit of s.segments) {
      if (hit.pencil) {
        count++
        if (spans)
          hits.push({
            part: hit.part?.id,
            pane: !!hit.aperture,
            depth: hit.depth,
            impact: hit.normal ? volume : -1,
          })
      }
      if (!hit.pencil || hit.normal) volume++
    }
    spans?.push({ start, end: volume, laser: s.part.model === 'laser', firstBeam, hits })
  }
  const beams = new Float32Array(count * beamStride)
  let offset = 0
  const pose = new T.Matrix4(),
    span = new T.Vector3(),
    color = new T.Color()
  for (const source of active) {
    for (const hit of source.segments) {
      if (!hit.pencil) continue
      span.subVectors(hit.point, hit.origin)
      pose.identity().setPosition(hit.origin)
      pose.elements[0] = hit.surface ? 2 : 1
      pose.elements[5] = Math.min(0.5, sourceSize(source.part))
      span.toArray(pose.elements, 8)
      pose.toArray(beams, offset)
      color
        .fromArray(hit.color)
        .multiplyScalar(hit.startPower * source.gain)
        .toArray(beams, offset + 16)
      offset += beamStride
    }
  }
  return beams
}

export class Optics {
  private previous?: RadiantSource[]
  private beam?: T.InstancedMesh
  private ray = material()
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
    const active = activeSources(board, readings)
    if (active === this.previous) return
    this.previous = active
    this.apply(board, packBeams(active))
  }
  apply(board: Board, beams: Float32Array) {
    const air = airOf(board)
    this.ray.uniforms.scattering.value = air.scattering
    this.ray.uniforms.extinction.value = air.extinction
    this.beam = this.batch(this.beam, beams.length / beamStride, this.ray)
    if (!this.beam || !beams.length) return
    for (let i = 0; i < beams.length; i += beamStride) {
      this.beam.setMatrixAt(this.beam.count, this.pose.fromArray(beams, i))
      this.beam.setColorAt(this.beam.count++, this.color.fromArray(beams, i + 16))
    }
    this.beam.instanceMatrix.needsUpdate = true
    this.beam.instanceColor!.needsUpdate = true
  }

  dispose() {
    this.beam?.dispose()
    this.ray.dispose()
  }
}
