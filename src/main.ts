import '@fontsource/lilita-one/latin-400.css'
import '@fontsource-variable/fredoka/wght.css'
import '@fontsource-variable/nunito/index.css'
import '@fontsource/gaegu/latin-400.css'
import '@fontsource/gaegu/latin-700.css'
import './ui/ui.css'
import './ui/panels.css'
import './ui/old.css'
import { Sound } from './audio/sound'
import { held } from './core/device'
import { hello, lastVisit } from './core/goodbye'
import { before, home, newGame, readSave } from './core/save'
import { pace } from './core/slowly'
import { Game } from './game'
import { choose } from './render/choose'
import { Company } from './story/company'
import { Director } from './story/director'
import { story } from './story/story'
import { door, excuse, Welcome } from './story/welcome'
import { Controls } from './ui/controls'
import { h } from './ui/dom'
import { Old } from './ui/old'
import { UI } from './ui/ui'

const q = new URLSearchParams(location.search)
const boot = document.getElementById('boot')!
const canvas = document.getElementById('view') as HTMLCanvasElement

async function start() {
  const chosen = choose(readSave(), await lastVisit(), q.get('tier'))
  hello(chosen.tier.name)
  // Somebody insisted, and this may be more than a phone can hold. If it is, that note has to be dry by then.
  if (held() && chosen.wish !== 'auto') await new Promise((r) => setTimeout(r, 600))
  const g = new Game(canvas, chosen, q.has('sky') ? Number(q.get('sky')) : undefined)
  if (q.has('new')) g.save = newGame(g.save)
  // A graphics card can fall over, or be wanted elsewhere. Everything has been kept, so pick it up and carry on.
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    g.halt(true)
    const looking = !document.hidden
    const fine = !looking || g.humbler()
    boot.className = ''
    boot.replaceChildren(
      h(
        'p',
        null,
        fine ? 'Somebody leaned on the light switch. One moment.' : 'This graphics card would rather not.',
      ),
    )
    document.body.append(boot)
    if (!looking) document.addEventListener('visibilitychange', () => location.reload(), { once: true })
    else if (fine) setTimeout(() => location.reload(), 1600)
  })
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
  // Draw a few frames behind the curtain, so shaders are warm. The little photo studio needs a moment as well.
  for (let i = 0; i < 3; i++) (g.step(1 / 60), g.draw(1 / 60)) // prettier-ignore
  ui.studio.portrait('drill')
  // Nothing moves at the front door the first time. After that it does, a little.
  pace.rest = fresh ? 2 : 12
  void c.beforehand()

  let on: Promise<void> | undefined
  /** Browsers would rather nobody made a noise until something has been touched. */
  const listen = () => {
    void sound?.engine.resume()
    return (on ??= sound?.start() ?? Promise.resolve())
  }
  // Tests move the clock along themselves.
  let going = q.has('still')
  const run = () => {
    if (!going) requestAnimationFrame(g.loop)
    going = true
  }
  const goHome = () => g.become(home(g.save), true)
  let welcome: Welcome | null = null
  let gone = false
  const go = async () => {
    if (gone) return
    gone = true
    pace.rest = 30
    // Without any loudspeakers this may never happen.
    await Promise.race([listen(), new Promise((r) => setTimeout(r, 1500))])
    if (fresh) {
      // The curtain only goes up once everybody is in place, and asleep.
      d.runner.run(story(d, c))
      for (let i = 0; i < 2; i++) g.step(1 / 60)
      g.draw(1 / 60)
    }
    boot.classList.add('gone')
    setTimeout(() => boot.remove(), 900)
    canvas.focus({ preventScroll: true })
    if (!fresh) {
      await welcome?.leave()
      d.runner.run(story(d, c))
    }
    run()
  }
  const open = () => {
    if (q.has('dev')) Object.assign(window, { g, d, c, sound, ui, controls, welcome, ready: true })
  }
  // Out of the hole again, or in and out of somebody's pictures, and straight on, if that is allowed.
  const from = location.hash
  if (from === '#back' || from === '#on') {
    history.replaceState(null, '', location.pathname + location.search)
    if (d.flag('evening') || g.save.kept) {
      c.back = from === '#back'
      const heard = listen().then(() => true)
      if (await Promise.race([heard, new Promise<boolean>((r) => setTimeout(() => r(false), 600))])) {
        await go()
        return open()
      }
    }
  }
  if (fresh)
    boot.replaceChildren(
      h('img', { src: './art/brand.svg', alt: '' }),
      h('p', null, 'Orientation for new employees'),
      h('button', { class: 'primary', id: 'go', onclick: () => void go() }, 'Clock in'),
      h(
        'small',
        null,
        'Better with the sound on',
        matchMedia('(pointer: fine)').matches && document.fullscreenEnabled ? ' · F fills the screen' : '',
      ),
      g.fell ? h('p', { class: 'excuse' }, excuse(g.fell)) : '',
      g.save.kept ? h('button', { class: 'plain small', onclick: goHome }, 'Back to this evening') : '',
    )
  else {
    welcome = new Welcome(d, listen)
    boot.classList.add('front')
    boot.replaceChildren(
      h('i'),
      door(g.save, {
        go: () => void go(),
        again: () => g.become(newGame(g.save)),
        show: () => g.become(before(g.save, {})),
        home: goHome,
        settings: () => controls.act('options'),
        fell: g.fell,
      }),
    )
    run()
  }
  document.getElementById('go')!.focus({ preventScroll: true })
  // Somebody on the sofa. A gamepad does not count as touching the page, so the sound may have to wait.
  let pressed = true
  const sofa = () => {
    if (gone) return
    const down = !controls.desk.now && navigator.getGamepads?.().some((p) => p?.buttons[0]?.pressed)
    if (down && !pressed) return void go()
    pressed = !!down
    requestAnimationFrame(sofa)
  }
  sofa()
  for (const k of ['pointerdown', 'keydown'] as const)
    addEventListener(k, () => void (gone && !g.paused && sound?.engine.resume()), { capture: true })
  open()
}
start().catch((e) => {
  console.error(e)
  boot.replaceChildren(
    h('p', null, 'This needs a browser with WebGL 2. ' + String((e as Error).message ?? e)),
  )
})
