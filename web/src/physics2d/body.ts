// TypeScript counterpart of com.minecart.physics.{Vec2,Body,AnchorPoint}.
export class Vec2 {
  static readonly ZERO = new Vec2(0, 0)
  constructor(
    readonly x: number,
    readonly y: number,
  ) {}
  add(v: Vec2) {
    return new Vec2(this.x + v.x, this.y + v.y)
  }
  sub(v: Vec2) {
    return new Vec2(this.x - v.x, this.y - v.y)
  }
  scale(s: number) {
    return new Vec2(this.x * s, this.y * s)
  }
  dot(v: Vec2) {
    return this.x * v.x + this.y * v.y
  }
  cross(v: Vec2) {
    return this.x * v.y - this.y * v.x
  }
  perpendicular() {
    return new Vec2(-this.y, this.x)
  }
  lengthSquared() {
    return this.dot(this)
  }
  length() {
    return Math.sqrt(this.lengthSquared())
  }
  normalised() {
    const d = this.length()
    return d === 0 ? Vec2.ZERO : new Vec2(this.x / d, this.y / d)
  }
  rotate(angleOrCos: number, sine?: number) {
    const cos = sine === undefined ? Math.cos(angleOrCos) : angleOrCos
    const sin = sine ?? Math.sin(angleOrCos)
    return new Vec2(this.x * cos - this.y * sin, this.x * sin + this.y * cos)
  }
  equals(other: Vec2) {
    return Object.is(this.x, other.x) && Object.is(this.y, other.y)
  }
}

export class Body {
  private centre: Vec2
  private massT = 0
  private massR = 0
  constructor(
    readonly id: unknown,
    position: Vec2,
    public angle: number,
    public rotationPivot: Vec2,
    invMassT: number,
    invMassR: number,
  ) {
    if (id == null) throw TypeError('Missing body id')
    this.centre = position
    this.invMassT = invMassT
    this.invMassR = invMassR
  }
  static free(id: unknown, p: Vec2) {
    return new Body(id, p, 0, p, 1, 1)
  }
  static locked(id: unknown, p: Vec2) {
    return new Body(id, p, 0, p, 0, 0)
  }
  static oriented(id: unknown, p: Vec2) {
    return new Body(id, p, 0, p, 1, 0)
  }
  static pivoted(id: unknown, p: Vec2, pivot: Vec2) {
    return new Body(id, p, 0, pivot, 0, 1)
  }
  get position() {
    return this.centre
  }
  set position(p: Vec2) {
    this.centre = p
    this.rotationPivot = p
  }
  get invMassT() {
    return this.massT
  }
  set invMassT(w: number) {
    if (w < 0) throw RangeError('Negative inverse translational mass')
    this.massT = w
  }
  get invMassR() {
    return this.massR
  }
  set invMassR(w: number) {
    if (w < 0) throw RangeError('Negative inverse rotational inertia')
    this.massR = w
  }
  translate(delta: Vec2) {
    if (!this.massT) return
    const offset = delta.scale(this.massT)
    this.centre = this.centre.add(offset)
    this.rotationPivot = this.rotationPivot.add(offset)
  }
  rotate(radians: number) {
    if (!this.massR) return
    const effective = radians * this.massR
    this.angle += effective
    const offset = this.centre.sub(this.rotationPivot)
    if (offset.lengthSquared() !== 0) this.centre = this.rotationPivot.add(offset.rotate(effective))
  }
  localToWorld(local: Vec2) {
    return this.centre.add(local.rotate(this.angle))
  }
  equals(other: Body) {
    return this.id === other.id
  }
}

export class AnchorPoint {
  constructor(
    readonly body: Body,
    readonly localOffset: Vec2,
  ) {}
  static atCentre(body: Body) {
    return new AnchorPoint(body, Vec2.ZERO)
  }
  worldPosition() {
    return this.body.localToWorld(this.localOffset)
  }
}
