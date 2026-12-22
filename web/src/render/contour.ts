import * as T from 'three'

export type Silhouette = { geometry: T.BufferGeometry; pose: T.Matrix4; raised?: boolean; pad?: boolean }
export type Highlight = { id: string; channel?: string }

// Rasterize the actual posed pieces against the same resolved scene depth.
// A screen-space dilation leaves the material, lighting and shadow map intact.
export class Contour {
  private mask = new T.WebGLRenderTarget(1, 1, {
    depthBuffer: false,
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter,
  })
  private scene = new T.Scene()
  private size = new T.Vector2()
  private skin: T.ShaderMaterial
  private raised: T.ShaderMaterial
  private pad: T.ShaderMaterial
  private edge = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: {
        mask: { value: this.mask.texture },
        pixel: { value: new T.Vector2() },
        tint: { value: new T.Color() },
      },
      depthTest: false,
      depthWrite: false,
      transparent: true,
      vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `
    uniform sampler2D mask;
    uniform vec2 pixel;
    uniform vec3 tint;
    void main(){
      vec2 uv=gl_FragCoord.xy/vec2(textureSize(mask,0));
      if(texture2D(mask,uv).r>.5)discard;
      for(int i=0;i<12;i++){
        float a=float(i)*.5235987756;
        if(texture2D(mask,uv+pixel*vec2(cos(a),sin(a))).r>.5){
          gl_FragColor=vec4(tint,.94);return;
        }
      }
      discard;
    }`,
    }),
  )
  constructor(depth: T.DepthTexture) {
    this.edge.frustumCulled = false
    this.skin = new T.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: { sceneDepth: { value: depth }, threshold: { value: -1e6 } },
      vertexShader: `varying float height; varying float lateral;
     void main(){height=position.y;lateral=position.x;gl_Position=projectionMatrix*(viewMatrix*(modelMatrix*vec4(position,1.)));}`,
      fragmentShader: `uniform highp sampler2D sceneDepth;
     uniform float threshold;
     varying float height; varying float lateral;
     void main(){
       // Resolved MSAA depth may be from a different subsample on this
       // same sloping face. Allow one pixel of local depth variation.
       float tolerance = fwidth(gl_FragCoord.z) + 0.0000005;
       float surface = texelFetch(sceneDepth,ivec2(gl_FragCoord.xy),0).r;
       if((threshold==4.0 && abs(lateral)>7.501)||height<threshold||gl_FragCoord.z>surface+tolerance)discard;
       gl_FragColor=vec4(1.);
     }`,
    })
    this.raised = this.skin.clone()
    this.raised.uniforms.sceneDepth.value = depth
    this.raised.uniforms.threshold.value = 5.001
    this.pad = this.skin.clone()
    this.pad.uniforms.sceneDepth.value = depth
    this.pad.uniforms.threshold.value = 4
  }
  draw(gl: T.WebGLRenderer, camera: T.Camera, pieces: Silhouette[], hover: boolean) {
    if (!pieces.length) return
    gl.getDrawingBufferSize(this.size)
    this.mask.setSize(this.size.x, this.size.y)
    while (this.scene.children.length > pieces.length) this.scene.remove(this.scene.children.at(-1)!)
    pieces.forEach(({ geometry, pose, raised, pad }, i) => {
      const material = pad ? this.pad : raised ? this.raised : this.skin
      let mesh = this.scene.children[i] as T.Mesh
      if (!mesh) {
        mesh = new T.Mesh(geometry, material)
        mesh.matrixAutoUpdate = false
        this.scene.add(mesh)
      }
      mesh.geometry = geometry
      mesh.material = material
      mesh.matrix.copy(pose)
      mesh.matrixWorldNeedsUpdate = true
    })
    const clear = gl.getClearColor(new T.Color()),
      alpha = gl.getClearAlpha()
    gl.setRenderTarget(this.mask)
    gl.setClearColor(0)
    gl.clear()
    gl.render(this.scene, camera)
    gl.setRenderTarget(null)
    gl.setClearColor(clear, alpha)
    const { pixel, tint } = this.edge.material.uniforms
    pixel.value.setScalar(Math.max(1, gl.getPixelRatio() * (hover ? 1.45 : 2))).divide(this.size)
    tint.value.setRGB(...(hover ? ([0.99, 0.89, 0.63] as const) : ([0.52, 0.86, 1] as const)))
    gl.render(this.edge, camera)
  }
  dispose() {
    this.mask.dispose()
    this.skin.dispose()
    this.raised.dispose()
    this.pad.dispose()
    this.edge.material.dispose()
    this.edge.geometry.dispose()
  }
}
