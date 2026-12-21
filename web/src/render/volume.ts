import * as T from 'three'
import { spotRange } from '../lightPaths'
import { localShadow } from './occlusion'
import type { Lights } from './lights'

// Integrate light only between the eye and the first opaque surface. The box
// bounds fragment work to the beam and remains valid when flying inside it.
export class Volume {
  private material: T.ShaderMaterial
  private box = new T.BoxGeometry(2, 2, 1).translate(0, 0, 0.5)
  private mesh: T.InstancedMesh
  constructor(depth: T.DepthTexture, localDepth: T.IUniform, shadows: T.IUniform) {
    this.material = new T.ShaderMaterial({
      uniforms: { sceneDepth: { value: depth }, localDepth, shadows, unproject: { value: new T.Matrix4() } },
      transparent: true,
      depthWrite: false,
      depthTest: false,
      side: T.BackSide,
      blending: T.CustomBlending,
      blendSrc: T.OneMinusDstColorFactor,
      blendDst: T.OneFactor,
      vertexShader: `
        varying vec3 start;
        varying vec3 axis;
        varying vec3 coneData;
        void main(){
          start=instanceMatrix[3].xyz;
          axis=instanceMatrix[2].xyz;
          coneData=instanceColor;
          float radius=${spotRange}.*tan(acos(coneData.z));
          vec3 extent=vec3(radius,radius,${spotRange}.);
          gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position*extent,1.);
        }`,
      fragmentShader: `
        ${localShadow}
        uniform highp sampler2D sceneDepth;
        uniform mat4 unproject;
        uniform bool shadows;
        varying vec3 start;
        varying vec3 axis;
        varying vec3 coneData;
        void main(){
          vec2 uv=gl_FragCoord.xy/vec2(textureSize(sceneDepth,0));
          float depth=texture2D(sceneDepth,uv).r;
          vec4 hit=unproject*vec4(uv*2.-1.,2.*depth-1.,1.);
          vec3 ray=hit.xyz/hit.w-cameraPosition;
          float end=length(ray);
          ray/=max(.001,end);
          vec3 origin=cameraPosition-start;
          float t=dot(-origin,ray);
          float r=${spotRange}.;
          // A sphere enclosing the cone gives a conservative integration interval.
          float mid=t+dot(axis,ray)*r*.5;
          vec3 closest=origin+mid*ray-axis*r*.5;
          float halfSpan=sqrt(max(0.,r*r*.46-dot(closest,closest)));
          float lo=max(0.,mid-halfSpan), hi=min(end,mid+halfSpan);
          if (hi<=lo) discard;
          float stride=(hi-lo)/24.;
          float density=0.;
          for(int i=0;i<24;i++) {
            vec3 p=origin+ray*(lo+(float(i)+.5)*stride);
            float d=length(p);
            float cone=smoothstep(coneData.z,coneData.y,dot(p,axis)/max(.001,d));
            if (cone>0. && d<r) {
              float light=cone*(1.-smoothstep(0.,r,d))/(1.+d*.04);
              if(shadows) light*=transmission(p,coneData.x);
              density+=light;
            }
          }
          gl_FragColor=vec4(vec3(1.,.79,.43)*(1.-exp(-density*stride*.032)),1.);
        }`,
    })
    this.mesh = this.batch(1)
  }
  private batch(count: number) {
    const mesh = new T.InstancedMesh(this.box, this.material, count)
    mesh.frustumCulled = false
    return mesh
  }
  draw(gl: T.WebGLRenderer, camera: T.PerspectiveCamera, spots: Lights['spots']) {
    if (!spots.length) return
    if (spots.length > this.mesh.instanceMatrix.count) {
      this.mesh.dispose()
      this.mesh = this.batch(T.MathUtils.ceilPowerOfTwo(spots.length))
    }
    this.mesh.count = spots.length
    for (const [i, { pose, slot, inner, outer }] of spots.entries()) {
      this.mesh.setMatrixAt(i, pose)
      this.mesh.setColorAt(i, new T.Color(slot, inner, outer))
    }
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
