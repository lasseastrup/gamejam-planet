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
  await click('order')
  await waitForStock(p, 'silk', 3)
  await click('order')
  await click('tool-hatchery')
  await p.mouse.click(700, 240)
  assert.equal((await state(p)).planets[0].sites[6].kind, 'hatchery')
  await click('order')
  await click('tool-pump')
  await p.mouse.click(480, 295)
  assert.equal((await state(p)).planets[0].sites[7].target, 6)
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
  await p.close()
  console.log('Desktop campaign, battle, save, upgrades and routing passed')

  const phone = await open(390, 844, true)
  const tools = await phone.locator('#tools button').all()
  for (const tool of tools) {
    const rect = await tool.boundingBox()
    assert.ok(rect.x >= 0 && rect.x + rect.width <= 390)
  }
  await phone.getByRole('button', { name: 'Silk mill', exact: true }).tap()
  await phone.touchscreen.tap(239, 375)
  assert.equal((await state(phone)).planets[0].sites[5].kind, 'mill')
  await phone.locator('#order').tap()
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
  await phone.close()
  console.log('Touch placement, guide, export, reset and restore passed')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
