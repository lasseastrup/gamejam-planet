import assert from 'node:assert/strict'
import test from 'node:test'
import { chordAt, harmony, midi, nearest, noteAt, song } from '../src/audio/theory.ts'
import { BAR, BARS, LOOP, STEP, STEPS, Transport } from '../src/core/clock.ts'

const pitch = (n) => ((n % 12) + 12) % 12

test('a day is as long as the song', () => {
  assert.equal(LOOP, 40)
  assert.equal(STEP * STEPS, LOOP)
  assert.equal(harmony.length, BARS)
})

test('everybody sings in turn, and nobody sings over anybody else', () => {
  let bar = 0
  for (const p of song) {
    assert.equal(p.bar, bar, p.who + ' comes in late')
    bar += p.bars
    let beat = 0
    for (const n of p.notes) {
      assert.ok(n.at >= beat, `${p.who} has not finished before "${n.syllable}"`)
      beat = n.at + n.len
      assert.ok(n.note >= midi('D3') && n.note <= midi('A5'), n.syllable + ' is out of reach')
    }
    assert.ok(beat <= p.bars * 4, p.who + ' runs over')
  }
  assert.equal(bar, BARS)
})

test('long notes belong to the chord underneath them, or to the one they are leaning towards', () => {
  for (const p of song)
    for (const n of p.notes) {
      if (n.len < 1.5) continue
      const now = chordAt((p.bar * 4 + n.at) * 2),
        next = chordAt((p.bar * 4 + n.at + n.len) * 2)
      assert.ok(
        [...now.tones, ...now.colour, ...next.tones].includes(pitch(n.note)),
        `${p.who}: "${n.syllable}" over ${now.name}, before ${next.name}`,
      )
    }
})

test('the missing part is three notes, and the last one is the sad one', () => {
  const mo = song.find((p) => p.who === 'mo')
  assert.deepEqual(
    mo.notes.map((n) => n.note),
    ['G4', 'B4', 'Bb4'].map(midi),
  )
})

test('anything put anywhere is in tune, whenever the sun gets there', () => {
  for (let step = 0; step < STEPS; step++) {
    const c = chordAt(step)
    let last = 0
    for (let lat = -1.5; lat <= 1.5; lat += 0.1) {
      const n = noteAt(lat, step)
      assert.ok(c.tones.includes(pitch(n)), `${n} over ${c.name}`)
      assert.ok(n >= last, 'further north is higher')
      last = n
    }
    assert.equal(nearest(c, 60), nearest(chordAt(step + STEPS), 60))
  }
})

test('the clock only goes forward, however rough the sound card', () => {
  const t = new Transport()
  let real = 0
  // Reports in lumps, and is late.
  t.follow(() => Math.floor(real * 20) / 20)
  let last = 0
  for (let i = 0; i < 6000; i++) {
    const dt = 0.008 + (i % 7) * 0.003
    real += dt
    t.tick(dt)
    assert.ok(t.position >= last)
    assert.ok(t.position - last < 0.09, 'a jump of ' + (t.position - last))
    last = t.position
  }
  assert.ok(Math.abs(last - real) < 0.1, `${last} for ${real}`)
})

test('skipping to a verse lands on the bar line it says, and never goes back', () => {
  for (let from = 0.3; from < 80; from += 3.7)
    for (let bar = 0; bar < BARS; bar++) {
      const t = new Transport()
      t.position = from
      const wait = t.skipTo(bar)
      assert.ok(wait >= 0.9 && wait <= BAR * 4 + 0.9)
      const before = t.position
      let now = 0
      while (now < wait + 1e-6) {
        t.tick(0.01)
        now += 0.01
        assert.ok(t.position > before)
      }
      const at = (t.position / BAR) % BARS
      assert.ok(Math.abs(at - bar) < 0.02, `bar ${bar} from ${from}, got ${at}`)
    }
})
