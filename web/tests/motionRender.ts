// Only use on an empty, disposable Vite origin.
import { createLibrary, entry } from '../src/projects'
import { createProject } from '../src/history'
import { world, imported, exported } from '../src/worlds'
import { sweep } from './motionFixture'
export async function arrange() {
  const db = await createLibrary()
  const board = sweep()
  board.showFields = true
  board.parts.push({
    model: 'tree',
    id: 'tree',
    x: 132,
    y: 0,
    z: 108,
    turn: 0,
    material: 'wood',
    impulse: [-5, 10, 0],
  })
  const w = world(board)
  w.running = false
  imported(JSON.parse(exported(w)))
  await db.insert(entry(createProject(w)))
}
