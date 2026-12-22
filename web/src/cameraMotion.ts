import { Vector3 } from 'three'

// Integrate the velocity ramp in camera-local space. Looking around still
// changes heading immediately, including while coasting to a stop.
export class CameraMotion {
  private velocity = new Vector3()
  private goal = new Vector3()
  private remaining = 0
  private step = new Vector3()

  reset() {
    this.velocity.setScalar(0)
    this.goal.setScalar(0)
    this.remaining = 0
  }

  advance(x: number, z: number, dt: number, reduced: boolean) {
    if (this.goal.x !== x || this.goal.z !== z) {
      this.goal.set(x, 0, z)
      this.remaining = 0.1
    }
    if (reduced) this.remaining = 0
    if (!this.remaining) {
      this.velocity.copy(this.goal)
      return this.step.copy(this.goal).multiplyScalar(dt)
    }
    // Trapezoid over the ramp plus constant speed for any leftover time.
    const ramp = Math.min(dt, this.remaining)
    this.step.copy(this.velocity).multiplyScalar(ramp / 2)
    this.velocity.lerp(this.goal, ramp / this.remaining)
    this.remaining -= ramp
    return this.step.addScaledVector(this.velocity, dt - ramp / 2)
  }
}
