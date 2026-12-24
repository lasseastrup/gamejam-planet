/**
 * What fingers mean. A mouse can point at something before anything is done about it. A finger cannot: the first anybody
 * hears of it, it has already landed on something, and it is in the way. So it says what it wants by what it does next.
 *
 *   It moves, and it is looking round, whatever happened to be underneath.
 *   It stays, and it is taking hold of what it landed on.
 *   It leaves again, and that was a tap.
 *
 * Nothing in here knows about screens or worlds, so it can be tested without any.
 */

/** Nobody can hold a finger perfectly still. In the pixels of a page, like everything else here. */
export const STILL = 10
/** Further out than this it might be on its way somewhere, so for the time being it is not staying. */
const WOBBLE = 6
/** Seconds. Anybody who stays longer than this on nothing in particular was not tapping it. */
const TAP = 0.5
/** And this is a tap, even on something that comes along at once. */
const QUICK = 0.28
/** Fast enough to have been thrown. Pixels a second. */
export const THROWN = 900

export interface Told {
  /** One has landed. How long must it stay before it has taken hold? 0 is at once, Infinity is never. */
  land(): number
  /** It has taken hold. */
  grab(): void
  /** What it has hold of should come along. */
  lead(): void
  /** It has let go. `carried` if it has been anywhere in the meantime, `quick` if it was hardly here. */
  drop(carried: boolean, quick: boolean): void
  /** It came, and it went. */
  tap(): void
  /** It was only passing. */
  pass(): void
  /** Something else wanted the screen. Nobody meant anything by it. */
  lose(): void
  turn(dx: number, dy: number): void
  /** It was still moving when it left. Pixels a second. */
  fling(vx: number, vy: number): void
  /** Two of them, further apart or closer together. */
  pinch(by: number): void
}

export class Fingers {
  mode: 'none' | 'stay' | 'hold' | 'look' = 'none'
  /** Where the one that matters is, or the middle, if there are two. */
  x = 0
  y = 0
  /** How far it has been from where it landed, at most. */
  far = 0
  private readonly all = new Map<number, { x: number; y: number }>()
  private first = -1
  private fromX = 0
  private fromY = 0
  private age = 0
  private stayed = 0
  private need = 0
  private gap = 0
  /** Nothing has happened yet that a tap would not do. */
  private brief = false
  /** The last few places it has been, for how fast it was going when it left. */
  private trail: { x: number; y: number; at: number }[] = []

  private readonly to: Told

  constructor(to: Told) {
    this.to = to
  }

  get count() {
    return this.all.size
  }
  has(id: number) {
    return this.all.has(id)
  }
  /** 0..1 on its way to taking hold of something. */
  get sure() {
    return this.mode === 'stay' ? Math.min(1, this.stayed / this.need) : +(this.mode === 'hold')
  }
  /** How long it has been here without going anywhere, on nothing in particular. Seconds. */
  get resting() {
    return this.mode === 'look' && this.brief && this.all.size === 1 && this.far <= STILL ? this.age : 0
  }
  /** Something has come to whoever is waiting for it, and they have hold of it now. */
  catch() {
    if (!this.resting) return false
    this.mode = 'hold'
    return true
  }
  /** Pixels a second, just now. */
  get velocity(): [number, number] {
    const [a] = this.trail,
      b = this.trail[this.trail.length - 1]
    // It may well have stopped before it left.
    if (!a || this.age - b.at > 0.06) return [0, 0]
    const t = Math.max(b.at - a.at, 0.016)
    return [(b.x - a.x) / t, (b.y - a.y) / t]
  }
  get speed() {
    return Math.hypot(...this.velocity)
  }

  down(id: number, x: number, y: number) {
    this.all.set(id, { x, y })
    if (this.all.size > 1) {
      // Another one, to help. Whatever is being held stays held.
      this.gap = 0
      this.brief = false
      if (this.mode === 'stay') this.look()
      return
    }
    this.first = id
    this.x = this.fromX = x
    this.y = this.fromY = y
    this.far = this.age = this.stayed = this.gap = 0
    this.brief = true
    this.trail = [{ x, y, at: 0 }]
    this.mode = 'look'
    this.need = this.to.land()
    if (this.need <= 0) this.grab()
    else if (this.need < Infinity) this.mode = 'stay'
  }

  move(id: number, x: number, y: number) {
    const f = this.all.get(id)
    if (!f) return
    const dx = x - f.x,
      dy = y - f.y
    f.x = x
    f.y = y
    if (this.all.size > 1) return this.together(id, dx, dy)
    this.x = x
    this.y = y
    this.far = Math.max(this.far, Math.hypot(x - this.fromX, y - this.fromY))
    this.trail.push({ x, y, at: this.age })
    while (this.trail.length > 2 && this.age - this.trail[0].at > 0.09) this.trail.shift()
    if (this.mode === 'stay' && this.far > STILL) this.look()
    if (this.mode === 'hold') this.to.lead()
    else if (this.mode === 'look') this.to.turn(dx, dy)
  }
  private together(id: number, dx: number, dy: number) {
    const [a, b] = this.all.values()
    const gap = Math.hypot(a.x - b.x, a.y - b.y),
      by = this.gap ? gap - this.gap : 0
    this.gap = gap
    if (this.mode === 'hold') {
      // One holds on, and only the other one looks round.
      if (id === this.first) {
        const f = this.all.get(id)!
        this.x = f.x
        this.y = f.y
        this.far = Math.max(this.far, Math.hypot(f.x - this.fromX, f.y - this.fromY))
        return this.to.lead()
      }
    } else {
      this.x = (a.x + b.x) / 2
      this.y = (a.y + b.y) / 2
    }
    if (by) this.to.pinch(by)
    this.to.turn(dx / 2, dy / 2)
  }

  /** `lost`: not because anybody lifted it. */
  up(id: number, lost = false) {
    if (!this.all.delete(id)) return
    this.gap = 0
    const was = this.mode,
      left = this.all.size
    if (was === 'hold') {
      if (id !== this.first) return
      this.mode = left ? 'look' : 'none'
      if (lost) this.to.lose()
      else this.to.drop(this.far > STILL, this.far <= STILL && this.age < QUICK)
      return
    }
    if (left) return
    this.mode = 'none'
    if (was === 'look' && this.brief && this.far > STILL && !lost) this.to.fling(...this.velocity)
    if (lost || !this.brief || this.far > STILL || (was === 'look' && this.age > TAP)) this.to.pass()
    else this.to.tap()
  }
  /** Everybody off. */
  clear() {
    const was = this.mode
    this.all.clear()
    this.mode = 'none'
    if (was === 'hold') this.to.lose()
    else if (was !== 'none') this.to.pass()
  }

  /** Time passes. */
  tick(dt: number) {
    if (!this.all.size) return
    // Never much at a time: after a long hiccup there may be news of it that has not got here yet.
    const d = Math.min(dt, 0.1)
    this.age += d
    if (this.mode !== 'stay' || Math.hypot(this.x - this.fromX, this.y - this.fromY) > WOBBLE) return
    this.stayed += d
    if (this.stayed >= this.need) this.grab()
  }
  private grab() {
    this.mode = 'hold'
    this.to.grab()
  }
  private look() {
    this.mode = 'look'
    this.to.pass()
  }
}
