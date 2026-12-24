/** Small maths shared by everything that moves. */
export const TAU = Math.PI * 2
export const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x)
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
/** Wrap into [-PI, PI). */
export const wrap = (a: number) => {
  a = (a + Math.PI) % TAU
  return a < 0 ? a + Math.PI : a - Math.PI
}
export const mod = (a: number, n: number) => ((a % n) + n) % n
/** Frame-rate independent approach: the fraction to move this frame at `rate` per second. */
export const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt)
/** So many a second, however quick the screen is. Says how many that makes this time. */
export const drip = () => {
  let due = 0
  return (rate: number, dt: number) => {
    due += rate * dt
    const n = Math.floor(due)
    due -= n
    return n
  }
}

export type Ease = (t: number) => number
export const io: Ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
/** The same, but never as fast. */
export const steady: Ease = (t) => t * t * t * (t * (6 * t - 15) + 10)
export const out: Ease = (t) => 1 - (1 - t) ** 3
export const into: Ease = (t) => t * t * t
export const linear: Ease = (t) => t
export const back: Ease = (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2
export const elastic: Ease = (t) =>
  t <= 0 ? 0 : t >= 1 ? 1 : 2 ** (-10 * t) * Math.sin(((t * 10 - 0.75) * TAU) / 3) + 1
export const bounce: Ease = (t) => {
  const n = 7.5625,
    d = 2.75
  if (t < 1 / d) return n * t * t
  if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75
  if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375
  return n * (t -= 2.625 / d) * t + 0.984375
}

/** A damped spring on one number. Snappy by default, with a little life in it. */
export class Spring {
  v = 0
  x: number
  to: number
  k: number
  c: number
  constructor(x = 0, stiffness = 180, damping = 0.62) {
    this.x = this.to = x
    this.k = stiffness
    this.c = 2 * damping * Math.sqrt(stiffness)
  }
  step(dt: number) {
    // Two half steps keep stiff springs stable at low frame rates.
    const n = Math.max(1, Math.ceil(dt / 0.008))
    const h = dt / n
    for (let i = 0; i < n; i++) {
      this.v += ((this.to - this.x) * this.k - this.v * this.c) * h
      this.x += this.v * h
    }
    return this.x
  }
  set(x: number) {
    this.x = this.to = x
    this.v = 0
  }
  kick(v: number) {
    this.v += v
  }
}

/** Deterministic hash noise in [0, 1). */
export const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return s - Math.floor(s)
}
/** Smooth 1D noise in [-1, 1]. */
export const wander = (t: number, seed = 0) => {
  const i = Math.floor(t),
    f = t - i
  const u = f * f * (3 - 2 * f)
  return lerp(hash(i + seed * 57.3), hash(i + 1 + seed * 57.3), u) * 2 - 1
}
export const pick = <T>(list: readonly T[], r = Math.random()): T =>
  list[Math.floor(r * list.length) % list.length]
