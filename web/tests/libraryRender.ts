// Visual regression input. Run only on a disposable, empty Vite origin.
import { createLibrary, entry } from '../src/projects'
import {
  createBranch,
  createProject,
  commit,
  switchBranch,
  updateWorking,
  merge,
  working,
} from '../src/history'
import { world, imported, exported } from '../src/worlds'
import { showcase } from '../src/showcase'
import { flatDemo } from '../src/flat/circuit'
import { opticsLab } from '../src/opticsLab'
import { demo } from '../src/board'
import type { Part, Board } from '../src/types'

export async function arrange() {
  const db = await createLibrary()
  const part = (model: string, x: number, z: number, turn = 0, y = 0, id = model): Part => ({
    id,
    model,
    x,
    y,
    z,
    turn,
  })
  const board: Board = {
    title: 'Beam routing',
    mode: '3d',
    cols: 14,
    rows: 11,
    parts: [
      part('battery', 48, 6),
      part('laser', 48, 24),
      part('wire_3', 36, 12, 3, 5, 'left'),
      part('wire_3', 60, 12, 3, 5, 'right'),
    ],
  }
  const p = createProject(world(board))
  const side = createBranch(p, 'beam-path')
  const splitter = { ...part('splitter', 48, 48), splitRatio: 0.5 }
  const changed = {
    ...board,
    parts: [
      ...board.parts,
      splitter,
      part('mirror', 48, 96),
      part('mirror', 96, 48, 0, 0, 'east'),
      part('splitter', 96, 96, 0, 0, 'out'),
      part('photodiode', 144, 96),
      part('lens', 132, 48),
    ],
  }
  imported(JSON.parse(exported(world(changed))))
  const source = commit(
    updateWorking(side, { ...working(side), board: changed }),
    'Route the laser through two mirrors',
  )
  const trunk = switchBranch(source, 'main')
  const shaded = commit(
    updateWorking(trunk, { ...working(trunk), board: { ...board, ambient: 0.84 } }),
    'Lower ambient light',
  )
  const result = merge(shaded, 'beam-path')
  for (const [title, b] of [
    ['Current divider', flatDemo()],
    ['Motor controls', demo()],
    ['Light sensor', opticsLab()],
    ['Drive system', showcase()],
  ] as const)
    await db.insert(entry(createProject(world({ ...b, title }))))
  await db.insert(entry({ ...result, favorite: true, saved: Date.now() }))
}
