import * as T from 'three'
import type { Caster } from './lights'

// Six 90° views per local source, shared by surface and air scattering.
// A projector only draws faces intersecting its emission cone.
const far = 256
const faceRadius = Math.acos(1 / Math.sqrt(3))
const faces = [
  [1, 0, 0, 0, -1, 0],
  [-1, 0, 0, 0, -1, 0],
  [0, 1, 0, 0, 0, 1],
  [0, -1, 0, 0, 0, -1],
  [0, 0, 1, 0, -1, 0],
  [0, 0, -1, 0, -1, 0],
]
export class Occlusion {
  private camera = new T.PerspectiveCamera(90, 1, 4, far)
  private atlas = new T.WebGLRenderTarget(1, 1, {
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
  })
  private depth = new T.MeshBasicMaterial({ colorWrite: false, side: T.DoubleSide })
  private previous: Caster[] = []
  private nextMotion = 0
  private dirty = false
  readonly texture = { value: this.atlas.depthTexture }
  constructor() {
    this.camera.layers.set(1)
  }
  draw(gl: T.WebGLRenderer, scene: T.Scene, sources: Caster[], edited: boolean, moving: boolean) {
    if (!sources.length) {
      this.previous = []
      return
    }
    const now = performance.now()
    this.dirty ||= moving
    if (
      !edited &&
      (!this.dirty || now < this.nextMotion) &&
      this.previous.length === sources.length &&
      sources.every(({ origin, near, axis, outer }, i) => {
        const old = this.previous[i]
        return old.near === near && old.outer === outer && old.origin.equals(origin) && old.axis.equals(axis)
      })
    )
      return
    this.dirty = false
    this.previous = sources.slice()
    this.nextMotion = now + 33
    const cam = this.camera
    // Keep the atlas within a 2048 texture even on a crowded board.
    const tile = sources.length <= 8 ? 224 : sources.length <= 16 ? 128 : 84
    this.atlas.setSize(tile * 6, tile * sources.length)
    this.atlas.viewport.set(0, 0, tile * 6, tile * sources.length)
    gl.setRenderTarget(this.atlas)
    gl.clear()
    scene.overrideMaterial = this.depth
    for (const [row, { origin: pos, near, axis, outer }] of sources.entries()) {
      cam.near = near
      cam.updateProjectionMatrix()
      const threshold = Math.cos(Math.min(Math.PI, Math.acos(outer) + faceRadius))
      cam.position.copy(pos)
      for (const [face, [x, y, z, u, v, w]] of faces.entries()) {
        if (axis.x * x + axis.y * y + axis.z * z < threshold - 1e-6) continue
        cam.up.set(u, v, w)
        cam.lookAt(pos.x + x, pos.y + y, pos.z + z)
        this.atlas.viewport.set(face * tile, row * tile, tile, tile)
        gl.setRenderTarget(this.atlas)
        gl.render(scene, cam)
      }
    }
    scene.overrideMaterial = null
    gl.setRenderTarget(null)
  }
  dispose() {
    this.atlas.dispose()
    this.depth.dispose()
  }
}

// Slots are one-based. Zero means the source is outside the shadow budget.
export const localShadow = `
uniform highp sampler2D localDepth;
float transmission(vec3 v, float slot, float clipNear) {
  if (slot < .5) return 1.;
  vec3 a=abs(v);
  float z=max(a.x,max(a.y,a.z));
  if (z <= clipNear || z >= ${far}.) return 1.;
  float face;
  vec2 xy;
  if (z==a.x) {
    face=v.x>0.?0.:1.;
    xy=vec2(-sign(v.x)*v.z,-v.y);
  } else if (z==a.y) {
    face=v.y>0.?2.:3.;
    xy=vec2(v.x,sign(v.y)*v.z);
  } else {
    face=v.z>0.?4.:5.;
    xy=vec2(sign(v.z)*v.x,-v.y);
  }
  vec2 tilePos=vec2(face,slot-1.);
  vec2 uv=xy*(.5/z)+.5;
  float ref=(1.-clipNear/max(clipNear,z-.10-.007*z))*${far}./(${far}.-clipNear);
  float visible=0.;
  vec2 dims=vec2(textureSize(localDepth,0));
  float tile=dims.x/6.;
  for(int i=0;i<4;i++){
    vec2 offset=(vec2(i%2,i/2)-.5)/tile;
    vec2 tc=tilePos+clamp(uv+offset,vec2(.5/tile),vec2(1.-.5/tile));
    visible+=step(ref,texture2D(localDepth,tc/(dims/tile)).r);
  }
  return .25*visible;
}
`
