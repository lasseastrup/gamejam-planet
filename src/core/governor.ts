/**
 * Keeps things moving by trading sharpness for speed, and takes the sharpness back when it can.
 * Nothing but arithmetic, so it can be tested without a screen.
 */
const WINDOW = 40
/** Windows to look at before calling it a stutter: about three seconds. */
const SPELL = 5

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
  /** Has it ever managed sixty? Then sixty is what it should be doing. */
  private able = false
  private calm = 0
  /** Seconds of calm before asking for more. Doubles each time that was a mistake, and halves when it was not. */
  private patience = 3
  /** Seconds since it last asked, until it is clear how that went. */
  private asked = -1
  /** Where this bout of slowness started. */
  private before: { mean: number; scale: number; tries: number } | null = null
  /** It is this slow for some other reason, and that is that. */
  private accepted = 0
  /** How many pictures were late, lately, one share for each window. */
  private late: number[] = []
  /** What it was like before the last thing tried against the stutter. */
  private bumpy: { late: number; scale: number } | null = null
  /** Seconds left of putting up with it, and how long to put up with it next time. */
  private deaf = 0
  private sulk = 60
  readonly least: number

  constructor(least = 0.5) {
    this.least = least
  }

  /** Takes the seconds between two pictures. True if the sharpness has changed. */
  frame(real: number): boolean {
    this.times.push(real)
    if (this.times.length < WINDOW) return false
    const t = this.times.sort((a, b) => a - b)
    this.times = []
    const all = t.reduce((a, b) => a + b, 0)
    // Something being loaded is not the same thing as being slow, so the worst few do not count.
    const n = Math.floor(WINDOW * 0.85)
    const mean = t.slice(0, n).reduce((a, b) => a + b, 0) / n
    this.best = Math.min(this.best, t[WINDOW >> 1])
    this.able ||= t[1] < 1 / 57
    this.deaf -= all
    if (this.asked >= 0 && (this.asked += all) > 12) {
      this.asked = -1
      this.patience = Math.max(3, this.patience / 2)
    }
    if (mean < this.accepted * 0.8) this.accepted = 0
    // Some screens only manage fifty.
    if (mean > Math.max(1 / 49.5, this.accepted * 1.2)) return this.less(mean)
    this.drowning = 0
    this.before = null
    // Late, but not so late that it must have been something else.
    const late = t.filter((s) => s > 1 / 54 && s < 1 / 21).length / WINDOW
    this.late.push(late)
    if (this.late.length > SPELL) this.late.shift()
    if (this.able && !this.accepted && this.late.length === SPELL && this.deaf <= 0) {
      const share = this.late.reduce((a, b) => a + b, 0) / SPELL
      if (share > 0.05) return this.smooth(share)
      this.bumpy = null
    }
    const quick = mean < Math.max(this.best * 1.08, 1 / 75) && late < 0.04
    if (quick && this.scale === 1) this.easy += all
    this.calm = quick && this.scale < 1 ? this.calm + all : 0
    if (this.calm <= this.patience) return false
    this.asked = 0
    return this.change(this.scale * 1.12)
  }

  private change(to: number) {
    this.scale = Math.max(this.least, Math.min(1, to))
    this.calm = 0
    this.late = []
    return true
  }
  /** If it only just asked for more, that was a mistake. */
  private regret() {
    if (this.asked >= 0) this.patience = Math.min(120, this.patience * 2)
    this.asked = -1
  }

  private less(mean: number) {
    this.calm = 0
    this.regret()
    const b = (this.before ??= { mean, scale: this.scale, tries: 0 })
    if (b.tries >= 3 && mean > b.mean * 0.93) {
      // Fewer pixels make no difference, so it must be something else, and they may as well be sharp.
      this.accepted = mean
      this.before = null
      return this.change(b.scale)
    }
    if (this.scale <= this.least) {
      this.drowning++
      return false
    }
    b.tries++
    return this.change(this.scale * 0.86)
  }

  /** Quick enough, but it trips over its feet. Now and then is worth a little sharpness, and often is worth a lot. */
  private smooth(late: number) {
    this.regret()
    const b = this.bumpy
    if (b && late > b.late * 0.6) {
      // That was no help.
      this.bumpy = null
      this.deaf = this.sulk
      this.sulk = Math.min(480, this.sulk * 2)
      return this.change(b.scale)
    }
    this.bumpy = null
    const floor = late > 0.12 ? this.least : 0.7
    if (this.scale <= floor) {
      this.deaf = this.sulk
      return false
    }
    this.bumpy = { late, scale: this.scale }
    return this.change(Math.max(floor, this.scale * 0.88))
  }
}
