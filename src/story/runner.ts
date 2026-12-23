/**
 * Story beats are plain generator functions, moved along by the game clock.
 * Yield a number to wait that many seconds, a function to wait until it says true, or another beat to play it first.
 */
export type Wait = (dt: number) => boolean
export type Beat = Generator<number | Wait | Beat, void, void>

const isBeat = (x: unknown): x is Beat => !!x && typeof (x as Beat).next === 'function'

export class Task {
  done = false
  private stack: Beat[]
  private wait: Wait | null = null
  constructor(b: Beat) {
    this.stack = [b]
  }
  stop() {
    if (this.done) return
    this.done = true
    while (this.stack.length) this.stack.pop()!.return()
  }
  step(dt: number) {
    // A beat that never waits for anything would hang the game.
    for (let i = 0; i < 400 && !this.done; i++) {
      if (this.wait) {
        if (!this.wait(dt)) return
        this.wait = null
        dt = 0
      }
      const top = this.stack[this.stack.length - 1]
      const { value, done } = top.next()
      if (this.done) return
      if (done) {
        this.stack.pop()
        if (!this.stack.length) this.done = true
      } else if (typeof value === 'number') this.wait = seconds(value)
      else if (isBeat(value)) this.stack.push(value)
      else if (value) this.wait = value
    }
  }
}

export class Runner {
  private tasks: Task[] = []
  run(b: Doing) {
    const t = new Task(just(b))
    this.tasks.push(t)
    return t
  }
  update(dt: number) {
    for (const t of [...this.tasks]) t.step(dt)
    this.tasks = this.tasks.filter((t) => !t.done)
  }
  stop() {
    for (const t of this.tasks) t.stop()
    this.tasks = []
  }
  get busy() {
    return this.tasks.length
  }
}

export const seconds = (s: number): Wait => {
  let t = 0
  return (dt) => (t += dt) >= s
}
/** Anything a beat can yield. */
export type Doing = number | Wait | Beat
function* just(b: Doing): Beat {
  yield b
}
/** Everybody at once; over when the last one is. */
export const all = (...beats: Doing[]): Wait => {
  const t = beats.map((b) => new Task(just(b)))
  return (dt) => {
    for (const k of t) if (!k.done) k.step(dt)
    return t.every((k) => k.done)
  }
}
/** Everybody at once; over when the first one is. */
export const race = (...beats: Doing[]): Wait => {
  const t = beats.map((b) => new Task(just(b)))
  return (dt) => {
    for (const k of t) k.step(dt)
    if (!t.some((k) => k.done)) return false
    for (const k of t) k.stop()
    return true
  }
}
/** Something big to make: a few milliseconds of it in every frame. */
export const bits =
  <R>(job: Iterator<unknown, R>, then: (made: R) => void): Wait =>
  () => {
    const until = performance.now() + 4
    do {
      const r = job.next()
      if (!r.done) continue
      then(r.value)
      return true
    } while (performance.now() < until)
    return false
  }
/** Call something every frame for a while, with 0..1. */
export const over = (s: number, f: (k: number, dt: number) => void): Wait => {
  let t = 0
  return (dt) => {
    t += dt
    f(Math.min(1, t / s), dt)
    return t >= s
  }
}
