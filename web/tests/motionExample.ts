import { settleMounts } from '../src/mounts'
import type { Board, Part } from '../src/types'

export function motionExample(): Board {
  const parts: Part[] = []
  function put(id: string, model: string, x: number, z: number, y = 0, turn = 0) {
    const part: Part = { id, model, x, y, z, turn }
    parts.push(part)
    return part
  }

  put('supply', 'jack', 60, 84, 0, 1)
  put('positive', 'wire_3', 132, 84, 0, 3)
  put('negative', 'wire_3', 96, 72)
  put('bridge', 'wire_7', 96, 96, 5)
  put('switch', 'switch', 72, 72, 5).control = 1

  // Raise both motor terminals by six layers so the drive pin and the
  // bearings on the pillars share a centerline 46 units above the board.
  for (const x of [108, 132]) {
    for (let y = 5; y < 30; y += 5) put('post' + x + '_' + y, 'wire_1', x, 72, y)
  }
  put('motor', 'motion_16', 120, 72, 30, 2)

  function stand(id: string, model: string, x: number, z: number) {
    const foot = put(id + 'Foot', 'motion_frame1', x, z)
    const post = put(id + 'Post', 'motion_frame0', x, z)
    post.mount = { host: foot.id, port: 'post0' }
    put(id, model, x, z).mount = { host: post.id, port: 'cap0' }
  }
  stand('adapter', 'motion_18', 120, 48)
  put('shaft', 'motion_axle', 120, 48).mount = { host: 'adapter', port: 'drive' }
  stand('drive', 'motion_gear', 120, 12)
  stand('follower', 'motion_gear', 48, 12)

  return settleMounts({ title: 'Switch and gears', mode: '3d', cols: 15, rows: 10, parts })
}
