import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview } from 'vite'

const server = await preview({ preview: { host: '127.0.0.1', port: 4173 } })
const url = server.resolvedUrls.local[0]
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ['--enable-unsafe-swiftshader'],
})
const errors = []
async function open(width, height, touch = false) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch })
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await page.goto(url)
  await page.locator('#boot').waitFor({ state: 'hidden' })
  return page
}
function run(page, id) {
  return page
    .locator('[data-do="' + id + '"]:visible')
    .first()
    .click()
}
function state(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('pocket-industries.save.v1')))
}
async function waitForStock(page, k, n) {
  await page.waitForFunction(
    ([k, n]) => Number(document.getElementById('num-' + k).textContent) >= n,
    [k, n],
    { timeout: 60000 },
  )
}
try {
  const p = await open(1280, 800)
  const click = (id) => run(p, id)
  await click('speed')
  await click('speed')
  await click('tool-mill')
  await p.mouse.click(692, 477)
  assert.equal((await state(p)).planets[0].sites[5].kind, 'mill')
  assert.ok((await state(p)).planets[0].sites.every((site) => site.target === null))
  await click('order')
  const link = async (from, to) => {
    await p.mouse.click(...from)
    await p.mouse.click(...to)
  }
  const mill = [694, 481],
    hub = [658, 321],
    bee = [502, 421],
    pump = [625, 491]
  await click('tool-belt')
  await link(bee, pump)
  assert.equal((await state(p)).planets[0].sites[1].target, null)
  await p.mouse.click(...mill)
  await link(pump, mill)
  await link(mill, hub)
  await link([777, 421], hub)
  assert.deepEqual(
    (await state(p)).planets[0].sites.map((b) => b.target),
    [null, 5, 5, 0, null, 0],
  )
  await p.keyboard.press('Escape')
  await waitForStock(p, 'silk', 3)
  await click('order')
  await click('tool-hatchery')
  await p.mouse.click(700, 240)
  assert.equal((await state(p)).planets[0].sites[6].kind, 'hatchery')
  await click('order')
  await click('tool-pump')
  await p.mouse.click(480, 295)
  assert.equal((await state(p)).planets[0].sites[7].target, null)
  assert.equal((await state(p)).planets[0].sites[5].target, 0)
  const hatchery = [700, 240]
  await click('tool-belt')
  await link(mill, hatchery)
  await link([480, 295], hatchery)
  await link(hatchery, hub)
  assert.deepEqual(
    (await state(p)).planets[0].sites.map((b) => b.target),
    [null, 5, 5, 0, null, 6, 0, 6],
  )
  await p.keyboard.press('Escape')
  console.log('Manual belt construction, invalid links and rerouting passed')
  if (process.env.GAME_SCREENSHOT) {
    await p.mouse.move(160, 420)
    await waitForStock(p, 'wisp', 2)
    await p.screenshot({ path: process.env.GAME_SCREENSHOT, type: 'jpeg', quality: 95 })
  }
  await waitForStock(p, 'wisp', 4)
  await click('order')
  await click('map')
  await click('world-1')
  await click('fight-1')
  await p.waitForTimeout(2100)
  await click('pulse')
  await p.getByText('Lagoon reclaimed').waitFor({ timeout: 60000 })
  await click('close')
  assert.equal((await state(p)).here, 1)
  await p.reload()
  await p.locator('#boot').waitFor({ state: 'hidden' })
  assert.equal((await state(p)).here, 1)
  await click('map')
  await click('world-0')
  await click('stats')
  await click('site-5')
  await click('upgrade')
  await click('arc')
  await click('cancel')
  await click('research')
  await click('study-0')
  await click('close')
  const s = await state(p)
  assert.equal(s.research[0], 1)
  assert.equal(s.planets[0].sites[5].level, 2)
  assert.equal(s.planets[0].sites[5].longArc, true)
  // A half orbit should place the machine on the opposite hemisphere.
  await p.keyboard.press('r')
  await p.waitForTimeout(1200)
  await click('tool-wind')
  await p.mouse.move(300, 373)
  await p.mouse.down()
  await p.mouse.move(1027, 373)
  await p.mouse.up()
  await p.waitForTimeout(2200)
  assert.equal((await state(p)).planets[0].sites.length, 8)
  await p.mouse.click(640, 373)
  const far = (await state(p)).planets[0].sites[8]
  assert.equal(far.kind, 'wind')
  assert.ok(far.at[2] < -0.99)
  await p.mouse.click(640, 373)
  assert.equal(await p.locator('#inspect h3').innerText(), 'Windmill')
  await click('cancel')
  // Refocus across the planet, pick the mill and connect it to the port.
  await click('stats')
  await click('site-5')
  await p.waitForTimeout(1300)
  await click('cancel')
  await click('tool-belt')
  await p.mouse.click(640, 373)
  assert.match(await p.locator('#mode').innerText(), /Silk mill/)
  await p.keyboard.press('r')
  await p.waitForTimeout(1100)
  await click('tool-belt')
  await link(mill, hub)
  assert.equal((await state(p)).planets[0].sites[5].target, 0)
  await p.keyboard.press('Escape')
  await p.mouse.click(...hub)
  assert.equal(await p.locator('#inspect h3').innerText(), 'Starport')
  console.log('Far-side placement, picking, belt connection, focus and camera reset passed')
  await p.close()
  console.log('Desktop campaign, battle, save, upgrades and routing passed')

  const phone = await open(390, 844, true)
  const tools = await phone.locator('#tools button').all()
  for (const tool of tools) {
    const rect = await tool.boundingBox()
    assert.ok(rect.x >= 0 && rect.x + rect.width <= 390)
  }
  await phone.getByRole('button', { name: 'Silk mill', exact: true }).tap()
  await phone.touchscreen.tap(231, 489)
  assert.equal((await state(phone)).planets[0].sites[5].kind, 'mill')
  await phone.locator('#order').tap()
  await phone.locator('[data-do="tool-belt"]').tap()
  // Tap the label above each machine, outside the model's hit radius.
  await phone.waitForTimeout(450)
  await phone.touchscreen.tap(99, 426)
  await phone.waitForTimeout(450)
  await phone.touchscreen.tap(232, 468)
  assert.equal((await state(phone)).planets[0].sites[1].target, 5)
  await phone.locator('#mode [data-do="cancel"]').tap()
  await phone.touchscreen.tap(99, 450)
  await phone.locator('[data-do="unlink"]').tap()
  assert.equal((await state(phone)).planets[0].sites[1].target, null)
  await phone.locator('[data-do="reroute"]').tap()
  await phone.touchscreen.tap(232, 492)
  assert.equal((await state(phone)).planets[0].sites[1].target, 5)
  await phone.locator('#mode [data-do="cancel"]').tap()
  console.log('Touch labels, belt removal and reconnection passed')
  await phone.locator('[data-do="guide"]').tap()
  await phone.locator('dialog .close').tap()
  await phone.locator('[data-do="settings"]').tap()
  const file = phone.waitForEvent('download')
  await phone.locator('[data-do="save"]').tap()
  const download = await file
  assert.ok(download.suggestedFilename().endsWith('.json'))
  await phone.locator('[data-do="reset"]').tap()
  await phone.locator('[data-do="erase"]').tap()
  assert.equal((await state(phone)).planets[0].sites.length, 5)
  await phone.locator('[data-do="settings"]').tap()
  const chooser = phone.waitForEvent('filechooser')
  await phone.locator('[data-do="load"]').tap()
  await (await chooser).setFiles(await download.path())
  await phone.locator('[data-do="restore"]').tap()
  assert.equal((await state(phone)).planets[0].sites[5].kind, 'mill')
  assert.equal((await state(phone)).planets[0].sites[1].target, 5)
  const touch = await phone.context().newCDPSession(phone)
  const pinch = (type, spread) =>
    touch.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: spread
        ? [
            { x: 195 - spread, y: 410, id: 1 },
            { x: 195 + spread, y: 410, id: 2 },
          ]
        : [],
    })
  await phone.locator('[data-do="tool-wind"]').tap()
  await pinch('touchStart', 70)
  await pinch('touchMove', 45)
  await pinch('touchEnd', 0)
  await phone.waitForFunction(
    () => parseFloat(document.documentElement.style.getPropertyValue('--diameter')) < 250,
  )
  assert.equal((await state(phone)).planets[0].sites.length, 6)
  console.log('Pinch zoom without an accidental build passed')
  await phone.close()
  console.log('Touch placement, guide, export, reset and restore passed')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
