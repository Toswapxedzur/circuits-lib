import { momentary, released, toggled } from './board'
import { branch, compare, updateWorking, working, type Branch, type Project } from './history'
import { design, type World } from './worlds'
import type { Board } from './types'

// An operated switch and the transient hand state must not leak into the
// next edit. Keep authored parameters (including lens and spot angles).
export function structure(before: Board, live: Board) {
  if (before === live) return before
  const board = design(released(live))
  const prior = new Map(before.parts.map((p) => [p.id, p]))
  const parts = board.parts.map((p) => {
    const old = prior.get(p.id)
    if (!old || old.model !== p.model || p === old) return p
    const operated =
      toggled(p.model) || momentary(p.model) || p.model === 'generator' || p.model === 'recording'
    if (old.reset === p.reset && (!operated || old.control === p.control)) return p
    const next = { ...p }
    if (old.reset === undefined) delete next.reset
    else next.reset = old.reset
    if (operated) {
      if (old.control === undefined) delete next.control
      else next.control = old.control
    }
    return next
  })
  const next = { ...board, parts }
  return compare(before, next).length ? next : before
}

export function structuralEdit(project: Project, live: World) {
  const old = working(project)
  const board = structure(old.board, live.board)
  if (old.board === board) return project
  const saved = Date.now()
  const next = updateWorking(project, {
    id: project.id,
    board,
    saved,
    tick: 0,
    charges: {},
    mode: old.mode,
    running: old.running,
    ...(old.frozen && { frozen: true }),
  })
  return old.board.title === board.title ? next : { ...next, copyLabel: undefined }
}

const same = (a?: Branch, b?: Branch) =>
  a === b || (!!a && !!b && a.head === b.head && !compare(a.world.board, b.world.board).length)

function available(names: Set<string>, name: string) {
  for (let i = 1; ; i++) {
    const suffix = '-conflict-' + i
    const candidate = name.slice(0, 64 - suffix.length).trimEnd() + suffix
    if (!names.has(candidate)) return candidate
  }
}

// Apply just this editor's changes to the current graph. The common base
// is the revision it read, not necessarily the head of a clean branch.
export function reconcileProject(
  base: Project,
  next: Project,
  latest: Project,
  redirects = new Map<string, string>(),
) {
  if (base.id !== latest.id || next.id !== base.id || latest.commits[0].id !== next.commits[0].id)
    throw Error('Design changed. Refresh your library first.')
  const branches = new Map(latest.branches.map((b) => [b.name, b]))
  const reserved = new Set([...branches.keys(), ...next.branches.map((b) => b.name)])
  const prior = new Map(base.branches.map((b) => [b.name, b]))
  const proposed = new Set(next.branches.map((b) => b.name))
  for (const old of base.branches) {
    if (!proposed.has(old.name) && same(branches.get(old.name), old)) branches.delete(old.name)
  }
  let active = next.active
  for (const b of next.branches) {
    const old = prior.get(b.name),
      current = branches.get(b.name)
    if (same(current, b) || same(old, b)) continue
    let name = b.name
    if (!same(old, current)) {
      name = available(reserved, b.name)
      reserved.add(name)
      redirects.set(b.name, name)
      if (active === b.name) active = name
    }
    branches.set(name, { ...b, name })
  }
  // Concurrent deletions may each be legal alone but remove the last branch together.
  if (!branches.size) branches.set(latest.active, branch(latest))
  if (!branches.has(active)) active = branches.has(latest.active) ? latest.active : [...branches.keys()][0]
  const seen = new Set(latest.commits.map((c) => c.id))
  const result: Project = {
    ...latest,
    active,
    branches: [...branches.values()],
    commits: [...latest.commits, ...next.commits.filter((c) => !seen.has(c.id))],
    saved: Math.max(latest.saved, next.saved),
  }
  for (const k of ['folder', 'favorite', 'trashed', 'copyLabel'] as const)
    if (base[k] !== next[k]) Object.assign(result, { [k]: next[k] })
  return result
}

// A second edit or commit can arrive while IndexedDB is writing the first.
// Follow the conflict branch across that queue without renaming its sibling.
export function redirected(p: Project, names: Map<string, string>): Project {
  if (!names.size) return p
  return {
    ...p,
    active: names.get(p.active) ?? p.active,
    branches: p.branches.map((b) => (names.has(b.name) ? { ...b, name: names.get(b.name)! } : b)),
  }
}
