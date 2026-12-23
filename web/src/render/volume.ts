import * as T from 'three'
import type { airOf } from '../illumination'
import { emittedExposure, exposure, type RadiantSource } from './lights'

// Reconstruct the measured flux, never a new beam. One additive strip per
// free flight and one surface kernel per impact. Width is the sampling
// footprint of an individual ray. Kernels integrate to unit area (surface)
// or unit width (air), so increasing the number of samples adds no energy.
const vertex = `
attribute vec3 fromPoint;
attribute vec3 toPoint;
attribute vec3 energy;
attribute vec3 packet;
attribute vec3 hitNormal;
attribute vec4 paneRight;
attribute vec4 paneUp;
uniform bool impact;
uniform float scattering;
uniform float extinction;
varying vec3 rgb;
varying vec3 endPoint;
varying vec3 normalAtHit;
varying vec4 sampleAt;
varying vec3 pane;
void main(){
  vec3 a=(viewMatrix*vec4(fromPoint,1.)).xyz;
  vec3 b=(viewMatrix*vec4(toPoint,1.)).xyz;
  float len=length(b-a);
  float r=packet.x;
  rgb=energy;
  endPoint=toPoint;
  normalAtHit=hitNormal;
  pane=vec3(0.);
  if(impact){
    if(dot(hitNormal,hitNormal)<.5){
      gl_Position=vec4(2.,2.,2.,1.);return;
    }
    float radius=packet.z>0.?1.5:clamp((packet.y+len)*r*2.8, min(4.,1.25+.08*(packet.y+len)),12.);
    sampleAt=vec4(position.xy,radius,0.);
    rgb*=exp(-extinction*len);
    // A transparent window need not write scene depth. Project its actual
    // plane and clip in its own coordinates, including after a swivel.
    vec3 offset=vec3(position.xy*radius,0.);
    vec2 halfSize=vec2(length(paneRight.xyz),length(paneUp.xyz));
    if(min(halfSize.x,halfSize.y)>0.){
      vec2 uv=offset.xy/halfSize;
      pane=vec3(uv+vec2(paneRight.w,paneUp.w),1.);
      offset=mat3(viewMatrix)*(paneRight.xyz*uv.x+paneUp.xyz*uv.y);
      sampleAt.w=-(b.z+offset.z);
    }
    gl_Position=projectionMatrix*vec4(b+offset,1.);
  }else{
    if(packet.z>0.){gl_Position=vec4(2.,2.,2.,1.);return;}
    float t=position.y*.5+.5;
    vec3 p=mix(a,b,t);
    vec3 line=b-a;
    vec3 side=cross(line,a);
    // Wide-angle sources subtend more air per packet. Reconstruct their
    // footprint without widening the densely sampled edge of a projector.
    float width=clamp((packet.y+len*t)*r*1.6,clamp(r*14.,.55,2.25),12.);
    float slant=length(side)/max(.00001,len*length(p));
    p+=side/max(length(side),.00001)*(position.x*width);
    sampleAt=vec4(position.x,width,len*t,-p.z);
    rgb*=scattering/max(slant,width/max(len,.001));
    gl_Position=projectionMatrix*vec4(p,1.);
  }
}`
const fragment = `
uniform highp sampler2D sceneDepth;
uniform vec2 viewport;
uniform mat4 unproject;
uniform bool impact;
uniform float extinction;
varying vec3 rgb;
varying vec3 endPoint;
varying vec3 normalAtHit;
varying vec4 sampleAt;
varying vec3 pane;
void main(){
  vec2 uv=gl_FragCoord.xy/viewport;
  float z=texture2D(sceneDepth,uv).r;
  vec4 q=unproject*vec4(uv*2.-1.,z*2.-1.,1.);
  vec3 world=q.xyz/q.w;
  if(impact){
    vec3 delta=world-endPoint;
    float rr=sampleAt.z*sampleAt.z;
    float d2=dot(delta,delta)/rr;
    // Restrict the footprint to the receiving plane. Screen depth keeps
    // the back of a blocker and unrelated geometry out of the deposit.
    if(pane.z>.5){
      if(max(abs(pane.x),abs(pane.y))>1.)discard;
      if(z<1. && sampleAt.w>-(viewMatrix*vec4(world,1.)).z && abs(dot(delta,normalAtHit))>.65)discard;
      d2=dot(sampleAt.xy,sampleAt.xy);
    }else if(z>=1.||abs(dot(delta,normalAtHit))>.65) discard;
    if(d2>=1.)discard;
    float kernel=3.*(1.-d2)*(1.-d2)/(3.141593*rr);
    gl_FragColor=vec4(rgb*kernel*7.,1.);
  }else{
    if(sampleAt.w>-(viewMatrix*vec4(world,1.)).z)discard;
    float kernel=.75*(1.-sampleAt.x*sampleAt.x)/sampleAt.y;
    gl_FragColor=vec4(rgb*exp(-extinction*sampleAt.z)*kernel*18.,1.);
  }
}`

type Sources = (Pick<RadiantSource, 'gain' | 'segments'> & { daylight?: boolean })[]
export const stride = 23

// The worker writes the exact vertex attributes used by both optical passes.
// Only these numbers cross threads, never the ray trees or scene graph.
export function packVolume(sources: Sources) {
  let count = 0
  for (const s of sources) for (const ray of s.segments) if (!ray.pencil || ray.normal) count++
  const a = new Float32Array(count * stride)
  const local = new T.Vector3()
  let offset = 0
  for (const source of sources) {
    const scale = source.gain * (source.daylight ? exposure : emittedExposure)
    for (const s of source.segments) {
      if (s.pencil && !s.normal) continue
      s.origin.toArray(a, offset)
      s.point.toArray(a, offset + 3)
      const power = s.startPower * scale
      for (let c = 0; c < 3; c++) a[offset + 6 + c] = power * s.color[c]
      a[offset + 9] = 2 * Math.sqrt(s.solidAngle)
      a[offset + 10] = s.travelled
      a[offset + 11] = s.pencil ? 1 : 0
      if (s.normal && !(s.part && ['photodiode', 'photo', 'solar_panel', 'color_sensor'].includes(s.part.model)))
        s.normal.toArray(a, offset + 12)
      else a.fill(0, offset + 12, offset + 15)
      const pane = s.aperture
      if (pane) {
        local.subVectors(s.point, pane.center)
        pane.right.toArray(a, offset + 15)
        a[offset + 18] = local.dot(pane.right) / pane.right.lengthSq()
        pane.up.toArray(a, offset + 19)
        a[offset + 22] = local.dot(pane.up) / pane.up.lengthSq()
      } else a.fill(0, offset + 15, offset + 23)
      offset += stride
    }
  }
  return a
}

export class Volume {
  private material: T.ShaderMaterial
  private geometry = new T.InstancedBufferGeometry()
  private mesh: T.Mesh
  private previous?: Sources | Float32Array
  private data = new Float32Array(0)
  private buffer?: T.InstancedInterleavedBuffer
  constructor(depth: T.DepthTexture) {
    this.material = new T.ShaderMaterial({
      uniforms: {
        sceneDepth: { value: depth },
        viewport: { value: new T.Vector2() },
        unproject: { value: new T.Matrix4() },
        extinction: { value: 0 },
        scattering: { value: 0 },
        impact: { value: false },
      },
      vertexShader: vertex,
      fragmentShader: fragment,
      side: T.DoubleSide,
      transparent: true,
      forceSinglePass: true,
      depthTest: false,
      depthWrite: false,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneFactor,
    })
    this.geometry.setAttribute(
      'position',
      // Sample the width before it reaches the far-field cap. A single
      // quad underestimates the footprint near a wide source on long paths.
      new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, -0.5, 0, 1, -0.5, 0, -1, 1, 0, 1, 1, 0], 3),
    )
    this.geometry.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4])
    this.mesh = new T.Mesh(this.geometry, this.material)
    this.mesh.frustumCulled = false
  }

  private pack(sources: Sources | Float32Array) {
    if (sources === this.previous) return
    this.previous = sources
    const data = sources instanceof Float32Array ? sources : packVolume(sources)
    const count = data.length / stride
    this.geometry.instanceCount = count
    if (!count) return
    if (count * stride > this.data.length) {
      if (this.buffer) this.geometry.dispose()
      this.data = new Float32Array(T.MathUtils.ceilPowerOfTwo(count) * stride)
      this.buffer = new T.InstancedInterleavedBuffer(this.data, stride)
      for (const [i, name] of ['fromPoint', 'toPoint', 'energy', 'packet', 'hitNormal'].entries())
        this.geometry.setAttribute(name, new T.InterleavedBufferAttribute(this.buffer, 3, 3 * i))
      this.geometry.setAttribute('paneRight', new T.InterleavedBufferAttribute(this.buffer, 4, 15))
      this.geometry.setAttribute('paneUp', new T.InterleavedBufferAttribute(this.buffer, 4, 19))
    }
    this.data.set(data)
    this.buffer!.clearUpdateRanges()
    this.buffer!.addUpdateRange(0, data.length)
    this.buffer!.needsUpdate = true
  }

  draw(
    gl: T.WebGLRenderer,
    camera: T.PerspectiveCamera,
    sources: Sources | Float32Array,
    air: ReturnType<typeof airOf>,
    scatter: boolean,
  ) {
    this.pack(sources)
    if (!this.geometry.instanceCount) return
    const u = this.material.uniforms
    const target = gl.getRenderTarget()!
    u.viewport.value.set(target.width, target.height)
    u.unproject.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse)
    u.extinction.value = air.extinction
    u.scattering.value = air.scattering
    u.impact.value = true
    gl.render(this.mesh, camera)
    if (scatter) {
      u.impact.value = false
      gl.render(this.mesh, camera)
    }
  }
  dispose() {
    this.geometry.dispose()
    this.material.dispose()
  }
}
