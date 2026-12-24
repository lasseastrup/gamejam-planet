/** What time it is on a world, and how it gets to be later. The sun is never in a hurry. */
import { FIRST_LIGHT, LOOP, STEPS } from '../core/clock.ts'
import { clamp, ease, mod } from '../core/util.ts'

export interface Day {
  /**
   * `phase`: 0..1 and on; midnight at the face is a whole number. `lead`: how much later it looks than it is. The light can
   * go on by itself, with everybody and all the stars standing still.
   */
  readonly living: { phase: number; lead: number }
  /** Where it is standing still, or on its way to. Nowhere: it goes round, in step with the tune. */
  hold: number | null
  /** How far it is ahead of the tune, in days. */
  ahead: number
  /** How fast it is going, in days a second. */
  going: number
  /** Somebody has gone to the trouble of choosing this light. No lamps, please. */
  chosen: boolean
}

/** As fast as it goes by itself. */
export const DAILY = 1 / LOOP
/** As fast as it goes when somebody would like it to be later: a quarter of the way round in three seconds. */
const MOST = 0.1
/** Half a bar. The day may be any number of these ahead of the tune, and whatever sings is still in time. */
const HALF_BAR = 4 / STEPS

/** Which way round is shorter, and how far. */
export const near = (x: number) => x - Math.round(x)
/** When the light on a face is at its best, and how long either side of that it is still a nice day. */
export const NOON = 0.47
export const nice = (at: number) => Math.abs(near(at - NOON)) < 0.17

export function pass(p: Day, tune: number, dt: number) {
  const L = p.living
  if (p.hold !== null) {
    const want = clamp(near(p.hold - L.phase) * 2, -MOST, MOST)
    p.going += (want - p.going) * ease(8, dt)
  } else {
    p.chosen = false
    L.phase += L.lead
    L.lead = 0
    // The tune has gone on without us, or has skipped a verse. Nobody runs after it: join in at the next half bar.
    let late = near(FIRST_LIGHT + tune / LOOP + p.ahead - L.phase)
    if (Math.abs(late) > HALF_BAR * 0.75) {
      const by = Math.round(late / HALF_BAR) * HALF_BAR
      p.ahead = near(p.ahead - by)
      late -= by
    }
    const want = DAILY * (1 + clamp(late / HALF_BAR, -0.4, 0.4))
    p.going += (want - p.going) * ease(3, dt)
  }
  L.phase += p.going * dt
}
/** Stand still, wherever it has got to. It takes a moment to stop. */
export const rest = (p: Day) => {
  if (p.hold === null) p.hold = mod(p.living.phase + p.going / 4, 1)
}
/** It is this late, between one picture and the next. Not while anybody is looking. */
export const skip = (p: Day, at: number) => {
  p.hold = mod(at, 1)
  p.living.phase = Math.floor(p.living.phase) + p.hold
  p.living.lead = 0
  p.going = 0
  p.chosen = true
}
