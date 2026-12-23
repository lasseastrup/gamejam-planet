import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import test from 'node:test'
import { days, eve, moments, visiting } from '../src/story/moments.ts'
import { pairOf, pairs } from '../src/story/pairs.ts'
import { all, over, race, Runner } from '../src/story/runner.ts'

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
const script = read('src/story/script.txt')
  .split('\n')
  .filter((l) => l.trim() && !l.startsWith('#'))
  .map((l) => l.split('|'))
const voice = JSON.parse(read('src/story/voice.json'))

/** All of the game's own source, as one long string. */
const source = (() => {
  const out = []
  const walk = (dir) => {
    for (const f of readdirSync(new URL('../' + dir, import.meta.url))) {
      const path = dir + '/' + f
      if (path === 'src/classic' || path === 'src/tinyplanet') continue
      if (statSync(new URL('../' + path, import.meta.url)).isDirectory()) walk(path)
      else if (f.endsWith('.ts')) out.push(read(path))
    }
  }
  walk('src')
  return out.join('\n')
})()

test('every line in the script has been recorded, word for word', () => {
  const seen = new Set()
  for (const [id, who, mood, text] of script) {
    assert.ok(!seen.has(id), id + ' is in there twice')
    seen.add(id)
    assert.match(who, /^[MBLHFRAG]$/, id)
    assert.ok(mood && text, id)
    const v = voice[id]
    assert.ok(v, id + ' has no recording')
    assert.equal(v.w.length, text.split(/\s+/).length, id + ' has a different number of words')
    v.w.reduce((a, b) => (assert.ok(b >= a, id + ' is out of order'), b), 0)
    assert.ok(v.w.at(-1) < v.d, id + ' stops before its last word')
    assert.equal(v.v.length % 3, 0, id)
  }
  assert.deepEqual(Object.keys(voice).sort(), [...seen].sort())
})

test('every line that was recorded gets said', () => {
  const quiet = script
    .map(([id]) => id)
    .filter((id) => !new RegExp(`['\` ]${id}(?![A-Za-z0-9])`).test(source))
  assert.deepEqual(quiet, [])
})

test('nobody is asked to say something that is not in the script', () => {
  const ids = new Set(script.map(([id]) => id))
  for (const [, id] of source.matchAll(/\b(?:say|chat|mention)\('([a-z]+\d+[a-z]?)'/g))
    assert.ok(ids.has(id), id)
  for (const p of pairs) for (const id of p.lines) assert.ok(ids.has(id), id)
})

/** Seconds in an MP3, counted a frame at a time. */
function length(path) {
  const b = readFileSync(new URL('../' + path, import.meta.url))
  let i = 0,
    time = 0
  if (b.toString('latin1', 0, 3) === 'ID3') i = 10 + ((b[6] << 21) | (b[7] << 14) | (b[8] << 7) | b[9])
  while (i + 4 < b.length) {
    if (b[i] !== 0xff || (b[i + 1] & 0xe0) !== 0xe0) {
      i++
      continue
    }
    const v1 = (b[i + 1] >> 3 && (b[i + 1] >> 3) & 3) === 3
    const rate = [44100, 48000, 32000][(b[i + 2] >> 2) & 3] / (v1 ? 1 : ((b[i + 1] >> 3) & 3) === 2 ? 2 : 4)
    const kbps = (
      v1
        ? [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]
        : [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]
    )[b[i + 2] >> 4]
    if (!kbps || !rate) {
      i++
      continue
    }
    const samples = v1 ? 1152 : 576
    time += samples / rate
    i += Math.floor((samples / 8) * ((kbps * 1000) / rate)) + ((b[i + 2] >> 1) & 1)
  }
  return time
}

test('no recording stops halfway through a line', () => {
  const ends = {}
  for (const [id, v] of Object.entries(voice)) {
    assert.ok(v.t >= 0 && v.d > 0.2, id)
    ends[v.g] = Math.max(ends[v.g] ?? 0, v.t + v.d)
  }
  for (const [g, end] of Object.entries(ends)) {
    const has = length(`public/voice/${g}.mp3`)
    assert.ok(has >= end - 0.05, `${g}.mp3 lasts ${has.toFixed(1)} s and needs ${end.toFixed(1)}`)
    assert.ok(has < end + 4, `${g}.mp3 has ${(has - end).toFixed(1)} s nobody plays`)
  }
})

test('everybody has something to say to everybody', () => {
  const people = ['bram', 'lagoon', 'honey', 'frost', 'rose', 'mo']
  for (const a of people)
    for (const b of [...people, 'sun']) if (a !== b) assert.ok(pairOf(a, b), a + ' and ' + b)
  assert.equal(pairOf('mo', 'bram'), pairOf('bram', 'mo'))
  assert.equal(pairs.length, 22)
})

/** Turn the handle until it stops. */
const play = (r, seconds, dt = 1 / 60) => {
  for (let t = 0; t < seconds; t += dt) r.update(dt)
}
test('beats wait their turn', () => {
  const r = new Runner(),
    said = []
  let go = false
  r.run(
    (function* () {
      said.push('a')
      yield 0.5
      said.push('b')
      yield (function* () {
        yield () => go
        said.push('c')
      })()
      said.push('d')
    })(),
  )
  play(r, 0.4)
  assert.deepEqual(said, ['a'])
  play(r, 1)
  assert.deepEqual(said, ['a', 'b'])
  go = true
  play(r, 0.1)
  assert.deepEqual(said, ['a', 'b', 'c', 'd'])
  assert.equal(r.busy, 0)
})

test('whoever loses a race tidies up', () => {
  const r = new Runner()
  let tidy = 0,
    last = 0
  r.run(
    (function* () {
      yield race(
        0.3,
        (function* () {
          try {
            yield 99
          } finally {
            tidy++
          }
        })(),
      )
      yield all(
        0.1,
        over(0.4, (k) => (last = k)),
      )
    })(),
  )
  play(r, 0.35)
  assert.equal(tidy, 1)
  assert.equal(r.busy, 1)
  play(r, 0.5)
  assert.equal(last, 1)
  assert.equal(r.busy, 0)
})

test('the album goes back to every scene there is, in the order they happen', () => {
  const marks = days.flatMap(([, m]) => m.split(' '))
  assert.equal(new Set(marks).size, marks.length)
  for (const [chapter, m] of days) {
    const scenes = [...read(`src/story/${chapter}.ts`).matchAll(/d\.once\('([a-z-]+)'/g)].map((x) => x[1])
    // Written down in the order they are played, one chapter at a time.
    const mine = m.split(' ').filter((k) => scenes.includes(k))
    assert.deepEqual(
      mine,
      [...new Set(scenes)].sort((a, b) => mine.indexOf(a) - mine.indexOf(b)),
      chapter,
    )
    assert.ok(scenes.length >= 3, chapter)
  }
  const now = {
    found: ['oak'],
    mods: [],
    colour: '#123456',
    rain: 'wet',
    flags: {},
    chapter: 'free',
  }
  for (const m of moments) {
    const s = eve(m, now)
    assert.ok(statSync(new URL(`../public/art/then/${m.id}.webp`, import.meta.url)).size > 5000, m.id)
    if (!m.from) {
      assert.deepEqual(s, {})
      continue
    }
    assert.ok(marks.includes(m.from), m.id)
    if (m.until) assert.ok(marks.indexOf(m.until) >= marks.indexOf(m.from), m.id)
    assert.ok(!s.flags[m.from], m.id)
    assert.equal(Object.keys(s.flags).filter((k) => marks.includes(k)).length, marks.indexOf(m.from), m.id)
    assert.ok(
      days
        .find(([c]) => c === s.chapter)[1]
        .split(' ')
        .includes(m.from),
    )
    // On the way there, the door says what it is about.
    assert.equal(visiting({ ...s, until: m.until, kept: now }), m)
  }
  assert.equal(visiting({ ...now, until: 'whales' }), null)
})
