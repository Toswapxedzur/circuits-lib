import { Vector3 } from 'three'

const tau = 2 * Math.PI
const up = new Vector3(0, 1, 0),
  right = new Vector3(1, 0, 0)
export const fract = (x: number) => x - Math.floor(x)

// Uniform solid angle about an axis. An orthonormal frame also lets us use
// the same mapping with cosine-weighted elevation for Lambertian scattering.
export function direction(axis: Vector3, cosine: number, phase: number) {
  const u = new Vector3().crossVectors(Math.abs(axis.y) < 0.9 ? up : right, axis).normalize()
  const v = new Vector3().crossVectors(axis, u)
  const radial = Math.sqrt(Math.max(0, 1 - cosine * cosine))
  return axis
    .clone()
    .multiplyScalar(cosine)
    .addScaledVector(u, radial * Math.cos(phase * tau))
    .addScaledVector(v, radial * Math.sin(phase * tau))
}
export type Target = { center: Vector3; radius: number }
type Cap = { axis: Vector3; min: number; count: number }
export type Launch = { origin: Vector3; axis: Vector3; fraction: number; solidAngle: number }

// Deterministic quadrature with multiple importance sampling. Add angular
// resolution around small objects without inventing energy or assuming a hit.
// The sum of all proposal densities is evaluated for every launch direction.
export function launch(
  center: Vector3,
  axis: Vector3,
  width: number,
  radius: number,
  targets: Target[],
  count: number,
  led = false,
): Launch[] {
  // LEDs specify full width at half maximum. A 120 degree LED is
  // Lambertian. Sample the cosine-power law by its inverse CDF.
  const exponent = led && width < 180 ? Math.log(0.5) / Math.log(Math.cos((width * Math.PI) / 360)) : 0
  const min = led ? 0 : Math.cos((width * Math.PI) / 360)
  if (!width && !radius) return [{ origin: center, axis, fraction: 1, solidAngle: 0 }]
  const caps: Cap[] = [{ axis, min, count }]
  for (const target of targets) {
    const delta = target.center.clone().sub(center)
    const d = delta.length(),
      r = target.radius + radius
    if (d <= r) continue
    delta.divideScalar(d)
    const limit = Math.sqrt(1 - (r / d) ** 2)
    if (Math.acos(Math.min(1, delta.dot(axis))) >= Math.acos(limit) + Math.acos(min)) continue
    caps.push({ axis: delta, min: limit, count: Math.floor(count / 8) })
    if (caps.length === 17) break
  }
  const rays: Launch[] = []
  let total = 0
  for (const [j, cap] of caps.entries()) {
    for (let i = 0; i < cap.count; i++) {
      // Fibonacci azimuth, stratified polar coordinate, independent disk
      // dimensions for the finite emitting area. No frame-to-frame noise.
      const u = 1 - ((1 - cap.min) * (i + 0.5)) / cap.count
      const cosine = j === 0 && led ? u ** (1 / (exponent + 1)) : u
      const dir = width ? direction(cap.axis, cosine, i * 0.618033988749895 + j * 0.414213562373095) : axis
      if (width && dir.dot(axis) < min) continue
      const origin = center.clone()
      if (radius) {
        const offset = direction(axis, 0, (i + 1) * 0.7548776662466927 + j * 0.7320508075688772)
        origin.addScaledVector(
          offset,
          radius * Math.sqrt(fract((i + 1) * 0.5698402909980532 + j * 0.23606797749979)),
        )
      }
      const profile = led ? (exponent + 1) * Math.max(0, dir.dot(axis)) ** exponent : 1
      if (!profile) continue
      let density = 0
      if (width)
        for (const c of caps)
          if (dir.dot(c.axis) >= c.min)
            density += (c.count * (c === caps[0] ? profile : 1)) / (tau * (1 - c.min))
      const solidAngle = width ? 1 / density : 0
      const fraction = width ? solidAngle * profile : 1 / count
      total += fraction
      rays.push({ origin, axis: dir, fraction, solidAngle })
    }
  }
  for (const ray of rays) ray.fraction /= total
  return rays
}
