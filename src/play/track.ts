/** Camera moves, written down as pictures at given times and joined up smoothly. */
import * as T from 'three'
import { clamp, wrap } from '../core/util'
import type { XYZ } from '../render/kit'
import type { Film } from './rig'

export interface Key {
  t: number
  at: XYZ
  to: XYZ
  fov?: number
}

/** Goes through every point at the time it says, without stopping. */
export class Track {
  private keys: Key[]
  constructor(keys: Key[]) {
    this.keys = keys
  }
  get time() {
    return this.keys[this.keys.length - 1].t
  }
  private tangent(i: number, f: (k: Key) => number) {
    const k = this.keys,
      a = k[Math.max(0, i - 1)],
      b = k[Math.min(k.length - 1, i + 1)]
    return (f(b) - f(a)) / Math.max(1e-6, b.t - a.t)
  }
  private value(i: number, u: number, f: (k: Key) => number) {
    const a = this.keys[i],
      b = this.keys[i + 1],
      h = b.t - a.t
    const u2 = u * u,
      u3 = u2 * u
    return (
      f(a) * (2 * u3 - 3 * u2 + 1) +
      this.tangent(i, f) * h * (u3 - 2 * u2 + u) +
      f(b) * (3 * u2 - 2 * u3) +
      this.tangent(i + 1, f) * h * (u3 - u2)
    )
  }
  sample(t: number, o: Film) {
    const k = this.keys
    t = clamp(t, k[0].t, this.time)
    let i = 0
    while (i < k.length - 2 && t > k[i + 1].t) i++
    const u = (t - k[i].t) / (k[i + 1].t - k[i].t)
    for (const [n, c] of (['x', 'y', 'z'] as const).entries()) {
      o.at[c] = this.value(i, u, (q) => q.at[n])
      o.to[c] = this.value(i, u, (q) => q.to[n])
    }
    o.fov = this.value(i, u, (q) => q.fov ?? 42)
    return o
  }
}

export interface Pose {
  at: T.Vector3
  to: T.Vector3
  fov: number
  aperture?: number
  focus?: number
  /** Which way is up, when it is not up. */
  up?: T.Vector3
}
const Y = new T.Vector3(0, 1, 0)
const polar = (v: T.Vector3) => ({ a: Math.atan2(v.x, v.z), r: Math.hypot(v.x, v.z), y: v.y })
const soft = (t: number) => t * t * t * (t * (6 * t - 15) + 10)

/** A camera on a crane, with the sun as its middle: it goes round her, never through her. */
export class Crane {
  private from: Pose = { at: new T.Vector3(0, 0, 1), to: new T.Vector3(), fov: 40 }
  private goal: Pose | (() => Pose) = this.from
  private t = 1
  private time = 1
  private sway = 0
  /** How much it breathes. */
  loose = 1

  constructor(readonly film: Film) {}

  cut(p: Pose | (() => Pose)) {
    this.goal = p
    this.t = 1
    this.update(0)
  }
  go(p: Pose | (() => Pose), seconds: number) {
    this.from = { at: this.film.at.clone(), to: this.film.to.clone(), fov: this.film.fov }
    this.goal = p
    this.t = 0
    this.time = seconds
  }
  get there() {
    return this.t >= 1
  }
  update(dt: number) {
    this.sway += dt
    this.t = Math.min(1, this.t + dt / this.time)
    const f = this.film,
      g = typeof this.goal === 'function' ? this.goal() : this.goal
    if (this.t < 1) {
      const k = soft(this.t),
        a = polar(this.from.at),
        b = polar(g.at)
      const turn = a.a + wrap(b.a - a.a) * k,
        r = a.r + (b.r - a.r) * k
      f.at.set(Math.sin(turn) * r, a.y + (b.y - a.y) * k, Math.cos(turn) * r)
      f.to.lerpVectors(this.from.to, g.to, k)
      f.fov = this.from.fov + (g.fov - this.from.fov) * k
    } else {
      f.at.copy(g.at)
      f.to.copy(g.to)
      f.fov = g.fov
    }
    f.up.copy(g.up ?? Y)
    f.aperture = g.aperture
    f.focus = g.focus
    const s = this.sway,
      d = f.at.distanceTo(f.to) * 0.006 * this.loose
    f.at.x += Math.sin(s * 0.7) * d
    f.at.y += Math.sin(s * 0.53 + 1) * d
    f.at.z += Math.sin(s * 0.61 + 2) * d
  }
}
