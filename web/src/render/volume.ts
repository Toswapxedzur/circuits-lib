import * as T from 'three'
import { localShadow } from './occlusion'
import { falloff } from './shader'
import { airOf, sourceSize } from '../illumination'
import type { Graphics } from '../viewSettings'
import { exposure, nearPlane, profile, type Lights } from './lights'

// Integrate between the eye and the first opaque surface. Each projector
// carries its own remaining range, color and power after a lens or reflection.
export class Volume {
  private material: T.ShaderMaterial
  private box = new T.BoxGeometry(2, 2, 1).translate(0, 0, 0.5)
  private mesh: T.InstancedMesh
  private pose = new T.Matrix4()
  private color = new T.Color()

  constructor(depth: T.DepthTexture, localDepth: T.IUniform) {
    this.material = new T.ShaderMaterial({
      uniforms: {
        extinction: { value: 0 },
        scattering: { value: 0 },
        steps: { value: 24 },
        viewport: { value: new T.Vector2() },
        sceneDepth: { value: depth },
        localDepth,
        unproject: { value: new T.Matrix4() },
      },
      transparent: true,
      depthWrite: false,
      depthTest: false,
      side: T.BackSide,
      blending: T.CustomBlending,
      blendSrc: T.OneMinusDstColorFactor,
      blendDst: T.OneFactor,
      vertexShader: `
        varying vec3 info;
        varying vec3 start;
        varying vec3 axis;
        varying vec4 cone;
        varying vec3 energy;
        attribute vec3 medium;
        void main(){
          info=medium;
          start=instanceMatrix[3].xyz;
          axis=info.x<=1. ? instanceMatrix[1].xyz : instanceMatrix[2].xyz;
          cone=vec4(instanceMatrix[0].w,instanceMatrix[1].w,instanceMatrix[2].w,instanceMatrix[3].w);
          energy=instanceColor;
          float radius=cone.w*sqrt(max(0.,1.-cone.z*cone.z));
          vec3 extent=vec3(radius,radius,cone.w);
          vec3 p=info.x==${profile.spot}. ? start+mat3(instanceMatrix)*(position*extent)
            : start+(position*vec3(1.,1.,2.)-vec3(0.,0.,1.))*cone.w;
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }`,
      fragmentShader: `
        ${localShadow}
        ${falloff}
        uniform highp sampler2D sceneDepth;
        uniform mat4 unproject;
        uniform float scattering;
        uniform vec2 viewport;
        uniform int steps;
        varying vec3 info;
        varying vec3 start;
        varying vec3 axis;
        varying vec4 cone;
        varying vec3 energy;
        void main(){
          vec2 uv=gl_FragCoord.xy/viewport;
          float depth=texture2D(sceneDepth,uv).r;
          vec4 hit=unproject*vec4(uv*2.-1.,2.*depth-1.,1.);
          vec3 ray=hit.xyz/hit.w-cameraPosition;
          float end=length(ray);
          ray/=max(.001,end);
          vec3 origin=cameraPosition-start;
          float r=cone.w;
          // Intersect the view ray with the range sphere. For a narrow
          // projector also clip to its cone so thin reflected beams get
          // the same sample budget even when seen from the side.
          float mid=-dot(origin,ray);
          vec3 closest=origin+mid*ray;
          float span=sqrt(max(0.,r*r-dot(closest,closest)));
          float lo=max(0.,mid-span), hi=min(end,mid+span);
          int kind=int(info.x);
          if(kind==${profile.spot}) {
            float axial=dot(axis,ray);
            float z=dot(axis,origin);
            // Solve dot(p,axis)^2 = cos(halfAngle)^2 * dot(p,p)
            // about the closest point to avoid subtracting large distances.
            float k=cone.z*cone.z;
            float h=dot(closest,axis);
            float a=k-axial*axial;
            float b=h*axial;
            float c=k*dot(closest,closest)-h*h;
            if(a>.00001) {
              float width=sqrt(max(0.,b*b-a*c));
              lo=max(lo,mid+(b-width)/a);
              hi=min(hi,mid+(b+width)/a);
            }
            if(axial>.0001) lo=max(lo,-z/axial);
            else if(axial<-.0001) hi=min(hi,-z/axial);
          }
          if (hi<=lo) discard;
          float stride=(hi-lo)/float(steps);
          float density=0.;
          // Fixed screen-space jitter breaks up shadow-step banding without
          // temporal flicker as a paused design is repainted.
          float offset=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005838))));
          for(int i=0;i<32;i++) {
            if(i>=steps) break;
            vec3 p=origin+ray*(lo+(float(i)+offset)*stride);
            float d2=dot(p,p);
            float angle=dot(p,axis)*inversesqrt(max(.0001,d2));
            float weight=intensity(d2,r,angle,kind,cone.y,cone.z);
            if (weight<=0.) continue;
            // Finite luminous area softens the near-source peak.
            if (kind!=${profile.spot}) weight*=.52+1.1/(1.+d2/(36.+info.z*info.z));
            density+=weight*transmission(p,cone.x,info.y);
          }
          gl_FragColor=vec4(1.-exp(-energy*(density*stride*scattering*${exposure})),1.);
        }`,
    })
    this.mesh = this.batch(1)
  }

  private batch(count: number) {
    this.box.setAttribute('medium', new T.InstancedBufferAttribute(new Float32Array(count * 3), 3))
    const mesh = new T.InstancedMesh(this.box, this.material, count)
    mesh.frustumCulled = false
    return mesh
  }

  draw(
    gl: T.WebGLRenderer,
    camera: T.PerspectiveCamera,
    spots: Lights['volumes'],
    air = airOf({}),
    quality: Graphics['quality'] = 'Fine',
  ) {
    // Bound fragment work and never render a cone through its occluder when
    // the corresponding depth map is outside the renderer's shadow budget.
    const count = spots.findIndex((s) => !s.slot)
    const visible = count < 0 ? spots.length : count
    if (!visible) return
    if (visible > this.mesh.instanceMatrix.count) {
      this.mesh.dispose()
      this.mesh = this.batch(T.MathUtils.ceilPowerOfTwo(visible))
    }
    const { uniforms } = this.material
    uniforms.scattering.value = air.scattering
    uniforms.extinction.value = air.extinction
    uniforms.steps.value = quality === 'Fast' ? 10 : quality === 'Balanced' ? 18 : 32
    const target = gl.getRenderTarget?.()
    uniforms.viewport.value.set(target?.width ?? 1, target?.height ?? 1)
    const medium = this.box.getAttribute('medium')
    this.mesh.count = visible
    for (let i = 0; i < visible; i++) {
      const { pose, slot, inner, outer, range, power, color } = spots[i]
      const { kind, clipNear, depth, part } = spots[i]
      const near = clipNear ?? (depth || kind === 'spot' ? nearPlane.surface : nearPlane.package)
      medium.setXYZ(i, profile[kind], near, sourceSize(part))
      // The vertex shader applies the affine transform explicitly, leaving
      // its fourth row free for the cone and shadow parameters.
      const m = this.pose.copy(pose).elements
      m[3] = slot
      m[7] = inner
      m[11] = outer
      m[15] = range
      this.mesh.setMatrixAt(i, this.pose)
      this.mesh.setColorAt(i, this.color.fromArray(color).multiplyScalar(power))
    }
    medium.needsUpdate = true
    this.mesh.instanceMatrix.needsUpdate = true
    this.mesh.instanceColor!.needsUpdate = true
    this.material.uniforms.unproject.value.multiplyMatrices(
      camera.matrixWorld,
      camera.projectionMatrixInverse,
    )
    gl.render(this.mesh, camera)
  }

  dispose() {
    this.mesh.dispose()
    this.material.dispose()
    this.box.dispose()
  }
}
