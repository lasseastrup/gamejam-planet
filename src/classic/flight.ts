import { Euler, MathUtils, PerspectiveCamera, Quaternion, Vector3 } from 'three'
import type { OrbitCamera } from './orbit.ts'

export const smooth = (t: number) => t * t * (3 - 2 * t)
const tilt = 0.54

// Distances are in planet radii. Keep the routes inclined to the eye so
// the inner and outer arcs move past each other at different rates.
export function layout(w: number, h: number, count: number) {
  const portrait = w < h
  const fit = 1 / Math.min(1.48, 1 + 0.16 * Math.max(0, count - 5))
  const radius = Math.max(
    18,
    Math.min(w * (portrait ? 0.084 : 0.053), h * (h < 520 ? 0.069 : portrait ? 0.058 : 0.079), 98) * fit,
  )
  const focal = Math.max(w, h) * 1.6
  const depth = focal / radius
  const phases = portrait ? [Math.PI, 0.78, -0.84, 2.14, -1.95] : [3.34, 0.4, -0.79, 2.42, -2.14]
  const paths = Array.from({ length: count }, (_, i) => {
    const scale = (i < 5 ? (portrait ? 0.53 + i * 0.115 : 0.36 + i * 0.16) : 1 + 0.16 * (i - 4)) * fit
    const rx = (w * (portrait ? 0.36 : 0.414) * scale) / radius
    const ry = (h * (h < 520 ? 0.33 : portrait ? 0.34 : 0.37) * scale) / radius
    const phase = phases[i] ?? [0, -1.23, Math.PI, 0.91, -2.61, 2.14][(i - 5) % 6]
    const point = (angle: number) => {
      const y = -ry * Math.sin(angle)
      return new Vector3(rx * Math.cos(angle), y, -y * tilt)
    }
    return { rx, ry, point, center: point(phase) }
  })
  return { paths, focal, depth, w, h }
}
export type Layout = ReturnType<typeof layout>

// Start with exactly the local camera's pixel focal length and principal
// point. Pull back exponentially, easing sideways as the star comes into view.
export class Flight {
  readonly camera = new PerspectiveCamera()
  readonly local = new PerspectiveCamera()
  // Compress long orbital distances as the system comes into view. The
  // bodies keep their unit radii and share the same perspective throughout.
  spread = 1
  private focus = new Vector3()
  private center = new Vector3()
  position(point: Vector3) {
    return this.center.set(point.x * this.spread, point.y * this.spread, point.z)
  }
  private offset = new Vector3()
  private turn = new Euler(0, 0, 0, 'YXZ')
  private inverse = new Quaternion()
  frame(
    system: Layout,
    id: number,
    orbit: OrbitCamera,
    centerY: number,
    t: number,
    yaw: number,
    pitch: number,
    pan: { x: number; y: number },
  ) {
    const { w, h, paths, depth, focal } = system
    const cam = this.camera
    const at = paths[id].center
    const near = orbit.position.length()
    const start = orbit.radius * Math.sqrt(near * near - 1)
    const f = start * (focal / start) ** t
    const distance = near * (depth / near) ** t
    this.spread = 1 + (1 - t) ** 3 * Math.max(2.6, (1.3 * w) / h, (1.3 * h) / w)
    // Pan in screen space, so even the outermost world stays in frame.
    this.focus.copy(this.position(at)).addScaledVector(at, (-t * distance * focal) / (f * depth))
    this.turn.set(pitch * t, yaw * t, 0)
    cam.quaternion.setFromEuler(this.turn)
    cam.position.set(0, 0, distance).applyQuaternion(cam.quaternion).add(this.focus)
    cam.aspect = w / h
    cam.fov = MathUtils.radToDeg(2 * Math.atan(h / (2 * f)))
    cam.near = 0.05
    cam.far = Math.max(160, depth * 2 + paths.at(-1)!.ry * 2)
    cam.updateProjectionMatrix()
    // CSS coordinates descend from the upper left.
    cam.projectionMatrix.elements[8] = (-2 * pan.x * t) / w
    cam.projectionMatrix.elements[9] = (2 * MathUtils.lerp(centerY, h * 0.476 + pan.y, t)) / h - 1
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
    cam.updateMatrixWorld()
    this.inverse.copy(cam.quaternion).invert()
    return f
  }
  // The planet shaders and shadow maps work in planet-local coordinates.
  // Rebase the same camera for each world, preserving projection and depth.
  relativeTo(center: Vector3, rotation: Quaternion) {
    const cam = this.local
    cam.copy(this.camera, false)
    cam.position.sub(center).applyQuaternion(rotation)
    cam.quaternion.premultiply(rotation)
    cam.updateMatrixWorld()
    return cam
  }
  project(point: Vector3, system: Layout, focal: number) {
    const p = this.offset.copy(point).sub(this.camera.position).applyQuaternion(this.inverse)
    const depth = -p.z
    p.applyMatrix4(this.camera.projectionMatrix)
    return {
      x: ((1 + p.x) * system.w) / 2,
      y: ((1 - p.y) * system.h) / 2,
      radius: focal / Math.sqrt(Math.max(1, depth * depth - 1)),
      depth,
    }
  }
}
