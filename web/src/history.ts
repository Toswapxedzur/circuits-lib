import { t } from './i18n'
import { blockedEdit } from './clearance'
import { catalog, invalidPlacementIndex, released } from './board'
import type { Board, Part } from './types'
import { design, uid, validate, type World } from './worlds'
import { validateRuntime } from './worldModel'

// Commits version designs. Each branch also owns its uncommitted design edits.
export type Commit = {
  id: string
  parents: string[]
  message: string
  time: number
  board: Board
}
export type Branch = { name: string; head: string; world: World }
export type Project = {
  id: string
  branches: Branch[]
  active: string
  commits: Commit[] // parents always precede their children
  folder: string
  favorite: boolean
  trashed: number
  saved: number
  source?: string
  copyLabel?: string
}

function snapshot(board: Board, message: string, parents: string[]): Commit {
  message = message.trim()
  if (!message || message.length > 256) throw Error('Enter a commit message of up to 256 characters.')
  return { id: uid(), parents, message, time: Date.now(), board: structuredClone(design(released(board))) }
}

export function createProject(w: World): Project {
  const initial = snapshot(w.board, 'Initial circuit', [])
  return {
    id: w.id,
    active: 'main',
    branches: [{ name: 'main', head: initial.id, world: w }],
    commits: [initial],
    folder: '',
    favorite: false,
    trashed: 0,
    saved: w.saved,
  }
}

export function branch(p: Project, name = p.active): Branch {
  const b = p.branches.find((b) => b.name === name)
  if (!b) throw Error('Branch not found.')
  return b
}

export function revision(p: Project, id: string): Commit {
  const c = p.commits.find((c) => c.id === id)
  if (!c) throw Error('Commit not found.')
  return c
}

export function working(p: Project): World {
  return branch(p).world
}

function replaceActive(p: Project, b: Branch): Project {
  return { ...p, branches: p.branches.map((old) => (old.name === p.active ? b : old)) }
}

export function updateWorking(p: Project, w: World): Project {
  if (p.id !== w.id) throw Error('This world belongs to a different project.')
  return { ...replaceActive(p, { ...branch(p), world: w }), saved: w.saved }
}

function checkout(p: Project, board: Board): World {
  // A fresh checkout starts from design coordinates, without room or simulation state.
  return {
    id: p.id,
    board: structuredClone(design(released(board))),
    mode: 'local',
    running: false,
    tick: 0,
    charges: {},
    saved: p.saved,
  }
}

function checkName(name: string) {
  if (
    typeof name !== 'string' ||
    !name ||
    name !== name.trim() ||
    name.length > 64 ||
    /[\x00-\x1f\x7f]/.test(name)
  )
    throw Error('Enter a branch name of up to 64 characters.')
}

function newName(p: Project, name: string) {
  name = name.trim()
  checkName(name)
  if (p.branches.some((b) => b.name === name)) throw Error('That branch already exists.')
  return name
}

export function createBranch(p: Project, name: string, from?: string): Project {
  name = newName(p, name)
  const head = from ?? branch(p).head
  const board = from === undefined ? working(p).board : revision(p, head).board
  const b = { name, head, world: checkout(p, board) }
  return { ...p, active: name, branches: [...p.branches, b] }
}

export function switchBranch(p: Project, name: string): Project {
  return { ...p, active: branch(p, name).name }
}

export function renameBranch(p: Project, old: string, name: string): Project {
  const b = branch(p, old)
  name = newName(p, name)
  return {
    ...p,
    active: old === p.active ? name : p.active,
    branches: p.branches.map((item) => (item === b ? { ...b, name } : item)),
  }
}

// Walk the DAG iteratively, including second parents of previous merges.
function ancestors(p: Project, id: string) {
  const seen = new Set([id])
  for (let i = p.commits.length - 1; i >= 0; i--) {
    const c = p.commits[i]
    if (seen.has(c.id)) for (const parent of c.parents) seen.add(parent)
  }
  return seen
}

export function deleteBranch(p: Project, name: string): Project {
  const b = branch(p, name)
  if (p.active === name) throw Error('Switch to another branch before deleting this one.')
  if (dirty(p, b)) throw Error('Commit this branch’s changes before deleting it.')
  if (!ancestors(p, branch(p).head).has(b.head))
    throw Error('Merge this branch into the active branch first.')
  return { ...p, branches: p.branches.filter((item) => item !== b) }
}

function record(p: Project, world: World, message: string, other?: string): Project {
  const b = branch(p)
  const c = snapshot(world.board, message, other ? [b.head, other] : [b.head])
  return { ...replaceActive(p, { ...b, world, head: c.id }), commits: [...p.commits, c] }
}

export function commit(p: Project, message: string): Project {
  if (!dirty(p)) throw Error('There are no changes to commit.')
  return record(p, working(p), message)
}

export function restore(p: Project, id: string): Project {
  const target = revision(p, id)
  if (dirty(p)) p = commit(p, t('Save changes before restore', '恢复前保存修改'))
  return record(p, checkout(p, target.board), t('Restore ', '恢复版本 ') + id.slice(0, 8))
}

const settings = [
  'title',
  'mode',
  'cols',
  'rows',
  'finish',
  'noBase',
  'plateReflectivity',
  'plateRoughness',
  'plateOpacity',
  'plateAbsorption',
  'plateIndex',
  'plateFilter',
  'air',
  'sun',
  'ambient',
  'gravity',
  'temperature',
  'wind',
  'pressure',
  'waterLevel',
  'flow',
  'showFields',
] as const
const partKeys: (keyof Part)[] = [
  'id',
  'model',
  'x',
  'y',
  'z',
  'turn',
  'control',
  'beamWidth',
  'sourceSize',
  'focalLength',
  'splitRatio',
  'params',
  'locked',
  'rigid',
  'ejected',
  'caseCells',
  'panel',
  'under',
  'boardId',
  'studs',
  'yaw',
  'panelOffset',
  'free',
  'releaseRotation',
  'mount',
  'oriented',
  'pivot',
  'angle',
  'pins',
  'loose',
  'tripCurrent',
  'mass',
  'friction',
  'restitution',
  'impulse',
  'material',
  'joint',
  'driver',
  'ratio',
  'axis',
  'inertia',
  'load',
  'stiffness',
  'motor',
  'magnetic',
  'coil',
  'area',
  'lift',
  'filter',
  'tint',
  'brightness',
  'refractiveIndex',
  'pan',
  'tilt',
  'empty',
  'reset',
  'power',
  'color',
  'opacity',
  'reflectivity',
  'roughness',
  'absorption',
  'fibre',
  'group',
  'lead',
]

// Property order can change on a server round trip. IDs identify parts. Treat each part as one unit so pins always move with the body.
export type Value = Board[(typeof settings)[number]] | Part
export type Change = { key: string; before: Value; after: Value }

const comparisonKeys = [
  ...partKeys,
  'holes',
  'cols',
  'rows',
  'fixed',
  'finish',
  'faces',
  'host',
  'port',
  'u',
  'v',
  'w',
  'twist',
  'target',
  'width',
  'links',
  'ends',
  'bends',
  'ohms',
  'at',
  'face',
  'pin',
  'stud',
]
function equal(key: string, a: Value, b: Value) {
  // Resizing a legacy board can make its translucent default explicit.
  if (key === 'finish') return (a ?? 'clear') === (b ?? 'clear')
  if (key === 'air') return (a ?? 'normal') === (b ?? 'normal')
  return a === b || JSON.stringify(a, comparisonKeys) === JSON.stringify(b, comparisonKeys)
}

function byId(board: Board) {
  return new Map(board.parts.map((part) => [part.id, part]))
}

export function compare(before: Board, after: Board): Change[] {
  const changes: Change[] = []
  const add = (key: string, before: Value, after: Value) => {
    if (!equal(key, before, after)) changes.push({ key, before, after })
  }
  const a = byId(released(before)),
    b = byId(released(after))
  for (const key of settings) add(key, before[key], after[key])
  for (const id of new Set([...a.keys(), ...b.keys()])) add('part/' + id, a.get(id), b.get(id))
  return changes
}

export function dirty(p: Project, b = branch(p)) {
  return compare(revision(p, b.head).board, b.world.board).length !== 0
}

export type Choices = Partial<Record<string, 'ours' | 'theirs'>>
export type Merge = { board: Board; conflicts: Change[]; blocked?: string }

function checkBoard(board: Board, previous?: Board) {
  validate(board)
  if (
    board.mode === '3d' &&
    (invalidPlacementIndex(board, 'restore') >= 0 || (previous && blockedEdit(board, previous)))
  )
    throw Error('The layout contains overlapping or unsupported parts.')
}

// Match the schematic editor’s single-body and single-junction placement
// rules. Two independent wire additions can also duplicate one segment.
function checkSchematicMerge(board: Board) {
  const seen = new Set<string>()
  for (const part of board.parts) {
    const key =
      part.model === 'wire_2'
        ? 'wire/' + [part.pins!.slice(0, 2).join(','), part.pins!.slice(2).join(',')].sort().join('/')
        : (part.model === 'junction' ? 'junction/' : 'body/') + part.x + ',' + part.z
    if (seen.has(key)) throw Error('Overlapping schematic components.')
    seen.add(key)
  }
}

export function previewMerge(p: Project, name: string, choices: Choices = {}): Merge {
  const source = branch(p, name),
    target = branch(p)
  const ours = revision(p, target.head).board,
    theirs = revision(p, source.head).board
  const block = (blocked: string) => ({ board: ours, conflicts: [], blocked })
  if (dirty(p, target)) return block('Commit your changes before merging.')
  if (dirty(p, source)) return block('Switch to the incoming branch and commit its changes first.')

  const left = ancestors(p, target.head),
    right = ancestors(p, source.head)
  if (left.has(source.head)) return block('Already merged.')
  // Find maximal common ancestors. In a criss-cross merge, require a choice
  // wherever the candidate bases disagree rather than trusting wall-clock time.
  const covered = new Set<string>(),
    bases: Board[] = []
  for (let i = p.commits.length - 1; i >= 0; i--) {
    const c = p.commits[i]
    if (!left.has(c.id) || !right.has(c.id)) continue
    if (!covered.has(c.id)) bases.push(c.board)
    for (const parent of c.parents) covered.add(parent)
  }
  if (!bases.length) return block('No common ancestor.')

  const conflicts: Change[] = []
  function resolve<T extends Value>(key: string, a: T, b: T, base: T[]): T {
    if (equal(key, a, b) || base.every((v) => equal(key, v, b))) return a
    if (base.every((v) => equal(key, v, a))) return b
    conflicts.push({ key, before: a, after: b })
    return choices[key] === 'theirs' ? b : a
  }
  const setting = <K extends (typeof settings)[number]>(key: K) =>
    resolve(
      key,
      ours[key],
      theirs[key],
      bases.map((board) => board[key]),
    )
  const board: Board = {
    title: setting('title'),
    mode: setting('mode'),
    cols: setting('cols'),
    rows: setting('rows'),
    finish: setting('finish'),
    noBase: setting('noBase'),
    plateReflectivity: setting('plateReflectivity'),
    plateRoughness: setting('plateRoughness'),
    plateOpacity: setting('plateOpacity'),
    plateAbsorption: setting('plateAbsorption'),
    plateIndex: setting('plateIndex'),
    plateFilter: setting('plateFilter'),
    air: setting('air'),
    sun: setting('sun'),
    parts: [],
    ambient: setting('ambient'),
    gravity: setting('gravity'),
    temperature: setting('temperature'),
    wind: setting('wind'),
    pressure: setting('pressure'),
    waterLevel: setting('waterLevel'),
    flow: setting('flow'),
    showFields: setting('showFields'),
  }
  const a = byId(ours),
    b = byId(theirs),
    baseParts = bases.map(byId)
  for (const id of new Set([...a.keys(), ...b.keys()])) {
    const part = resolve(
      'part/' + id,
      a.get(id),
      b.get(id),
      baseParts.map((m) => m.get(id)),
    )
    if (part) board.parts.push(part)
  }
  if (!conflicts.some(({ key }) => !choices[key])) {
    try {
      checkBoard(board, ours)
      if (board.mode === '2d') checkSchematicMerge(board)
    } catch {
      // Independent valid edits can remove a support, orphan a driver or
      // form a mechanical loop. Never commit an invalid composite.
      conflicts.push({ key: 'layout', before: ours.parts.length, after: theirs.parts.length })
      return { board: choices.layout === 'theirs' ? theirs : ours, conflicts }
    }
  }
  return { board, conflicts }
}

export function merge(p: Project, name: string, choices: Choices = {}, message?: string): Project {
  const { board, conflicts, blocked } = previewMerge(p, name, choices)
  if (blocked) throw Error(blocked)
  if (conflicts.some(({ key }) => choices[key] !== 'ours' && choices[key] !== 'theirs'))
    throw Error('Resolve each conflict before merging.')
  return record(
    p,
    checkout(p, board),
    message ?? t('Merge ' + name + ' into ' + p.active, '将 ' + name + ' 合并到 ' + p.active),
    branch(p, name).head,
  )
}

const boardKeys = [...settings, 'parts'] as const
// Old single-world files permit extra properties. Only carry the design
// schema across to a backup or a different device.
function knownFields<T extends object>(value: T, keys: readonly (keyof T)[]): T {
  if (Object.keys(value).every((k) => keys.includes(k as keyof T))) return value
  return Object.fromEntries(keys.filter((k) => Object.hasOwn(value, k)).map((k) => [k, value[k]])) as T
}

function cleanBoard(board: Board): Board {
  const clean = knownFields(released(board), boardKeys)
  return { ...clean, parts: clean.parts.map((part) => knownFields(part, partKeys)) }
}

export function sanitizeProject(p: Project): Project {
  const { id, active, folder, favorite, trashed, saved, source } = p
  return {
    id,
    active,
    folder,
    favorite,
    trashed,
    saved,
    source,
    commits: p.commits.map(({ id, parents, message, time, board }) => ({
      id,
      parents,
      message,
      time,
      board: cleanBoard(board),
    })),
    branches: p.branches.map(({ name, head, world: w }) => {
      const { id, running, frozen, charges, tick, saved, runtime } = w
      const releasedBoard = released(w.board)
      const board = cleanBoard(releasedBoard)
      const lights = releasedBoard === w.board ? w.lights : undefined
      const mode = w.mode === 'shared' ? 'local' : w.mode
      return {
        name,
        head,
        world: { id, board, mode, running, ...(frozen && { frozen }), charges, tick, lights, runtime, saved },
      }
    }),
  }
}

const validId = (value: string) =>
  typeof value === 'string' && /^[a-zA-Z0-9_-]{1,96}$/.test(value) && !(value in Object.prototype)
const nonnegative = (value: number) => Number.isSafeInteger(value) && value >= 0
function fields(value: object, keys: readonly string[]) {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.keys(value).some((k) => !keys.includes(k))
  )
    throw Error('Unexpected project data.')
}
function validateDesign(board: Board) {
  fields(board, boardKeys)
  checkBoard(board)
  if (released(board) !== board) throw Error('Unexpected held button.')
  for (const part of board.parts) fields(part, partKeys)
}
const capacitors = new Set(
  catalog.filter((c) => c.kind === 'CAPACITOR' || ['trim', 'crystal'].includes(c.model)).map((c) => c.model),
)
const sensors = new Set(['photo', 'photodiode', 'solar_panel'])
function validateWorld(w: World, id: string) {
  fields(w, ['id', 'board', 'mode', 'running', 'frozen', 'charges', 'tick', 'lights', 'runtime', 'saved'])
  if (
    w.id !== id ||
    !['local', 'cloud'].includes(w.mode) ||
    typeof w.running !== 'boolean' ||
    (w.frozen !== undefined && (w.frozen !== true || w.running)) ||
    !nonnegative(w.tick) ||
    !nonnegative(w.saved)
  )
    throw Error('Invalid branch world.')
  validateDesign(w.board)
  validateRuntime(w.board, w.runtime)
  const parts = byId(w.board)
  for (const key of ['charges', 'lights'] as const) {
    const values = w[key]
    if (key === 'lights' && values === undefined) continue
    if (!values || typeof values !== 'object' || Array.isArray(values))
      throw Error('Invalid simulation state.')
    for (const [id, n] of Object.entries(values)) {
      const part = parts.get(id)
      if (
        !part ||
        !Number.isFinite(n) ||
        (key === 'charges'
          ? !capacitors.has(part.model) || Math.abs(n) > 1e12
          : w.board.mode !== '3d' || !sensors.has(part.model) || n < 0 || n > 1)
      )
        throw Error('Invalid simulation feedback.')
    }
  }
}

// Validate all reachable data before installing a remotely supplied project.
// A single root and earlier parents give an acyclic, connected history in O(n).
export function validateProject(p: Project): void {
  fields(p, [
    'id',
    'active',
    'branches',
    'commits',
    'folder',
    'favorite',
    'trashed',
    'saved',
    'source',
    'copyLabel',
  ])
  if (
    !validId(p.id) ||
    !Array.isArray(p.branches) ||
    !Array.isArray(p.commits) ||
    typeof p.folder !== 'string' ||
    typeof p.favorite !== 'boolean' ||
    !nonnegative(p.trashed) ||
    !nonnegative(p.saved) ||
    (p.copyLabel !== undefined && (typeof p.copyLabel !== 'string' || p.copyLabel.length > 64)) ||
    (p.source !== undefined && typeof p.source !== 'string')
  )
    throw Error('Invalid project.')
  const seen = new Set<string>()
  for (const c of p.commits) {
    fields(c, ['id', 'parents', 'message', 'time', 'board'])
    if (
      !validId(c.id) ||
      seen.has(c.id) ||
      !nonnegative(c.time) ||
      typeof c.message !== 'string' ||
      !c.message.trim() ||
      c.message.length > 256 ||
      !Array.isArray(c.parents) ||
      c.parents.length > 2 ||
      (c.parents.length === 0) !== (seen.size === 0) ||
      new Set(c.parents).size !== c.parents.length ||
      !c.parents.every((id) => seen.has(id))
    )
      throw Error('Invalid commit history.')
    seen.add(c.id)
    validateDesign(c.board)
  }
  const names = new Set<string>()
  for (const b of p.branches) {
    fields(b, ['name', 'head', 'world'])
    checkName(b.name)
    if (names.has(b.name) || !seen.has(b.head)) throw Error('Invalid branch history.')
    names.add(b.name)
    validateWorld(b.world, p.id)
  }
  if (!names.has(p.active)) throw Error('Missing active branch.')
}
