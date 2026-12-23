/** Making something big without anybody noticing: a few milliseconds of it at a time. */

/** How long to leave the picture alone in between, in milliseconds. Hardly at all while nothing moves. */
export const pace = { rest: 2 }

export async function slowly<R>(job: Iterator<unknown, R>): Promise<R> {
  for (;;) {
    const until = performance.now() + 4
    do {
      const r = job.next()
      if (r.done) return r.value
    } while (performance.now() < until)
    await new Promise((r) => setTimeout(r, pace.rest))
  }
}

/** All of it, now, because somebody is waiting. */
export function atOnce<R>(job: Iterator<unknown, R>): R {
  for (;;) {
    const r = job.next()
    if (r.done) return r.value
  }
}
