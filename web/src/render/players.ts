import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { PlayerPose } from '../player'

// The GLBs stand on Y=0 facing +Z, with the neck at 21 and eye centre at 26.
// Animate the six authored parts independently. Clones share immutable mesh data.
class PlayerRig {
  readonly root: T.Group
  private head: T.Object3D
  private arms: T.Object3D[]
  private legs: T.Object3D[]
  private phase = 0
  private flight: number
  private pitch: number

  constructor(
    model: T.Group,
    readonly skin: number,
    pose: PlayerPose,
  ) {
    this.root = model.clone()
    this.root.position.set(pose.x, pose.y - 26, pose.z)
    this.root.rotation.y = pose.yaw + Math.PI
    this.pitch = pose.pitch
    this.flight = Number(pose.flying)
    this.head = this.root.getObjectByName('Head')!
    this.arms = ['Left_arm', 'Right_arm'].map((name) => this.root.getObjectByName(name)!)
    this.legs = ['Left_leg', 'Right_leg'].map((name) => this.root.getObjectByName(name)!)
  }

  update(pose: PlayerPose, dt: number, local: boolean) {
    const { position, rotation } = this.root
    const alpha = local ? 1 : 1 - Math.exp(-17 * dt)
    position.x += alpha * (pose.x - position.x)
    position.y += alpha * (pose.y - 26 - position.y)
    position.z += alpha * (pose.z - position.z)
    const turn = pose.yaw + Math.PI - rotation.y
    rotation.y += alpha * Math.atan2(Math.sin(turn), Math.cos(turn))
    this.pitch += alpha * (pose.pitch - this.pitch)
    this.head.rotation.x = -T.MathUtils.clamp(this.pitch, -0.85, 0.85)
    // The head overhangs the torso. Keep its underside in contact with the
    // front or rear shoulder edge, 2.5 px from the neck, throughout a nod.
    this.head.position.y = 21 + 2.5 * Math.abs(Math.tan(this.head.rotation.x))

    this.flight += (Number(pose.flying) - this.flight) * (1 - Math.exp(-9 * dt))
    this.phase += dt * (2 + 6 * this.flight)
    const swing = Math.sin(this.phase) * (0.028 + 0.4 * this.flight)
    const spread = 0.018 * (1 - Math.cos(this.phase)) + 0.23 * this.flight
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? 1 : -1
      const arm = this.arms[i],
        leg = this.legs[i]
      arm.rotation.set(side * swing, 0, side * spread)
      leg.rotation.x = this.flight * (0.13 - side * 0.38 * Math.sin(this.phase - 0.28))
      // Keep the top edge of a rotating box touching its joint plane, as
      // in Design's stride study. The shoulder pivot is 2 px below the top.
      const angle = arm.rotation.x
      arm.position.y =
        21 - 2 * (Math.cos(spread) + Math.sin(spread)) * Math.cos(angle) - 2.5 * Math.abs(Math.sin(angle))
      leg.position.y = 11 - 2.5 * Math.abs(Math.sin(leg.rotation.x))
    }
  }
}

async function loadSkin(skin: number, solid: T.ShaderMaterial) {
  const key = 'ABCDEFGH'[skin]
  const url = new URL(`../../art/player/${key}.glb`, import.meta.url)
  const { scene } = await new GLTFLoader().loadAsync(url.href)
  const source = (scene.getObjectByName('Head') as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>).material
  const atlas = source.map!
  // Kit shaders work directly in display RGB. Preserve D4's nearest sampling.
  atlas.colorSpace = T.NoColorSpace
  const material = new T.ShaderMaterial({
    vertexShader: solid.vertexShader,
    fragmentShader: solid.fragmentShader,
    uniforms: { ...solid.uniforms, atlas: { value: atlas } },
    defines: { PLAYER: 1 },
  })
  source.dispose()
  scene.traverse((node) => {
    if (node instanceof T.Mesh) node.material = material
  })
  return {
    scene,
    dispose() {
      scene.traverse((node) => {
        if (node instanceof T.Mesh) node.geometry.dispose()
      })
      atlas.dispose()
      if (typeof ImageBitmap !== 'undefined' && atlas.image instanceof ImageBitmap) atlas.image.close()
      material.dispose()
    },
  }
}

export class Players {
  private models = new Map<number, Awaited<ReturnType<typeof loadSkin>> | null>()
  private rigs = new Map<string | undefined, PlayerRig>()
  private disposed = false

  constructor(
    private scene: T.Scene,
    private invalidate: () => void,
    private solid: T.ShaderMaterial,
  ) {}

  private show(id: string | undefined, pose: PlayerPose, dt: number) {
    let rig = this.rigs.get(id)
    const { skin } = pose
    if (rig?.skin !== skin) {
      const model = this.models.get(skin)
      if (model === undefined) {
        this.models.set(skin, null)
        void loadSkin(skin, this.solid).then(
          (asset) => {
            if (this.disposed) return asset.dispose()
            this.models.set(skin, asset)
            this.invalidate()
          },
          (error) => console.error('Could not load player skin', error),
        )
      }
      if (model) {
        rig?.root.removeFromParent()
        rig = new PlayerRig(model.scene, skin, pose)
        this.scene.add(rig.root)
        this.rigs.set(id, rig)
      }
    }
    rig?.update(pose, dt, id === undefined)
  }

  update(self: PlayerPose | undefined, peers: Record<string, PlayerPose>, dt: number) {
    for (const [id, rig] of this.rigs) {
      if (id === undefined ? !self : !Object.hasOwn(peers, id)) {
        rig.root.removeFromParent()
        this.rigs.delete(id)
      }
    }
    if (self) this.show(undefined, self, dt)
    for (const id of Object.keys(peers)) this.show(id, peers[id], dt)
    return this.rigs.size > 0
  }

  dispose() {
    this.disposed = true
    for (const rig of this.rigs.values()) rig.root.removeFromParent()
    this.rigs.clear()
    for (const asset of this.models.values()) asset?.dispose()
    this.models.clear()
  }
}
