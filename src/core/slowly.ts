/** Making something big without anybody noticing: a few milliseconds of it at a time. */

export const pace = {
  /** How long to leave the picture alone in between, in milliseconds. Hardly at all while nothing moves. */
  rest: 2,
  /** Somebody is looking at an empty screen, so there is no need to be discreet about it. */
  hurry: false,
}

export async function slowly<R>(job: Iterator<unknown, R>): Promise<R> {
  for (;;) {
    const until = performance.now() + (pace.hurry ? 60 : 4)
    do {
      const r = job.next()
      if (r.done) return r.value
    } while (performance.now() < until)
    await new Promise((r) => setTimeout(r, pace.hurry ? 0 : pace.rest))
  }
}

/** All of it, now, because somebody is waiting. */
export function atOnce<R>(job: Iterator<unknown, R>): R {
  for (;;) {
    const r = job.next()
    if (r.done) return r.value
  }
}
