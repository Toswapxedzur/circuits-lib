import { AnchorPoint, Body, Vec2 } from './body'
import { SpringConstraint } from './constraints'
import type { Constraint } from './constraints'
export * from './body'
export * from './constraints'

export class SolverConfig {
  constructor(
    readonly maxIterations = 20,
    readonly residualTolerance = 1e-4,
  ) {
    if (!Number.isInteger(maxIterations) || maxIterations < 1 || residualTolerance < 0)
      throw RangeError('Invalid solver settings')
  }
  static defaults() {
    return new SolverConfig()
  }
  withMaxIterations(n: number) {
    return new SolverConfig(n, this.residualTolerance)
  }
  withResidualTolerance(e: number) {
    return new SolverConfig(this.maxIterations, e)
  }
}
export interface SolverResult {
  iterations: number
  residual: number
  converged: boolean
}

export class Solver {
  static solve(config: SolverConfig, constraints: readonly Constraint[]): SolverResult {
    if (!constraints.length) return { iterations: 0, residual: 0, converged: true }
    let residual = 0
    for (let i = 1; i <= config.maxIterations; i++) {
      residual = 0
      for (const c of constraints) residual += c.project()
      if (residual <= config.residualTolerance) return { iterations: i, residual, converged: true }
    }
    return { iterations: config.maxIterations, residual, converged: false }
  }
}

// CircuitPhysicsAdapter.applyDragBatch groups by target, then gesture.
// Repeated samples coalesce. Distinct simultaneous pulls on one body tie.
export interface DragGesture {
  id: string
  anchor: AnchorPoint
  target: Vec2
  compliance?: number
}
export function lock(body: Body) {
  body.invMassR = 0
  body.invMassT = 0
}
export function pinRotation(body: Body, pivot: Vec2, radians: number) {
  body.position = pivot.add(body.position.sub(pivot).rotate(radians))
  body.angle += radians
  lock(body)
}
export function solveDragBatch(
  hard: readonly Constraint[],
  gestures: readonly DragGesture[],
  config = new SolverConfig(50),
): SolverResult {
  const byBody = new Map<Body, Map<string, DragGesture>>()
  for (const g of gestures) {
    if (!byBody.has(g.anchor.body)) byBody.set(g.anchor.body, new Map())
    byBody.get(g.anchor.body)!.set(g.id, g)
  }
  const pulls: SpringConstraint[] = []
  for (const [body, samples] of byBody) {
    if (samples.size > 1) {
      lock(body)
      continue
    }
    for (const { anchor, target, compliance } of samples.values()) {
      pulls.unshift(new SpringConstraint(anchor, target, compliance ?? 0.001))
    }
  }
  // SolveSession.solveWithLowPrioritySprings: lone soft pulls take one step.
  // In a constrained graph, polish the geometry after all mixed passes.
  if (!pulls.length) return Solver.solve(config, hard)
  if (!hard.length) {
    for (const c of pulls) c.project()
    return { iterations: 1, residual: 0, converged: true }
  }
  for (let i = 0; i < config.maxIterations; i++) {
    for (const c of pulls) c.project()
    for (const c of hard) c.project()
  }
  const result = Solver.solve(config, hard)
  return { ...result, iterations: config.maxIterations + result.iterations }
}
