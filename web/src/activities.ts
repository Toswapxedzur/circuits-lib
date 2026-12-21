import { t } from './i18n'
import type { Board, Readings } from './types'

export const kinds = {
  design: 'Design',
  challenge: 'Challenge',
  lesson: 'Tutorial',
  assignment: 'Assignment',
}
const chineseKinds: Record<keyof typeof kinds, string> = {
  design: '设计',
  challenge: '挑战',
  lesson: '教程',
  assignment: '作业',
}
export function kindLabel(kind: keyof typeof kinds, plural = false) {
  return t(kinds[kind] + (plural ? 's' : ''), chineseKinds[kind])
}

export type Publication = {
  token: string
  id: string
  author: string
  board: Board
  version: number
  visibility: 'public' | 'unlisted'
  permission: 'view' | 'interact' | 'edit'
  kind: keyof typeof kinds
  description: string
  source?: string
}

export type Goal = {
  id: string
  unit: 'mA' | 'V'
  test: '≥' | '≤'
  value: number
}
export type Step = { text: string; goal?: Goal }

// Keep lesson data in the publication, never in the board transferred on remix.
// Existing plain text descriptions are single, self-paced instructions.
const prefix = 'CL/steps/1\n'
export function encodeSteps(steps: Step[]) {
  return prefix + JSON.stringify(steps)
}
function validStep(step: Step) {
  if (typeof step?.text !== 'string' || !step.text.trim()) return false
  const g = step.goal
  return (
    g === undefined ||
    (g &&
      typeof g.id === 'string' &&
      /^[\w-]{1,64}$/.test(g.id) &&
      !(g.id in Object.prototype) &&
      (g.unit === 'mA' || g.unit === 'V') &&
      (g.test === '≥' || g.test === '≤') &&
      Number.isFinite(g.value) &&
      g.value >= 0)
  )
}
export function stepsOf({ kind, description }: Pick<Publication, 'kind' | 'description'>): Step[] {
  if (kind !== 'design' && description.startsWith(prefix)) {
    try {
      const steps = JSON.parse(description.slice(prefix.length))
      if (Array.isArray(steps) && steps.length && steps.every(validStep)) return steps
    } catch {
      // Treat unknown payloads as text only.
    }
  }
  return [{ text: description }]
}

export function checkGoal(goal: Goal, readings: Readings) {
  const reading = readings[goal.id]
  if (!reading) return
  const value = Math.abs(goal.unit === 'mA' ? reading.current * 1000 : reading.voltage)
  if (!Number.isFinite(value)) return
  return { value, met: goal.test === '≥' ? value >= goal.value : value <= goal.value }
}
