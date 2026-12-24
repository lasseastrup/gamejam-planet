/**
 * The new game, as people will get it: the built page, real clicks, real keys, and one very patient robot.
 * Run `npm run build` first. Parts can be asked for by name: `node tests/browser.mjs story hole`.
 */
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview } from 'vite'

const server = await preview({
  build: { outDir: process.env.DIST ?? 'dist' },
  preview: { host: '127.0.0.1', port: Number(process.env.PORT ?? 4174) },
})
const url = server.resolvedUrls.local[0]
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ['--enable-unsafe-swiftshader'],
})
const KEY = 'pocket-industries-2'
const everybody = ['bram', 'lagoon', 'honey', 'frost', 'rose', 'mo']

/** Everything that ever happens, in the order it does. */
const done =
  'lid dawn wake neighbours hair beat song map been-lagoon air tongue whales light lsong been-honey sip lush jelly hsong been-frost frozen warm thanks bighat friends fsong been-rose peek gifts frog top rose honey lagoon inline hole found office carried home fromthetop awake label giant outside sting guided evening encore skyward orders plaster friend duck stars picture'.split(
    ' ',
  )
const flags = (some) => Object.fromEntries(some.map((k) => [k, 1]))
/** The first evening after the story, with most people already introduced. */
const evening = (extra = {}) => {
  const seat = (a) => [Math.sin(a) * 32, 0, -Math.cos(a) * 32]
  return {
    v: 2,
    colour: '#ffb52e',
    chapter: 'free',
    found: ['sheep', 'cow', 'tree', 'flower', 'rock', 'cottage', 'fish', 'shell', 'camel', 'cloud'],
    mods: [],
    flags: { ...flags(done), base: 15, seenFound: 10 },
    things: {},
    taken: {},
    moon: [-0.1, 0, -1],
    moved: {
      bram: seat(0),
      lagoon: seat(-0.92),
      honey: seat(0.92),
      frost: seat(-0.46),
      rose: seat(0.46),
      mo: [7.1, -0.3, -30.3],
    },
    options: { tier: 'auto', music: 0.8, things: 0.8, voices: 1, subtitles: true, big: false, calm: false },
    played: 0,
    ...extra,
  }
}

/** In the middle of it, with `next` still to come. */
const midway = (chapter, next) =>
  evening({ chapter, flags: flags(done.slice(0, done.indexOf(next))), moved: { frost: [-31, 1, -21] } })

const errors = []
async function open({
  save,
  query = '&still&silent',
  tier = 'A',
  width = 960,
  height = 540,
  worlds = false,
  keeps = true,
  touch = false,
} = {}) {
  const context = await browser.newContext({
    viewport: { width, height },
    acceptDownloads: true,
    isMobile: touch,
    hasTouch: touch,
  })
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(e.stack ?? e.message))
  page.on('console', (m) => {
    // This browser draws everything with the processor, and says so.
    if (m.type() === 'error' && !/KHR_parallel_shader_compile/.test(m.text())) errors.push(m.text())
  })
  if (save)
    await page.addInitScript(
      ([k, s, keeps]) => {
        if (keeps) return localStorage.getItem(k) ?? localStorage.setItem(k, JSON.stringify(s))
        const get = () => {
          throw new DOMException('Not in here.', 'SecurityError')
        }
        Object.defineProperty(window, 'localStorage', { get })
        window.name ||= k + JSON.stringify(s)
      },
      [KEY, save, keeps],
    )
  await page.goto(url + `?dev&tier=${tier}&sky=256` + query)
  await ready(page)
  if (worlds) await page.evaluate(() => window.c.summon())
  return page
}
async function ready(page) {
  await page.waitForFunction('window.ready', null, { timeout: 90000 })
  await page.evaluate(() => {
    window.g.steady = true
    window.heard = []
    window.g.on('line', ({ id }) => window.heard.push(id))
  })
}
/** Move the game along by this many thirtieths of a second. */
const steps = (page, n) =>
  page.evaluate((n) => {
    for (let i = 0; i < n; i++) window.g.step(1 / 30)
  }, n)
/** Move it along until something is true. */
async function until(page, what, seconds = 60) {
  for (let t = 0; t < seconds; t += 0.5) {
    if (
      await page.evaluate((what) => {
        const f = new Function('g', 'c', 'd', 'return ' + what)
        for (let i = 0; i < 15; i++) {
          if (f(window.g, window.c, window.d)) return true
          window.g.step(1 / 30)
        }
        return false
      }, what)
    )
      return
    // Let the page do whatever pages do.
    await page.waitForTimeout(4)
  }
  const [heard, about] = await page.evaluate(() => [
    window.heard.slice(-6).join(),
    window.g.place.things
      .filter((t) => t.awake)
      .map((t) => `${t.id} (${t.state})`)
      .join(', '),
  ])
  assert.fail(`never happened: ${what}\nlast heard: ${heard}\nin use: ${about}`)
}
/** Where something is on the screen. */
const where = (page, what) =>
  page.evaluate((what) => {
    const v = new Function('g', 'c', 'd', 'return ' + what)(window.g, window.c, window.d).clone()
    v.project(window.g.stage.camera)
    return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight]
  }, what)
const saved = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY)
const calm = 'c.evening && g.stage.fade < 0.01 && g.rig.far > 0.95 && !g.rig.travelling && !g.rig.film'

/** The first two minutes, done the way somebody would do them. */
async function opening() {
  const page = await open()
  assert.equal(await page.locator('#go').innerText(), 'Clock in')
  await page.click('#go')
  await until(page, "d.asking?.text === 'badge'")
  await page.locator('#old .swatches button').nth(3).click()
  await until(page, "d.asking?.text === 'fly'")
  const colour = await page.evaluate(() => window.g.save.colour)
  for (let i = 0; i < 40; i++) {
    await page.mouse.move(480 + 200 * Math.cos(i / 3), 270 + 120 * Math.sin(i / 3))
    await steps(page, 4)
  }
  await until(page, "d.asking?.text === 'crate' && !g.rig.travelling")
  await steps(page, 60)
  // Press, hold, and it is a drill.
  const crate = "g.place.things.find((t) => t.id === 'crate')"
  await page.mouse.move(...(await where(page, `g.place.living.ground.localToWorld(${crate}.pos.clone())`)))
  await steps(page, 6)
  await page.mouse.down()
  await steps(page, 8)
  await until(page, "g.hand.held?.id === 'drill'", 3)
  await until(page, "d.asking?.text === 'nose'")
  const at = await where(
    page,
    `(() => {
      const y = g.place.living.who.face.nose.y
      return g.place.living.ground.localToWorld(
        g.place.position.clone().set(0, Math.sin(y), Math.cos(y)).multiplyScalar(1.06),
      )
    })()`,
  )
  await page.mouse.move(at[0], at[1], { steps: 6 })
  await steps(page, 40)
  await page.mouse.up()
  await until(page, "window.heard.includes('ow1')", 40)
  // And that is the end of version one.
  await until(page, "g.save.chapter === 'bram'", 60)
  assert.equal((await saved(page)).colour, colour)
  await page.reload()
  await ready(page)
  assert.equal(await page.locator('#go').innerText(), 'Carry on')
  await page.click('#go')
  await until(page, "d.asking?.text === 'whatever that is off his eyelid'")
  await page.context().close()
  console.log('Clocking in, drilling, apologising and carrying on passed')
}

/** Coming back another day. */
async function door() {
  const page = await open({ save: evening({ played: 3700 }), worlds: true })
  const sign = page.locator('.door')
  assert.match(await sign.innerText(), /Good morning\.[^]*one hour and 2 min on the job · 10 of 115 found/)
  await steps(page, 30)
  // The letters swing, and he looks.
  const lean = () => page.evaluate(() => window.welcome.title.lean)
  const before = await lean()
  const [x, y] = await page.evaluate(() => {
    const p = window.welcome.title.spot(2)
    return [((p.x + 1) / 2) * innerWidth, ((1 - p.y) / 2) * innerHeight]
  })
  await page.mouse.move(x - 12, y)
  await steps(page, 1)
  await page.mouse.move(x, y)
  await steps(page, 1)
  await page.mouse.down()
  await page.mouse.up()
  await steps(page, 3)
  assert.ok((await lean()) > before + 0.1, 'nothing swings')
  // Left alone for long enough, he rests his eyes.
  await steps(page, 30 * 27)
  assert.ok(await page.evaluate(() => window.g.place.living.face.mood === 'asleep'))
  await page.mouse.move(x + 40, y + 200)
  await steps(page, 60)
  assert.ok(await page.evaluate(() => window.g.place.living.face.mood !== 'asleep'))
  await sign.getByText('Settings').click()
  await page.locator('#desk').getByText('Care instructions').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('#desk').getByText('Care instructions').waitFor({ state: 'detached' })
  // Nothing is thrown away without asking.
  await sign.getByText('Start again').click()
  await sign.getByText('No!').click()
  assert.equal((await saved(page)).chapter, 'free')
  // In, from the sofa.
  await page.evaluate(() => {
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }))
    window.pad = { connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons }
    navigator.getGamepads = () => [window.pad]
  })
  await page.waitForTimeout(200)
  await page.evaluate(() => (window.pad.buttons[0] = { pressed: true, value: 1 }))
  await page.waitForTimeout(200)
  await page.evaluate(() => (window.pad.buttons[0] = { pressed: false, value: 0 }))
  await until(page, 'c.evening && g.stage.fade < 0.01', 60)
  await page.locator('.door').waitFor({ state: 'detached' })
  await page.context().close()
  console.log('The front door passed')
}

/** Everything that can be opened, with a mouse, a keyboard and a gamepad. */
async function panels() {
  const page = await open({ save: evening(), worlds: true })
  await page.click('#go')
  await until(page, calm)
  await steps(page, 30)

  // Changing the sharpness wipes the picture, and nobody should ever see that.
  const light = await page.evaluate(() => {
    const { g } = window
    const { steady } = g,
      raf = window.requestAnimationFrame,
      small = document.createElement('canvas').getContext('2d')
    window.requestAnimationFrame = () => 0
    const look = () => {
      small.drawImage(g.stage.renderer.domElement, 0, 0, 8, 8)
      return small.getImageData(0, 0, 8, 8).data.reduce((a, v, i) => (i % 4 < 3 ? a + v : a), 0)
    }
    g.steady = false
    const seen = [0.7, 1].map((scale) => {
      g.governor.frame = () => ((g.governor.scale = scale), true)
      g.lastDraw = 0
      g.loop(performance.now())
      return [g.stage.renderer.domElement.width, look()]
    })
    delete g.governor.frame
    g.steady = steady
    window.requestAnimationFrame = raf
    return seen
  })
  assert.ok(light[0][0] < light[1][0], 'the sharpness changed')
  assert.ok(light[0][1] > 0 && light[1][1] > 0, 'an empty picture: ' + light)

  // The field guide.
  await page.keyboard.press('g')
  await page.locator('.book').waitFor()
  assert.ok((await page.locator('.book .tab').count()) >= 5)
  for (const tab of await page.locator('.book .tab').all()) await tab.click()
  await page.keyboard.press('Escape')
  await page.locator('.book').waitFor({ state: 'detached' })

  // A card for something new opens the book at the right page.
  await page.evaluate(() => {
    window.g.save.found.push('gnome')
    window.controls.ui.discovered('gnome')
  })
  await steps(page, 40)
  await page.getByText('Garden Gnome').first().click()
  await page.locator('.book').waitFor()
  assert.match(await page.locator('.book').innerText(), /Fishing for compliments/)
  await page.locator('.book .shut').click()
  await page.locator('.book').waitFor({ state: 'detached' })

  // Settings are kept.
  await page.keyboard.press('Escape')
  const care = page.locator('#desk')
  await care.getByText('Care instructions').waitFor()
  // A slider keeps its arrows, and gives every other key back.
  const knob = care.locator('input[type=range]').first()
  const loud = await knob.inputValue()
  await knob.focus()
  await page.keyboard.press('ArrowLeft')
  assert.notEqual(await knob.inputValue(), loud)
  await page.keyboard.press('Escape')
  await care.getByText('Care instructions').waitFor({ state: 'detached' })
  await page.keyboard.press('Escape')
  await care.getByText('Care instructions').waitFor()
  await care.getByText('Bigger words').click()
  // The browser takes a moment to fill the screen, and the switch has to wait for it.
  const fill = (checked) => care.getByRole('switch', { name: 'Fill the screen', checked })
  for (const [on, how] of [
    [true, () => fill().click()],
    [false, () => fill().click()],
    [true, () => page.keyboard.press('f')],
    [false, () => page.keyboard.press('f')],
  ]) {
    await how()
    await page.waitForFunction((on) => !!document.fullscreenElement === on, on)
    await fill(on).waitFor()
  }
  await care.getByText('Calm').click()
  await care.getByText('Carry on').click()
  await steps(page, 2)
  let s = await saved(page)
  if (!s.options.big) {
    await page.evaluate(() => window.g.keep())
    s = await saved(page)
  }
  assert.equal(s.options.big, true)
  assert.equal(s.options.calm, true)

  // A picture of everybody, to keep and to send.
  await page.keyboard.press('p')
  await page.locator('.finder .shutter').waitFor()
  await steps(page, 60)
  // With the pilot in it, and not a speck on the map.
  assert.ok(await page.evaluate(() => window.g.rig.far > 0.9 && window.g.hand.front > 0.9))
  assert.ok(await page.evaluate(() => window.g.saucer.pilot.doing && window.g.saucer.pilot.gazing))
  await page.keyboard.press('Space')
  await page.evaluate(() => {
    window.g.draw(1 / 60)
    window.g.develop?.(window.g.stage.renderer.domElement)
    window.g.develop = null
  })
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('.result').getByText('Keep it').click(),
  ])
  assert.match(file.suggestedFilename(), /^postcard-.+\.png$/)
  // Also with the other mouse button, and through whatever page this one is in.
  await page.locator('.result .card img').waitFor()
  await page.evaluate(() => {
    window.claude = { use: async () => ({ save: async (f) => (window.carried = f) }) }
  })
  await page.locator('.result').getByText('Keep it').click()
  await page.waitForFunction(() => window.carried?.data.type === 'image/png')
  assert.equal(await page.evaluate(() => window.carried.filename), file.suggestedFilename())
  await page.locator('.result').getByText('Post it to Mo').click()
  await page.waitForTimeout(800)
  await page.keyboard.press('Escape')
  await steps(page, 60)
  await page.waitForFunction(() => window.g.album.list.length === 1)

  // There and back with the map.
  await page.evaluate(() => window.g.visit(window.g.places.get('bram')))
  await until(page, '!g.rig.travelling && g.rig.far < 0.05', 20)
  await page.keyboard.press('m')
  await until(page, calm, 20)

  // The same again, from the sofa.
  await page.evaluate(() => {
    window.pad = { connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) } // prettier-ignore
    navigator.getGamepads = () => [window.pad]
  })
  const press = async (i) => {
    await page.evaluate((i) => (window.pad.buttons[i] = { pressed: true, value: 1 }), i)
    await steps(page, 2)
    await page.evaluate((i) => (window.pad.buttons[i] = { pressed: false, value: 0 }), i)
    await steps(page, 2)
  }
  await press(9)
  await care.getByText('Care instructions').waitFor()
  assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Carry on')
  await press(12)
  assert.notEqual(await page.evaluate(() => document.activeElement.textContent), 'Carry on')
  await press(13)
  await press(0)
  await page.locator('#desk').getByText('Care instructions').waitFor({ state: 'detached' })
  await press(3)
  await page.locator('.book').waitFor()
  await press(1)
  await page.locator('.book').waitFor({ state: 'detached' })

  // Start again: asked twice, the settings stay, and so does the game it all came from.
  await page.evaluate(() => localStorage.setItem('pocket-industries.save.v1', 'mine'))
  await page.keyboard.press('Escape')
  await care.getByText('Start again').click()
  await Promise.all([page.waitForNavigation(), care.getByText('Really?').click()])
  await ready(page)
  assert.equal(await page.locator('#go').innerText(), 'Clock in')
  s = await saved(page)
  assert.equal(s.chapter, '')
  assert.equal(s.options.calm, true)
  assert.equal(await page.evaluate(() => localStorage.getItem('pocket-industries.save.v1')), 'mine')
  await page.context().close()
  console.log('Guide, cards, settings, postcards, map, gamepad and starting again passed')
}

/** With the sound on, and nobody turning the handle. */
async function sound() {
  const page = await open({ save: evening(), query: '', width: 480, height: 270 })
  await page.click('#go')
  await page.waitForFunction(() => window.sound.ready && window.g.time > 2, null, { timeout: 60000 })
  const now = () =>
    page.evaluate(() => [window.sound.engine.ctx.state, window.g.time, window.g.song.position])
  const a = await now()
  assert.equal(a[0], 'running')
  await page.waitForTimeout(1500)
  const b = await now()
  assert.ok(b[1] > a[1] && b[2] > a[2])
  // The game waits while somebody is reading the label, if anybody was in the middle of something.
  await page.evaluate(() => {
    window.controls.desk.busy = () => true
    window.controls.act('options')
  })
  await page.waitForFunction(() => window.sound.engine.ctx.state === 'suspended')
  const c = await now()
  await page.waitForTimeout(600)
  assert.equal((await now())[1], c[1])
  await page.keyboard.press('Escape')
  await page.waitForFunction((t) => window.sound.engine.ctx.state === 'running' && window.g.time > t, c[1])
  // Holding the space bar hurries a scene along.
  await page.evaluate(() => {
    window.d.talk.scene++
  })
  await page.evaluate(() => document.activeElement.blur())
  await page.keyboard.down('Space')
  await page.waitForFunction(() => window.g.rush > 1, null, { timeout: 20000 })
  await page.keyboard.up('Space')
  await page.waitForFunction(() => window.g.rush === 1, null, { timeout: 20000 })
  await page.context().close()
  console.log('Sound, pausing and hurrying passed')
}

/** Through the lining, into the game all this grew out of, and home again. */
async function hole() {
  const page = await open({ save: evening(), worlds: true, query: '&still&silent' })
  await page.click('#go')
  await until(page, calm)
  await Promise.all([
    page.waitForURL(/classic/, { timeout: 90000 }),
    (async () => {
      await page.evaluate(() => window.c.evening.hole.tap())
      for (let i = 0; i < 80; i++)
        if (
          !(await page
            .evaluate(() => {
              for (let i = 0; i < 10; i++) window.g.step(1 / 30)
              return true
            })
            .catch(() => false))
        )
          break
    })(),
  ])
  // It is the same planet, in the same place, and it is the real thing.
  await page.locator('#boot').waitFor({ state: 'hidden', timeout: 60000 })
  const [mine, theirs] = await page.evaluate(() => {
    const css = document.documentElement.style
    const img = document.querySelector('#arrival img')
    return [
      img && [parseFloat(img.style.width) * 0.73544, parseFloat(img.style.top)],
      [parseFloat(css.getPropertyValue('--diameter')), parseFloat(css.getPropertyValue('--center'))],
    ]
  })
  if (mine) for (const i of [0, 1]) assert.ok(Math.abs(mine[i] - theirs[i]) < 1, `${mine} and ${theirs}`)
  await page.locator('#arrival').waitFor({ state: 'detached' })
  await page.locator('[data-do="tool-hub"]:visible').first().click()
  // Somebody has been watching.
  await page.locator('#wayback').click()
  await page.waitForURL((u) => !/classic/.test(u.pathname))
  await page.waitForFunction((k) => JSON.parse(localStorage.getItem(k)).flags.through === 1, KEY)
  assert.ok(await page.evaluate(() => !!localStorage.getItem('pocket-industries.save.v1')))
  await page.context().close()
  console.log('Through the hole and back passed')
}

/** A graphics card gives up in the middle of everything, in a browser that keeps things and in one that will not. */
async function dark(keeps = true) {
  const save = evening({ found: ['sheep', 'cow'] })
  const page = await open({ save, tier: 'AA', width: 480, height: 270, keeps })
  await page.evaluate(() => {
    window.before = true
    window.g.stage.renderer.getContext().getExtension('WEBGL_lose_context').loseContext()
  })
  await page.locator('#boot', { hasText: 'light switch' }).waitFor()
  await page.waitForFunction(() => !window.before && window.ready, null, { timeout: 90000 })
  // Nothing is lost, and it will go a bit easier on it from now on.
  const kept = keeps ? await saved(page) : await page.evaluate(() => window.g.save)
  assert.equal(kept.rated, 'A')
  assert.equal(kept.chapter, 'free')
  assert.deepEqual(kept.found, ['sheep', 'cow'])
  await page.click('#go')
  await page.context().close()
  if (keeps) return dark(false)
  console.log('Losing the graphics card, and carrying on without a fuss, passed')
}

/** A phone throws somebody out for bringing too much, and says nothing. It must not happen again the next time. */
async function thrown() {
  const save = evening({ played: 3700 })
  save.options.tier = 'AAAAA'
  // Half the size of a real one, because of who has to draw it here.
  const context = await browser.newContext({
    viewport: { width: 201, height: 437 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  })
  await context.addInitScript(
    ([k, s]) => localStorage.getItem(k) ?? localStorage.setItem(k, JSON.stringify(s)),
    [KEY, save],
  )
  const come = async () => {
    const page = await context.newPage()
    page.on('pageerror', (e) => errors.push(e.stack ?? e.message))
    await page.goto(url + '?dev&still&silent&sky=256')
    await ready(page)
    return page
  }
  const now = (page) =>
    page.evaluate(() => {
      const { wish, tier } = window.g
      return [wish, tier.name, document.querySelector('.excuse')?.textContent ?? '']
    })
  // Somebody insists, and gets it, without the parts that no phone can carry.
  const first = await come()
  assert.deepEqual(await now(first), ['AAAAA', 'AAAAA', ''])
  assert.ok(await first.evaluate(() => window.g.tier.sky <= 1024 && window.g.stage.width <= 402))
  // Another one next to it is not a reason to think that anything is wrong.
  const second = await come()
  assert.deepEqual(await now(second), ['AAAAA', 'AAAAA', ''])
  await second.close()
  const mine = (k) => JSON.parse(localStorage.getItem(k))?.tab === sessionStorage.getItem(k)
  await first.waitForFunction(mine, KEY + '-here')
  const gone = first.waitForEvent('crash')
  const wire = await context.newCDPSession(first)
  wire.send('Page.crash').catch(() => {})
  await gone
  const third = await come()
  const [wish, tier, excuse] = await now(third)
  assert.deepEqual([wish, tier], ['auto', 'A'])
  assert.match(excuse, /a bit much for this phone last time, so here is a lighter one.*where you left it/)
  assert.deepEqual((await saved(third)).found, save.found)
  await third.locator('.door').getByText('Settings').tap()
  await third.locator('[data-t="AAAAA"]').tap()
  assert.match(await third.locator('.blurb').innerText(), /crazy phones\. It was a bit much last time\./)
  await third.locator('[data-t="auto"]').tap()
  await third.locator('#desk').getByText('Carry on').tap()
  // Leaving through the door is fine, and nobody needs to hear about it for ever.
  await third.reload()
  await ready(third)
  assert.deepEqual(await now(third), ['auto', 'A', ''])
  await third.locator('#go').tap()
  await until(third, 'c.evening && g.stage.fade < 0.01', 60)
  await context.close()
  console.log('Being thrown out by a phone, and coming back with less, passed')
}

/** Somebody who does as they are asked, and not a moment sooner. */
const robot = (page) =>
  page.evaluate(() => {
    window.bot = { of: null, at: 0 }
    window.turn = (n) => {
      const { g, d, bot } = window
      const chapter = g.save.chapter
      for (let i = 0; i < n; i++) {
        g.step(1 / 20)
        const a = d.asking
        if (a !== bot.of) {
          bot.of = a
          bot.at = g.time + 1.2
        }
        if (a && g.time > bot.at) {
          bot.at = g.time + 0.8
          a.solve?.()
        }
        if (g.save.chapter !== chapter || g.paused) break
      }
      return [g.save.chapter, g.time, window.heard.at(-1), a_(d)]
    }
    const a_ = (d) => d.asking?.text
  })

/** Somebody is shown how it was, and when they get home nothing has moved. */
async function album() {
  const page = await open({
    save: evening({ things: { bram: [{ id: 'cow', at: [0, 0.3, 1] }] } }),
    worlds: true,
  })
  const desk = page.locator('#desk')
  const same = async () => {
    const { played, options, ...rest } = await saved(page)
    return rest
  }
  /** Press something, and wait for the lights to come back on. */
  const go = async (press) => {
    await Promise.all([page.waitForNavigation(), press()])
    await ready(page)
  }
  const inside = async () => {
    // Some browsers let people straight in, and some want to hear it from them first.
    if (await page.locator('#go').count()) await page.click('#go')
    await page.waitForFunction((n) => window.g.places.size === n, everybody.length, { timeout: 60000 })
  }
  const snap = async (id) => {
    const before = await page.evaluate((id) => window.g.album.of(id), id)
    await page.evaluate((id) => void (window.g.album.take(id), window.g.draw(1 / 60)), id)
    await page.waitForFunction(([id, was]) => window.g.album.of(id) !== was, [id, before])
  }
  const shelf = () => page.evaluate(() => localStorage.getItem('pocket-industries-2-album-w5'))
  await page.click('#go')
  await until(page, calm)
  // Hers, if she took one, and somebody else's if she did not.
  await snap('w5')
  const w5 = await shelf()
  await page.keyboard.press('Escape')
  await desk.getByText('Show somebody').click()
  assert.equal(await desk.locator('.snap').count(), 20)
  assert.match(await desk.locator('[data-id=then-me] img').getAttribute('src'), /^data:image/)
  assert.match(await desk.locator('[data-id=then-top] img').getAttribute('src'), /^\.\/art\/then\/top/)
  const home = await same()
  await desk.locator('[data-id=then-whales]').click()
  await go(() => desk.getByText('Be there again').click())
  await inside()
  assert.equal((await saved(page)).chapter, 'lagoon')
  assert.equal(await page.evaluate(() => window.g.places.get('bram').things.some((t) => t.id === 'cow' && t.dir.z > 0.9)), false) // prettier-ignore
  await robot(page)
  for (let i = 0; i < 40 && !(await desk.locator('.after').count()); i++)
    await page.evaluate(() => window.turn(80))
  assert.match(await desk.locator('.after').innerText(), /the bass section[^]*Nothing else to report/)
  assert.ok(await page.evaluate(() => window.heard.includes('l12')))
  // What has not happened yet is not in there yet, and what a guest gets up to does not stay.
  const list = () => page.evaluate(() => window.g.album.list.map((s) => s.id))
  assert.deepEqual(await list(), [])
  await snap('w5')
  await page.waitForFunction(() => window.g.album.of('whales'))
  assert.deepEqual(await list(), ['whales', 'w5'])
  assert.equal(await shelf(), w5)

  // On to the next one, and enough of that.
  await go(() => desk.getByText('The next one').click())
  await inside()
  const then = await saved(page)
  assert.deepEqual([then.chapter, then.until, then.kept.chapter], ['lagoon', 'light', 'free'])
  await steps(page, 20)
  await page.keyboard.press('Escape')
  await go(() => desk.getByText('Back to this evening').click())
  assert.deepEqual(await same(), home)

  // All the way back to the beginning, from the front door, and home again.
  await page.evaluate(() => history.replaceState(null, '', location.pathname + location.search))
  await page.reload()
  await ready(page)
  await page.getByText('Start again').click()
  await go(() => page.getByText('Only to show somebody').click())
  assert.equal(await page.locator('#go').innerText(), 'Clock in')
  assert.equal((await saved(page)).chapter, '')
  await go(() => page.getByText('Back to this evening').click())
  assert.deepEqual(await same(), home)
  await page.context().close()
  console.log('Being shown how it was, and coming home to how it is, passed')
}

/** Somebody closed the page in the middle of it, and is back. Nothing has become impossible in the meantime. */
async function again() {
  const page = await open({ save: midway('frost', 'thanks') })
  await page.click('#go')
  await until(page, "d.asking?.text === 'hat' && g.places.size === 6", 90)
  const js = (f, a) => page.evaluate(f, a)
  const be = async (id) => {
    await js((id) => (window.g.rig.jump(window.g.places.get(id), { dist: 3.6 }), window.g.rig.free()), id)
    await steps(page, 30)
  }
  // Whoever has been visited is still at home, which is as well, because that is where the wool is.
  const shut = await js(() =>
    ['bram', 'lagoon', 'honey', 'frost'].filter((id) => !window.g.mayVisit(window.g.places.get(id))),
  )
  assert.deepEqual(shut, [], 'not at home any more')

  // There are stones on Bramblewick even where there is hardly room for trees, and more when they are gone.
  await be('bram')
  const stones = () =>
    js(() => window.g.place.things.filter((t) => t.id === 'rock' && t.state === 'ground').length)
  assert.ok((await stones()) > 1, 'nothing to build a cottage with')
  const none = await js(() => {
    const { place } = window.g
    const { sets } = place.living.data.props
    // Every last one, those that stand between the trees as well.
    for (const set of sets.filter((s) => s.kind === 'rock'))
      for (let index = 0; index < set.count; index++)
        if (!place.taken.has('rock' + index)) place.uproot({ set, index, dir: place.gaze.clone() })
    for (const t of [...place.things]) if (t.id === 'rock') place.remove(t)
    return place.left('rock')
  })
  assert.equal(none, 0)
  await until(page, "g.place.things.some((t) => t.id === 'rock' && t.state === 'ground')", 20)

  // Somebody has shown the bees what to do, and they still know.
  await be('honey')
  await until(page, "g.place.things.some((t) => t.id === 'big' && t.state === 'ground')", 60)

  // The moon still comes along.
  await be('lagoon')
  const moon = 'g.place.things.find((t) => t.leash)'
  await js(() => {
    const { g } = window
    const { dir } = g.place.things.find((t) => t.leash)
    g.rig.yaw.set(Math.atan2(dir.x, dir.z))
  })
  await steps(page, 30)
  // By the middle of it. Behind its feet there are palms.
  await page.mouse.move(
    ...(await where(page, `g.hand.middle({ kind: 'thing', thing: ${moon} }, ${moon}.pos.clone())`)),
  )
  await steps(page, 4)
  assert.ok(await js(() => !!window.g.hand.hover.thing?.leash), 'the moon cannot be picked up')
  await page.context().close()

  // A present that was put down on top of something, and is something else now, has still been delivered.
  const party = await open({ save: midway('rose', 'gifts') })
  await party.click('#go')
  await until(
    party,
    "d.asking && g.place.id === 'rose' && g.hand.enabled && g.place.things.some((t) => t.state === 'hung' && t.mute && !t.fixed)",
    90,
  )
  const count = () => party.evaluate(() => window.d.asking?.have?.() ?? 9)
  const before = await count()
  await party.evaluate(() => {
    const { g } = window
    const gift = g.place.things.find((t) => t.state === 'hung' && t.mute && !t.fixed)
    g.hand.take(gift, false)
  })
  await steps(party, 20)
  await party.evaluate(() => {
    const { g } = window
    const gift = g.hand.lose()
    gift.state = 'gone'
    g.place.remove(gift)
  })
  await until(party, `(d.asking?.have?.() ?? 9) > ${before}`, 30)
  await party.context().close()
  console.log('Closing the page in the middle, and finding everything still possible, passed')
}

/** The same page on a phone, and nothing but fingers. */
async function phone(save, more = {}) {
  const page = await open({ save, width: 402, height: 760, touch: true, ...more })
  const wire = await page.context().newCDPSession(page)
  const on = new Map()
  const tell = (type, some) =>
    wire.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: some.map(([id, [x, y]]) => ({ id, x, y })),
    })
  const hand = {
    down: (x, y, id = 1) => (on.set(id, [x, y]), tell('touchStart', [...on])),
    /** Browsers pass these on once a picture, and pictures take a while here. */
    async move(x, y, id = 1) {
      on.set(id, [x, y])
      await tell('touchMove', [...on])
      await page.evaluate(([x, y]) => window.arrived(x, y), [x, y])
    },
    /** With others still there, it is the one that leaves that gets mentioned. */
    up(id = 1) {
      const gone = [id, on.get(id)]
      on.delete(id)
      return tell('touchEnd', on.size ? [gone] : [])
    },
    lost: () => (on.clear(), tell('touchCancel', [])),
    async tap([x, y]) {
      await hand.down(x, y)
      await steps(page, 3)
      await hand.up()
      await steps(page, 3)
    },
    /** From here to there, after a rest. */
    async drag(from, to, rest = 0) {
      await hand.down(...from)
      await steps(page, rest)
      for (let i = 1; i <= 8; i++) {
        await hand.move(from[0] + ((to[0] - from[0]) * i) / 8, from[1] + ((to[1] - from[1]) * i) / 8)
        await steps(page, 1)
      }
    },
  }
  await tools(page)
  return [page, hand]
}
/** The same with a mouse. */
async function desk(save) {
  const page = await open({ save, width: 1280, height: 720 })
  const { mouse } = page
  const hand = {
    async down(x, y) {
      await mouse.move(x, y)
      await steps(page, 1)
      await mouse.down()
    },
    move: (x, y) => mouse.move(x, y),
    up: () => mouse.up(),
    /** Anything on the beam needs a moment to catch up, or it is thrown. */
    async tap(at, ready = 0) {
      await mouse.move(...at)
      await steps(page, ready)
      await hand.down(...at)
      await steps(page, 3)
      await hand.up()
      await steps(page, 3)
    },
  }
  await tools(page)
  return [page, hand]
}
/** For finding things on the page. */
const tools = (page) =>
  page.evaluate(() => {
    const { g } = window
    const last = new Map()
    let look = () => {}
    for (const k of ['pointerdown', 'pointermove'])
      addEventListener(k, (e) => (last.set(e.pointerId, [e.clientX, e.clientY]), look()), true)
    window.arrived = (x, y) =>
      new Promise((ok) => {
        look = () => {
          if (![...last.values()].some((q) => Math.hypot(q[0] - x, q[1] - y) < 1)) return
          look = () => {}
          ok()
        }
        look()
      })
    const page = (v) => {
      v.project(g.stage.camera)
      return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight]
    }
    const ground = () => (g.place.living.ground.updateWorldMatrix(true, false), g.place.living.ground)
    Object.assign(window, {
      page,
      /** Where some spot on the ground is on the page. */
      at: (dir) => page(ground().localToWorld(dir.clone().normalize().multiplyScalar(g.place.floor(dir)))),
      /** And where the middle of something is. */
      seen(t) {
        t.root.updateWorldMatrix(true, true)
        t.body.geometry.computeBoundingBox()
        return page(t.body.localToWorld(t.body.geometry.boundingBox.getCenter(t.pos.clone())))
      },
      thing: (id) => g.place.things.find((t) => t.id === id && t.state !== 'gone'),
      up: () => g.hand.held?.id ?? g.hand.tow?.id ?? null,
      /** One of those, where nobody has to go and look for it: the one most in the middle. */
      about: (id) =>
        g.place.things
          .filter((t) => {
            if (t.id !== id || t.state !== 'ground' || t.fixed || t.dir.angleTo(g.place.gaze) > 1.12)
              return false
            const [x, y] = window.seen(t)
            return x > 8 && x < innerWidth - 8 && document.elementFromPoint(x, y)?.id === 'view'
          })
          .sort((a, b) => a.dir.angleTo(g.place.gaze) - b.dir.angleTo(g.place.gaze))[0],
      /** All of those, round and round. */
      away(ids) {
        for (const t of g.place.things)
          if (ids.includes(t.id) && t.state === 'ground' && !t.fixed) {
            t.awake = true
            t.pos.setLength(1.7)
            g.place.intoOrbit(t)
          }
      },
    })
  })
const near = (a, b, most, what) =>
  assert.ok(
    Math.hypot(a[0] - b[0], a[1] - b[1]) < most,
    `${what}: ${a.map(Math.round)} and not ${b.map(Math.round)}`,
  )

/** Picking things up and putting them down again, on a phone. */
async function fingers() {
  const [page, hand] = await phone(evening(), { worlds: true })
  await page.click('#go')
  await until(page, calm)
  const js = (f, a) => page.evaluate(f, a)
  const up = () => js(() => window.up())

  // Whatever is pointed at is what the beam lands on, on everybody.
  for (const id of everybody) {
    await js((id) => window.g.rig.jump(window.g.places.get(id), { dist: 3.6 }), id)
    await js(() => window.g.rig.free())
    await steps(page, 20)
    const off = await js(() => {
      const { g, at } = window
      let worst = 0
      for (const [x, y] of [
        [0, 0.1],
        [0.4, 0.2],
        [-0.4, 0.1],
        [0.2, -0.1],
        [-0.2, 0.24],
      ]) {
        g.input.pointer.set(x, y)
        g.hand.at.set(x, y)
        g.step(1 / 60)
        const [px, py] = at(g.hand.dir)
        worst = Math.max(worst, Math.hypot(px - ((x + 1) / 2) * innerWidth, py - ((1 - y) / 2) * innerHeight))
      }
      return worst
    })
    assert.ok(off < 4, `on ${id} the beam lands ${Math.round(off)} pixels away from the pointer`)
  }

  // Two things, and three places with nothing else on them.
  await js(() => window.g.rig.jump(window.g.places.get('bram'), { dist: 3.6 }))
  await js(() => {
    const { g } = window
    g.rig.free()
    const p = g.place
    window.spots = [
      [-0.45, 0.8],
      [0.5, 0.75],
      [0, 1.05],
      [0.62, -0.1],
    ].map(([lon, lat]) => p.dry(lon, lat))
    for (const s of window.spots) p.clear(s, 0.16)
    for (const t of [...p.things])
      if (t.state === 'ground' && window.spots.some((s) => s.distanceTo(t.dir) < 0.3)) p.remove(t)
    for (const [i, id] of ['cow', 'sheep'].entries()) {
      const t = p.spawn(id, window.spots[i], { awake: true })
      t.grow.set(1)
      window[id] = t
    }
  })
  await steps(page, 40)
  const spot = (i) => js((i) => window.at(window.spots[i]), i)
  const seen = (id) => js((id) => window.seen(window[id]), id)
  const lies = (id) =>
    js((id) => (window[id].state === 'ground' ? window.at(window[id].dir) : [window[id].state]), id)

  // By tapping: up, over there, and then the next one, with the saucer still right above the first.
  for (const [id, to] of [
    ['cow', 2],
    ['sheep', 0],
    ['cow', 1],
    ['sheep', 2],
  ]) {
    await hand.tap(await seen(id))
    assert.equal(await up(), id, `tapped on the ${id}`)
    const there = await spot(to)
    await hand.tap(there)
    await until(page, `${id}.state === 'ground'`.replace(id, `window.${id}`), 4)
    near(await lies(id), there, 14, `the ${id} was put down at`)
  }
  // By holding on.
  for (const [id, to] of [
    ['cow', 0],
    ['sheep', 1],
    ['cow', 2],
    ['sheep', 0],
  ]) {
    await hand.drag(await seen(id), await seen(id), 12)
    assert.equal(await up(), id, `held on to the ${id}`)
    const there = await spot(to)
    // Until it looks right, like anybody.
    const at = await seen(id)
    let f = at
    for (let i = 0; i < 40; i++) {
      const p = await js(() => [
        ((window.g.input.pointer.x + 1) / 2) * innerWidth,
        ((1 - window.g.input.pointer.y) / 2) * innerHeight,
      ])
      const gap = Math.hypot(there[0] - p[0], there[1] - p[1])
      if (gap < 2 && i > 4) break
      const k = Math.min(1, 30 / Math.max(gap, 1))
      f = [f[0] + (there[0] - p[0]) * k, f[1] + (there[1] - p[1]) * k]
      await hand.move(...f)
      await steps(page, 1)
    }
    await steps(page, 6)
    await hand.up()
    await until(page, `window.${id}.state === 'ground'`, 4)
    near(await lies(id), there, 14, `the ${id} was let go of at`)
  }

  // Somebody standing at the door does not keep a sheep out of a cottage.
  await js(() => {
    const { g, spots } = window
    const home = (window.home = g.place.spawn('cottage', spots[3], { awake: true }))
    const guest = g.place.spawn('folk0', spots[3].clone().add(spots[1].clone().sub(spots[3]).setLength(0.07)))
    for (const t of [home, guest]) t.grow.set(1)
    guest.behave = null
  })
  await steps(page, 20)
  await hand.tap(await seen('sheep'))
  assert.equal(await up(), 'sheep')
  await hand.tap(await seen('home'))
  await until(page, "g.place.things.some((t) => t.id === 'knitwear')", 4)
  await js(() => {
    const { g, spots } = window
    for (const t of [...g.place.things]) if (t !== window.cow && t.state === 'ground') g.place.remove(t)
    window.sheep = g.place.spawn('sheep', spots[0], { awake: true })
    window.sheep.grow.set(1)
  })
  await steps(page, 20)

  // Looking round is looking round, whatever is underneath.
  let yaw = 0
  await js(() => {
    window.grabbed = 0
    window.g.on('grab', () => window.grabbed++)
  })
  for (const [id, dx] of [
    ['cow', 150],
    ['sheep', -150],
    ['cow', -120],
    ['sheep', 120],
  ]) {
    const from = await seen(id)
    yaw = await js(() => window.g.rig.yaw.to)
    await hand.drag(from, [from[0] + dx, from[1] + 10])
    await hand.up()
    assert.ok(Math.abs((await js(() => window.g.rig.yaw.to)) - yaw) > 0.2, 'a swipe looks round')
    await js(() => (window.g.rig.still(), window.g.rig.yaw.set(0)))
    await steps(page, 20)
  }
  assert.equal(await js(() => window.grabbed), 0, 'swiping picks nothing up')

  // Another finger does not make it fall, and neither does a telephone call.
  await hand.drag(await seen('cow'), await seen('cow'), 12)
  await hand.down(60, 640, 2)
  await hand.move(120, 600, 2)
  await steps(page, 4)
  await hand.up(2)
  await steps(page, 4)
  assert.equal(await up(), 'cow', 'it is still there after a second finger')
  await hand.lost()
  await steps(page, 30)
  assert.equal(await up(), 'cow', 'it is still there after losing touch')
  await hand.tap(await spot(3))
  await until(page, "window.cow.state === 'ground'", 4)

  // The card about something new is there to be looked at. It does not get in the way.
  await js(() => {
    const t = window.g.place.spawn('mushroom', window.spots[1], { awake: true })
    t.grow.set(1)
    window.mushroom = t
    for (const o of window.g.place.things)
      if (o !== t && o.dir.distanceTo(t.dir) < 0.2) window.g.place.remove(o)
  })
  await steps(page, 30)
  await hand.tap(await seen('mushroom'))
  await steps(page, 20)
  await page.waitForTimeout(900)
  const card = await js(() => {
    const e = document.getElementById('card'),
      r = e.getBoundingClientRect()
    const [x, y] = [r.left + r.width / 2, r.top + r.height / 2]
    return { on: e.classList.contains('on') && y < innerHeight, under: document.elementFromPoint(x, y)?.id }
  })
  assert.deepEqual(card, { on: true, under: 'view' })
  const label = await js(() => {
    const r = document.getElementById('card').getBoundingClientRect()
    return [r.left + r.width / 2, r.top + r.height / 2]
  })
  const books = () => page.locator('.book').count()
  // Somebody was about to put it down there when the card came up.
  await hand.tap(label)
  await steps(page, 20)
  assert.deepEqual([await books(), await up()], [0, null], 'a tap that was on its way goes through')
  await js(() => window.mushroom.stand(window.spots[1]))
  await steps(page, 4)
  await hand.tap(await seen('mushroom'))
  // Now that there has been time to see it, a tap is somebody who would like to know more.
  // The browser clicks on whatever is there by then, but that was not about the book.
  await hand.tap([label[0] - 60, label[1]])
  await page.locator('.book').waitFor()
  await page.waitForTimeout(300)
  assert.match(await page.locator('.book .about').innerText(), /^Mushroom/)
  await page.locator('.book .shut').tap()
  await page.locator('.book').waitFor({ state: 'detached' })
  await steps(page, 4)
  assert.equal(await up(), 'mushroom', 'it is still there after looking it up')
  // And a swipe is still a swipe.
  const from = await js(() => window.g.rig.yaw.to)
  await hand.drag(label, [label[0] - 120, label[1]])
  await hand.up()
  await steps(page, 4)
  const went = (await js(() => window.g.rig.yaw.to)) - from
  assert.ok(Math.abs(went) > 0.1, 'a swipe across the card looks round')
  assert.deepEqual([await books(), await up()], [0, 'mushroom'])
  await until(page, 'Math.hypot(g.rig.yaw.v, g.rig.pitch.v) < 0.1', 10)
  await hand.tap(await spot(2))
  await until(page, "window.mushroom.state === 'ground'", 4)

  // Something held out to the edge brings the world round, and just as fast on a faster screen.
  const round = (fps) =>
    js((fps) => {
      const { g, page } = window
      g.rig.yaw.set(0)
      g.input.touch = false
      g.hand.take(window.mushroom, false)
      for (let i = 0; i < 1.5 * fps; i++) {
        const [cx, cy] = page(g.place.position.clone())
        const right = g.place.position.clone().set(g.place.living.size, 0, 0)
        const [ex] = page(right.applyQuaternion(g.stage.camera.quaternion).add(g.place.position))
        // Just outside it, where it goes as fast as it can: further in it matters that a planet breathes.
        g.input.pointer.set((2 * (cx + (ex - cx) * 1.055)) / innerWidth - 1, 1 - (2 * cy) / innerHeight)
        g.step(1 / fps)
      }
      const went = g.rig.yaw.to
      g.hand.lose()
      window.mushroom.stand(window.spots[2])
      g.input.touch = true
      return went
    }, fps)
  const slow = await round(30),
    fast = await round(120)
  assert.ok(slow > 0.3, `half a screen a second at least: ${slow}`)
  assert.ok(Math.abs(slow - fast) < 0.08 * slow, `${slow} at 30 a second and ${fast} at 120`)
  await page.context().close()
  console.log('Tapping, holding, swiping and pointing at six worlds with a finger passed')
}

/** What goes round can be caught: by people who are late, by people who are early, and not by people who are only looking. */
async function orbit() {
  for (const [touch, heights] of [
    [true, [1.42, 1.7, 2.05]],
    [false, [1.42, 2.05, 2.5]],
  ]) {
    const [page, hand] = await (touch ? phone : desk)(midway('lagoon', 'light'))
    const js = (f, a) => page.evaluate(f, a)
    const up = () => js(() => window.up())
    const by = touch ? 'by finger' : 'by mouse'
    await page.click('#go')
    await until(page, "d.asking?.text === 'a light left on' && !g.rig.travelling", 90)
    await steps(page, 150)
    await page.locator('.door').waitFor({ state: 'detached' })
    await js(() => {
      const { g, page } = window
      const all = () => g.place.things.filter((t) => t.state === 'orbit')
      /** One fish, and nobody else up there. */
      window.launch = (r) => {
        g.hand.lose()
        for (const t of [...all(), ...(window.fish ? [window.fish] : [])]) g.place.remove(t)
        const fish = (window.fish = g.place.spawn('fish', g.place.gaze.clone(), { awake: true }))
        const { above, eye, gaze } = g.place
        fish.grow.set(1)
        // Up and down on a phone, and from side to side on a desk.
        const [x, y] = innerWidth < innerHeight ? [0.4, 1] : [1, 0.25]
        fish.pos
          .crossVectors(above, gaze)
          .multiplyScalar(x)
          .addScaledVector(above, y)
          .addScaledVector(gaze, 0.25)
        fish.pos.setLength(r)
        g.place.intoOrbit(fish)
        g.step(1 / 30)
        window.lap = Math.ceil(fish.ring.bars * 75) + 10
      }
      /** Where that is going to be in so many seconds, or was, if it is out in the open then. */
      window.then = (s) => {
        const { fish } = window,
          { eye } = g.place
        // Once round is so many bars, and it knows which way.
        const lap = fish.ring.bars * 2.5,
          turn = eye.clone().crossVectors(fish.ring.u, fish.ring.v).normalize()
        const v = fish.pos.clone().applyAxisAngle(turn, (2 * Math.PI * s) / lap)
        const w = v.clone().sub(eye).normalize()
        const [x, y] = page(g.place.living.ground.localToWorld(v))
        // Past the edge of her, and nothing on top.
        const clear = w.cross(eye).length() > 1.12 && document.elementFromPoint(x, y)?.id === 'view'
        return clear && x > 14 && x < innerWidth - 14 && y > 14 && y < innerHeight - 14 ? [x, y] : null
      }
      /** The next time it will be there, and was a moment ago. */
      window.next = (least = 0, ago = 0) => {
        const { bars, radius } = window.fish.ring
        for (let s = least; s < least + bars * 2.5; s += 1 / 30)
          if (window.then(s) && window.then(s - ago)) return s
        throw new Error(`at ${radius} it never comes out into the open`)
      }
    })
    /** Until something is on the beam, or it has been all the way round. */
    const flown = async () => {
      for (let n = await js(() => window.lap); n > 0; n -= 5) {
        if (await up()) break
        await steps(page, 5)
      }
      return up()
    }

    // Nobody presses at exactly the right moment, or in exactly the right place.
    for (const r of heights)
      for (const [late, dx, dy] of [
        [-0.12, 7, -5],
        [0.06, -6, 6],
        [0.25, 5, 7],
      ]) {
        await js((r) => window.launch(r), r)
        // They have seen where it is, and by the time they get there it is not.
        const [soon, [x, y]] = await js((late) => {
          const soon = window.next(0.4, late)
          return [soon, window.then(soon - late)]
        }, late)
        await steps(page, Math.round(soon * 30))
        await hand.tap([x + dx, y + dy])
        assert.equal(await flown(), 'fish', `${by}, ${late} seconds late, at ${r}`)
      }

    // Long before it gets there. The beam stays on until it does, and holds on to it.
    const early = async () => {
      await js(() => window.launch(1.7))
      const soon = await js(() => window.next(1.3))
      return js((s) => window.then(s), soon)
    }
    const spot = await js(() => {
      const { g } = window
      const dir = (window.spot = g.place.dry(0.75, -0.1))
      g.place.clear(dir, 0.2)
      for (const t of [...g.place.things])
        if (t.state === 'ground' && t.dir.distanceTo(dir) < 0.3) g.place.remove(t)
      return window.at(dir)
    })
    await hand.tap(await early())
    assert.deepEqual([await up(), await js(() => !!window.g.hand.net)], [null, true], `${by}, early`)
    assert.equal(await flown(), 'fish', `${by}, early`)
    await steps(page, 30)
    assert.equal(await up(), 'fish', `${by}: and it stays there`)
    if (!touch) {
      // Anything faster than this is throwing it.
      await hand.move(...spot)
      await steps(page, 20)
    }
    await hand.tap(spot)
    await until(page, "window.fish.state === 'ground'", 4)
    near(await js(() => window.at(window.fish.dir)), spot, 14, `${by}: caught, and put down at`)

    // Staying there works as well, and then it goes along.
    const from = await early()
    await hand.down(...from)
    await steps(page, 15)
    assert.equal(await flown(), 'fish', `${by}, waiting for it`)
    for (let i = 1; i <= 8; i++) {
      await hand.move(from[0] + ((spot[0] - from[0]) * i) / 8, from[1] + ((spot[1] - from[1]) * i) / 8)
      await steps(page, 1)
    }
    await steps(page, 25)
    assert.equal(await up(), 'fish', `${by}: carried`)
    await hand.up()
    await until(page, "window.fish.state === 'ground'", 4)

    // Whoever looks round is looking round, and whoever goes off is not waiting for anything any more.
    for (const rest of [0, 15]) {
      const [x, y] = await early()
      const yaw = await js(() => window.g.rig.yaw.to)
      await hand.down(x, y)
      await steps(page, rest)
      assert.equal(await js(() => !!window.g.hand.net), rest > 0)
      for (let i = 1; i <= 6; i++) {
        await hand.move(x + (x > page.viewportSize().width / 2 ? -14 : 14) * i, y)
        await steps(page, 1)
      }
      assert.equal(await flown(), null, `${by}: nobody asked for a fish`)
      await hand.up()
      assert.ok(Math.abs((await js(() => window.g.rig.yaw.to)) - yaw) > 0.1, `${by}: looking round`)
      await js(() => (window.g.rig.still(), window.g.rig.yaw.set(0)))
      await steps(page, 20)
    }
    await page.context().close()
  }
  console.log('Catching what goes round, late, early and not at all, passed')
}

/** Everything anybody needs has been thrown away. They go on with what they can see from where they are. */
async function stuck() {
  await Promise.all([company().then(light).then(crowns), post().then(hat).then(rain)])
  console.log('Throwing everything away, and getting on with it, passed')
}
/** Somebody with a phone of their own, or a desk, who does it all by tapping on what they can see. */
function somebody(way = phone) {
  let page, hand
  const js = (f, a) => page.evaluate(f, a)
  const up = () => js(() => window.up())
  /** In at the door, and up to where somebody would like something. */
  const come = async (save, text) => {
    await page?.context().close()
    ;[page, hand] = await way(save)
    await page.click('#go')
    if (text) await until(page, `d.asking?.text === ${JSON.stringify(text)} && !g.rig.travelling`, 120)
    await page.locator('.door').waitFor({ state: 'detached' })
  }
  const visit = async (id) => {
    await page.waitForFunction((id) => window.g.places.has(id), id)
    await js((id) => window.g.visit(window.g.places.get(id)), id)
    await until(page, `g.place.id === '${id}' && !g.rig.travelling && g.rig.far < 0.02 && !d.talk.scene`)
  }
  /** They are all over there before long, and one of them can be picked up. */
  const comes = (id) => until(page, `window.about('${id}')`, 15)
  const pick = async (id) => {
    await comes(id)
    // Not with somebody else flying past in front of it.
    const alone = (id) => {
      const { g, about, seen } = window
      const [x, y] = seen(about(id))
      return g.place.things.every((t) => !t.ring || Math.hypot(seen(t)[0] - x, seen(t)[1] - y) > 70)
    }
    for (let i = 0; i < 90 && !(await js(alone, id)); i++) await steps(page, 2)
    await hand.tap(await js((id) => window.seen(window.about(id)), id))
    assert.equal(await up(), id, `picking up a ${id}`)
  }
  const onto = async (id) => hand.tap(await js((id) => window.seen(window.about(id)), id))
  /** Onto something that has always been there, with nothing else next to it that it could be about. Which one? */
  const wild = async (sort) => {
    const spot = await js((sort) => {
      const { g, seen } = window,
        all = []
      for (const set of g.place.living.data.props.sets)
        for (let index = 0; index < set.count; index++) {
          const dir = g.place.gaze
              .clone()
              .fromArray(set.positions, index * 3)
              .normalize(),
            name = set.kind + index
          const tree = { set, index, dir }
          if (dir.angleTo(g.place.gaze) > 1.2 || !g.place.standing(tree)) continue
          // By the middle of it, like anybody.
          const middle = g.hand.middle({ kind: 'scenery', scenery: tree }, dir.clone())
          all.push({ kind: set.kind, name, dir, at: window.page(middle) })
        }
      const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
      const things = g.place.things.filter((t) => t.state === 'ground' && !t.fixed).map((t) => seen(t))
      // Nor behind whatever they are carrying: that would mean putting it down where it is.
      const up = [window.page(g.saucer.position.clone()), seen(g.hand.held)]
      let best = null,
        most = 0
      for (const s of all) {
        if (s.kind !== sort || s.dir.angleTo(g.place.gaze) > 1.05 || g.place.facePart(s.dir, 1.2)) continue
        if (things.some((q) => gap(q, s.at) < 45) || up.some((q) => gap(q, s.at) < 70)) continue
        const room = Math.min(...all.map((o) => (o === s ? 99 : gap(o.at, s.at))))
        if (room <= most) continue
        most = room
        best = s
      }
      return best && { name: best.name, at: best.at }
    }, sort)
    assert.ok(spot, `there is no ${sort} in sight`)
    await hand.tap(spot.at, 20)
    return spot.name
  }
  const thing = (id) => until(page, `window.thing('${id}')?.state === 'ground'`, 6)

  return {
    get page() {
      return page
    },
    get hand() {
      return hand
    },
    ...{ js, up, come, visit, comes, pick, onto, wild, thing },
    until: (what, seconds) => until(page, what, seconds),
    steps: (n) => steps(page, n),
    leave: () => page.context().close(),
  }
}
/** A light, for Lagoon. All of the fish have been up there since the page was closed. */
async function light() {
  const me = somebody(),
    { js, come, comes, pick, onto, wild } = me
  const wish = 'a light left on'
  await come(midway('lagoon', 'light'), wish)
  await js(() => window.away(['fish', 'rock']))
  await js(() => window.g.keep())
  assert.ok((await saved(me.page)).things.lagoon.some((t) => t.id === 'fish' && t.ring))
  await me.page.reload()
  await ready(me.page)
  await tools(me.page)
  await me.page.click('#go')
  await me.until(`d.asking?.text === '${wish}' && !g.rig.travelling`, 90)
  await me.page.locator('.door').waitFor({ state: 'detached' })
  assert.ok(await js(() => window.g.place.things.some((t) => t.id === 'fish' && t.state === 'orbit')))
  await comes('rock')
  await pick('fish')
  await onto('rock')
  await me.until(`d.asking?.text !== '${wish}'`, 8)

  // Any rock will do, whoever put it there.
  await come(midway('lagoon', 'light'), wish)
  await pick('fish')
  await wild('rock')
  await me.until(`d.asking?.text !== '${wish}'`, 8)

  // The saucer is in front of the rock that it is for. They mean what sticks out behind it, and not the saucer.
  await come(midway('lagoon', 'light'), wish)
  await js(() => {
    const { g } = window,
      { gaze, above } = g.place
    // A good way up, so that anything behind the saucer is somewhere else altogether.
    const dir = gaze.clone().multiplyScalar(Math.cos(0.42)).addScaledVector(above, Math.sin(0.42)).normalize()
    window.it = g.place.spawn('fish', dir, { awake: true })
    window.it.grow.set(1)
  })
  await me.steps(10)
  await me.hand.tap(await js(() => window.seen(window.it)))
  await me.steps(20)
  assert.ok(await js(() => window.g.hand.held === window.it))
  const gap = await js(() => {
    const { g, it } = window,
      [, y] = window.page(g.saucer.position.clone()),
      up = g.place.above.clone().addScaledVector(it.dir, -g.place.above.dot(it.dir)).normalize()
    // From the fish towards the horizon, until it is behind the saucer.
    let far = 0
    const dir = it.dir.clone()
    while (window.at(dir)[1] > y && far < 1)
      dir
        .copy(it.dir)
        .multiplyScalar(Math.cos((far += 0.01)))
        .addScaledVector(up, Math.sin(far))
    window.rock = g.place.spawn('rock', dir, { awake: true })
    window.rock.grow.set(1)
    return dir.distanceTo(it.dir)
  })
  // Not just next to it, or it would be a light wherever they put the fish.
  assert.ok(gap > 0.16 && gap < 0.6, `the rock is ${gap} away`)
  await me.steps(10)
  await me.hand.tap(await js(() => window.seen(window.rock)))
  await me.until(`d.asking?.text !== '${wish}'`, 8)
  await me.leave()
}
/** Company, for Bram: a rock on a tree, any tree. He has never said what sort. */
async function company() {
  const me = somebody(),
    { js, come, pick, wild, thing } = me
  const wish = 'a tree and a rock, on top of each other'
  for (const [sort, made] of [
    ['conifer', 'cottage'],
    ['palm', 'island'],
  ]) {
    await come(midway('bram', 'neighbours'), wish)
    await js(() => window.away(['rock']))
    // A sheep in a wood is a sheep in a wood.
    await js(() => {
      const { g } = window
      g.place.spawn('sheep', g.place.dry(0.62, 0.1), { awake: true }).grow.set(1)
    })
    await me.steps(10)
    await pick('sheep')
    await wild('broadleaf')
    await me.until("g.place.things.some((t) => t.id === 'sheep' && t.awake && t.state === 'ground')", 6)
    assert.equal(await js(() => window.thing('woolly')?.id), undefined)
    await pick('rock')
    await wild(sort)
    await thing(made)
    await me.until(`d.asking?.text !== '${wish}'`, 8)
  }

  // Two sheep looked at each other, or one of them went for a walk, before he had seen it. He sings all the same.
  for (const id of ['sheep', 'woolly']) {
    const at = [-0.6, 0.3, 0.7]
    const ring = [1.7, 1, 0, 0, 0.2, 0.98, 0.98, 0.1, 0]
    const things = { bram: [id === 'sheep' ? { id, at, ring } : { id, at }] }
    await come({ ...midway('bram', 'dawn'), things })
    await me.until('g.save.flags.dawn', 90)
  }
  await me.leave()
}
/** By mouse. People point at the top of a tree, and not at the bottom. */
async function crowns() {
  const me = somebody(desk),
    { js, come, wild } = me
  await come(midway('bram', 'neighbours'), 'a tree and a rock, on top of each other')
  // He would like to say something about it, but not yet.
  await js(() => (window.d.asking.done = () => false))
  for (const sort of ['broadleaf', 'conifer', 'palm', 'broadleaf', 'conifer', 'broadleaf']) {
    await js(() => {
      const { g } = window
      const rock = g.place.spawn('rock', g.place.dry(0.7, 0.9), { awake: true })
      rock.grow.set(1)
      g.hand.take(rock, false)
    })
    await me.steps(10)
    const tree = await wild(sort)
    await me.until(`g.place.taken.has('${tree}')`, 6)
  }
  await me.leave()
}
/** A hat, for Frost, from Bram. */
async function hat() {
  const me = somebody(),
    { js, come, visit, pick, onto, wild, thing } = me
  await come(midway('frost', 'bighat'), 'hat')
  await visit('bram')
  await js(() => window.away(['sheep', 'rock']))
  await pick('rock')
  await wild('conifer')
  await thing('cottage')
  await js(() => window.away(['sheep']))
  await pick('sheep')
  await onto('cottage')
  await me.until("window.thing('hat')", 20)
  // It is let go of a long way above his head, and that is where it goes.
  await visit('frost')
  await js(() => {
    const { g } = window
    const hat = g.place.spawn('hat', g.place.gaze.clone(), { awake: true })
    hat.pos.copy(g.place.above).setLength(1.9)
    hat.dir.copy(g.place.above)
    g.hand.take(hat, false)
  })
  await me.steps(4)
  await js(() => {
    const { g } = window
    const hat = g.hand.held
    hat.pos.copy(g.place.above).setLength(1.9)
    g.hand.drop()
  })
  await me.until("g.place.things.some((t) => t.id === 'hat' && t.fixed)", 20)
  await me.leave()
}
/** Something bigger, for Honey, and rain. */
async function rain() {
  const me = somebody(),
    { js, come, visit, comes, pick, wild } = me
  // She would like a drink, and all of his clouds have gone.
  await come(midway('honey', 'sip'), 'water. Now')
  await visit('bram')
  await js(() => window.away(['cloud', 'thunder']))
  await pick('cloud')
  // The bees come, and make some more.
  const bigger = 'something bigger. Anything'
  await come(midway('honey', 'jelly'), bigger)
  await js(() => window.away(['royalhive', 'big']))
  await comes('royalhive')
  await me.until("window.about('big')", 30)
  await pick('big')
  await wild('cactus')
  await me.until(`d.asking?.text !== '${bigger}'`, 8)
  // And so has every cloud of her own.
  await come(midway('honey', 'lush'), 'to be lush again. All over')
  await js(() => window.away(['cloud', 'thunder']))
  await pick('cloud')
  await me.leave()
}
/** Nobody is in for the post. It comes round again, and then it waits. It is not for whoever lives out there, either. */
async function post() {
  const me = somebody(),
    { js, come } = me
  await come(midway('rose', 'gifts'), 'to know what all this is')
  await js(() => {
    window.lost = []
    window.g.on('orbit', ({ thing }) => window.lost.push(thing.id))
  })
  await me.until("g.hand.enabled && g.place.things.some((t) => t.state === 'hung' && t.homing)", 30)
  await js(() => (window.gift = window.g.place.things.find((t) => t.state === 'hung' && t.homing)))
  await me.steps(30 * 34)
  await me.hand.tap(await js(() => window.seen(window.gift)))
  assert.equal(await js(() => window.gift.state), 'held', 'the present is still there')
  await me.steps(20)
  await me.hand.tap([392, 150])
  await me.until("window.gift.state === 'ground' && d.asking.have() === 1", 20)
  assert.deepEqual(await js(() => window.lost), [])
  await me.leave()
}

/** Somebody who looks about all the time, and turns up at all hours. Nobody swings them round to have a better look at a face. */
async function steady() {
  const total = []
  for (const [chapter, next, until] of [
    ['bram', 'dawn', 'lagoon'],
    ['honey', 'been-honey', 'frost'],
  ]) {
    const page = await open({ save: midway(chapter, next), width: 480, height: 270 })
    await page.click('#go')
    await page.waitForFunction((n) => window.g.places.size === n, everybody.length, { timeout: 60000 })
    await page.evaluate(() => {
      const { g, d } = window,
        { rig } = g,
        q = g.stage.camera.quaternion.clone(),
        bot = { of: null, at: 0, look: 0, hand: -9 }
      let seed = 7
      const chance = () => (seed = (seed * 48271) % 2147483647) / 2147483647
      /** How far everything went round, in degrees, in every thirtieth of a second in which nobody had asked for it. */
      window.turned = []
      window.turn = (n) => {
        const { chapter } = g.save
        for (let i = 0; i < n && g.save.chapter === chapter; i++) {
          g.step(1 / 30)
          const cam = g.stage.camera.quaternion
          const by = 2 * Math.acos(Math.min(1, Math.abs(q.dot(cam)))) * 57.3
          q.copy(cam)
          const asked = rig.film || rig.travelling || rig.far > 0.05 || g.time < bot.hand + 1.6
          window.turned.push(asked ? 0 : by)
          const a = d.asking
          if (a !== bot.of) {
            bot.of = a
            bot.at = g.time + 4 + chance() * 38
          }
          if (!a) continue
          if (!rig.locked && !rig.travelling && g.time > bot.look && g.time < bot.at - 1.7) {
            bot.hand = g.time
            bot.look = g.time + 3 + chance() * 6
            rig.yaw.to += (chance() - 0.5) * 3
            rig.pitch.to = (chance() - 0.4) * 0.9
          }
          if (g.time > bot.at) {
            bot.at = g.time + 0.8
            a.solve?.()
          }
        }
        return g.save.chapter
      }
    })
    for (let i = 0; (await page.evaluate(() => window.turn(90))) !== until; i++)
      assert.ok(i < 300, `still in "${chapter}" after ${i * 3} seconds`)
    const turned = await page.evaluate(() => window.turned)
    // Between one picture and the next is a cut, and that is all right.
    const cut = (x, i) => x > 4 && turned[i - 1] < x * 0.35 && turned[i + 1] < x * 0.35
    let most = 0,
      sum = 0,
      slow = 0
    turned.forEach((x, i) => {
      if (x > 1 && !cut(x, i)) {
        sum += x
        slow = 0
        most = Math.max(most, sum)
      } else if (++slow > 6) sum = 0
    })
    assert.ok(
      most < 25,
      `in "${chapter}" everything went round by ${Math.round(most)} degrees, and nobody had asked`,
    )
    total.push(turned.length / 30)
    await page.context().close()
  }

  // Afterwards, everybody looks at whoever opens the map. They do that before there is a map to be seen.
  const page = await open({ save: evening(), width: 480, height: 270 })
  await page.click('#go')
  await until(page, calm)
  const day = () => page.evaluate(() => window.g.place.living.phase)
  for (const id of ['honey', 'frost', 'mo']) {
    await page.evaluate((id) => window.g.visit(window.g.places.get(id)), id)
    await steps(page, 330)
    await until(page, '!d.talk.scene && !d.talk.now')
    await page.keyboard.press('m')
    const [who, by] = await page.evaluate(() => {
      const { g } = window,
        people = [...g.places.values()]
      const now = () =>
        people.map((p) => p.living.ground.getWorldQuaternion(p.living.ground.quaternion.clone()))
      const sum = people.map(() => 0)
      let was = now()
      for (let i = 0; i < 100; i++) {
        g.step(1 / 60)
        const is = now()
        if (g.stage.melting < 0.9) is.forEach((q, k) => (sum[k] += q.angleTo(was[k]) * 57.3))
        was = is
      }
      const most = Math.max(...sum)
      return [people[sum.indexOf(most)].id, most]
    })
    assert.ok(by < 60, `${who} turned round by ${Math.round(by)} degrees when the map opened`)
    // And the clock goes on for whoever is left with somebody.
    await until(page, 'g.rig.far > 0.95')
    await page.keyboard.press('m')
    await steps(page, 240)
    const noon = await day()
    await steps(page, 120)
    const later = (await day()) - noon
    assert.ok(
      Math.abs(later - 0.1) < 0.03,
      `four seconds later on ${id} it was ${later.toFixed(3)} of a day later`,
    )
  }
  await page.context().close()
  console.log(
    `${total.map((s) => Math.round(s)).join(' and ')} seconds of people talking, without being swung round, passed`,
  )
}

/** The whole story, by somebody who gives up and comes back at the start of every chapter. */
async function story() {
  const page = await open({ width: 480, height: 270 })
  await page.click('#go')
  await robot(page)
  const chapters = ['']
  const said = new Set()
  let total = 0,
    stuck = 0,
    last = ''
  for (;;) {
    const [chapter, time, line, asked] = await page.evaluate(() => window.turn(80))
    const sign = line + asked
    stuck = sign === last ? stuck + 1 : 0
    last = sign
    assert.ok(stuck < 60, `nothing has happened in "${chapter}" since ${line}; asked for ${asked}`)
    if (chapter !== chapters.at(-1)) {
      chapters.push(chapter)
      total += time
      for (const id of await page.evaluate(() => window.heard)) said.add(id)
      if (chapter === 'free') break
      await page.evaluate(() => window.g.keep())
      await page.reload()
      await ready(page)
      await page.click('#go')
      await robot(page)
      // The clock is running fast, and making worlds is not.
      await page.waitForFunction((n) => window.g.places.size === n, everybody.length, { timeout: 60000 })
    }
    await page.waitForTimeout(1)
  }
  assert.deepEqual(
    chapters.filter((c) => c),
    ['bram', 'lagoon', 'honey', 'frost', 'rose', 'line', 'mo', 'finale', 'free'],
  )
  assert.ok(said.size > 150, said.size + ' lines')
  await until(page, 'c.evening', 60)
  await page.context().close()
  console.log(`The whole story passed: ${Math.round(total / 60)} minutes, ${said.size} lines`)
}

const parts = {
  opening,
  door,
  panels,
  album,
  sound,
  hole,
  dark,
  thrown,
  again,
  fingers,
  orbit,
  stuck,
  steady,
  story,
}
const wanted = process.argv.slice(2)
let failed = 0
/** Two at a time: the long one, and everything else. */
const queue = async (names) => {
  for (const n of names) {
    if (wanted.length && !wanted.includes(n)) continue
    try {
      await parts[n]()
    } catch (e) {
      failed++
      console.error(`${n} failed:`, e)
    }
  }
}
await Promise.all([
  queue(['story']),
  queue([
    'opening',
    'door',
    'panels',
    'album',
    'sound',
    'hole',
    'dark',
    'thrown',
    'again',
    'fingers',
    'orbit',
    'stuck',
    'steady',
  ]),
])
await browser.close()
await new Promise((r) => server.httpServer.close(r))
if (errors.length) console.error('Errors on the page:\n' + [...new Set(errors)].slice(0, 6).join('\n'))
process.exit(failed || errors.length ? 1 : 0)
