import type { Vector3 } from 'three'
import { palettes } from './baseboard'
import type { Aperture, Hit, LightGeometry } from './lightGeometry'
import { filterLight, focalLength, isLens, isOptic, isSplitter, isTube, splitRatio } from './opticalParts'
import { standSpec } from './stands'
import type { Board, Part } from './types'

export type Branch = { axis: Vector3; efficiency: number; color?: number[]; roughness?: number }
type Surface = Required<
  Pick<Part, 'reflectivity' | 'opacity' | 'color' | 'refractiveIndex' | 'roughness' | 'absorption'>
>

const white = '#ffffff'
const reflectance = { plastic: 0.22, wood: 0.16, rubber: 0.06, steel: 0.8 }
const fresnel = (n: number) => ((n - 1) / (n + 1)) ** 2
const hasInsert = (part: Pick<Part, 'model'>) => isOptic(part.model) || !!standSpec(part.model)

// A mounted pane and its supporting frame are distinct optical surfaces.
// Keep the stand and lens rim solid when light passes through the insert.
export function solidSurface(part: Pick<Part, 'model' | 'material' | 'panel'> & Partial<Surface>): Surface {
  if (part.model === 'baseboard') return plateSurface(panelSurfaceFields(part))
  const p: Partial<Part> = hasInsert(part) ? {} : part
  const lightConductor = part.model === 'guide' || part.model === 'tree' || part.model === 'fiber'
  const material = part.material ?? (lightConductor ? 'glass' : 'plastic')
  const refractiveIndex = p.refractiveIndex ?? 1.5
  return {
    reflectivity: p.reflectivity ?? (material === 'glass' ? fresnel(refractiveIndex) : reflectance[material]),
    opacity: p.opacity ?? (material === 'glass' ? 0 : 1),
    color: p.color ?? white,
    refractiveIndex,
    // Polished steel returns 68% specular and 12% diffuse.
    roughness: p.roughness ?? (material === 'steel' ? 0.15 : material === 'glass' ? 0 : 1),
    absorption: p.absorption ?? 0,
  }
}

export function surfaceOf(part: Part): Surface {
  if (!hasInsert(part)) return solidSurface(part)
  const mirror = part.model === 'mirror' || part.model === 'mirror_insert'
  const splitter = isSplitter(part.model)
  const lens = isLens(part.model) || isTube(part.model)
  return {
    reflectivity: splitter ? splitRatio(part) : (part.reflectivity ?? (mirror ? 0.92 : 0)),
    opacity: part.opacity ?? (mirror ? 1 : 0),
    color: part.color ?? white,
    refractiveIndex: part.refractiveIndex ?? 1.5,
    roughness: part.roughness ?? 0,
    absorption: part.absorption ?? (lens ? 0.06 : splitter ? 0.1 : 0),
  }
}

// A placed plate uses the same pigments and independent surface controls
// as the original floor plate. The renderer reads this mapping too.
export function panelSurfaceFields(part: Pick<Part, 'panel'> & Partial<Surface>) {
  return {
    finish: part.panel?.finish,
    plateReflectivity: part.reflectivity,
    plateOpacity: part.opacity,
    plateFilter: part.color,
    plateIndex: part.refractiveIndex,
    plateRoughness: part.roughness,
    plateAbsorption: part.absorption,
  }
}

export function plateSurface(board: Board | ReturnType<typeof panelSurfaceFields>): Surface {
  const finish = board.finish ?? 'clear'
  const clear = finish === 'clear'
  return {
    reflectivity: board.plateReflectivity ?? 0.35,
    opacity: board.plateOpacity ?? (clear ? 77 / 255 : 1),
    color: board.plateFilter ?? (clear ? white : '#' + palettes[finish].split(' ')[3]),
    refractiveIndex: board.plateIndex ?? 1.5,
    roughness: board.plateRoughness ?? 1,
    absorption: board.plateAbsorption ?? 0,
  }
}

function material(geometry: LightGeometry, hit: Hit) {
  if (hit.cell) return solidSurface({ model: 'battery_cell', material: 'steel' })
  if (hit.collar) return solidSurface({ model: 'holder' })
  if (hit.aperture) return surfaceOf(hit.aperture.part)
  return hit.part ? solidSurface(hit.part) : geometry.plate
}

function absorber(hit: Hit) {
  const model = hit.part?.model
  return (
    !hit.surface ||
    model === 'color_sensor' ||
    model === 'photo' ||
    model === 'photodiode' ||
    model === 'solar_panel' ||
    (model === 'collimator' && !!hit.aperture)
  )
}

export function transmissive(geometry: LightGeometry, hit: Hit) {
  return !absorber(hit) && !hit.aperture && material(geometry, hit).opacity < 1
}

// Split the reflected energy between the specular ray and a Lambertian patch.
// Opacity blocks the remaining transmitted light. Apply the bulk filter once
// per traversal, so a closed box doesn't square its tint and opacity.
export function diffuseResponse(geometry: LightGeometry, hit: Hit, color: number[]) {
  if (absorber(hit) || hit.exiting) return { color, efficiency: 0 }
  const surface = material(geometry, hit)
  const output = filterLight(surface, color)
  return { color: output.color, efficiency: output.reflect * surface.roughness }
}

export function branches(pane: Aperture, point: Vector3, incoming: Vector3, color: number[]): Branch[] {
  const { part, normal, center } = pane
  if (part.model === 'collimator') return []
  const surface = surfaceOf(part)
  const output = filterLight(surface, color)
  const { roughness } = surface
  const rays: Branch[] = []
  if (output.reflect > 0 && roughness < 1)
    rays.push({
      axis: incoming.clone().reflect(normal),
      efficiency: output.reflect * (1 - roughness),
      color: output.color,
      roughness,
    })
  if (output.transmit > 0) {
    let axis = incoming
    if (isLens(part.model) || isTube(part.model)) {
      // Focal length is specified at index 1.5. Preserve curvature as
      // the material changes, including negative and zero-power tubes.
      const bend =
        (Math.abs(incoming.dot(normal)) * (surface.refractiveIndex - 1)) / (0.5 * focalLength(part))
      axis = incoming.clone().addScaledVector(point.clone().sub(center), -bend).normalize()
    }
    rays.push({ axis, efficiency: output.transmit, color: output.color, roughness })
  }
  return rays
}

// Normals point back into the incident medium. Snell determines direction,
// Schlick increases specular reflection towards grazing incidence, and
// incidence above the critical angle returns the entire ray into the solid.
export function interfaceRays(
  geometry: LightGeometry,
  hit: Hit,
  incoming: Vector3,
  color: number[],
): Branch[] {
  const { normal } = hit
  if (!normal || absorber(hit) || hit.aperture) return []
  const surface = material(geometry, hit)
  if(surface.opacity===1&&surface.roughness===1)return []
  const { roughness, refractiveIndex: n } = surface
  const output = filterLight(surface, color)
  const rays: Branch[] = []
  let reflection = output.reflect * (1 - roughness)
  if (surface.opacity < 1) {
    const eta = hit.exiting ? n : 1 / n
    const cosine = Math.min(1, -incoming.dot(normal))
    const k = 1 - eta * eta * (1 - cosine * cosine)
    if (!hit.thin && k < 0) return [{ axis: incoming.clone().reflect(normal), efficiency: 1, color }]
    const axis =
      hit.thin || n === 1
        ? incoming
        : incoming
            .clone()
            .multiplyScalar(eta)
            .addScaledVector(normal, eta * cosine - Math.sqrt(k))
            .normalize()
    const grazing =
      n === 1 || hit.thin ? 0 : (1 - Math.min(cosine, Math.sqrt(k))) ** 5 * (hit.exiting ? 1 : 1 - roughness)
    let transmission = output.transmit * (1 - grazing)
    if (hit.exiting) {
      // The back face has no extra pigment or coating.
      reflection = n === 1 ? 0 : fresnel(n) + (1 - fresnel(n)) * grazing
      transmission = 1 - reflection
    } else reflection += output.transmit * grazing
    if (transmission > 0)
      rays.push({ axis, efficiency: transmission, color: hit.exiting ? color : output.color, roughness })
  }
  if (reflection > 0)
    rays.push({
      axis: incoming.clone().reflect(normal),
      efficiency: reflection,
      color: hit.exiting ? color : output.color,
      roughness,
    })
  return rays
}
