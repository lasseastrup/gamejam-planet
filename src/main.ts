import '@fontsource/lilita-one/latin-400.css'
import '@fontsource-variable/fredoka/wght.css'
import '@fontsource-variable/nunito/index.css'
import '@fontsource/gaegu/latin-400.css'
import '@fontsource/gaegu/latin-700.css'
import './ui/ui.css'
import './ui/panels.css'
import './ui/old.css'
import { Sound } from './audio/sound'
import { newGame } from './core/save'
import { Game } from './game'
import type { TierName } from './render/tiers'
import { Company } from './story/company'
import { Director } from './story/director'
import { story } from './story/story'
import { Controls } from './ui/controls'
import { h } from './ui/dom'
import { Old } from './ui/old'
import { UI } from './ui/ui'

const q = new URLSearchParams(location.search)
const boot = document.getElementById('boot')!
const canvas = document.getElementById('view') as HTMLCanvasElement

async function start() {
  const g = new Game(canvas, {
    tier: (q.get('tier') as TierName) ?? undefined,
    sky: q.has('sky') ? Number(q.get('sky')) : undefined,
  })
  if (q.has('new')) g.save = newGame(g.save)
  const bar = h('i')
  boot.append(h('div', { class: 'bar' }, bar))
  const step = (k: number) => (bar.style.width = k * 100 + '%')
  step(0.12)
  await Promise.all([
    document.fonts.load("400 40px 'Lilita One'"),
    document.fonts.load("600 20px 'Fredoka Variable'"),
    document.fonts.load("800 14px 'Nunito Variable'"),
  ]).catch(() => {})
  await g.bring('bram')
  step(0.6)
  const sound = q.has('silent') ? null : new Sound(g)
  const stocked = sound ? sound.stock().then(() => step(1)) : Promise.resolve()
  void sound?.engine.prepare('o1')
  const ui = new UI(g)
  ui.sound = sound
  const d = new Director(g, sound, ui)
  const c = new Company(g, d)
  const fresh = !g.save.chapter
  if (fresh) c.old = new Old()
  c.furnish(g.places.get('bram')!)
  const controls = new Controls(g, d, c, ui)
  await Promise.race([stocked, new Promise((r) => setTimeout(r, 12000))])
  // Draw a few frames behind the curtain, so shaders are warm.
  for (let i = 0; i < 3; i++) (g.step(1 / 60), g.draw(1 / 60)) // prettier-ignore

  let on: Promise<void> | undefined
  /** Browsers would rather nobody made a noise until something has been touched. */
  const listen = () => {
    void sound?.engine.resume()
    return (on ??= sound?.start() ?? Promise.resolve())
  }
  const go = async (again: boolean) => {
    if (again) {
      g.save = newGame(g.save)
      g.keep()
      location.reload()
      return
    }
    await listen()
    boot.classList.add('gone')
    setTimeout(() => boot.remove(), 900)
    canvas.focus({ preventScroll: true })
    d.runner.run(story(d, c))
    // Everybody else is made in the background, once things have settled down.
    setTimeout(() => void c.summon(), fresh ? 9000 : 1200)
    // Tests move the clock along themselves.
    if (!q.has('still')) requestAnimationFrame(g.loop)
  }
  boot.replaceChildren(
    h('img', { src: './art/brand.svg', alt: '' }),
    ...(fresh
      ? [
          h('p', null, 'Orientation for new employees'),
          h('button', { class: 'primary', id: 'go', onclick: () => void go(false) }, 'Clock in'),
        ]
      : [
          h('h1', null, 'Pocket Industries'),
          h('button', { class: 'primary', id: 'go', onclick: () => void go(false) }, 'Carry on'),
          h('button', { class: 'plain', onclick: () => void go(true) }, 'Start again'),
        ]),
  )
  document.getElementById('go')!.focus({ preventScroll: true })
  if (q.has('dev')) Object.assign(window, { g, d, c, sound, ui, controls, ready: true })
  // Out of the hole again, and straight on, if that is allowed.
  if (q.has('back')) {
    q.delete('back')
    history.replaceState(null, '', location.pathname + (q.size ? '?' + q : ''))
    if (!d.flag('evening')) return
    c.back = true
    const heard = listen().then(() => true)
    if (await Promise.race([heard, new Promise<boolean>((r) => setTimeout(() => r(false), 600))]))
      void go(false)
  }
}
start().catch((e) => {
  console.error(e)
  boot.replaceChildren(
    h('p', null, 'This needs a browser with WebGL 2. ' + String((e as Error).message ?? e)),
  )
})
