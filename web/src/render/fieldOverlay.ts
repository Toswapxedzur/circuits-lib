import * as T from 'three'
import { sampleFields } from '../fields'
import { initialBody } from '../geometry/colliders'
import { interfaces } from '../interfaces'
import { driveAxis } from '../mechanics'
import type { Board, Part, Readings, V3 } from '../types'
import { cellPose, poseOf } from '../worldModel'

// Only the overlay uses these colors. Field strengths and directions come
// directly from the same samples as drag, buoyancy and magnetic forces.
const wind = new T.Color(0.46, 0.95, 0.81)
const water = new T.Color(0.31, 0.76, 1)
const flux = new T.Color(0.86, 0.66, 1)
const drive = new T.Color(1, 0.77, 0.36)
const style = { arrow: 0, shaft: 1, hinge: 1, gear: 2, spring: 3, surface: 4 }
// Points on the baked spin axes. Springs
// attach to model origins, independent of the shaft on the part.
const shafts = new Map<string, V3>([
  ['motor', [0, 10.5, 0]],
  ['slowmotor', [0, 18, 0]],
  ['fan', [0, 18.5, 0]],
  ['generator', [4, 19, -4.5]],
  ['winch', [0, 13, -0.5]],
  ['servo_compact', [2, 17, -3]],
  ['servo_heavy', [3, 19, -4]],
  ['servo_b', [2, 18, -3]],
  ['servo_f', [2, 17, -3]],
])
type Glyph = { origin: T.Vector3; span: T.Vector3; color: T.Color; kind: keyof typeof style }

export function fieldGlyphs(board: Board, readings: Readings) {
  const out: Glyph[] = []
  if (!board.showFields) return out
  const { fans, magnets, waterLevel, flow, magnetic } = sampleFields(board, readings)
  const width = board.cols * 12
  const depth = board.rows * 12
  if (waterLevel !== undefined)
    out.push({
      kind: 'surface',
      color: water,
      origin: new T.Vector3(-6, waterLevel, -6),
      span: new T.Vector3(width, 0, depth),
    })

  function arrow(at: T.Vector3, vector: V3, color: T.Color, scale: number) {
    const span = new T.Vector3(...vector)
    const speed = span.length()
    if (speed < 1e-5) return
    span.setLength(4 + (8 * speed) / (speed + scale))
    out.push({ kind: 'arrow', origin: at.addScaledVector(span, -0.5), span, color })
  }

  // Keep the air and water samples in their own media, including the
  // neighborhood of a fan. A sparse lattice keeps the board legible.
  const step = Math.max(32, width / 12, depth / 8)
  function layer(y: number, color: T.Color) {
    const nx = Math.max(1, Math.floor(width / step)),
      nz = Math.max(1, Math.floor(depth / step))
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++) {
        const at = new T.Vector3(((i + 0.5) * width) / nx - 6, y, ((j + 0.5) * depth) / nz - 6)
        arrow(at, flow(at.toArray()), color, 16)
      }
  }
  if (board.wind?.some(Boolean)) layer(Math.max(14, (waterLevel ?? 0) + 10), wind)
  if (waterLevel !== undefined && board.flow?.some(Boolean))
    layer(waterLevel - Math.min(8, Math.max(1, waterLevel / 2)), water)

  // Sample each source in its actual moving frame. Bound the overlay work
  // on very dense boards without changing any sources in the simulation.
  for (const { at, direction, radius } of fans.slice(0, 32)) {
    const axis = new T.Vector3(...direction)
    const radial = new T.Vector3(1, 0, 0)
    if (Math.abs(axis.x) > 0.9) radial.set(0, 0, 1)
    radial.cross(axis).setLength(radius ?? 9)
    const submerged = waterLevel !== undefined && at[1] < waterLevel
    for (const height of [9, 24])
      for (let i = 0; i < 3; i++) {
        const p = new T.Vector3(...at).addScaledVector(axis, height).add(radial)
        radial.applyAxisAngle(axis, (Math.PI * 2) / 3)
        if ((waterLevel !== undefined && p.y < waterLevel) !== submerged) continue
        arrow(p, flow(p.toArray()), submerged ? water : wind, 24)
      }
  }
  for (const { at, direction } of magnets.slice(0, 24)) {
    const axis = new T.Vector3(...direction)
    const radial = new T.Vector3(0, 1, 0)
    if (Math.abs(axis.y) > 0.9) radial.set(0, 0, 1)
    radial.cross(axis).normalize()
    for (let i = 0; i < 4; i++) {
      for (const offset of [-14, 0, 14]) {
        const p = new T.Vector3(...at).addScaledVector(axis, offset).addScaledVector(radial, offset ? 12 : 19)
        if (p.y >= 0) arrow(p, magnetic(p.toArray()), flux, 0.25)
      }
      radial.applyAxisAngle(axis, Math.PI / 2)
    }
  }

  for (const { a, b, kind } of interfaces(board.parts).edges) {
    if (kind === 'link') continue
    const origin = new T.Vector3(a.x, a.y, a.z)
    const span = new T.Vector3(b.x, b.y, b.z).sub(origin)
    out.push({ kind, origin, span, color: drive })
  }
  const byId = new Map(board.parts.map((p) => [p.id, p]))
  for (const p of board.parts) {
    if (!p.joint) continue
    const driver = p.driver && byId.get(p.driver)
    const spring = p.joint === 'spring'
    const anchor = (part: Part) => {
      if (spring && part.ejected) return new T.Vector3().setFromMatrixPosition(cellPose(board, part)!)
      const at = new T.Vector3()
      const hub = shafts.get(part.model)
      if (!spring && hub) at.fromArray(hub)
      return at.applyMatrix4(poseOf(board, part))
    }
    if (!driver && !spring) {
      const axis = p.axis === 'x' ? 0 : p.axis === 'z' ? 2 : 1
      const pose = poseOf(board, p)
      const span = shafts.has(p.model)
        ? new T.Vector3(...driveAxis(p)).transformDirection(pose)
        : new T.Vector3().setFromMatrixColumn(pose, axis)
      span.setLength(24)
      out.push({ kind: p.joint, origin: anchor(p).addScaledVector(span, -0.5), span, color: drive })
      continue
    }
    if (!driver && !p.loose && !p.ejected) continue
    const origin = driver ? anchor(driver) : new T.Vector3(...initialBody(board, p).position)
    const span = anchor(p).sub(origin)
    if (span.lengthSq() > 0.01) out.push({ kind: p.joint, origin, span, color: drive })
  }
  return out
}

// The baked double-sided light quad is also a carrier for the overlay. The
// first column selects the mark, the last two store displacement and origin.
// These transparent quads never enter the pick list or the shadow layer.
function material() {
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec2 uvMark;
      varying vec3 ink;
      varying float mark;
      varying float distanceAlong;
      void main() {
        ink = instanceColor;
        mark = instanceMatrix[0].x;
        vec3 span = instanceMatrix[2].xyz;
        vec4 start = instanceMatrix[3];
        vec2 uv = position.xy * .5 + .5;
        vec4 view;
        if (mark > 3.5) {
          uvMark = span.xz * uv;
          view = viewMatrix * (start + vec4(uvMark.x, 0., uvMark.y, 0.));
        } else {
          vec3 dir = mat3(viewMatrix) * span;
          view = viewMatrix * start;
          vec3 right = cross(dir, view.xyz);
          right /= max(length(right), .00001);
          float width = mark < .5 ? min(2., .2 * length(dir)) : 1.8;
          view.xyz += dir * uv.y + right * position.x * width;
          uvMark = vec2(position.x, uv.y);
        }
        distanceAlong = uv.y * length(span);
        gl_Position = projectionMatrix * view;
      }
    `,
    fragmentShader: `
      varying vec2 uvMark;
      varying vec3 ink;
      varying float mark;
      varying float distanceAlong;
      void main() {
        if (mark > 3.5) {
          float crest = sin(.42 * uvMark.y + .8 * sin(.18 * uvMark.x));
          float ripple = smoothstep(.91, 1., crest) * smoothstep(.1, .9, sin(.23 * uvMark.x));
          gl_FragColor = vec4(ink + ripple * .18, .14 + ripple * .12);
          return;
        }
        float x = uvMark.x, t = uvMark.y;
        float d = abs(x) - .24;
        if (mark < .5) {
          d = t < .61 ? d : abs(x) - (1. - t) * 2.48;
        } else if (mark > 2.5) {
          d = abs(x - .65 * sin(t * 37.699)) - .2;
        } else if (mark > 1.5) {
          d = abs(x) - mix(.18, .47, step(.5, fract(distanceAlong / 4.)));
        }
        float aa = max(.035, fwidth(d) * .55);
        gl_FragColor = vec4(ink, .87 * (1. - smoothstep(-aa, aa, d)));
      }
    `,
  })
}

export class FieldOverlay {
  private mesh?: T.InstancedMesh
  private shader = material()
  private pose = new T.Matrix4()
  constructor(
    private scene: T.Scene,
    private quad: T.BufferGeometry,
  ) {}

  update(board: Board, readings: Readings) {
    const glyphs = fieldGlyphs(board, readings)
    if (!glyphs.length) {
      if (this.mesh) this.mesh.visible = false
      return
    }
    if (!this.mesh || this.mesh.instanceMatrix.count < glyphs.length) {
      if (this.mesh) {
        this.scene.remove(this.mesh)
        this.mesh.dispose()
      }
      this.mesh = new T.InstancedMesh(this.quad, this.shader, T.MathUtils.ceilPowerOfTwo(glyphs.length))
      this.mesh.renderOrder = 2
      this.mesh.frustumCulled = false
      this.scene.add(this.mesh)
    }
    const mesh = this.mesh
    mesh.visible = true
    mesh.count = glyphs.length
    glyphs.forEach(({ origin, span, color, kind }, i) => {
      this.pose.setPosition(origin)
      this.pose.elements[0] = style[kind]
      span.toArray(this.pose.elements, 8)
      mesh.setMatrixAt(i, this.pose)
      mesh.setColorAt(i, color)
    })
    mesh.instanceMatrix.needsUpdate = true
    mesh.instanceColor!.needsUpdate = true
  }

  dispose() {
    if (this.mesh) {
      this.scene.remove(this.mesh)
      this.mesh.dispose()
    }
    this.shader.dispose()
  }
}
