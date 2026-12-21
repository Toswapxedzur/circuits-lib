// Standalone Vite study. No production entry point or persisted editor state.
import * as T from 'three'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { showcase } from '../src/showcase'
import { devices } from '../src/board'
import { fitShadow } from '../src/render'
import { loadAssets } from '../src/render/models'
import { Instances } from '../src/render/instances'
import { emission, powered, Optics, sourcePose } from '../src/render/optics'
import { vertex, fragment } from '../src/render/shader'
import { direct } from '../src/render/lights'

const dimStudy = new URLSearchParams(location.search).has('dim')
const workshop = ['b', 'Dim workshop', 0.55, 0.55, 2.5, 0.55]
const variants = dimStudy ? [
  ['d', 'Dim workshop', 0.55, 0.55, 1, 0.55],
  workshop,
] : [
  ['a', 'Soft daylight', 0.80, 0.75, 1.5, 0.2],
  workshop,
  ['c', 'Night lab', 0.30, 0.35, 4, 0.9],
]
const width = 1920, height = 1080
const sheet = document.createElement('canvas')
sheet.width = width
sheet.height = (height / 2 + 78) * (dimStudy ? 1 : variants.length)
const ctx = sheet.getContext('2d')
ctx.fillStyle = '#11141b'
ctx.fillRect(0, 0, sheet.width, sheet.height)
ctx.imageSmoothingQuality = 'high'

async function capture(canvas, name) {
  const png = await new Promise(resolve => canvas.toBlob(resolve))
  const link = document.createElement('a')
  link.href = URL.createObjectURL(png)
  link.id = name
  link.download = link.textContent = name + '.png'
  document.querySelector('nav').append(link)
}

function solve(worker, board, version) {
  return new Promise((resolve, reject) => {
    worker.onerror = reject
    worker.onmessage = ({ data }) => data.error ? reject(Error(data.error)) : resolve(data.readings)
    worker.postMessage({ version, devices: devices(board), charges: {} })
  })
}

// Keep the editor's shadow filter, atlas sampling and baked directional shading.
// Split the default shadow floor and remaining sunlight into independent gains.
const shader = fragment.slice(0, fragment.indexOf('vec3 glow(')) + `
uniform vec3 gains;
uniform vec3 axis[${direct}];
void main() {
  vec4 texel = texture2D(atlas,faceUV);
  vec3 n = normalize(worldNormal);
  float visibility = clamp((shadowFactor(n)-.45)/.55,0.,1.);
  vec3 irradiance = vec3(.45*gains.x + .55*gains.y*visibility);
  vec3 core = vec3(0.);
  for (int i=0; i<${direct}; i++) {
    if (i>=lightCount) break;
    vec3 delta = posRange[i].xyz-worldPosition;
    float d2 = dot(delta,delta);
    vec3 dir = delta*inversesqrt(max(.0001,d2));
    float falloff = max(0.,1.-d2/pow(posRange[i].w,2.));
    float cone = dot(axis[i],axis[i]) > 0. ? smoothstep(.54,.93,dot(-dir,axis[i])) : 1.;
    vec3 tint = lightColor[i]*gains.z;
    float reflectance = mix(.24,1.,smoothstep(20.,180.,d2));
    irradiance += reflectance * tint * (max(0.,dot(n,dir))*falloff*falloff*cone/(1.+d2/210.));
    core += (tint + .12*gains.z) * (.70 * (1.-smoothstep(3.,14.,d2)));
  }
  vec3 surface = texel.rgb*irradiance;
  float peak = max(surface.r,max(surface.g,surface.b));
  if (peak > .78) surface *= (.78+.2*(1.-exp(-5.*(peak-.78))))/peak;
  gl_FragColor = vec4(surface + core, texel.a*opacity);
}`

async function run() {
  const { models, atlas } = await loadAssets()
  const renderer = new T.WebGLRenderer()
  renderer.setSize(width, height)
  const camera = new T.PerspectiveCamera(36, width/height, .1, 10000)
  const focus = new T.Vector3(120, 1, 48)
  camera.position.setFromSphericalCoords(314, Math.PI/2-.89, -.27).add(focus)
  camera.lookAt(focus)
  camera.setViewOffset(width, height, 27, 57, width, height)
  const shadow = new T.OrthographicCamera()
  shadow.layers.set(1)
  const depth = new T.WebGLRenderTarget(2048, 2048, {
    depthTexture: new T.DepthTexture(2048, 2048, T.UnsignedIntType),
  })
  const sun = new T.Vector3(.5, .7071, .5).normalize()
  const uniforms = {
    atlas: { value: atlas }, octant: { value: 0 }, sun: { value: sun },
    shadowDepth: { value: depth.depthTexture }, sunProjection: { value: new T.Matrix4() },
    gains: { value: new T.Vector3() }, lightCount: { value: 0 },
    posRange: { value: new Float32Array(direct*4) },
    lightColor: { value: new Float32Array(direct*3) },
    axis: { value: new Float32Array(direct*3) },
  }
  function material(transparent = false, opacity = 1) {
    return new T.ShaderMaterial({
      vertexShader: vertex, fragmentShader: shader,
      uniforms: { ...uniforms, opacity: { value: opacity } }, transparent, depthWrite: !transparent,
    })
  }
  const objects = new Instances(models, material(), material(true), material(true, .55))
  const optics = new Optics(objects.scene, models.get('$light').solid)
  const frame = new T.WebGLRenderTarget(width, height, { type: T.HalfFloatType, samples: 4 })
  const bloom = new UnrealBloomPass(new T.Vector2(width,height), 0, .5, .85)
  const display = new T.Mesh(new T.PlaneGeometry(2,2), new T.ShaderMaterial({
    uniforms: { source: { value: frame.texture } },
    vertexShader: `varying vec2 coord;
      void main(){ coord = uv; gl_Position = vec4(position.xy,0.,1.); }`,
    fragmentShader: `varying vec2 coord;
      uniform sampler2D source;
      void main(){
        vec3 c = texture2D(source,coord).rgb;
        vec3 shoulder = .2*(1.-exp(-max(c-.8,vec3(0.))*5.));
        gl_FragColor = vec4(min(c,.8)+shoulder,1.);
      }`,
  }))
  display.frustumCulled = false
  const worker = new Worker(new URL('../src/sim/worker.ts', import.meta.url), { type: 'module' })
  for (const [column, state] of ['on','off'].entries()) {
    const board = showcase()
    if (column) for (const p of board.parts)
      if (p.model === 'switch' || p.model === 'generator') p.control = 0
    const readings = await solve(worker, board, column)
    const sources = board.parts.filter(p => emission(p) && powered(readings[p.id]))
    if (sources.length !== (column ? 0 : 6)) throw Error('Unexpected light count ' + sources.length)
    uniforms.lightCount.value = sources.length
    sources.forEach((p,i) => {
      const pose = sourcePose(p, new T.Matrix4())
      const pos = new T.Vector3().setFromMatrixPosition(pose)
      uniforms.posRange.value.set([...pos.toArray(), p.model.startsWith('lamp') ? 74 : 50], 4*i)
      uniforms.lightColor.value.set(emission(p), 3*i)
      if (p.model === 'laser' || p.model === 'spotlight')
        new T.Vector3().setFromMatrixColumn(pose,2).toArray(uniforms.axis.value, 3*i)
    })
    // Advance once, retaining the rotor angles for every capture.
    objects.update(board, readings, null, column ? 0 : .058, !column)
    optics.update(board, readings)
    uniforms.sunProjection.value = fitShadow(shadow, objects.bounds, sun)
    objects.scene.overrideMaterial = new T.MeshBasicMaterial({ colorWrite: false })
    renderer.setRenderTarget(depth)
    renderer.render(objects.scene, shadow)
    objects.scene.overrideMaterial = null
    for (const [row, [key, name, ambient, sunlight, gain, strength]] of variants.entries()) {
      uniforms.gains.value.set(ambient, sunlight, gain)
      bloom.strength = strength
      renderer.setRenderTarget(frame)
      renderer.setClearColor(new T.Color().setRGB(28/255,32/255,42/255))
      renderer.render(objects.scene, camera)
      bloom.render(renderer, null, frame)
      renderer.setRenderTarget(null)
      renderer.render(display, camera)
      await capture(renderer.domElement, key + '-' + state)
      // At zero current both emission gains give the same off frame.
      if (dimStudy && column) continue
      const x = (dimStudy ? row : column)*width/2, y = dimStudy ? 0 : row*(height/2+78)
      ctx.drawImage(renderer.domElement, x, y+78, width/2, height/2)
      ctx.fillStyle = '#f3f6ff'
      ctx.font = '600 32px system-ui'
      ctx.fillText(key.toUpperCase() + '   ' + name, x+28, y+50)
      ctx.font = '24px system-ui'
      ctx.fillStyle = '#b8c3d4'
      ctx.fillText(`Ambient ${ambient.toFixed(2)}   Sun ${sunlight.toFixed(2)}   Emission ${gain}×`, x+328, y+49)
      ctx.fillStyle = column ? '#b8c3d4' : '#90ecc7'
      ctx.font = '600 24px system-ui'
      ctx.fillText('Power ' + state, x+797, y+49)
    }
  }
  worker.terminate()
  await capture(sheet, dimStudy ? 'dim-compare' : 'compare')
  document.querySelector('main').replaceChildren(sheet)
  renderer.dispose()
}
run().catch(error => { document.querySelector('main').textContent = String(error); console.error(error) })
