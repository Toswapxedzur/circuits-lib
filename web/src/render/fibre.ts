import * as T from 'three'
import { fibreRoute, type FibreRoute } from '../fibre'
import type { LinkMotion } from './linkMotion'
import type { Board } from '../types'
import type { Models } from './models'

// The front and back vertices of a baked link follow two different joints.
// Both neighbours read the very same pose at a bend, down to the last bit.
const linkVertex = `
attribute mat4 endRing;
varying vec2 faceUV;
varying vec3 worldPosition;
varying vec3 worldNormal;
varying vec4 detector;
uniform float octant;
void main() {
  vec4 corner = vec4(position.xy, 0., 1.);
  vec4 a = instanceMatrix * corner;
  vec4 b = endRing * corner;
  mat4 ring = position.z == 0. ? instanceMatrix : endRing;
  worldPosition = position.z == 0. ? a.xyz : b.xyz;
  vec3 edge = mat3(ring) * vec3(-normal.y, normal.x, 0.);
  worldNormal = normalize(cross(b.xyz-a.xyz, edge));
  faceUV = vec2(uv.x,(octant+uv.y)*.25);
  detector = vec4(instanceColor, 0.);
  gl_Position = projectionMatrix * viewMatrix * vec4(worldPosition,1.);
}
`

// links.py sections: widen only along the bend, preserving the square jacket
// measured normal to either span. Keep the side continuous over upright clips.
function sections(points: T.Vector3[]) {
  const tangents = points.slice(1).map((p, i) => p.clone().sub(points[i]).normalize())
  let previous: T.Vector3 | undefined
  return points.map((point, i) => {
    const a = tangents[Math.max(0, i - 1)]
    const b = tangents[Math.min(i, tangents.length - 1)]
    // A socket being edited can briefly fold a displayed span back on
    // itself. Bound the mitre at these angles outside the solved range.
    const mid = a.clone().add(b)
    if (mid.lengthSq() < 1e-12) mid.copy(a.lengthSq() ? a : b)
    if (!mid.lengthSq()) mid.set(0, 0, 1)
    mid.normalize()
    const side = new T.Vector3(mid.z, 0, -mid.x)
    if (Math.abs(mid.y) > 0.99) {
      side.copy(previous ?? new T.Vector3(1, 0, 0)).projectOnPlane(mid)
    }
    side.normalize()
    const up = mid.clone().cross(side)
    if (previous) {
      // A square has four equivalent orientations. Avoid a quarter-turn jump
      // when the horizontal projection changes direction near the vertical.
      if (Math.abs(up.dot(previous)) > Math.abs(side.dot(previous))) {
        side.copy(up)
        up.crossVectors(mid, side)
      }
      if (side.dot(previous) < 0) {
        side.negate()
        up.negate()
      }
    }
    previous = side.clone()
    const bend = b.clone().sub(a).normalize()
    const widen = (v: T.Vector3) => v.addScaledVector(bend, bend.dot(v) * (1 / Math.max(0.5, mid.dot(a)) - 1))
    return new T.Matrix4().makeBasis(widen(side), widen(up), mid).setPosition(point)
  })
}

const plug = new T.Matrix4().makeRotationY(Math.PI).setPosition(0, 0, 12)

export class Fibres {
  private parts?: Board['parts']
  private routes: (FibreRoute | undefined)[] = []
  private runtime?: Board['runtime']
  private gravity?: Board['gravity']
  private fitted = new Set<string>()
  private sources: Board['parts'] = []
  private batches = new Map<string, T.InstancedMesh>()
  private channels = new Map<string, string[]>()
  private colors?: Map<string, number[]>
  private jacket: T.ShaderMaterial
  private plug: T.ShaderMaterial

  constructor(
    private scene: T.Scene,
    private models: Models,
    private glass: T.ShaderMaterial,
  ) {
    const cable = {
      defines: { FIBRE: 1 },
      fragmentShader: glass.fragmentShader,
      uniforms: glass.uniforms,
      transparent: true,
      depthWrite: false,
    }
    this.jacket = new T.ShaderMaterial({ ...cable, vertexShader: linkVertex })
    this.plug = new T.ShaderMaterial({ ...cable, vertexShader: glass.vertexShader })
  }

  private remove(mesh: T.InstancedMesh) {
    this.scene.remove(mesh)
    if (mesh.material === this.jacket) mesh.geometry.dispose()
    mesh.dispose()
  }

  private illuminate(colors?: Map<string, number[]>) {
    this.colors = colors
    const color = new T.Color()
    for (const [id, ids] of this.channels) {
      const mesh = this.batches.get(id)!
      for (let i = 0; i < ids.length; i++) {
        if (!i || ids[i - 1] !== ids[i]) {
          const glow = colors?.get(ids[i])
          if (glow) color.fromArray(glow)
          else color.setRGB(0, 0, 0)
        }
        mesh.setColorAt(i, color)
      }
      mesh.instanceColor!.needsUpdate = true
    }
  }

  update(board: Board, colors?: Map<string, number[]>, motion?: LinkMotion) {
    const edited = this.parts !== board.parts
    if (edited) {
      this.sources = board.parts.filter((p) => p.fibre)
      this.fitted.clear()
      if (this.sources.length)
        for (const p of board.parts)
          if (p.model === 'adapters' && p.mount?.port === 'optic') this.fitted.add(p.mount.host)
    } else if (
      !this.sources.length ||
      (!motion && this.runtime === board.runtime && this.gravity === board.gravity)
    ) {
      if (this.sources.length && this.colors !== colors) this.illuminate(colors)
      return
    }
    this.parts = board.parts
    this.runtime = board.runtime
    this.gravity = board.gravity
    const routes = this.sources.map((part) => (motion ? motion.route(board, part) : fibreRoute(board, part)))
    if (!edited && routes.every((route, i) => route === this.routes[i])) {
      if (this.colors !== colors) this.illuminate(colors)
      return
    }
    this.routes = routes
    this.channels.clear()
    const groups = new Map<string, { starts: T.Matrix4[]; ends: T.Matrix4[] }>()
    const add = (id: string, start: T.Matrix4, channel?: string, end?: T.Matrix4) => {
      if (!groups.has(id)) groups.set(id, { starts: [], ends: [] })
      const batch = groups.get(id)!
      batch.starts.push(start)
      if (channel) {
        if (!this.channels.has(id)) this.channels.set(id, [])
        this.channels.get(id)!.push(channel)
      }
      if (end) batch.ends.push(end)
    }
    for (const [index, part] of this.sources.entries()) {
      const route = routes[index]
      if (route?.status !== 'connected') continue
      const channel = 'fibre:' + part.id
      for (const [i, end] of route.ends.entries()) {
        // Explicit fittings have their own selectable instance. Legacy
        // connections still supply a fitting at either unoccupied socket.
        if (end.adapter && !this.fitted.has(i ? route.target.id : part.id)) add(end.adapter, end.pose)
        add('$fibrePlug', end.pose.clone().multiply(plug), channel)
      }
      const rings = sections(route.points)
      for (let i = 1; i < rings.length; i++) add('$fibreLink' + route.width, rings[i - 1], channel, rings[i])
    }
    for (const [id, mesh] of this.batches) {
      const group = groups.get(id)
      if (!group || group.starts.length > mesh.instanceMatrix.count) {
        this.remove(mesh)
        this.batches.delete(id)
      }
    }
    for (const [id, { starts, ends }] of groups) {
      let mesh = this.batches.get(id)
      if (!mesh) {
        const size = T.MathUtils.ceilPowerOfTwo(starts.length)
        let geometry = this.models.get(id)!.glass!
        if (ends.length) {
          geometry = geometry.clone()
          const attribute = new T.InstancedBufferAttribute(new Float32Array(size * 16), 16)
          geometry.setAttribute('endRing', attribute.setUsage(T.DynamicDrawUsage))
        }
        mesh = new T.InstancedMesh(
          geometry,
          ends.length ? this.jacket : id === '$fibrePlug' ? this.plug : this.glass,
          size,
        )
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
        mesh.renderOrder = 2
        this.scene.add(mesh)
        this.batches.set(id, mesh)
      }
      mesh.count = starts.length
      for (const [i, start] of starts.entries()) mesh.setMatrixAt(i, start)
      mesh.instanceMatrix.needsUpdate = true
      mesh.boundingSphere = null
      if (ends.length) {
        const attr = mesh.geometry.getAttribute('endRing')
        for (const [i, end] of ends.entries()) end.toArray(attr.array, i * 16)
        attr.needsUpdate = true
      }
    }
    this.illuminate(colors)
  }

  dispose() {
    for (const mesh of this.batches.values()) this.remove(mesh)
    this.batches.clear()
    this.jacket.dispose()
    this.plug.dispose()
  }
}
