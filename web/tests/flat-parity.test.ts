import test from 'node:test'
import assert from 'node:assert/strict'
import {
  AnchorPoint,
  Body,
  DistanceConstraint,
  EdgeOrientationConstraint,
  EdgePivotConstraint,
  PinJointConstraint,
  Solver,
  SolverConfig,
  SpringConstraint,
  Vec2,
  solveDragBatch,
} from '../src/physics2d'
import type { Constraint } from '../src/physics2d'
import fixture from './flatParity.json'

const expected: Record<string, number[]> = fixture
const at = AnchorPoint.atCentre
function compare(name: string, bodies: Body[], ...constraints: Constraint[]) {
  const { iterations, residual, converged } = Solver.solve(SolverConfig.defaults(), constraints)
  const actual = [iterations, residual, Number(converged)]
  for (const b of bodies)
    actual.push(b.position.x, b.position.y, b.angle, b.rotationPivot.x, b.rotationPivot.y)
  for (const c of constraints) actual.push(c.residual())
  assert.equal(actual.length, expected[name].length)
  actual.forEach((value, i) => {
    const java = expected[name][i]
    assert.ok(Math.abs(value - java) < 1e-10, `${name}[${i}] TS ${value}, Java ${java}`)
  })
}

test('Java parity for simultaneous pulls, pin joints, orientation, pivot, spring and unreachable targets', () => {
  let a = Body.free('a', new Vec2(-1, 0)),
    b = Body.free('b', new Vec2(1, 0))
  compare(
    'multi',
    [a, b],
    new DistanceConstraint(at(a), at(b), 2),
    new SpringConstraint(at(a), new Vec2(-5, 0), 1),
    new SpringConstraint(at(b), new Vec2(5, 0), 1),
  )
  a = Body.pivoted('a', new Vec2(1, 1), new Vec2(0, 1))
  b = Body.oriented('b', new Vec2(3, 2))
  compare('pin', [a, b], new PinJointConstraint(new AnchorPoint(a, new Vec2(0.5, 0.25)), at(b)))
  a = Body.free('a', new Vec2(0, 0))
  b = Body.oriented('b', new Vec2(2, 1))
  compare(
    'orientation',
    [a, b],
    new EdgeOrientationConstraint(new AnchorPoint(a, new Vec2(0.3, 0.7)), at(b), new Vec2(3, -0.5)),
  )
  a = Body.free('a', new Vec2(-1, 1))
  b = Body.oriented('b', new Vec2(3, 2))
  compare(
    'pivot',
    [a, b],
    new EdgePivotConstraint(new AnchorPoint(a, new Vec2(0.3, 0.7)), at(b), new Vec2(0.5, 0)),
  )
  a = new Body('a', new Vec2(0.5, 1), 0.25, new Vec2(0, 0.5), 0.5, 1.5)
  compare('spring', [a], new SpringConstraint(new AnchorPoint(a, new Vec2(0.1, 0.9)), new Vec2(1, 1), 0.15))
  a = Body.locked('a', Vec2.ZERO)
  b = Body.locked('b', new Vec2(5, 0))
  const mid = Body.free('mid', new Vec2(1, 0))
  compare(
    'blocked',
    [a, mid, b],
    new DistanceConstraint(at(a), at(mid), 1),
    new DistanceConstraint(at(mid), at(b), 1),
  )
})

test('all 16 lock combinations match Java with off-centre anchors', () => {
  const factories = [Body.free, Body.oriented, Body.pivoted, Body.locked]
  for (const [i, createA] of factories.entries())
    for (const [j, createB] of factories.entries()) {
      const a = createA(0, new Vec2(0, 0), new Vec2(0, 1)),
        b = createB(3, new Vec2(3, 0), new Vec2(3, 1))
      compare(
        'locks' + i + j,
        [a, b],
        new DistanceConstraint(
          new AnchorPoint(a, new Vec2(0.5, 0.25)),
          new AnchorPoint(b, new Vec2(-0.5, 0.25)),
          1.75,
        ),
      )
    }
})

test('multi-seed batches coalesce samples, immobilize contended targets and polish hard constraints', () => {
  const a = Body.free('a', Vec2.ZERO),
    b = Body.oriented('b', new Vec2(2, 0)),
    c = Body.free('c', Vec2.ZERO)
  const bar = DistanceConstraint.atCurrentLength(at(a), at(b))
  const result = solveDragBatch(
    [bar],
    [
      { id: '1', anchor: at(a), target: new Vec2(1, 1) },
      { id: '2', anchor: at(a), target: new Vec2(3, 2) },
      { id: '3', anchor: at(b), target: new Vec2(10, 0) },
      { id: '4', anchor: at(c), target: new Vec2(2, 0) },
      { id: '4', anchor: at(c), target: new Vec2(0, 4) },
    ],
  )
  assert.ok(result.converged)
  assert.deepEqual(a.position, Vec2.ZERO)
  assert.equal(a.invMassR, 0)
  assert.equal(a.invMassT, 0)
  assert.equal(b.position.x, 2)
  assert.equal(c.position.x, 0)
  assert.ok(Math.abs(c.position.y - 4) < 0.01)
})

test('degenerate axes, invalid settings and empty graphs follow solver contracts', () => {
  const a = Body.free('a', Vec2.ZERO),
    b = Body.locked('b', Vec2.ZERO)
  assert.deepEqual(Solver.solve(new SolverConfig(), []), { iterations: 0, residual: 0, converged: true })
  assert.equal(new DistanceConstraint(at(a), at(b), 3).project(), 3)
  assert.equal(new PinJointConstraint(at(a), at(b)).project(), 0)
  assert.equal(new EdgePivotConstraint(at(a), at(b), new Vec2(2, 1)).project(), 0)
  assert.throws(() => new EdgeOrientationConstraint(at(a), at(b), Vec2.ZERO))
  assert.throws(() => new SolverConfig(0))
  assert.throws(() => new SpringConstraint(at(a), Vec2.ZERO, -0.1))
  assert.throws(() => {
    a.invMassR = -1
  })
})
