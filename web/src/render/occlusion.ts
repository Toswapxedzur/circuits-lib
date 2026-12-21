import * as T from 'three'
import { shadowSlots } from './lights'

// Six 90° views per local source. The first few units are the lens itself.
// Use the same depth atlas for surface illumination and in-air scattering.
const tile = 256,
  near = 4,
  far = 128
const faces = [
  [1, 0, 0, 0, -1, 0],
  [-1, 0, 0, 0, -1, 0],
  [0, 1, 0, 0, 0, 1],
  [0, -1, 0, 0, 0, -1],
  [0, 0, 1, 0, -1, 0],
  [0, 0, -1, 0, -1, 0],
]
export class Occlusion {
  private camera = new T.PerspectiveCamera(90, 1, near, far)
  private atlas = new T.WebGLRenderTarget(tile * 6, tile * shadowSlots, {
    depthTexture: new T.DepthTexture(tile * 6, tile * shadowSlots, T.UnsignedIntType),
  })
  private depth = new T.MeshBasicMaterial({ colorWrite: false })
  private previous: T.Vector3[] = []
  private nextMotion = 0
  private dirty = false
  readonly texture = { value: this.atlas.depthTexture }
  constructor() {
    this.camera.layers.set(1)
  }
  draw(gl: T.WebGLRenderer, scene: T.Scene, sources: T.Vector3[], edited: boolean, moving: boolean) {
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
      sources.every((v, i) => v.equals(this.previous[i]))
    )
      return
    this.dirty = false
    this.previous = sources.map((s) => s.clone())
    this.nextMotion = now + 100
    const cam = this.camera
    gl.setRenderTarget(this.atlas)
    gl.clear()
    scene.overrideMaterial = this.depth
    for (const [row, pos] of sources.entries()) {
      cam.position.copy(pos)
      for (const [face, [x, y, z, u, v, w]] of faces.entries()) {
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
float transmission(vec3 v, float slot) {
  if (slot < .5) return 1.;
  vec3 a=abs(v);
  float z=max(a.x,max(a.y,a.z));
  if (z <= ${near}. || z >= ${far}.) return 1.;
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
  float ref=(1.-${near}./(z-.10-.007*z))*${far}./${far - near}.;
  float visible=0.;
  for(int i=0;i<4;i++){
    vec2 offset=(vec2(i%2,i/2)-.5)/${tile}.;
    vec2 tc=tilePos+clamp(uv+offset,vec2(.002),vec2(.998));
    visible+=step(ref,texture2D(localDepth,tc/vec2(6.,${shadowSlots}.)).r);
  }
  return .25*visible;
}
`
