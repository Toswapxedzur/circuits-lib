import { Box3, Vector3, type Ray } from 'three'
import { visualBounds } from './board'
import { flexible } from './cables'
import { topSeat } from './contactPlane'
import { opticalPanel } from './opticalPanel'
import { initialPlate, quarter } from './panels'
import { terminalAt } from './probes'
import { poseBoxes } from './shaftContacts'
import { placementEpsilon as eps } from './studTypes'
import type { Board, Part, StudJoint } from './types'
import { poseOf } from './worldModel'

// Pick the first surface of the board or its stacked parts. A miss on a
// housing or plate must not silently select a stud behind it.
export function studAtRay(board: Board, ray: Ray, part: Part, pin: number): StudJoint | undefined {
  let result: StudJoint | undefined
  let nearest = Infinity
  const hit = new Vector3(),
    box = new Box3()
  function plate(host: Part, boardId?: string) {
    const panel = host.panel!
    const sheet = opticalPanel(panel)
    const aim = ray.clone().applyMatrix4(poseOf(board, host).invert())
    const far = aim.origin.distanceTo(sheet.bounds.getCenter(hit)) + sheet.bounds.getSize(hit).length()
    sheet.visit(aim, Math.min(far, nearest), new Vector3(), box, (solid) => {
      if (!aim.intersectBox(solid, hit)) return
      const depth = hit.distanceTo(aim.origin)
      if (depth < 0.25 || depth >= nearest) return
      nearest = depth
      result = undefined
      const under = hit.y <= -2 + eps
      if (under ? panel.faces !== 2 : hit.y < -eps) return
      const u = Math.round(hit.x / 12) * 12,
        v = Math.round(hit.z / 12) * 12
      if (Math.hypot(hit.x - u, hit.z - v) > 3.6) return
      const [dx, dz] = quarter(u, under ? (panel.rows - 1) * 12 - v : v, host.turn)
      result = {
        pin,
        x: host.x + dx,
        y: 0,
        z: host.z + dz,
        ...(boardId && { boardId }),
        ...(under && { under: true }),
      }
    })
  }
  if (!board.noBase) plate(initialPlate(board))
  for (const host of board.parts) {
    if (host.id === part.id) continue
    if (host.panel) {
      plate(host, host.id)
      continue
    }
    if (host.mount || host.loose || host.free || flexible(host)) continue
    const local = { ...host, x: 0, y: 0, z: 0, yaw: undefined, turn: 0 }
    const bounds = visualBounds(local)
    box.min.fromArray(bounds)
    box.max.fromArray(bounds, 3)
    const inverse = poseOf(board, host).invert()
    if (!ray.clone().applyMatrix4(inverse).intersectsBox(box)) continue
    for (const piece of poseBoxes(board, host, 0)) {
      if (!piece.box.intersectRay(ray, hit)) continue
      const depth = hit.distanceTo(ray.origin)
      if (depth < 0.25 || depth >= nearest) continue
      nearest = depth
      const top = terminalAt(local, hit.applyMatrix4(inverse))
      result = top < 0 ? undefined : topSeat(board, host, top, pin)
    }
  }
  return result
}
