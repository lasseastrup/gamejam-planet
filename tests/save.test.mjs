import assert from 'node:assert/strict'
import test from 'node:test'
import { newGame, readSave, writeSave } from '../src/core/save.ts'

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
