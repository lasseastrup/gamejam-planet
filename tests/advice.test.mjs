/** Nobody on a phone should ever be told to scroll, and nobody with a mouse to pinch. */
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import test from 'node:test'
import { advise, map, pick } from '../src/story/advice.ts'

const src = new URL('../src/', import.meta.url)
const read = (dir) =>
  readdirSync(new URL(dir, src))
    .filter((f) => f.endsWith('.ts'))
    .map((f) => [dir + f, readFileSync(new URL(dir + f, src), 'utf8')])
// The label in the settings has a list for each, and only a finger ever sees the hoop.
const files = [...read('story/'), ...read('ui/')].filter(([f]) => !/(care|hoop)\.ts$/.test(f))

const mousy =
  /\b([Cc]lick|[Ss]croll|[Zz]oom out|[Mm]ouse|[Cc]ursor|arrow keys?|[Pp]ress [A-Z]|[Hh]old the button)\b/
const handy = /\b(tap|taps|pinch|swipe|finger)\b/i
const text = /'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g
const words = (s) => [...s.matchAll(text)].map((m) => m[1] ?? m[2])

test('it is said differently to a mouse, a finger and a gamepad', () => {
  const by = (touch, pad) => ({ touch, pad })
  assert.match(advise(map, by(false, false)), /Scroll/)
  assert.match(advise(map, by(true, false)), /Pinch/)
  assert.match(advise(map, by(false, true)), /Press B/)
  // Whatever was used last, and a finger if it is not clear.
  assert.match(advise(map, by(true, true)), /Pinch/)
  assert.match(advise(pick('Honeyvale'), by(true, false)), /^Then tap Honeyvale\.$/)
  // The same for everybody, and the same as a mouse where nothing else was said.
  assert.equal(advise('It is a fish.', by(true, false)), 'It is a fish.')
  assert.equal(advise(['Hold on.', 'Tap.'], by(false, true)), 'Hold on.')
})

test('no advice tells a finger to click, or a mouse to pinch', () => {
  let said = 0
  for (const [file, code] of files) {
    // Everything that is said two or three ways: [with a mouse, with a finger, with a gamepad?]
    const ways =
      /\[\s*((?:'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`)(?:,\s*(?:'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`)){1,2}),?\s*\]/g
    const rest = code.replace(ways, (all, inside) => {
      const [mouse, finger, pad] = words(inside)
      if (!mousy.test(inside) && !handy.test(inside)) return all
      said++
      assert.doesNotMatch(finger, mousy, `${file}: "${finger}" is for a finger`)
      assert.doesNotMatch(mouse, handy, `${file}: "${mouse}" is for a mouse`)
      if (pad)
        assert.doesNotMatch(
          pad,
          /\b(click|scroll|mouse|tap|pinch|swipe|finger)\b/i,
          `${file}: "${pad}" is for a gamepad`,
        )
      return '[]'
    })
    // And whatever is only said one way has to be true for everybody.
    for (const s of words(rest.replace(/^\s*(\/\/|\/?\*).*$/gm, '')))
      if (/ /.test(s) && /^[A-Z]/.test(s))
        assert.ok(!mousy.test(s) && !handy.test(s), `${file}: "${s}" is said to everybody`)
  }
  assert.ok(said > 20, `only ${said} found`)
})
