import assert from 'node:assert/strict'
import test from 'node:test'
import { drip, ease } from '../src/core/util.ts'

test('a slow screen and a quick one get the same amount of everything', () => {
  for (const hz of [24, 60, 144, 240, 360]) {
    const due = drip()
    let all = 0,
      most = 0
    for (let i = 0; i < hz * 10; i++) {
      const n = due(33, 1 / hz)
      all += n
      most = Math.max(most, n)
    }
    assert.ok(Math.abs(all - 330) <= 1, `${all} at ${hz} a second`)
    assert.ok(most <= Math.ceil(33 / hz), `${most} at once at ${hz} a second`)
  }
})

test('and everybody arrives at the same moment', () => {
  for (const hz of [24, 60, 144, 240]) {
    let x = 0
    for (let i = 0; i < hz / 2; i++) x += (1 - x) * ease(6, 1 / hz)
    assert.ok(Math.abs(x - (1 - Math.exp(-3))) < 1e-9, `${x} at ${hz} a second`)
  }
})
