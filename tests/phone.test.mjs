import assert from 'node:assert/strict'
import test from 'node:test'
import { device, held } from '../src/core/device.ts'
import { hello, lastVisit } from '../src/core/goodbye.ts'
import { home, newGame, readSave, writeSave } from '../src/core/save.ts'
import { choose, lighter } from '../src/render/choose.ts'
import { rank, tierNames, tierOf, tiers } from '../src/render/tiers.ts'

/** A pretend something, with a screen this big, and whatever is lying on its shelves. */
function pretend({
  width = 402,
  height = 874,
  fingers = 5,
  mouse = false,
  agent = 'iPhone',
  card = 'Apple GPU',
} = {}) {
  const shelf = () => {
    const m = new Map()
    return new Proxy(
      {
        getItem: (k) => m.get(k) ?? null,
        setItem: (k, v) => void m.set(k, String(v)),
        removeItem: (k) => void m.delete(k),
      },
      { get: (o, k) => o[k] ?? m.get(k), set: (o, k, v) => (m.set(k, String(v)), true) },
    )
  }
  const set = (k, value) =>
    Object.defineProperty(globalThis, k, { value, configurable: true, writable: true })
  set('localStorage', shelf())
  set('sessionStorage', shelf())
  set('name', '')
  set('screen', { width, height })
  set('navigator', { userAgent: agent, maxTouchPoints: fingers })
  set('matchMedia', (q) => ({ matches: q === '(pointer: coarse)' && !mouse }))
  const gl = {
    RENDERER: 1,
    getParameter: () => card,
    getExtension: () => null,
  }
  set('document', { createElement: () => ({ getContext: () => gl }) })
}
const iphone = () => pretend()
const desk = () =>
  pretend({
    width: 2560,
    height: 1440,
    fingers: 0,
    mouse: true,
    agent: 'Windows NT 10.0',
    card: 'NVIDIA GeForce RTX 4090',
  })
const NOTE = 'pocket-industries-2-here'
/** Somebody was here `ago` seconds ago, for `stayed` seconds, and never said goodbye. */
const leave = (tier, { ago = 2, stayed = 5, tab = (sessionStorage[NOTE] ??= 'mine') } = {}) => {
  const seen = Date.now() - ago * 1000
  localStorage.setItem(NOTE, JSON.stringify({ tier, tab, since: seen - stayed * 1000, seen }))
}

test('it knows what it is being held in', () => {
  const what = (o) => (pretend(o), [held(), device()].join())
  assert.equal(what({}), 'true,phone')
  assert.equal(what({ width: 1032, height: 1376, agent: 'Macintosh; Intel Mac OS X' }), 'true,tablet')
  // With a keyboard and a trackpad, a tablet says it is a Mac, and has a mouse.
  assert.equal(
    what({ width: 834, height: 1210, agent: 'Macintosh; Intel Mac OS X', mouse: true }),
    'true,tablet',
  )
  assert.equal(what({ width: 412, height: 915, agent: 'Linux; Android 16', mouse: true }), 'true,phone')
  assert.equal(
    what({ width: 1728, height: 1117, agent: 'Macintosh; Intel Mac OS X', mouse: true, fingers: 0 }),
    'false,computer',
  )
  // A laptop with a screen that can be touched is still a laptop.
  assert.equal(
    what({ width: 1920, height: 1080, agent: 'Windows NT 10.0', mouse: true, fingers: 10 }),
    'false,computer',
  )
})

test('whoever leaves without saying goodbye was thrown out, unless there is a better reason', async (c) => {
  iphone()
  c.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1e12 })
  const minutes = 60,
    days = 86400
  /** Come back and see. `moves`: somebody is still in, and says so while we wait. */
  const back = async (left, moves) => {
    if (left) leave('AAA', left)
    else localStorage.removeItem(NOTE)
    const said = lastVisit()
    if (moves) moves()
    c.mock.timers.tick(5000)
    return said
  }
  assert.equal(await back(null), null)
  // The page was opened again by itself, straight away.
  assert.equal(await back({ ago: 1, stayed: 40 * minutes }), 'AAA')
  // They had hardly come in, and it took them a week to try again.
  assert.equal(await back({ ago: 7 * days, stayed: 0, tab: 'other' }), 'AAA')
  // They closed that one, and opened another.
  assert.equal(await back({ ago: 20, stayed: 40 * minutes, tab: 'other' }), 'AAA')
  // The whole browser went, and they were very quick about it.
  assert.equal(await back({ ago: 2, stayed: 4, tab: 'other' }), 'AAA')
  // They are still here, in another window.
  const other = { ago: 1, stayed: 40 * minutes, tab: 'other' }
  assert.equal(await back(other, () => leave('AAA', { ...other, ago: 0 })), null)
  assert.equal(await back(other, () => localStorage.removeItem(NOTE)), null)
  // Everything went dark after a good evening, and they are back the next day.
  assert.equal(await back({ ago: days, stayed: 90 * minutes }), null)
  // Somebody has been scribbling.
  for (const junk of ['', '{', '7', '{"tier":"AAAAAAA","since":0,"seen":0}']) {
    localStorage.setItem(NOTE, junk)
    assert.equal(await lastVisit(), null, junk)
  }
})

test('saying hello and goodbye', async (c) => {
  iphone()
  const page = new EventTarget(),
    view = new EventTarget()
  c.mock.timers.enable({ apis: ['setInterval', 'Date'], now: 1e12 })
  Object.assign(document, { hidden: false, addEventListener: (...a) => page.addEventListener(...a) })
  globalThis.addEventListener = (...a) => view.addEventListener(...a)
  const note = () => JSON.parse(localStorage.getItem(NOTE))
  const show = (on) => {
    document.hidden = !on
    page.dispatchEvent(new Event('visibilitychange'))
  }
  hello('AA')
  assert.equal(note().tier, 'AA')
  c.mock.timers.tick(20000)
  assert.equal(note().seen - note().since, 20000)
  // Whatever is out of sight may be put away by anybody.
  show(false)
  assert.equal(note(), null)
  c.mock.timers.tick(20000)
  assert.equal(note(), null)
  show(true)
  assert.equal(note().seen - note().since, 40000)
  // Nobody says goodbye for anybody else.
  leave('AAA', { tab: 'other' })
  show(false)
  assert.equal(note().tier, 'AAA')
  show(true)
  assert.equal(note().tier, 'AA')
  // Turning the page is leaving, and coming back to it is coming back.
  view.dispatchEvent(new Event('pagehide'))
  c.mock.timers.tick(20000)
  assert.equal(note(), null)
  view.dispatchEvent(new Event('pageshow'))
  assert.equal(note().tier, 'AA')
})

test('nobody gets thrown out for the same thing twice', async () => {
  iphone()
  const open = async () => choose(readSave(), await lastVisit())
  const s = readSave()
  assert.equal((await open()).tier.name, 'AA')
  s.options.tier = 'AAAAA'
  s.chapter = 'honey'
  writeSave(s)
  const bold = await open()
  assert.deepEqual([bold.wish, bold.tier.name, bold.fell], ['AAAAA', 'AAAAA', null])
  leave('AAAAA')
  const next = await open()
  assert.deepEqual([next.wish, next.tier.name, next.fell], ['auto', 'AA', 'AAAAA'])
  // That has been written down, and everything else is where it was.
  localStorage.removeItem(NOTE)
  const later = await open()
  assert.deepEqual([later.wish, later.tier.name, later.fell], ['auto', 'AA', null])
  assert.equal(later.save.chapter, 'honey')
  assert.deepEqual(later.save.fell, { AAAAA: 1 })
})

test('it goes down for as long as it takes, and no further than the bottom', async () => {
  iphone()
  writeSave(readSave())
  const seen = []
  for (let i = 0; i < 4; i++) {
    const { tier } = choose(readSave(), await lastVisit())
    seen.push(tier.name)
    leave(tier.name)
  }
  assert.deepEqual(seen, ['AA', 'A', 'A', 'A'])
})

test('the address may insist, but not on what has just gone wrong', () => {
  desk()
  const by = (asked, fell = null) => choose(readSave(), fell, asked).tier.name
  assert.equal(by('AAA'), 'AAA')
  assert.equal(by('nonsense'), 'AAAAA')
  assert.equal(by('AA', 'AAAA'), 'AA')
  assert.equal(by('AAAA', 'AAAA'), 'AAA')
  assert.equal(by('AAAAA', 'AAAA'), 'AAA')
})

test('less is less, whatever it was before', () => {
  iphone()
  const s = readSave()
  s.options.tier = 'AAAAA'
  s.rated = 'A'
  lighter(s, 'AAAAA')
  assert.deepEqual([s.rated, s.options.tier], ['A', 'auto'])
  delete s.rated
  lighter(s, 'AAA')
  assert.equal(s.rated, 'AA')
  lighter(s, 'A')
  assert.equal(s.rated, 'A')
  // It is about the phone, and not about who is playing.
  s.fell = { AAA: 1 }
  assert.deepEqual(newGame(s).fell, { AAA: 1 })
  assert.deepEqual(home({ ...s, kept: readSave() }).fell, { AAA: 1 })
})

/** About how many megabytes a picture takes before there is anything in it: the sky, the shadows, and the paper it is on. */
function weight(t, w, h, density) {
  const ratio = Math.min(t.pixelRatio, density * 1.25, Math.sqrt((t.most * 1e6) / (w * h)))
  const paper = w * h * ratio ** 2
  const sky = 6 * t.sky ** 2 * 8 * (4 / 3),
    shadow = t.shadow ** 2 * 4,
    edges = paper * 12 * t.msaa
  return (sky + shadow + edges + paper * (4 + 8 * 3.4)) / 1e6
}

test('every picture fits in a hand', () => {
  for (const name of tierNames) {
    const t = tierOf(name, true)
    assert.equal(t.name, name)
    const phone = weight(t, 440, 956, 3),
      tablet = weight(t, 1032, 1376, 2)
    assert.ok(phone < 300, `${name} on a phone: ${Math.round(phone)} MB`)
    assert.ok(tablet < 420, `${name} on a tablet: ${Math.round(tablet)} MB`)
    // Asking for more never gives less.
    const less = tierOf(tierNames[Math.max(0, rank(name) - 1)], true)
    for (const k of [
      'pixelRatio',
      'msaa',
      'frequency',
      'props',
      'grass',
      'shadow',
      'sky',
      'stars',
      'ao',
      'dof',
    ])
      assert.ok(t[k] >= less[k], `${k} at ${name}`)
    // And whoever sits at a desk gets the lot.
    assert.equal(tierOf(name, false), tiers[name])
  }
})
