/** One clock for everything: the song, the sunrise and the story all read the same bar number. */
export const BPM = 96
export const BEAT = 60 / BPM
export const BAR = BEAT * 4
export const BARS = 16
/** Once round the tune, which is also one day. */
export const LOOP = BAR * BARS
/** An eighth note. A day is 128 of them. */
export const STEP = BEAT / 2
export const STEPS = BARS * 8
/** Where in the day the first bar falls: a flattering mid-morning. Dawn reaches the nose at bar 15. */
export const FIRST_LIGHT = 0.375

export class Transport {
  /** Seconds since the band started. Only ever goes forward. */
  position = 0
  /** Audio clock, once there is one. */
  source: (() => number) | null = null
  private base = 0
  /** At the end of this phrase, go straight to another. Always forwards. */
  leap: { at: number; to: number } | null = null

  /** Skip to a bar of the tune at the next place where nobody will notice, and say how long that is. */
  skipTo(bar: number, every = 4, margin = 0.9) {
    const here = Math.ceil((this.position + margin) / (BAR * every)) * BAR * every
    let to = Math.floor(here / LOOP) * LOOP + bar * BAR
    while (to < here - 1e-6) to += LOOP
    this.leap = to - here > 1e-3 ? { at: here, to } : null
    return here - this.position
  }
  /** A position a little way ahead, allowing for a leap in between. */
  ahead(by: number) {
    const p = this.position + by
    return this.leap && p > this.leap.at ? p + this.leap.to - this.leap.at : p
  }

  /** Let the audio hardware lead, without the tune jumping. */
  follow(source: (() => number) | null) {
    this.source = source
    this.base = source ? this.position - source() : 0
  }
  tick(dt: number) {
    const before = this.position
    if (this.source) {
      const t = this.source() + this.base
      // Some devices report time in coarse lumps: glide between them.
      const guess = before + dt
      this.position =
        Math.abs(t - guess) > 0.12 ? Math.max(before, t) : Math.max(before, guess + (t - guess) * 0.12)
    } else this.position += dt
    const l = this.leap
    if (l && this.position >= l.at) {
      this.leap = null
      this.position += l.to - l.at
      this.base += l.to - l.at
    }
    return this.position - before
  }
  /** What the audio clock will read at a song position. */
  at(position: number) {
    // Nothing really happens in between, so anything later must be after the leap.
    if (this.leap && position > this.leap.at + 1e-6) position -= this.leap.to - this.leap.at
    return this.source ? position - this.base : position
  }
  get bar() {
    return Math.floor(this.position / BAR) % BARS
  }
  get beat() {
    return this.position / BEAT
  }
  /** Seconds until the next multiple of `every` seconds, at least `margin` away. */
  until(every: number, margin = 0) {
    const next = Math.ceil((this.position + margin) / every) * every
    return next - this.position
  }
}
