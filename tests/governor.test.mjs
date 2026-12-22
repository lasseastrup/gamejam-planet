import assert from 'node:assert/strict'
import test from 'node:test'
import { Governor } from '../src/core/governor.ts'
import { byName, byPace } from '../src/render/guess.ts'

/** Runs a pretend computer: `cost(scale, t)` is how long a picture takes to draw, on a screen this quick. */
function drive(g, seconds, cost, hz = 60) {
  const seen = []
  for (let t = 0; t < seconds;) {
    const real = Math.max(1 / hz, cost(g.scale, t))
    t += real
    if (g.frame(real)) seen.push([+t.toFixed(1), +g.scale.toFixed(3)])
  }
  return seen
}

test('a quick computer is left alone', () => {
  for (const hz of [50, 60, 144]) {
    const g = new Governor()
    assert.deepEqual(
      drive(g, 60, () => 0.004, hz),
      [],
    )
    assert.equal(g.scale, 1)
  }
})

test('loading something is not the same as being slow', () => {
  const g = new Governor()
  let n = 0
  drive(g, 60, () => (++n % 25 === 0 ? 0.3 : 0.004))
  assert.equal(g.scale, 1)
})

test('sharpness goes when it has to, and comes back on an ordinary screen', () => {
  const g = new Governor()
  // Twenty bad seconds, on something that can only show sixty pictures a second.
  drive(g, 60, (s, t) => (t < 20 ? 0.03 * s * s : 0.006))
  assert.equal(g.scale, 1)
  const h = new Governor()
  drive(h, 20, (s) => 0.03 * s * s)
  assert.ok(h.scale < 0.9 && h.scale > 0.6, 'settled at ' + h.scale)
})

test('it does not keep trying what did not work', () => {
  const g = new Governor()
  const seen = drive(g, 600, (s) => (s > 0.8 ? 0.024 : 0.012))
  assert.ok(seen.length < 24, seen.length + ' changes in ten minutes')
  // Mostly at the setting that works.
  assert.ok(g.scale <= 0.87)
})

test('if fewer pixels make no difference, they may as well be sharp', () => {
  // Something else is slow, or the battery is low and everything is held to thirty.
  const g = new Governor()
  drive(g, 60, () => 1 / 30)
  assert.equal(g.scale, 1)
  assert.equal(g.drowning, 0)
})

test('it says when it has nothing left to give', () => {
  const g = new Governor()
  drive(g, 60, (s) => 0.2 * s * s)
  assert.equal(g.scale, 0.5)
  assert.ok(g.drowning > 2)
})

test('computers are known by name, unless the name is a polite fiction', () => {
  const nv = (n) => `ANGLE (NVIDIA, NVIDIA GeForce ${n} (0x00002684) Direct3D11 vs_5_0 ps_5_0, D3D11)`
  for (const [name, tier] of [
    [nv('RTX 4090'), 'AAAAA'],
    [nv('RTX 5080'), 'AAAAA'],
    [nv('RTX 3060'), 'AAAA'],
    [nv('GTX 1660 Ti'), 'AAA'],
    [nv('GTX 960M'), null],
    [nv('GTX 960'), 'AA'],
    ['ANGLE (AMD, AMD Radeon RX 7900 XTX (0x0000744C) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'AAAAA'],
    ['ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001638) Direct3D11 vs_5_0 ps_5_0, D3D11)', null],
    ['ANGLE (Apple, ANGLE Metal Renderer: Apple M4 Max, Unspecified Version)', 'AAAAA'],
    ['ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)', 'AAA'],
    ['ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00005917) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'AA'],
    ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)', 'A'],
    ['NVIDIA GeForce GTX 980, or similar', null],
    ['Apple GPU', null],
    ['', null],
  ])
    assert.equal(byName(name), tier, name)
  assert.deepEqual([0.1, 1, 3, 9, 40].map(byPace), ['A', 'AA', 'AAA', 'AAAA', 'AAAAA'])
})
