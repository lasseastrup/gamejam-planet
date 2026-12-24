/** Pictures with more than one person in them. */
import * as T from 'three'
import { clamp, lerp } from '../core/util'
import type { Game } from '../game'
import type { Living } from '../render/living'
import { skip } from '../play/day'
import type { Place } from '../play/place'
import type { Thing } from '../play/thing'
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

/** Set the time of day somewhere at once, without a night going by. */
export const noonish = skip
/** The time of day at which the sun stands this high over a spot; or as near as it gets there. */
export const sunny = (p: Place, dir: T.Vector3, want = 0.5) => {
  const was = p.living.phase
  let best = 0.36,
    off = 9
  for (let i = 0; i < 50; i++) {
    p.living.phase = Math.floor(was) + i / 50
    f.copy(dir).transformDirection(ground(p).matrixWorld)
    const miss = Math.abs(-f.dot(x.copy(p.position).normalize()) - want)
    if (miss < off - 1e-4) {
      off = miss
      best = i / 50
    }
  }
  p.living.phase = was
  ground(p)
  return best
}
/** The same, unless there is light on it as it is. */
export const daylit = (p: Place, dir: T.Vector3, want = 0.5) =>
  -f.copy(dir).transformDirection(ground(p).matrixWorld).dot(x.copy(p.position).normalize()) > 0.3
    ? undefined
    : sunny(p, dir, want)
/** The time of day at which somebody is looking at that. */
export const turnedTo = (p: Place, at: T.Vector3) => {
  const was = p.living.phase
  let best = 0.36,
    off = -9
  for (let i = 0; i < 90; i++) {
    p.living.phase = Math.floor(was) + i / 90
    const k = facing(p, f).dot(x.copy(at).sub(p.position).normalize())
    if (k > off) {
      off = k
      best = i / 90
    }
  }
  p.living.phase = was
  ground(p)
  return best
}
export interface Low {
  /** How far round from the light, in radians. */
  turn?: number
  /** In its own heights: how far away, how high up, and how far up it to look. */
  dist?: number
  low?: number
  look?: number
  /** Look past it, to the side. */
  past?: number
  fov?: number
  soft?: number
  /** Coming closer, per second. */
  creep?: number
}
/** Standing on the ground somewhere, `turn` round from the light: where the camera is, and what is to the right of the picture. In planet space. */
export const lit = (p: Place, dir: T.Vector3, turn = 0.7) => {
  const front = ground(p).worldToLocal(new T.Vector3())
  front.addScaledVector(dir, -front.dot(dir)).normalize()
  const side = new T.Vector3().crossVectors(dir, front)
  front.multiplyScalar(Math.cos(turn)).addScaledVector(side, Math.sin(turn))
  return { front, right: side.crossVectors(dir, front) }
}
const c = new T.Vector3(),
  line = new T.Vector3()
/** How much is in the way between there and there, in planet space. Right in front of the lens is worst. */
const crowd = (p: Place, at: T.Vector3, to: T.Vector3, but: Thing[]) => {
  line.copy(to).sub(at)
  const long = line.lengthSq()
  let sum = 0
  const count = (r: number) => {
    const k = clamp(x.copy(c).sub(at).dot(line) / long)
    const gap = x.copy(at).addScaledVector(line, k).distanceTo(c) / r
    // What is under water is not in the way.
    if (gap < 1 && c.length() + r * 0.7 > p.living.seaRadius(x.copy(c).normalize()))
      sum += (1 - gap) * (2 - k)
  }
  for (const t of p.things) {
    if (but.includes(t) || t.state === 'gone') continue
    c.copy(t.pos).addScaledVector(t.dir, t.size * 0.5)
    count(t.size * 0.65)
  }
  for (const wild of p.living.data.props.sets)
    for (let i = 0; i < wild.count; i++) {
      const s = wild.scales[i]
      c.fromArray(wild.positions, i * 3).addScaledVector(f.fromArray(wild.ups, i * 3), s * 0.5)
      count(s * 0.65)
    }
  return sum
}
/** How far round to go for a clear view, starting from where one would like to be. A view is a place to stand, and a place to look at. */
export const clear = (
  p: Place,
  want: number,
  but: Thing[],
  views: (turn: number) => [T.Vector3, T.Vector3][],
) => {
  let best = want,
    least = 99
  for (let i = 0; i < 17; i++) {
    const turn = want + Math.ceil(i / 2) * (i % 2 ? 0.24 : -0.24)
    let bad = Math.abs(turn - want) * 0.12
    for (const [at, to] of views(turn)) bad += crowd(p, at, to, but)
    if (bad > least - 1e-6) continue
    least = bad
    best = turn
  }
  return best
}
/** Something that stands on the ground, from about its own height, with the light coming in from one side. */
export const star = (p: Place, t: Thing, o: Low = {}) => {
  let since = -1,
    turn = 0
  return (): Pose => {
    if (since < 0) {
      since = p.game.time
      const low = (k: number) => t.pos.clone().addScaledVector(t.dir, k * t.size)
      turn = clear(p, o.turn ?? 0.7, [t], (turn) => [
        [
          low(o.low ?? 0.35).addScaledVector(lit(p, t.dir, turn).front, (o.dist ?? 2.6) * t.size),
          low(o.look ?? 0.55),
        ],
      ])
    }
    const g = ground(p),
      s = t.size * p.living.size
    const up = t.dir.clone().transformDirection(g.matrixWorld)
    const foot = g.localToWorld(t.pos.clone())
    const { front, right } = lit(p, t.dir, turn)
    front.transformDirection(g.matrixWorld)
    right.transformDirection(g.matrixWorld)
    const away = (o.dist ?? 2.6) * Math.exp(-(o.creep ?? 0.05) * (p.game.time - since))
    const at = foot.clone().addScaledVector(front, away * s).addScaledVector(up, (o.low ?? 0.35) * s) // prettier-ignore
    const to = foot.clone().addScaledVector(up, (o.look ?? 0.55) * s).addScaledVector(right, (o.past ?? 0) * s) // prettier-ignore
    return {
      at,
      to,
      up,
      fov: o.fov ?? 36,
      aperture: (o.soft ?? 0.1) * s,
      focus: Math.max(0.02, at.distanceTo(foot.addScaledVector(up, 0.5 * s)) - 0.3 * s),
    }
  }
}
