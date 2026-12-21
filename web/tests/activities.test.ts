import assert from 'node:assert/strict'
import test from 'node:test'
import { checkGoal, encodeSteps, stepsOf, type Goal } from '../src/activities'

const goal: Goal = { id: 'probe', unit: 'mA', test: '≥', value: 2 }
test('live targets check magnitude in display units and require a real reading', () => {
  const readings = { probe: { current: -0.002, voltage: -3 } }
  assert.deepEqual(checkGoal(goal, readings), { value: 2, met: true })
  assert.deepEqual(checkGoal({ ...goal, test: '≤', unit: 'V' }, readings), { value: 3, met: false })
  assert.equal(checkGoal({ ...goal, test: '≤' }, {}), undefined)
  assert.equal(checkGoal(goal, { probe: { current: Infinity, voltage: 1 } }), undefined)
})
test('ordered instructions round trip and malformed publications stay inert', () => {
  const steps = [{ text: 'A\nB' }, { text: 'C', goal }]
  const description = encodeSteps(steps)
  assert.deepEqual(stepsOf({ kind: 'lesson', description }), steps)
  assert.deepEqual(stepsOf({ kind: 'design', description }), [{ text: description }])
  for (const raw of [
    'plain',
    description.slice(0, -1),
    encodeSteps([]),
    description.replace('probe', '__proto__'),
    description.replace('mA', 'other'),
    description.replace('"value":2', '"value":"2"'),
  ])
    assert.deepEqual(stepsOf({ kind: 'challenge', description: raw }), [{ text: raw }])
})
