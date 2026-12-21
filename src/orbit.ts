import { MathUtils, PerspectiveCamera, Quaternion, Vector3 } from 'three'
import type { Direction } from './catalog.ts'

const right = new Vector3(1, 0, 0)
const up = new Vector3(0, 1, 0)
const back = new Vector3(0, 0, 1)
const step = new Quaternion()

// Tinyplanet's GlobeControls, adapted to share gestures with construction.
// The camera frame carries its own up direction through both poles.
export class OrbitCamera extends PerspectiveCamera {
  private yaw = 0
  private pitch = 0
  private goal?: Quaternion
  private magnification = 1
  private desiredZoom = 1
  private baseRadius = 1
  private focalLengthPx = 1

  constructor() {
    super(26, 1, 0.05, 30)
  }

  get radius() {
    return this.baseRadius * this.magnification
  }

  frame(radius: number, side: number) {
    this.baseRadius = radius
    this.focalLengthPx = side / (2 * Math.tan(MathUtils.degToRad(this.fov * 0.5)))
    this.applyPose()
  }

  private applyPose() {
    // Match the projected silhouette of a unit sphere, even during a dolly.
    const distance = Math.hypot(1, this.focalLengthPx / this.radius)
    this.position.copy(back).applyQuaternion(this.quaternion).multiplyScalar(distance)
    this.up.copy(up).applyQuaternion(this.quaternion)
    this.updateMatrixWorld()
  }

  stop() {
    this.goal = undefined
    this.yaw = this.pitch = 0
    this.desiredZoom = this.magnification
  }

  resetZoom() {
    this.stop()
    this.desiredZoom = 1
  }

  home(instant = false) {
    this.resetZoom()
    if (instant) {
      this.quaternion.identity()
      this.magnification = 1
      this.applyPose()
    } else this.goal = new Quaternion()
  }

  focusOn(at: Direction) {
    this.stop()
    const from = this.position.clone().normalize()
    this.goal = new Quaternion().setFromUnitVectors(from, new Vector3(...at)).multiply(this.quaternion)
  }

  orbit(dx: number, dy: number, height: number) {
    this.goal = undefined
    const scale = (Math.PI * 2 * 0.55) / Math.max(1, height)
    this.yaw -= dx * scale
    this.pitch -= dy * scale
  }

  dolly(factor: number) {
    const requested = this.desiredZoom * factor
    const leave = requested < 0.6 || (this.desiredZoom <= 0.7 && factor < 1)
    this.desiredZoom = MathUtils.clamp(requested, 0.7, 1.3)
    return leave
  }

  advance(dt: number, follow?: Vector3) {
    // Following only while steering leaves the camera completely independent
    // when the player drags the globe or dispatches the ship to a plant.
    if (follow) {
      this.yaw = this.pitch = 0
      this.goal = new Quaternion()
        .setFromUnitVectors(this.position.clone().normalize(), follow)
        .multiply(this.quaternion)
    }
    if (!this.goal && !this.yaw && !this.pitch && this.desiredZoom === this.magnification) return false
    // Tinyplanet applies 7% of the remaining move per frame. Normalize to 60 Hz.
    const f = 1 - 0.93 ** (60 * dt)
    if (this.goal) {
      this.quaternion.slerp(this.goal, 1 - Math.exp(-9 * dt))
      if (this.quaternion.angleTo(this.goal) < 0.0001) {
        this.quaternion.copy(this.goal)
        this.goal = undefined
      }
    } else {
      // Post-multiplying turns about camera-local axes, including after a roll.
      this.quaternion.multiply(step.setFromAxisAngle(up, this.yaw * f))
      this.quaternion.multiply(step.setFromAxisAngle(right, this.pitch * f)).normalize()
      this.yaw *= 1 - f
      this.pitch *= 1 - f
      if (Math.abs(this.yaw) < 1e-6) this.yaw = 0
      if (Math.abs(this.pitch) < 1e-6) this.pitch = 0
    }
    this.magnification *= (this.desiredZoom / this.magnification) ** f
    if (Math.abs(this.desiredZoom - this.magnification) < 0.0001) this.magnification = this.desiredZoom
    this.applyPose()
    return true
  }
}
