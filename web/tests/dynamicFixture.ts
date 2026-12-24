import type { Board, Part } from '../src/types'
export function dynamicFixture(...parts: Part[]): Board {
  return { title: 'Moving post', mode: '3d', cols: 12, rows: 10, gravity: 0, parts }
}
export function movingPost() {
  const yaw = 0.43
  const x = 36 + 24 * Math.cos(yaw),
    z = 48 - 24 * Math.sin(yaw)
  return dynamicFixture(
    {
      id: 'arm',
      model: 'wire_3',
      x: (36 + x) / 2,
      y: 0,
      z: (48 + z) / 2,
      turn: 0,
      yaw,
      studs: [{ x: 36, y: 0, z: 48, pin: 0 }],
    },
    {
      id: 'tip',
      model: 'wire_2',
      x: x + 6,
      y: 5,
      z,
      turn: 0,
      studs: [{ pin: 0, x, y: 5, z, support: 'arm', post: 2 }],
    },
  )
}
export function overload() {
  const board = dynamicFixture({
    model: 'wire_3',
    id: 'link',
    x: 48,
    y: 0,
    z: 48,
    turn: 0,
    grab: { local: [12, 0, 0], target: [60, 50, 48], turn: 0 },
  })
  board.title = 'Stud overload'
  return board
}
