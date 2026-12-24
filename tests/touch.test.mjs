import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { Aim, finger, mouse } from '../src/play/aim.ts'
import { Fingers, STILL, THROWN } from '../src/play/fingers.ts'

/** A hand, and a list of what came of it. `need`: how long whatever is there has to be held. */
function hand(need = 0.25) {
  const said = []
  const say =
    (what) =>
    (...a) =>
      void said.push(a.length ? [what, ...a].join(' ') : what)
  const f = new Fingers({
    land: () => (said.push('land'), need),
    ...Object.fromEntries(['grab', 'lead', 'drop', 'tap', 'pass', 'lose', 'pinch'].map((k) => [k, say(k)])),
    turn: (dx, dy) => void (dx || dy ? said.push('turn') : 0),
    // Only worth mentioning if it was still going.
    fling: (vx, vy) => void (Math.hypot(vx, vy) > 400 && said.push('fling')),
  })
  let now = 0
  const wait = (s) => {
    for (let t = 0; t < s - 1e-9; t += 1 / 60, now += 1 / 60) f.tick(1 / 60)
  }
  /** What came of it, with anything said twice in a row said once. */
  const story = () => {
    const out = said.filter((s, i) => s !== said[i - 1])
    said.length = 0
    return out.join(', ')
  }
  /** Along a line, taking its time. */
  const go = (id, from, to, s) => {
    const n = Math.max(1, Math.round(s * 60))
    for (let i = 1; i <= n; i++) {
      f.move(id, from[0] + ((to[0] - from[0]) * i) / n, from[1] + ((to[1] - from[1]) * i) / n)
      wait(1 / 60)
    }
  }
  return { f, wait, story, go }
}

test('a tap takes, and a swipe never does, whatever it started on', () => {
  for (const need of [0.22, 0.4]) {
    const { f, wait, story, go } = hand(need)
    f.down(1, 100, 100)
    wait(0.09)
    f.move(1, 103, 98)
    f.up(1)
    assert.equal(story(), 'land, tap')
    // Quick, and slow, and after a moment's thought.
    for (const [rest, s] of [
      [0, 0.12],
      [0.05, 0.5],
      [0.16, 0.9],
      [0, 3],
    ]) {
      f.down(1, 100, 100)
      wait(rest)
      go(1, [100, 100], [220, 60], s)
      f.up(1)
      // A quick one goes on a bit by itself.
      const after = s < 0.2 ? 'fling, pass' : 'pass'
      assert.equal(story(), `land, pass, turn, ${after}`, `${need} ${rest} ${s}`)
    }
  }
})

test('staying put takes hold, a wobble does not matter, and it comes along', () => {
  const { f, wait, story, go } = hand(0.25)
  f.down(1, 100, 100)
  wait(0.1)
  f.move(1, 104, 97)
  assert.ok(f.sure > 0.3 && f.sure < 0.5, 'so far: ' + f.sure)
  wait(0.2)
  assert.equal(story(), 'land, grab')
  assert.equal(f.sure, 1)
  go(1, [104, 97], [180, 160], 0.3)
  f.up(1)
  assert.equal(story(), 'lead, drop true false')
  // Up, and nowhere: it has not been carried anywhere, so nobody has put it down.
  f.down(1, 100, 100)
  wait(1.2)
  f.up(1)
  assert.equal(story(), 'land, grab, drop false false')
  // Off a little early. That was looking round.
  f.down(1, 100, 100)
  wait(0.22)
  go(1, [100, 100], [160, 100], 0.2)
  f.up(1)
  assert.equal(story(), 'land, pass, turn, pass')
})

test('some things are held at once, and some never', () => {
  const now = hand(0)
  now.f.down(1, 0, 0)
  assert.equal(now.story(), 'land, grab')
  now.wait(0.1)
  now.f.up(1)
  assert.equal(now.story(), 'drop false true', 'at once, and gone again: as good as a tap')
  const { f, wait, story, go } = hand(Infinity)
  f.down(1, 0, 0)
  wait(3)
  f.up(1)
  assert.equal(story(), 'land, pass', 'that was no tap')
  f.down(1, 0, 0)
  wait(0.2)
  f.up(1)
  assert.equal(story(), 'land, tap')
  f.down(1, 0, 0)
  go(1, [0, 0], [40, 0], 0.2)
  f.up(1)
  assert.equal(story(), 'land, turn, pass')
  // There and then not going anywhere any more.
  f.down(1, 0, 0)
  go(1, [0, 0], [120, 0], 0.1)
  wait(0.1)
  f.up(1)
  assert.equal(story(), 'land, turn, pass')
})

test('a second finger looks round and zooms, and nothing is dropped because of it', () => {
  const { f, wait, story, go } = hand(0.25)
  f.down(1, 100, 300)
  wait(0.3)
  assert.equal(story(), 'land, grab')
  f.down(2, 300, 300)
  go(2, [300, 300], [360, 300], 0.2)
  assert.match(story(), /^turn(, pinch [\d.]+, turn)+$/)
  // The one that is holding goes on holding, and does not zoom while it is at it.
  go(1, [100, 300], [140, 380], 0.2)
  assert.equal(story(), 'lead')
  f.up(2)
  assert.equal(story(), '')
  go(1, [140, 380], [150, 390], 0.1)
  f.up(1)
  assert.equal(story(), 'lead, drop true false')
  // Two at once is only ever a pinch, and the last one to leave has not tapped anything.
  f.down(1, 100, 300)
  wait(0.04)
  f.down(2, 200, 300)
  go(2, [200, 300], [280, 300], 0.2)
  f.up(2)
  wait(0.05)
  f.up(1)
  assert.match(story(), /^land, pass, turn(, pinch [\d.]+, turn)+, pass$/)
  assert.equal(f.count, 0)
})

test('a phone call puts nothing down', () => {
  const { f, wait, story } = hand(0.25)
  f.down(1, 0, 0)
  wait(0.3)
  f.up(1, true)
  assert.equal(story(), 'land, grab, lose')
  f.down(1, 0, 0)
  f.up(1, true)
  assert.equal(story(), 'land, pass')
  f.down(1, 0, 0)
  wait(0.3)
  f.clear()
  assert.equal(story(), 'land, grab, lose')
  assert.equal(f.mode, 'none')
})

test('waiting for something to come past, and having hold of it when it does', () => {
  // On nothing at all, for as long as it takes.
  const { f, wait, story, go } = hand(Infinity)
  f.down(1, 100, 100)
  assert.equal(f.catch(), false, 'it has only just got there')
  wait(0.4)
  f.move(1, 104, 97)
  assert.ok(f.resting > 0.39 && f.resting < 0.41)
  assert.equal(f.catch(), true)
  assert.equal(f.mode, 'hold')
  assert.equal(f.resting, 0, 'it is not waiting any more')
  assert.equal(story(), 'land, turn')
  go(1, [104, 97], [180, 150], 0.3)
  f.up(1)
  assert.equal(story(), 'lead, drop true false')

  // Caught, and let go of without going anywhere.
  f.down(1, 100, 100)
  wait(1.2)
  assert.equal(f.catch(), true)
  wait(0.1)
  f.up(1)
  assert.equal(story(), 'land, drop false false')

  // Nobody is waiting who is looking round, or zooming, or has something, or has gone.
  f.down(1, 100, 100)
  wait(0.4)
  go(1, [100, 100], [100 + 2 * STILL, 100], 0.2)
  assert.equal(f.resting, 0)
  assert.equal(f.catch(), false)
  f.up(1)
  f.down(1, 100, 100)
  wait(0.4)
  f.down(2, 200, 100)
  assert.equal(f.catch(), false)
  f.up(2)
  assert.equal(f.catch(), false, 'there was another one a moment ago')
  f.up(1)
  assert.equal(f.catch(), false)
  const other = hand(0.2)
  other.f.down(1, 100, 100)
  other.wait(0.1)
  assert.equal(other.f.resting, 0, 'it is on something')
  other.wait(0.3)
  assert.equal(other.f.mode, 'hold')
  assert.equal(other.f.catch(), false)
})

test('a hiccup is not the same as staying put', () => {
  const { f, story } = hand(0.25)
  f.down(1, 0, 0)
  // Half a second in which nobody could say where it went.
  f.tick(0.5)
  assert.equal(story(), 'land')
  f.move(1, 60, 0)
  assert.equal(story(), 'pass, turn')
})

test('thrown, or put', () => {
  const { f, wait, go } = hand(0)
  f.down(1, 0, 0)
  go(1, [0, 0], [200, 0], 0.12)
  assert.ok(f.speed > THROWN, 'thrown: ' + f.speed)
  wait(0.1)
  assert.equal(f.speed, 0, 'it had stopped')
  go(1, [200, 0], [230, 0], 0.2)
  assert.ok(f.speed > 80 && f.speed < 300, 'put: ' + f.speed)
  assert.ok(STILL < 15)
})

/** Something standing `x`, `y` pixels away from where somebody is pointing. */
function aim(by) {
  const a = new Aim()
  // One pixel is a hundredth, ten away.
  a.look(new Vector3(0, 0, 10), new Vector3(0, 0, -1), new Vector3(0, 1, 0), 0.001, by)
  const at = (x, y, wide, tall) =>
    a.doubt(
      new Vector3(x / 100, (y - tall / 2) / 100, 0),
      new Vector3(x / 100, (y + tall / 2) / 100, 0),
      wide / 100,
    )
  return { a, at }
}

test('the one in the middle of the finger, not the big one behind it', () => {
  const { a, at } = aim(finger)
  const barn = at(26, 4, 60, 50),
    hen = at(-8, 0, 12, 12)
  assert.ok(hen < barn, `${hen} ${barn}`)
  assert.ok(at(3, 0, 60, 50) < at(30, 0, 12, 12), 'the barn, if that is what is in the middle')
  assert.ok(at(9, 2, 12, 12) < at(-15, 0, 12, 12), 'the nearer of two')
  at(9, -4, 12, 20)
  assert.ok(Math.abs(a.x - 9) < 1e-6 && Math.abs(a.y + 4) < 1e-6 && Math.abs(a.size - 10) < 1e-6)
})

test('of somebody who is half hidden, it is the other half people aim for', () => {
  const a = new Aim()
  a.look(new Vector3(0, 0, 10), new Vector3(0, 0, -1), new Vector3(0, 1, 0), 0.001, finger)
  /** `near`: that much closer than everybody else. */
  const at = (x, y, wide, tall, near = 0) => {
    const k = (10 - near) / 1000
    const doubt = a.doubt(
      new Vector3(x * k, (y - tall / 2) * k, near),
      new Vector3(x * k, (y + tall / 2) * k, near),
      wide * k,
    )
    return { doubt, outline: a.outline }
  }
  // A cow, with a flower in front of her tail. Somebody taps what is left of the cow.
  const [cow, flower] = [at(4, 0, 30, 22), at(12, -2, 13, 18, 0.5)]
  const all = [cow.outline, flower.outline]
  assert.equal(
    a.among(flower.outline, all).toFixed(6),
    flower.doubt.toFixed(6),
    'nobody is in front of the flower',
  )
  assert.ok(a.among(cow.outline, all) < cow.doubt, 'the front of the cow is right there')
  assert.ok(a.among(cow.outline, all) < a.among(flower.outline, all))
  // The other way round, the cow is all there, and the flower is hardly to be seen.
  const [bull, daisy] = [at(4, 0, 30, 22, 0.5), at(4, 2, 13, 18)]
  const both = [bull.outline, daisy.outline]
  assert.ok(daisy.doubt < bull.doubt, 'as the crow flies')
  assert.ok(a.among(bull.outline, both) < a.among(daisy.outline, both), 'but who can see it?')
})

test('a finger may be a finger out, and a mouse may not', () => {
  const f = aim(finger),
    m = aim(mouse)
  assert.ok(f.at(24, 0, 12, 12) < Infinity)
  assert.equal(f.at(28, 0, 12, 12), Infinity)
  assert.equal(m.at(24, 0, 12, 12), Infinity)
  assert.ok(m.at(13, 0, 12, 12) < Infinity)
  // Tall things are tall: a tower is hit at the top of it as well.
  assert.ok(m.at(0, 40, 14, 90) < Infinity)
  assert.equal(m.at(40, 0, 14, 90), Infinity)
  // From straight above there is only the roof.
  assert.ok(m.at(0, 14, 14, 0.001) < Infinity)
  assert.equal(m.at(0, 20, 14, 0.001), Infinity)
  // And nothing at all behind anybody's back.
  const { a } = f
  assert.equal(a.doubt(new Vector3(0, 0, 20), new Vector3(0, 1, 20), 1), Infinity)
})
