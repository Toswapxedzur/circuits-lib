// For visual verification on an empty development origin only.
import { createLibrary, entry } from '../src/projects'
import { createProject } from '../src/history'
import { world, imported, exported } from '../src/worlds'
import { bench } from './expansionFixture'

export async function arrange() {
  const db = await createLibrary()
  const w = world(bench())
  imported(JSON.parse(exported(w)))
  await db.insert(entry(createProject(w)))
}
