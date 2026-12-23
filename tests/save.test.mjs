import assert from 'node:assert/strict'
import test from 'node:test'
import { before, home, newGame, readSave, writeSave } from '../src/core/save.ts'

const KEY = 'pocket-industries-2'
const shelf = (start = {}) => {
  const m = new Map(Object.entries(start))
  globalThis.localStorage = {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, String(v)),
  }
  return m
}

test('it remembers', () => {
  shelf()
  const s = readSave()
  assert.equal(s.chapter, '')
  s.chapter = 'honey'
  s.found.push('oak')
  s.options.music = 0.3
  assert.ok(writeSave(s))
  assert.deepEqual(readSave(), s)
})

test('it does not mind rubbish, or an empty shelf, or no shelf at all', () => {
  for (const junk of ['', '{', 'null', '7', '{"v":1,"chapter":"rose"}']) {
    shelf({ [KEY]: junk })
    assert.equal(readSave().chapter, '', junk)
  }
  delete globalThis.localStorage
  assert.equal(readSave().v, 2)
  assert.equal(writeSave(readSave()), false)
})

test('settings that did not exist yet get sensible values', () => {
  shelf({ [KEY]: JSON.stringify({ v: 2, chapter: 'rose', options: { music: 0.1 } }) })
  const s = readSave()
  assert.equal(s.options.music, 0.1)
  assert.equal(s.options.subtitles, true)
  assert.deepEqual(s.found, [])
})

test('starting again keeps the volume, and leaves the old game alone', () => {
  shelf({ 'pocket-industries.save.v1': 'somebody else’s' })
  const s = readSave()
  s.chapter = 'free'
  s.flags.song = 1
  s.options.voices = 0.2
  s.rated = 'AAA'
  const n = newGame(s)
  assert.equal(n.chapter, '')
  assert.deepEqual(n.flags, {})
  assert.equal(n.options.voices, 0.2)
  assert.equal(n.rated, 'AAA')
  writeSave(n)
  assert.equal(localStorage.getItem('pocket-industries.save.v1'), 'somebody else’s')
})

test('showing somebody how it was does not touch how it is', () => {
  shelf()
  const now = {
    ...readSave(),
    chapter: 'free',
    found: ['oak'],
    flags: { evening: 1 },
    things: { bram: [{ id: 'cow', at: [0, 0, 1] }] },
  }
  const { options, ...evening } = structuredClone(now)
  const then = before(now, { chapter: 'bram', flags: { lid: 1 } }, 'wake')
  assert.deepEqual([then.chapter, then.until, then.found, then.things], ['bram', 'wake', [], {}])
  then.found.push('sheep')
  then.options.music = 0.1
  writeSave(then)
  // From there to somewhere else again. There is still only one evening to look after.
  const next = before(readSave(), { chapter: 'rose' }, 'top')
  assert.equal(next.kept.chapter, 'free')
  assert.equal(next.kept.kept, undefined)
  writeSave(home(next))
  const { options: after, ...back } = readSave()
  assert.deepEqual(back, evening)
  assert.deepEqual(after, { ...options, music: 0.1 })
  assert.equal(home(back), back)
})

test('whoever sees it through to the end wakes up at home', () => {
  shelf()
  const now = { ...readSave(), chapter: 'free', found: ['oak'] }
  writeSave({ ...before(now, {}), chapter: 'free', found: ['sheep'] })
  const s = readSave()
  assert.deepEqual(s.found, ['oak'])
  assert.equal(s.kept, undefined)
})
