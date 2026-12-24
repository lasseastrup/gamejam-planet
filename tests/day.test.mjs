import assert from 'node:assert/strict'
import test from 'node:test'
import { FIRST_LIGHT, LOOP, STEPS } from '../src/core/clock.ts'
import { DAILY, near, nice, NOON, pass, rest, skip } from '../src/play/day.ts'

const HALF_BAR = 4 / STEPS
const place = (phase = FIRST_LIGHT) => ({
  living: { phase, lead: 0 },
  hold: null,
  ahead: 0,
  going: DAILY,
  chosen: false,
})
/** Let it be for so many seconds, and say how fast the sun went, at most and at least. */
const wait = (p, clock, seconds, dt = 1 / 60) => {
  let most = -9,
    least = 9
  for (let t = 0; t < seconds; t += dt) {
    clock.tune += dt
    const was = p.living.phase
    pass(p, clock.tune, dt)
    const speed = (p.living.phase - was) / dt
    most = Math.max(most, speed)
    least = Math.min(least, speed)
  }
  return { most, least }
}
/** How far from the nearest half bar somebody would be who sings when the sun comes up. In days. */
const off = (p, clock) =>
  Math.abs(near((FIRST_LIGHT + clock.tune / LOOP - p.living.phase) / HALF_BAR) * HALF_BAR)

test('left alone, a day goes by in step with the tune', () => {
  const p = place(),
    clock = { tune: 0 }
  const { most, least } = wait(p, clock, 100)
  assert.ok(most < DAILY * 1.02 && least > DAILY * 0.98)
  assert.ok(Math.abs(p.living.phase - FIRST_LIGHT - 100 / LOOP) < 1e-3)
})

test('however long somebody talks, the sun never runs to catch up', () => {
  for (const dt of [1 / 30, 1 / 60, 1 / 144])
    for (const talk of [0.7, 3.1, 8, 14.3, 20, 27.7, 39]) {
      const p = place(),
        clock = { tune: 0 }
      wait(p, clock, 5, dt)
      rest(p)
      wait(p, clock, talk, dt)
      p.hold = null
      const { most, least } = wait(p, clock, 6, dt)
      assert.ok(most < DAILY * 1.45, `after ${talk} s it ran: ${(most / DAILY).toFixed(2)} times as fast`)
      assert.ok(least > -1e-6, 'and it never goes back')
      assert.ok(
        off(p, clock) < 0.002,
        `after ${talk} s it is out of step by ${(off(p, clock) * LOOP).toFixed(2)} s`,
      )
    }
})

test('or when the tune skips a verse', () => {
  const p = place(),
    clock = { tune: 3 }
  wait(p, clock, 4)
  for (const bars of [1, 4, 7.5, 12]) {
    clock.tune += (bars * LOOP) / 16
    const { most, least } = wait(p, clock, 6)
    assert.ok(most < DAILY * 1.45 && least > 0)
    assert.ok(off(p, clock) < 0.002)
  }
})

test('stopping takes a moment, and nothing goes back', () => {
  const p = place(),
    clock = { tune: 0 }
  wait(p, clock, 2)
  const at = p.living.phase
  rest(p)
  const { least } = wait(p, clock, 3)
  assert.ok(least > -1e-9)
  assert.ok(p.living.phase - at < 0.01)
  assert.ok(Math.abs(near(p.hold - p.living.phase)) < 1e-4)
})

test('if it has to be later while somebody is looking, it goes the short way, and takes its time', () => {
  for (let from = 0; from < 1; from += 0.13)
    for (let to = 0; to < 1; to += 0.17) {
      const p = place(from),
        clock = { tune: 0 }
      p.hold = to
      const { most, least } = wait(p, clock, 9)
      assert.ok(most < 0.101 && least > -0.101, `${from} to ${to}`)
      assert.ok(Math.abs(p.living.phase - from) < 0.53, 'the long way round')
      assert.ok(Math.abs(near(p.living.phase - to)) < 1e-3, `${from} to ${to} got to ${p.living.phase}`)
    }
})

test('between two pictures it is another time at once, and then it stays there', () => {
  const p = place(7.9),
    clock = { tune: 0 }
  skip(p, 0.25)
  assert.equal(p.living.phase, 7.25)
  assert.ok(p.chosen, 'and somebody meant it')
  const { most, least } = wait(p, clock, 5)
  assert.ok(Math.abs(most) < 1e-9 && Math.abs(least) < 1e-9)
  p.hold = null
  wait(p, clock, 0.1)
  assert.ok(!p.chosen)
})

test('light that went on by itself is what time it is, once the clock is let go', () => {
  const p = place(),
    clock = { tune: 0 }
  skip(p, 0.2)
  p.living.lead = 0.2
  wait(p, clock, 2)
  assert.equal(p.living.lead, 0.2)
  p.hold = null
  wait(p, clock, 1 / 60)
  assert.equal(p.living.lead, 0)
  assert.ok(Math.abs(p.living.phase - 0.4) < 0.01)
  p.living.lead = 0.1
  skip(p, 0.5)
  assert.equal(p.living.lead, 0)
})

test('a nice day has the sun on the face', () => {
  assert.ok(nice(NOON) && nice(0.36) && nice(3.6))
  for (const night of [0, 0.1, 0.24, 0.76, 0.9]) assert.ok(!nice(night))
})
