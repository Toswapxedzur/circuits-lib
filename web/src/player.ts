import { Euler, MathUtils, Vector3, type PerspectiveCamera } from 'three'
import { t } from './i18n'

export interface PlayerPose {
  x: number
  y: number
  z: number
  yaw: number
  pitch: number
  skin: number
  flying: boolean
}
export const perspectives = ['first', 'rear', 'front', 'side'] as const
export type Perspective = (typeof perspectives)[number]
export function perspectiveLabel(view: Perspective) {
  return {
    first: t('First person', '第一人称'),
    rear: t('Behind', '背后'),
    front: t('Front', '正面'),
    side: t('Side', '侧面'),
  }[view]
}
export function nextPerspective(view: Perspective) {
  return perspectives[(perspectives.indexOf(view) + 1) % perspectives.length]
}
export function skinName(i: number) {
  return [
    t('Pine jacket', '松绿夹克'),
    t('Denim bib', '牛仔背带裤'),
    t('Harbour stripe', '海港条纹'),
    t('Oatmeal knit', '燕麦针织衫'),
    t('Clay overshirt', '陶红衬衫'),
    t('Sage tee', '鼠尾草绿短袖'),
    t('Lake hoodie', '湖蓝连帽衫'),
    t('Rose pullover', '玫瑰色套头衫'),
  ][i]
}
export const skinKey = 'circuitslib:player:skin'
export function readSkin() {
  try {
    const i = Number(localStorage.getItem(skinKey))
    if (Number.isInteger(i) && i >= 0 && i < 8) return i
  } catch {}
  return 0
}

// The current bookmark and controls always describe the player's eyes. Only
// the render camera (also used for picking) moves for a third-person view.
export function framePlayer(
  camera: PerspectiveCamera,
  eye: Vector3,
  yaw: number,
  elevation: number,
  mode: Perspective,
) {
  camera.position.copy(eye)
  camera.rotation.set(-elevation, yaw, 0, 'YXZ')
  if (mode === 'rear') {
    // Keep the center ray clear of the head and the board visible over the shoulder.
    camera.position.add(
      new Vector3(Math.min(17, camera.aspect * 19), -3, 82).applyQuaternion(camera.quaternion),
    )
  } else if (mode !== 'first') {
    // Orbit horizontally for portraits, even when looking straight down.
    const orbit = yaw + (mode === 'front' ? Math.PI : Math.PI * 0.5)
    const tilt = MathUtils.clamp(elevation * 0.28, -0.26, 0.46)
    camera.position.add(new Vector3(0, 0, 64).applyEuler(new Euler(-tilt, orbit, 0, 'YXZ')))
    camera.rotation.set(-tilt - 0.15, orbit, 0, 'YXZ')
  }
  camera.updateMatrixWorld()
}
export function playerPose(
  eye: Vector3,
  yaw: number,
  elevation: number,
  skin: number,
  flying: boolean,
): PlayerPose {
  const { x, y, z } = eye
  // Keep the head pointed the same way across a pole without flipping the body.
  const facing = yaw + (Math.cos(elevation) < 0 ? Math.PI : 0)
  return {
    x,
    y,
    z,
    yaw: Math.atan2(Math.sin(facing), Math.cos(facing)),
    pitch: -Math.asin(Math.sin(elevation)),
    skin,
    flying,
  }
}
