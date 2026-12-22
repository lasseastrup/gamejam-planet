/** Pictures with more than one person in them. */
import * as T from 'three'
import { clamp, lerp } from '../core/util'
import type { Game } from '../game'
import type { Living } from '../render/living'
import type { Pose } from '../play/track'

/** Anybody who can have their picture taken. */
export interface Sitter {
  readonly game: Game
  readonly living: Living
  readonly position: T.Vector3
}
const Y = new T.Vector3(0, 1, 0)
const f = new T.Vector3(),
  x = new T.Vector3()
/** Which way somebody is looking, in the world. */
export const facing = (p: Sitter, o = new T.Vector3()) =>
  o.set(0, 0, 1).transformDirection(ground(p).matrixWorld)
/** The ground under somebody, where it is now, even if the time of day was changed a moment ago. */
export const ground = (p: Sitter) => {
  p.living.turn()
  p.living.ground.updateWorldMatrix(true, false)
  return p.living.ground
}
export interface Close {
  /** In radii of whoever it is. */
  dist?: number
  side?: number
  up?: number
  /** Look this far below them, which leaves room for the words. */
  drop?: number
  /** Look past them, sideways. */
  past?: number
  fov?: number
  /** Depth of field; 0 is none. */
  soft?: number
}
/** What a portrait gets unless it says otherwise: a sharp face, and whoever is behind it as soft lights. */
const PORTRAIT = 0.13
/** Face to face, wherever they are hanging and however big they are. */
export const close =
  (p: Sitter, o: Close = {}) =>
  (): Pose => {
    const s = p.living.size
    facing(p, f)
    x.crossVectors(Y, f).normalize()
    const at = p.position.clone().addScaledVector(f, (o.dist ?? 3.3) * s).addScaledVector(x, (o.side ?? 0) * s).addScaledVector(Y, (o.up ?? 0.12) * s) // prettier-ignore
    return {
      at,
      to: p.position
        .clone()
        .addScaledVector(Y, -(o.drop ?? 0.3) * s)
        .addScaledVector(x, (o.past ?? 0) * s),
      fov: o.fov ?? 38,
      aperture: (o.soft ?? PORTRAIT) * s,
      focus: Math.max(0.05, at.distanceTo(p.position) - 0.9 * s),
    }
  }
export const pose = (at: [number, number, number], to: [number, number, number], fov = 40): Pose => ({
  at: new T.Vector3(...at),
  to: new T.Vector3(...to),
  fov,
})

type XYZ = [number, number, number]
/** A camera position measured from the end of somebody's nose: angles, and distances in their own radii. */
export interface Around {
  yaw?: number
  pitch?: number
  dist?: number
  /** What to look at: sideways, up, and towards us. */
  aim?: XYZ
  fov?: number
  /** Depth of field; 0 is none. From close by there is a little unless you say so. */
  soft?: number
  /** What is sharp, in radii in front of the middle of them. */
  sharp?: number
}
/** Round somebody, drifting from one position to another and then staying there. */
export const around = (p: Sitter, a: Around, b: Around = a, seconds = 1) => {
  let since = -1
  const usual = Math.min(a.dist ?? 3.3, b.dist ?? a.dist ?? 3.3) < 3.9 ? PORTRAIT : 0
  return (): Pose => {
    if (since < 0) since = p.game.time
    const u = clamp((p.game.time - since) / seconds)
    // Moving from the first frame, and slowing down at the end.
    const k = 1 - (1 - u) ** 1.5
    const mix = (x: number, y = x) => lerp(x, y, k)
    const s = p.living.size
    const yaw = mix(a.yaw ?? 0, b.yaw),
      pitch = mix(a.pitch ?? 0.05, b.pitch),
      dist = mix(a.dist ?? 3.3, b.dist)
    const A = a.aim ?? [0, -0.25, 0],
      B = b.aim ?? A
    facing(p, f).setY(0).normalize()
    x.crossVectors(Y, f).normalize()
    const from = (r: number, u_: number, o: number) =>
      p.position.clone().addScaledVector(x, r * s).addScaledVector(Y, u_ * s).addScaledVector(f, o * s) // prettier-ignore
    const c = Math.cos(pitch)
    const at = from(Math.sin(yaw) * c * dist, Math.sin(pitch) * dist, Math.cos(yaw) * c * dist)
    const soft = mix(a.soft ?? usual, b.soft)
    return {
      at,
      to: from(mix(A[0], B[0]), mix(A[1], B[1]), mix(A[2], B[2])),
      fov: mix(a.fov ?? 38, b.fov),
      aperture: soft * s,
      focus: Math.max(0.05, at.distanceTo(p.position) - mix(a.sharp ?? 0.9, b.sharp) * s),
    }
  }
}
