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
async function open(width, height, touch = false, saved) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch })
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  if (saved)
    await page.addInitScript((game) => {
      const key = 'pocket-industries.save.v1'
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(game))
    }, saved)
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
async function construction() {
  const page = await open(1280, 800)
  const click = (id) => run(page, id)
  const drag = async (x, y, tx, ty) => {
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(tx, ty, { steps: 3 })
    await page.mouse.up()
  }
  const sites = async () => (await state(page)).planets[0].sites
  const confirm = page.locator('[data-do="construct"]')
  const mode = page.locator('#mode')
  await click('tool-hub')
  await page.mouse.click(658, 321)
  await click('tool-apiary')
  await page.keyboard.down('Alt')
  assert.match(await mode.innerText(), /Free/)
  await page.keyboard.up('Alt')
  assert.match(await mode.innerText(), /Snap on/)

  // Crossing the inlet invalidates the entire purchase.
  await drag(578, 348, 578, 470)
  assert.equal(await confirm.isDisabled(), true)
  assert.match(await mode.innerText(), /land/)
  await drag(570, 247, 678, 247)
  assert.match(await mode.innerText(), /5 × Apiary/)
  assert.equal(await mode.locator('.cost').innerText(), '175')
  await page.keyboard.press('Escape')
  assert.equal((await sites()).length, 1)
  assert.equal((await state(page)).bag.coin, 240)

  await click('tool-apiary')
  await drag(570, 247, 620, 247)
  assert.equal(await mode.locator('.cost').innerText(), '105')
  await click('construct')
  assert.equal((await sites()).length, 4)
  assert.equal((await state(page)).bag.coin, 135)
  await page.reload()
  await page.locator('#boot').waitFor({ state: 'hidden' })
  await click('tool-apiary')
  await drag(570, 271, 689, 271)
  assert.equal(await confirm.isDisabled(), true)
  assert.equal((await state(page)).bag.coin, 135)
  await drag(570, 271, 624, 271)
  await page.keyboard.press('Enter')
  const rows = (await sites()).slice(1)
  assert.equal(rows.length, 6)
  assert.equal((await state(page)).bag.coin, 30)
  assert.ok(rows.every((b) => b.target === null && b.pole))
  for (let i = 0; i < 3; i++) {
    assert.deepEqual(rows[i].pole, rows[i + 3].pole)
    const dot = rows[i].at.reduce((n, x, j) => n + x * rows[i + 3].at[j], 0)
    assert.ok(Math.abs(Math.acos(dot) - Math.PI / 30) < 1e-6)
  }
  await page.close()
  console.log('Row preview, cancellation, cost, terrain checks and parallel alignment after reload passed')
}
try {
  await construction()
  const p = await open(1280, 800)
  const click = (id) => run(p, id)
  const tray = () => p.locator('#tools button').evaluateAll((nodes) => nodes.map((b) => b.ariaLabel))
  const home = async () => (await state(p)).planets[0]
  assert.deepEqual(await tray(), ['Starport'])
  assert.deepEqual((await home()).sites, [])
  assert.deepEqual((await home()).cargo, [])
  await p.reload()
  await p.locator('#boot').waitFor({ state: 'hidden' })
  assert.deepEqual((await home()).sites, [])
  assert.deepEqual(await tray(), ['Starport'])
  await p.keyboard.press('2')
  await p.keyboard.press('7')
  assert.equal(await p.locator('#tools .active').count(), 0)
  await click('order')
  await click('plan-hub')
  await p.mouse.click(590, 460) // Water
  assert.equal((await home()).sites.length, 0)
  await p.keyboard.down('Shift')
  await p.mouse.click(658, 321)
  await p.keyboard.up('Shift')
  assert.deepEqual(
    (await home()).sites.map((s) => s.kind),
    ['hub'],
  )
  assert.equal((await state(p)).bag.coin, 240)
  assert.deepEqual(await tray(), ['Apiary'])
  assert.equal(await p.locator('#tools .active').count(), 0)
  await click('speed')
  await click('speed')
  const link = async (from, to, via = []) => {
    await p.mouse.move(...from)
    await p.mouse.down()
    for (const point of via) await p.mouse.move(...point)
    await p.mouse.move(...to)
    await p.mouse.up()
  }
  const mill = [694, 481],
    hub = [658, 321],
    bee = [502, 421],
    pump = [625, 491]
  await p.keyboard.press('1')
  await p.mouse.click(...bee)
  assert.deepEqual(await tray(), ['Apiary', 'Belt', 'Recycle'])
  assert.ok((await home()).sites.every((s) => s.target === null))
  await click('tool-belt')
  await link(bee, hub, [
    [523, 391],
    [568, 359],
    [618, 363],
    [647, 341],
  ])
  await waitForStock(p, 'nectar', 1)
  assert.deepEqual(await tray(), ['Apiary', 'Dew pump', 'Belt', 'Recycle'])
  await click('tool-pump')
  await p.mouse.click(...pump)
  assert.equal((await home()).sites[2].target, null)
  await click('tool-belt')
  await link(pump, hub, [
    [643, 461],
    [649, 392],
    [662, 368],
  ])
  await waitForStock(p, 'dew', 1)
  assert.deepEqual(await tray(), ['Apiary', 'Dew pump', 'Silk mill', 'Belt', 'Recycle'])
  await click('tool-mill')
  await p.mouse.click(692, 477)
  assert.equal((await home()).sites[3].kind, 'mill')
  assert.equal((await home()).sites[3].target, null)
  await click('order')
  await click('tool-belt')
  await link(bee, pump)
  assert.equal((await home()).sites[1].target, 0)
  console.log('Player-founded Starport, first suppliers and delivery unlocks passed')
  // Lift partway across the inlet, then pick the trail back up.
  await link(
    bee,
    [569, 443],
    [
      [523, 444],
      [547, 450],
    ],
  )
  assert.match(await p.locator('#mode').innerText(), /Continue from the dot/)
  await link([569, 443], mill, [
    [602, 416],
    [622, 413],
    [656, 431],
    [670, 464],
  ])
  assert.ok((await state(p)).planets[0].sites[1].bends.length >= 8)
  await link(pump, mill, [
    [643, 505],
    [664, 508],
    [680, 500],
  ])
  await link(mill, hub, [
    [714, 450],
    [719, 412],
    [701, 389],
    [663, 374],
    [649, 350],
  ])
  await p.keyboard.press('Escape')
  await waitForStock(p, 'silk', 1)
  assert.deepEqual(await tray(), ['Apiary', 'Dew pump', 'Silk mill', 'Windmill', 'Belt', 'Recycle'])
  await click('tool-wind')
  await p.mouse.click(537, 247)
  await click('tool-apiary')
  await p.mouse.click(777, 421)
  assert.equal((await home()).sites[5].target, null)
  await click('tool-belt')
  await link([777, 421], hub, [
    [769, 396],
    [764, 367],
    [732, 340],
    [706, 323],
  ])
  assert.deepEqual(
    (await state(p)).planets[0].sites.map((b) => b.target),
    [null, 3, 3, 0, null, 0],
  )
  await p.keyboard.press('Escape')
  await waitForStock(p, 'silk', 3)
  assert.deepEqual(await tray(), [
    'Apiary',
    'Dew pump',
    'Silk mill',
    'Windmill',
    'Hatchery',
    'Belt',
    'Recycle',
  ])
  await click('order')
  await click('tool-hatchery')
  await p.mouse.click(700, 240)
  assert.equal((await state(p)).planets[0].sites[6].kind, 'hatchery')
  await click('order')
  await click('tool-pump')
  await p.mouse.click(480, 295)
  assert.equal((await state(p)).planets[0].sites[7].target, null)
  assert.equal((await state(p)).planets[0].sites[3].target, 0)
  const hatchery = [700, 240]
  await click('tool-belt')
  await link(mill, hatchery, [
    [704, 454],
    [743, 410],
    [754, 366],
    [730, 338],
    [695, 312],
    [689, 272],
  ])
  await link([480, 295], hatchery, [
    [520, 278],
    [570, 259],
    [621, 267],
    [665, 251],
  ])
  await link(hatchery, hub, [
    [708, 262],
    [684, 287],
    [657, 298],
  ])
  assert.deepEqual(
    (await state(p)).planets[0].sites.map((b) => b.target),
    [null, 3, 3, 6, null, 0, 0, 6],
  )
  await p.keyboard.press('Escape')
  console.log('Freehand belts, interrupted strokes, progressive unlocks, invalid links and rerouting passed')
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
  assert.deepEqual((await state(p)).planets[1].sites, [])
  assert.deepEqual(await tray(), ['Starport'])
  await p.reload()
  await p.locator('#boot').waitFor({ state: 'hidden' })
  assert.equal((await state(p)).here, 1)
  assert.deepEqual((await state(p)).planets[1].sites, [])
  assert.deepEqual(await tray(), ['Starport'])
  // The home supply chain keeps earning while Lagoon is still empty.
  await p.waitForTimeout(1200)
  await click('tool-hub')
  await p.mouse.click(565, 314)
  assert.deepEqual(
    (await state(p)).planets[1].sites.map((b) => b.kind),
    ['hub'],
  )
  await click('map')
  await click('world-0')
  await click('stats')
  await click('site-3')
  await click('upgrade')
  await click('arc')
  await click('cancel')
  await click('research')
  await click('study-0')
  await click('close')
  const s = await state(p)
  assert.equal(s.research[0], 1)
  assert.equal(s.planets[0].sites[3].level, 2)
  assert.equal(s.planets[0].sites[3].longArc, true)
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
  await click('site-3')
  await p.waitForTimeout(1300)
  await click('cancel')
  await click('tool-belt')
  await p.mouse.click(640, 373)
  assert.match(await p.locator('#mode').innerText(), /Silk mill/)
  await p.keyboard.press('r')
  await p.waitForTimeout(1100)
  await click('tool-belt')
  await link(mill, hub)
  assert.equal((await state(p)).planets[0].sites[3].target, 0)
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
  assert.deepEqual((await state(phone)).planets[0].sites, [])
  await phone.getByRole('button', { name: 'Starport', exact: true }).tap()
  await phone.touchscreen.tap(231, 489)
  await phone.locator('[data-do="tool-apiary"]').tap()
  await phone.touchscreen.tap(99, 450)
  assert.deepEqual(
    (await state(phone)).planets[0].sites.map((b) => b.kind),
    ['hub', 'apiary'],
  )
  await phone.locator('[data-do="tool-belt"]').tap()
  // Draw from the label above the machine, outside its model's hit radius.
  await phone.waitForTimeout(450)
  const touch = await phone.context().newCDPSession(phone)
  const finger = (type, x, y) =>
    touch.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }],
    })
  await finger('touchStart', 99, 426)
  for (const [x, y] of [
    [121, 441],
    [148, 438],
    [168, 423],
    [194, 433],
    [212, 457],
    [232, 492],
  ])
    await finger('touchMove', x, y)
  await finger('touchEnd')
  // An immediate tap on Done after drawing must still reach the HUD.
  assert.ok((await state(phone)).planets[0].sites[1].bends.length >= 6)
  assert.equal((await state(phone)).planets[0].sites[1].target, 0)
  await phone.locator('#mode [data-do="cancel"]').tap()
  await phone.locator('#mode').waitFor({ state: 'hidden' })
  await phone.touchscreen.tap(99, 450)
  await phone.locator('[data-do="unlink"]').tap()
  assert.equal((await state(phone)).planets[0].sites[1].target, null)
  await phone.locator('[data-do="reroute"]').tap()
  await phone.touchscreen.tap(232, 492)
  assert.equal((await state(phone)).planets[0].sites[1].target, null)
  await phone.touchscreen.tap(150, 400)
  await phone.touchscreen.tap(232, 492)
  const bends = (await state(phone)).planets[0].sites[1].bends
  assert.ok(bends.length > 0)
  assert.equal((await state(phone)).planets[0].sites[1].target, 0)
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
  assert.equal((await state(phone)).planets[0].sites.length, 0)
  await phone.locator('[data-do="tool-hub"]').tap()
  await phone.touchscreen.tap(231, 489)
  await phone.locator('[data-do="tool-apiary"]').tap()
  const toggle = phone.locator('[data-do="snap"]')
  await toggle.tap()
  assert.equal(await toggle.getAttribute('aria-pressed'), 'false')
  await toggle.tap()
  await finger('touchStart', 155, 331)
  await finger('touchMove', 185, 331)
  await finger('touchMove', 216, 331)
  await finger('touchEnd')
  assert.equal((await state(phone)).planets[0].sites.length, 1)
  const count = Number((await phone.locator('#mode .build-info b').textContent()).split(' ')[0])
  assert.ok(count >= 3)
  await phone.locator('[data-do="construct"]').tap()
  assert.equal((await state(phone)).bag.coin, 240 - count * 35)
  assert.equal((await state(phone)).planets[0].sites.length, 1 + count)
  await phone.locator('[data-do="settings"]').tap()
  const chooser = phone.waitForEvent('filechooser')
  await phone.locator('[data-do="load"]').tap()
  await (await chooser).setFiles(await download.path())
  await phone.locator('[data-do="restore"]').tap()
  assert.equal((await state(phone)).planets[0].sites[0].kind, 'hub')
  assert.equal((await state(phone)).planets[0].sites[1].target, 0)
  assert.deepEqual((await state(phone)).planets[0].sites[1].bends, bends)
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
  await phone.locator('[data-do="tool-apiary"]').tap()
  await pinch('touchStart', 70)
  await pinch('touchMove', 45)
  await pinch('touchEnd', 0)
  await phone.waitForFunction(
    () => parseFloat(document.documentElement.style.getPropertyValue('--diameter')) < 250,
  )
  await pinch('touchStart', 45)
  await pinch('touchMove', 130)
  await pinch('touchEnd', 0)
  await phone.waitForFunction(
    () => parseFloat(document.documentElement.style.getPropertyValue('--diameter')) > 400,
  )
  assert.equal((await state(phone)).planets[0].sites.length, 2)
  console.log('Pinch zoom without an accidental build passed')
  const saved = await state(phone)
  await phone.close()
  console.log('Touch placement, guide, export, reset and restore passed')

  // Recreate a pre-update Starport and a saved user-drawn belt.
  for (const b of saved.planets[0].sites) {
    b.starter = true
    b.paid = 0
  }
  const returning = await open(1280, 800, false, saved)
  await returning.getByRole('button', { name: 'Start on an empty planet' }).click()
  assert.equal((await state(returning)).planets[0].sites.length, 2)
  await returning.getByRole('button', { name: 'Cancel' }).click()
  await returning.reload()
  await returning.locator('#boot').waitFor({ state: 'hidden' })
  assert.equal(await returning.locator('dialog').isVisible(), false)
  assert.deepEqual((await state(returning)).planets[0].sites[1].bends, bends)
  await returning.close()
  console.log('Old settlement preserved after canceling a new game')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
