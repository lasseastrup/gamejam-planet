import { Quaternion, Vector3 } from 'three'
import type { Direction } from './catalog.ts'
import type { Colony } from './sim.ts'
import type { Patch } from './forage.ts'

export const reach = 0.145
export const beamSeconds = 0.95
const cruise = 1.08 // radians per real second
const front = new Vector3(0, 0, 1)
type Destination = Patch | { kind: 'hub' | 'flight'; at: Direction }

// Parallel transport the screen axes onto the saucer's tangent plane. A
// fixed north vector would reverse the controls when crossing either pole.
export class Pilot {
  readonly up = new Vector3()
  readonly heading = new Vector3()
  private velocity = new Vector3()
  private colony!: Colony
  target?: Destination
  charge = 0
  get throttle() {
    return this.velocity.length() / cruise
  }
  load(c: Colony) {
    this.stop()
    this.colony = c
    if (c.pilot) this.up.set(...c.pilot).normalize()
    else this.up.set(-0.36, -0.24, 0.9).normalize()
    this.heading
      .set(0.65, 0.76, 0)
      .applyQuaternion(new Quaternion().setFromUnitVectors(front, this.up))
      .normalize()
    c.pilot = this.up.toArray()
  }
  stop() {
    this.target = undefined
    this.velocity.setScalar(0)
    this.charge = 0
  }
  fly(to: Destination) {
    if (this.target === to || (to.kind === 'hub' && this.target?.kind === 'hub')) return
    this.stop()
    this.target = to
  }
  private move(tangent: Vector3, angle: number) {
    const axis = this.up.clone().cross(tangent).normalize()
    const turn = new Quaternion().setFromAxisAngle(axis, angle)
    this.heading.copy(tangent).normalize().applyQuaternion(turn)
    this.up.applyQuaternion(turn).normalize()
    this.velocity.applyQuaternion(turn)
    this.up.toArray(this.colony.pilot!)
  }
  advance(dt: number, camera: Quaternion, x = 0, y = 0) {
    if (dt <= 0) return
    const to = this.target
    if (x || y || !to) {
      if (to) this.stop()
      if (!x && !y && this.throttle < 0.002) {
        this.stop()
        return
      }
      const forward = front.clone().applyQuaternion(camera)
      const input = new Vector3(x, y, 0)
        .clampLength(0, 1)
        .applyQuaternion(camera)
        .applyQuaternion(new Quaternion().setFromUnitVectors(forward, this.up))
        .multiplyScalar(cruise)
      // Integrate the eased velocity, including the short braking distance.
      const k = x || y ? 10 : 18
      const ease = 1 - Math.exp(-dt * k)
      const step = this.velocity
        .clone()
        .sub(input)
        .multiplyScalar(ease / k)
        .addScaledVector(input, dt)
        .projectOnPlane(this.up)
      this.velocity.lerp(input, ease)
      if (step.lengthSq() > 1e-14) this.move(step, step.length())
      return
    }
    const goal = new Vector3(...to.at)
    const remaining = this.up.angleTo(goal) - (to.kind === 'flight' ? 0 : reach - 0.01)
    if (remaining > 1e-6) {
      const along = goal.projectOnPlane(this.up)
      if (along.lengthSq() < 1e-12) along.copy(this.heading) // antipodes
      this.velocity.copy(along).normalize().multiplyScalar(cruise)
      this.move(along, Math.min(remaining, cruise * dt))
      dt -= remaining / cruise
      if (dt < 0) return
    }
    if (to.kind === 'flight') {
      this.stop()
      return
    }
    this.velocity.setScalar(0)
    this.charge += dt / beamSeconds
    if (this.charge >= 1) {
      this.stop()
      return to
    }
  }
}
