import { presets } from '../scenery'
import { LinkMotion } from './linkMotion'
import { LightMotion } from './lightMotion'
import { SnapshotMotion } from './snapshotMotion'
import { EditMotion } from './editMotion'
import { Contour, type Highlight } from './contour'
import { LightingQueue } from './lightingQueue'
import { LightingEncoder, type LightingFrame } from './lightingFrame'
import { airOf } from '../illumination'
import { updatePlate } from './baseboard'
import { Finish } from './finish'
import { Volume } from './volume'
import * as T from 'three'
import type { Board, Part, Readings } from '../types'
import { defaults, defaultSun, displaySun, pixelRatio, RenderScale, type Graphics } from '../viewSettings'
import { Fibres } from './fibre'
import { Instances } from './instances'
import { Optics } from './optics'
import { loadAssets } from './models'
import { Previews } from './previews'
import { vertex, fragment } from './shader'
import { FieldOverlay } from './fieldOverlay'

import { Players } from './players'
import type { PlayerPose } from '../player'
export interface Overlay {
  self?: PlayerPose
  players?: Record<string, PlayerPose>
  release?: Part[]
  direct?: string
  tick?: number
  speed?: number
  selection?: string[]
  hover?: Highlight
  pivot?: T.Vector3
  group?: Part[]
  optical?: Board
  lighting?: LightingFrame
  editing?: boolean
}
export interface Renderer {
  camera: T.PerspectiveCamera
  draw(
    board: Board,
    readings: Readings,
    ghost: Part | null,
    valid: boolean,
    selected: string | null,
    dt: number,
    running?: boolean,
    overlay?: Overlay,
  ): void
  pickRay(ray: T.Raycaster, skip?: string, cycle?: number): ReturnType<Instances['pick']>
  touching(a: T.Vector2, b: T.Vector2): string[]
  pick(
    ndc: T.Vector2,
    skip?: string,
    cycle?: number,
  ): { id: string; point: T.Vector3; channel?: string; local?: T.Vector3 } | null
  grab(model: string, vertical: boolean, ndc: T.Vector2, assembly?: Part[]): T.Vector3 | undefined
  thumbnail(model: string, vertical?: boolean, assembly?: Part[]): string
  setOptions(options: { shadows?: boolean; graphics?: Graphics }): void
  stats: { drawCalls: number; triangles: number; lights: number; shadowPasses: number; entities: number }
  dispose(): void
}

export function fitShadow(cam: T.OrthographicCamera, bounds: T.Box3, sun: T.Vector3) {
  const center = bounds.getCenter(new T.Vector3())
  cam.position.copy(center).addScaledVector(sun, bounds.getSize(new T.Vector3()).length() + 10)
  cam.up.set(0, 1, 0)
  if (Math.abs(sun.y) > 0.99) cam.up.set(0, 0, 1)
  cam.lookAt(center)
  cam.updateMatrixWorld()
  const { min, max } = bounds.clone().applyMatrix4(cam.matrixWorldInverse)
  cam.left = min.x
  cam.right = max.x
  cam.bottom = min.y
  cam.top = max.y
  cam.near = -max.z - 1
  cam.far = -min.z + 1
  cam.updateProjectionMatrix()
  return new T.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
}

export async function createRenderer(
  canvas: HTMLCanvasElement,
  size?: {
    width: number
    height: number
    pixelRatio: number
    fit?: (camera: T.PerspectiveCamera, bounds: T.Box3) => void
  },
): Promise<Renderer> {
  const [{ models, atlas }, clouds, bay] = await Promise.all([
    loadAssets(),
    new T.TextureLoader().loadAsync(
      import.meta.env.BASE_URL + (import.meta.env.VITE_KIT_ROOT ?? '') + 'cloud.png',
    ),
    import('./bay').then(({ createBay }) => createBay()),
  ])
  clouds.flipY = false
  clouds.wrapS = clouds.wrapT = T.MirroredRepeatWrapping
  clouds.minFilter = clouds.magFilter = T.NearestFilter
  clouds.generateMipmaps = false
  const gl = new T.WebGLRenderer({ canvas, antialias: true, alpha: false })
  gl.autoClear = false
  gl.info.autoReset = false
  const camera = new T.PerspectiveCamera(55, 1, 0.1, 10000)
  const ray = new T.Raycaster()
  const stats = { drawCalls: 0, triangles: 0, lights: 0, shadowPasses: 0, entities: 0 }
  let base: LightingFrame | undefined, lighting: LightingFrame | undefined
  const previewQueue = new LightingQueue()
  const encoder = new LightingEncoder()
  const finish = new Finish(gl)
  const scale = new RenderScale()
  let graphics = defaults

  const sun = new T.Vector3()
  const octant = { value: 0 }
  const shadowCam = new T.OrthographicCamera()
  shadowCam.layers.set(1)
  const depth = new T.MeshBasicMaterial({ colorWrite: false, side: T.DoubleSide })
  const resolution = 2048
  const target = new T.WebGLRenderTarget(resolution, resolution, {
    depthTexture: new T.DepthTexture(resolution, resolution, T.UnsignedIntType),
  })
  let shadowDirty = true
  const uniforms = {
    atlas: { value: atlas },
    octant,
    sun: { value: sun },

    weather: { value: new T.Vector2(-1, 0) },
    ambientLight: { value: 1 },
    shadows: { value: true },
    shadowDepth: { value: null as T.DepthTexture | null },
    sunProjection: { value: new T.Matrix4() },
  }
  function material(transparent = false, opacity = 1) {
    return new T.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      uniforms: {
        ...uniforms,
        optical: { value: new T.Vector4(0, 0, 0, 0) },
        opacity: { value: opacity },
        tint: { value: new T.Color(1, 1, 1) },
      },
      transparent,
      depthWrite: !transparent,
    })
  }
  const solid = material(),
    glass = material(true),
    clear = material(true, 0.32),
    plate = material(true)
  plate.defines = { BASEBOARD: 1 }
  const sheetSize = new T.Vector2()
  Object.assign(plate.uniforms, {
    sheetSize: { value: sheetSize },
    clouds: { value: clouds },
    rim: { value: [] },
    face: { value: [] },
  })
  plate.depthWrite = true
  const contour = new Contour(finish.depth)
  const volume = new Volume(finish.depth)
  const instances = new Instances(models, solid, glass, plate, clear)
  instances.scene.add(bay.mesh)
  const fibres = new Fibres(instances.scene, models, glass)
  const edits = new EditMotion()
  const motion = new SnapshotMotion()
  const links = new LinkMotion()
  const illumination = new LightMotion()
  const reduced =
    typeof matchMedia !== 'undefined' ? matchMedia('(prefers-reduced-motion: reduce)') : undefined
  const optics = new Optics(instances.scene, models.get('$light')!.solid!)
  const fields = new FieldOverlay(instances.scene, models.get('$light')!.solid!)
  const players = size
    ? undefined
    : new Players(
        instances.scene,
        () => {
          shadowDirty = true
        },
        solid,
      )
  const previews = new Previews(gl, models, atlas, octant, clouds)
  let wasPreview = false
  let lastEditing: boolean | undefined
  let lastLighting: LightingFrame | undefined
  let lastBoard: Board | undefined
  let lastPreview: Board | undefined
  let lastReadings: Readings | undefined
  const restored = () => {
    shadowDirty = true
    lastBoard = undefined
  }
  canvas.addEventListener('webglcontextrestored', restored)
  const direction = new T.Vector3()

  return {
    camera,
    stats,
    grab: (...args) => previews.grab(...args),
    thumbnail: (model, vertical, assembly) => previews.thumbnail(model, vertical, assembly),
    setOptions({ shadows, graphics: next }) {
      if (shadows !== undefined) uniforms.shadows.value = shadows
      if (next) {
        graphics = next
        finish.configure(next)
      }
    },
    draw(board, readings, ghost, valid, selected, dt, running = true, overlay = {}) {
      const w = Math.max(1, size?.width ?? canvas.clientWidth),
        h = Math.max(1, size?.height ?? canvas.clientHeight)
      const ratio =
        size?.pixelRatio ?? scale.next(w, h, pixelRatio(graphics.quality, window.devicePixelRatio || 1), dt)
      if (canvas.width !== Math.floor(w * ratio) || canvas.height !== Math.floor(h * ratio)) {
        gl.setDrawingBufferSize(w, h, ratio)
      }
      if (camera.aspect !== w / h) {
        camera.aspect = w / h
        camera.updateProjectionMatrix()
      }
      gl.info.reset()
      sheetSize.set(board.noBase ? 0 : board.cols * 12, board.rows * 12)
      updatePlate(plate, board, graphics.plate)
      const air = airOf(board)

      const edited =
        board.parts !== lastBoard?.parts ||
        board.cols !== lastBoard.cols ||
        board.rows !== lastBoard.rows ||
        (uniforms.shadows.value && shadowDirty)
      if (
        edited ||
        lastEditing !== overlay.editing ||
        lastLighting !== overlay.lighting ||
        board !== lastBoard ||
        readings !== lastReadings ||
        lastPreview !== overlay.optical
      ) {
        lastPreview = overlay.optical
        // Angle and brightness sliders can emit multiple unsolved edits per
        // frame. Treat these like a drag until a solved snapshot supersedes them.
        const edit = overlay.editing && base ? board : undefined
        if (overlay.lighting) base = overlay.lighting
        else if (!edit && (lastEditing || lastLighting || board !== lastBoard || readings !== lastReadings)) {
          // Thumbnails and cloud snapshots have no local simulation packet.
          base = encoder.encode(board, readings, !!size || !base || !!lastLighting || !!lastEditing) ?? base
        }
        lastLighting = overlay.lighting
        lastEditing = overlay.editing
        const pending = overlay.optical ?? edit
        if (pending) previewQueue.request(pending, readings)
        else previewQueue.cancel()
        fields.update(board, readings)
        stats.entities = board.runtime ? Object.keys(board.runtime.bodies).length : 0
        lastBoard = board
        lastReadings = readings
      }
      dt = T.MathUtils.clamp(dt, 0, 0.1)
      // Only the display samples between completed ticks. Keep solver reads,
      // optical tracing, collision queries and previews on their real board.
      const instant = !!size || !!reduced?.matches || overlay.tick === undefined
      const sampled = motion.frame(board, overlay.tick ?? 0, overlay.speed ?? 1, running, dt, instant)
      const visible = size
        ? board
        : edits.frame(sampled, dt, overlay.release && previews.release(overlay.release))
      const poses = size ? undefined : edits.poses
      links.sample(board, motion.alpha, motion.reset, poses)
      const preview = !!overlay.optical || !!overlay.editing || !!previewQueue.result
      const current = illumination.frame(
        previewQueue.result ?? base,
        motion.alpha,
        motion.reset || preview || wasPreview,
        overlay.tick ?? 0,
      )
      wasPreview = preview
      if (current && current !== lighting) {
        lighting = current
        optics.apply(board, current.beams)
      }
      uniforms.ambientLight.value = board.ambient ?? 1
      // Preset lighting is visual. An explicit world sun always wins, including
      // on reload, and scenery changes never rewrite saved solver inputs.
      const sky = graphics.scenery === 'plain' ? undefined : presets[graphics.scenery]
      uniforms.weather.value.set(sky?.mood ?? -1, graphics.cover ?? sky?.clouds ?? 0)
      direction.fromArray(displaySun(board.sun, graphics.scenery))
      if (!direction.lengthSq()) direction.fromArray(defaultSun)
      direction.normalize()
      if (!direction.equals(sun)) {
        sun.copy(direction)
        octant.value = (sun.x < 0 ? 1 : 0) + (sun.z < 0 ? 2 : 0)
        shadowDirty = true
      }
      fibres.update(visible, lighting?.detectors, links)
      const moving = instances.update(
        visible,
        readings,
        selected,
        dt,
        running,
        undefined,
        current?.detectors,
        {
          poses,
          links,
          gains: preview ? undefined : current?.gains,
          smooth: !instant,
          direct: overlay.direct,
        },
      )
      players?.update(overlay.self, overlay.players ?? {}, dt)
      size?.fit?.(camera, instances.bounds)
      if (moving) shadowDirty = true
      // Moving the eye and interacting with a preview never invalidate a
      // directional shadow. Only the light and real scene can change it.
      if (uniforms.shadows.value && shadowDirty) {
        uniforms.sunProjection.value = fitShadow(shadowCam, instances.shadowBounds, sun)
        instances.scene.overrideMaterial = depth
        gl.setRenderTarget(target)
        gl.clear()
        gl.render(instances.scene, shadowCam)
        gl.setRenderTarget(null)
        instances.scene.overrideMaterial = null
        uniforms.shadowDepth.value = target.depthTexture
        shadowDirty = false
        stats.shadowPasses++
      }
      bay.update(
        camera,
        sheetSize,
        graphics,
        sun,
        uniforms.sunProjection.value,
        uniforms.shadows.value ? uniforms.shadowDepth.value : null,
        dt,
        !!size || !!reduced?.matches,
      )
      finish.draw(
        instances.scene,
        camera,
        current?.volume.length
          ? () => volume.draw(gl, camera, current.volume, air, graphics.volumes)
          : undefined,
      )
      const selectedIds = overlay.selection ?? (selected ? [selected] : [])
      if (selectedIds.length)
        contour.draw(
          gl,
          camera,
          selectedIds.flatMap((id) => instances.silhouette({ id })),
          false,
        )
      if (overlay.hover) contour.draw(gl, camera, instances.silhouette(overlay.hover), true)
      previews.ghost(camera, ghost, valid, dt, board, overlay.group, overlay.pivot, poses)
      stats.drawCalls = gl.info.render.calls
      stats.triangles = gl.info.render.triangles
      stats.lights = current?.count ?? 0
    },
    pickRay: (ray, skip, cycle) => instances.pick(ray, skip, cycle),
    touching: (a, b) => instances.touching(camera, a, b),
    pick(ndc, skip, cycle) {
      camera.updateMatrixWorld()
      ray.setFromCamera(ndc, camera)
      return instances.pick(ray, skip, cycle, true)
    },
    dispose() {
      canvas.removeEventListener('webglcontextrestored', restored)
      players?.dispose()
      previewQueue.dispose()
      fields.dispose()
      fibres.dispose()
      optics.dispose()
      contour.dispose()
      volume.dispose()

      bay.dispose()
      finish.dispose()
      instances.dispose()
      previews.dispose()
      for (const model of models.values()) {
        model.solid?.dispose()
        model.glass?.dispose()
      }
      for (const resource of [solid, glass, clear, plate, clouds, depth, atlas, target]) resource.dispose()
      gl.dispose()
    },
  }
}
