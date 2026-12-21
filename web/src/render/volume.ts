import * as T from 'three'
import { localShadow } from './occlusion'
import { falloff } from './shader'
import { exposure, nearPlane, type Lights } from './lights'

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
      uniforms: { sceneDepth: { value: depth }, localDepth, unproject: { value: new T.Matrix4() } },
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
        varying vec4 cone;
        varying vec3 energy;
        void main(){
          start=instanceMatrix[3].xyz;
          axis=instanceMatrix[2].xyz;
          cone=vec4(instanceMatrix[0].w,instanceMatrix[1].w,instanceMatrix[2].w,instanceMatrix[3].w);
          energy=instanceColor;
          float radius=cone.w*sqrt(max(0.,1.-cone.z*cone.z));
          vec3 extent=vec3(radius,radius,cone.w);
          vec3 p=start+mat3(instanceMatrix)*(position*extent);
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }`,
      fragmentShader: `
        ${localShadow}
        ${falloff}
        uniform highp sampler2D sceneDepth;
        uniform mat4 unproject;
        varying vec3 start;
        varying vec3 axis;
        varying vec4 cone;
        varying vec3 energy;
        void main(){
          vec2 uv=gl_FragCoord.xy/vec2(textureSize(sceneDepth,0));
          float depth=texture2D(sceneDepth,uv).r;
          vec4 hit=unproject*vec4(uv*2.-1.,2.*depth-1.,1.);
          vec3 ray=hit.xyz/hit.w-cameraPosition;
          float end=length(ray);
          ray/=max(.001,end);
          vec3 origin=cameraPosition-start;
          float r=cone.w;
          // Enclose the spherical sector in a sphere halfway down the axis.
          vec3 offset=origin-axis*r*.5;
          float mid=-dot(offset,ray);
          vec3 closest=offset+mid*ray;
          float halfSpan=sqrt(max(0.,r*r*(1.25-cone.z)-dot(closest,closest)));
          float lo=max(0.,mid-halfSpan), hi=min(end,mid+halfSpan);
          if (hi<=lo) discard;
          float stride=(hi-lo)/24.;
          float density=0.;
          for(int i=0;i<24;i++) {
            vec3 p=origin+ray*(lo+(float(i)+.5)*stride);
            float d2=dot(p,p);
            float angle=dot(p,axis)*inversesqrt(max(.0001,d2));
            float weight=rangeWeight(d2,r)*coneWeight(angle,cone.y,cone.z);
            if (weight>0.) density+=weight*transmission(p,cone.x,${nearPlane.surface});
          }
          gl_FragColor=vec4(1.-exp(-energy*(density*stride*.007*${exposure})),1.);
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
    // Bound fragment work and never render a cone through its occluder when
    // the corresponding depth map is outside the renderer's shadow budget.
    const count = spots.findIndex((s) => !s.slot)
    const visible = count < 0 ? spots.length : count
    if (!visible) return
    if (visible > this.mesh.instanceMatrix.count) {
      this.mesh.dispose()
      this.mesh = this.batch(T.MathUtils.ceilPowerOfTwo(visible))
    }
    this.mesh.count = visible
    for (let i = 0; i < visible; i++) {
      const { pose, slot, inner, outer, range, power, color } = spots[i]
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
