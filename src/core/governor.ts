/**
 * Keeps things moving by trading sharpness for speed, and takes the sharpness back when it can.
 * Nothing but arithmetic, so it can be tested without a screen.
 */
const WINDOW = 40

export class Governor {
  /** How much of the full sharpness is in use. */
  scale = 1
  /** Windows in a row that were too slow with nothing left to give. */
  drowning = 0
  /** Seconds spent going nicely with everything on. */
  easy = 0
  private times: number[] = []
  /** The quickest this screen has ever been. */
  private best = 1 / 60
  private calm = 0
  /** Seconds of calm before asking for more. Doubles each time that was a mistake. */
  private patience = 3
  private raised = 99
  /** Where this bout of slowness started. */
  private before: { mean: number; scale: number; tries: number } | null = null
  /** It is this slow for some other reason, and that is that. */
  private accepted = 0
  readonly least: number

  constructor(least = 0.5) {
    this.least = least
  }

  /** Takes the seconds between two pictures. True if the sharpness has changed. */
  frame(real: number): boolean {
    this.raised += real
    this.times.push(real)
    if (this.times.length < WINDOW) return false
    const t = this.times.sort((a, b) => a - b)
    this.times = []
    const all = t.reduce((a, b) => a + b, 0)
    // Something being loaded is not the same thing as being slow, so the worst few do not count.
    const n = Math.floor(WINDOW * 0.85)
    const mean = t.slice(0, n).reduce((a, b) => a + b, 0) / n
    this.best = Math.min(this.best, t[WINDOW >> 1])
    if (mean < this.accepted * 0.8) this.accepted = 0
    // Some screens only manage fifty.
    if (mean > Math.max(1 / 47, this.accepted * 1.2)) return this.less(mean)
    this.drowning = 0
    this.before = null
    const quick = mean < Math.max(this.best * 1.08, 1 / 75)
    if (quick && this.scale === 1) this.easy += all
    this.calm = quick && this.scale < 1 ? this.calm + all : 0
    if (this.calm <= this.patience) return false
    this.calm = this.raised = 0
    this.scale = Math.min(1, this.scale * 1.12)
    return true
  }

  private less(mean: number) {
    this.calm = 0
    if (this.raised < 8) this.patience = Math.min(120, this.patience * 2)
    this.raised = 99
    const b = (this.before ??= { mean, scale: this.scale, tries: 0 })
    if (b.tries >= 3 && mean > b.mean * 0.93) {
      // Fewer pixels make no difference, so it must be something else, and they may as well be sharp.
      this.accepted = mean
      this.scale = b.scale
      this.before = null
      return true
    }
    if (this.scale <= this.least) {
      this.drowning++
      return false
    }
    b.tries++
    this.scale = Math.max(this.least, this.scale * 0.86)
    return true
  }
}
