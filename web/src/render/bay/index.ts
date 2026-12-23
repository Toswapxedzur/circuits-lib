// Open Bay, CircuitsLib Design f0b8c6c, docs/renders/ground.
// Loaded with the 3D editor. Headless solvers never need the tile or shaders.
import * as T from 'three'
import fragment from './ground.frag?raw'
import clouds from './clouds.glsl?raw'
import islands from './islands.glsl?raw'
import weather from './weather.glsl?raw'
import tile from './glass.png'
import skyline from './relief.png'
import { glassOrigin, groundY, presets } from '../../scenery'
import type { Graphics } from '../../viewSettings'

export async function createBay() {
  const loader = new T.TextureLoader()
  const [field, relief] = await Promise.all([loader.loadAsync(tile), loader.loadAsync(skyline)])
  // The bottom angular row comes first. Keep discrete material and snow bits intact.
  relief.flipY = false
  relief.generateMipmaps = false
  relief.magFilter = relief.minFilter = T.NearestFilter
  relief.wrapS = T.RepeatWrapping
  field.magFilter = T.NearestFilter
  field.minFilter = T.LinearMipMapLinearFilter
  field.wrapS = field.wrapT = T.RepeatWrapping
  const uniforms = {
    field: { value: field },
    relief: { value: relief },
    origin: { value: new T.Vector2() },
    halfBoard: { value: new T.Vector2() },
    ground: { value: groundY },
    skyLight: { value: new T.Vector3() },
    mood: { value: -1 },
    clouds: { value: 0 },
    opacity: { value: 1 },
    seconds: { value: 0 },
    shadows: { value: true },
    shadowDepth: { value: null as T.DepthTexture | null },
    sunProjection: { value: new T.Matrix4() },
  }
  const mesh = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms,
      vertexShader: 'varying vec2 pos; void main(){ pos=position.xy; gl_Position=vec4(pos,0.,1.); }',
      fragmentShader: fragment
        .replace('#include "clouds.glsl"', clouds)
        .replace('#include "islands.glsl"', islands)
        .replace('#include "weather.glsl"', weather),
      blending: T.NoBlending,
      depthFunc: T.AlwaysDepth,
    }),
  )
  mesh.frustumCulled = false
  mesh.renderOrder = -10000
  return {
    mesh,
    update(
      camera: T.PerspectiveCamera,
      sheet: T.Vector2,
      options: Graphics,
      light: T.Vector3,
      projection: T.Matrix4,
      depth: T.DepthTexture | null,
      dt: number,
      reduced: boolean,
    ) {
      const name = options.scenery
      mesh.visible = name !== 'plain'
      if (name === 'plain') {
        uniforms.mood.value = -1
        return
      }
      const preset = presets[name]
      if (uniforms.mood.value !== preset.mood) uniforms.seconds.value = 0
      uniforms.mood.value = preset.mood
      uniforms.clouds.value = options.cover ?? preset.clouds
      uniforms.opacity.value = options.groundOpacity
      if (!reduced && !options.weatherPaused && preset.mood >= 4) uniforms.seconds.value += dt
      uniforms.origin.value.set(glassOrigin(camera.position.x), glassOrigin(camera.position.z))
      uniforms.halfBoard.value.copy(sheet).multiplyScalar(0.5)
      uniforms.skyLight.value.copy(light)
      uniforms.sunProjection.value.copy(projection)
      uniforms.shadows.value = !!depth
      uniforms.shadowDepth.value = depth
    },
    dispose() {
      mesh.material.dispose()
      mesh.geometry.dispose()
      field.dispose()
      relief.dispose()
    },
  }
}
