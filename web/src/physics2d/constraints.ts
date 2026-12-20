import { AnchorPoint, Vec2 } from './body'

export interface Constraint {
  /** Projects one step, returning the absolute residual before the projection. */
  project(): number
  residual(): number
}

const epsilon = 1e-12

// ConstraintSupport.project. Inertias are applied by Body.translate/rotate.
// EdgePivotConstraint uses the same Jacobian with equal midpoint gradients.
function projectPair(a: AnchorPoint, b: AnchorPoint, n: Vec2, c: number, midpoint = false) {
  const A = a.body,
    B = b.body
  const crossA = a.worldPosition().sub(A.rotationPivot).cross(n)
  const crossB = b.worldPosition().sub(B.rotationPivot).cross(n)
  const w =
    (midpoint ? 0.25 : 1) *
    (A.invMassT + A.invMassR * crossA * crossA + B.invMassT + B.invMassR * crossB * crossB)
  if (w === 0) return
  const lambda = -c / w
  const da = midpoint ? 0.5 * lambda : -lambda
  const db = midpoint ? 0.5 * lambda : lambda
  A.translate(n.scale(da))
  B.translate(n.scale(db))
  A.rotate(da * crossA)
  B.rotate(db * crossB)
}

export class DistanceConstraint implements Constraint {
  constructor(
    readonly anchorA: AnchorPoint,
    readonly anchorB: AnchorPoint,
    readonly restLength: number,
  ) {
    if (restLength < 0) throw RangeError('Negative distance')
  }
  static atCurrentLength(a: AnchorPoint, b: AnchorPoint) {
    return new DistanceConstraint(a, b, b.worldPosition().sub(a.worldPosition()).length())
  }
  project() {
    const d = this.anchorB.worldPosition().sub(this.anchorA.worldPosition())
    const len = d.length()
    if (len < epsilon) return this.restLength
    const c = len - this.restLength
    if (Math.abs(c) < epsilon) return 0
    projectPair(this.anchorA, this.anchorB, d.scale(1 / len), c)
    return Math.abs(c)
  }
  residual() {
    return Math.abs(this.anchorB.worldPosition().sub(this.anchorA.worldPosition()).length() - this.restLength)
  }
}

// The Java pin joint uses exactly the zero-rest-length distance projection.
export class PinJointConstraint extends DistanceConstraint {
  constructor(a: AnchorPoint, b: AnchorPoint) {
    super(a, b, 0)
  }
}

export class EdgeOrientationConstraint implements Constraint {
  readonly normal: Vec2
  constructor(
    readonly anchorA: AnchorPoint,
    readonly anchorB: AnchorPoint,
    direction: Vec2,
  ) {
    if (direction.lengthSquared() < epsilon) throw RangeError('Orientation must be nonzero')
    this.normal = direction.normalised().perpendicular()
  }
  private error() {
    return this.anchorB.worldPosition().sub(this.anchorA.worldPosition()).dot(this.normal)
  }
  project() {
    const c = this.error()
    if (Math.abs(c) < epsilon) return 0
    projectPair(this.anchorA, this.anchorB, this.normal, c)
    return Math.abs(c)
  }
  residual() {
    return Math.abs(this.error())
  }
}

export class EdgePivotConstraint implements Constraint {
  constructor(
    readonly anchorA: AnchorPoint,
    readonly anchorB: AnchorPoint,
    readonly pivot: Vec2,
  ) {}
  private error(apply: boolean) {
    const a = this.anchorA.worldPosition(),
      b = this.anchorB.worldPosition()
    const edge = b.sub(a)
    if (edge.lengthSquared() < epsilon) return 0
    const normal = edge.normalised().perpendicular()
    const c = a.add(b).scale(0.5).sub(this.pivot).dot(normal)
    if (apply) {
      if (Math.abs(c) < epsilon) return 0
      projectPair(this.anchorA, this.anchorB, normal, c, true)
    }
    return Math.abs(c)
  }
  project() {
    return this.error(true)
  }
  residual() {
    return this.error(false)
  }
}

export class SpringConstraint implements Constraint {
  private lambda = 0
  constructor(
    readonly anchor: AnchorPoint,
    public target: Vec2,
    readonly compliance: number,
  ) {
    if (compliance < 0) throw RangeError('Negative spring compliance')
  }
  resetAccumulator() {
    this.lambda = 0
  }
  project() {
    const pos = this.anchor.worldPosition()
    const delta = pos.sub(this.target)
    const d = delta.length()
    if (d < epsilon) return 0
    const axis = delta.scale(1 / d)
    const b = this.anchor.body
    const cross = pos.sub(b.rotationPivot).cross(axis)
    const denom = b.invMassT + b.invMassR * cross * cross + this.compliance
    if (denom === 0) return d
    const step = (-d - this.compliance * this.lambda) / denom
    this.lambda += step
    b.translate(axis.scale(step))
    b.rotate(step * cross)
    return d
  }
  residual() {
    return this.anchor.worldPosition().sub(this.target).length()
  }
}
