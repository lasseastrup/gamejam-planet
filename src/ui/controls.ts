/** What every key, button and pad does. */
import type { Company } from '../story/company'
import type { Director } from '../story/director'
import type { Game } from '../game'
import { before, home as back, newGame } from '../core/save'
import type { Action } from '../play/input'
import { items } from '../play/catalog'
import { eve, moments, visiting, type Moment } from '../story/moments'
import type { Beat } from '../story/runner'
import { After } from './after'
import { CameraSheet } from './camera'
import { Care } from './care'
import { Desk } from './desk'
import { again, fill, h, icon } from './dom'
import { Guide } from './guide'
import type { UI } from './ui'

export class Controls {
  readonly desk: Desk
  readonly guide: Guide
  readonly care: Care
  readonly camera: CameraSheet
  private hurry = h('div', { id: 'hurry', hidden: true }, icon('SkipForward'))
  /** How long somebody has been leaning on the space bar. */
  private leaning = 0

  constructor(
    readonly g: Game,
    readonly d: Director,
    c: Company,
    readonly ui: UI,
  ) {
    this.desk = new Desk(g)
    this.desk.sound = ui.sound
    this.desk.busy = () => d.talk.scene > 0 || !!g.rig.film || !!d.talk.now
    this.guide = new Guide(ui, this.desk)
    this.care = new Care(ui, this.desk)
    this.camera = new CameraSheet(ui, this.desk, d, c)
    this.camera.onPost = (first) => {
      if (c.office) void c.peg()
      if (first) d.talk.chat('x10')
    }
    this.care.again = () => g.become(newGame(g.save))
    c.onEvening = (e) => {
      this.guide.order = (id) => e.order(id)
      this.guide.recall = (id) => e.recall(id)
      this.guide.relive = (m) => this.to(m)
      this.care.show = () => {
        this.guide.look('then-day')
        this.desk.open(this.guide)
      }
    }
    if (g.save.kept) this.visit(d, c)
    ui.onCard = (id) => {
      if (ui.buttons.guide.hidden) return
      this.guide.look(id)
      this.act('guide')
    }
    ui.root.append(this.hurry)
    g.input.onAction = (a) => this.act(a)
    g.input.onNudge = (x, y) => this.desk.now && !this.desk.now.bare && this.desk.nudge(x, y)
    g.input.onSelect = () => (this.desk.now && !this.desk.now.bare ? (this.desk.press(), true) : false)
    g.on('halt', ({ on }) => {
      const ctx = ui.sound?.engine.ctx
      if (ctx instanceof AudioContext) void (on ? ctx.suspend() : ctx.resume())
    })
    document.addEventListener('visibilitychange', () => {
      const ctx = ui.sound?.ready ? ui.sound.engine.ctx : null
      if (!(ctx instanceof AudioContext) || g.paused) return
      void (document.hidden ? ctx.suspend() : ctx.resume())
    })
    // Things that were simply growing there.
    g.on('grab', ({ thing }) => this.meet(thing.id))
    g.parts.add(this)
  }
  /** There it is again, and the evening is looked after. */
  private to(m: Moment) {
    this.g.become(before(this.g.save, eve(m, this.g.save), m.until), !!m.from)
  }

  /** Only looking. The evening is waiting, and nobody goes home without being asked. */
  private visit(d: Director, c: Company) {
    const g = this.g
    const home = () => g.become(back(g.save), true)
    this.care.home = c.onOver = home
    g.on('mark', ({ id }) => {
      const m = id === g.save.until && visiting(g.save)
      if (!m) return
      delete g.save.until
      g.keep()
      const next = moments[moments.indexOf(m) + 1]
      const ask = () =>
        this.desk.open(new After(m, g.album, this.desk, home, next ? () => this.to(next) : null))
      d.runner.run(
        (function* (): Beat {
          // Let it sink in.
          yield 0.8
          ask()
        })(),
      )
    })
  }

  private meet(id: string) {
    const s = this.g.save
    if (!items[id]?.from || s.found.includes(id)) return
    s.found.push(id)
    this.ui.discovered(id)
    this.g.emit('met', { id })
  }

  act(a: Action) {
    const { g, d, desk } = this
    const open = desk.now
    if (a === 'fill') return void fill()
    if (a === 'options' && open) return desk.close()
    if (open === this.camera && !g.paused) {
      if (a === 'skip') return this.camera.snap()
      if (a === 'photo') return desk.close()
      return
    }
    if (open && a === 'map') return desk.close()
    if (open && a !== 'guide' && a !== 'photo') return
    const shown = (k: string) => !this.ui.buttons[k].hidden
    if (a === 'skip') {
      d.talk.skip()
    } else if (a === 'options') desk.open(this.care)
    else if (a === 'guide' && (shown('guide') || open)) {
      desk.open(this.guide)
      if (desk.now === this.guide && !d.flag('guided')) {
        d.mark('guided')
        this.told = true
      }
    } else if (a === 'photo' && shown('photo')) {
      if (open) desk.close()
      if (this.camera.allowed) desk.open(this.camera)
      else this.no('photo')
    } else if (a === 'map' && shown('map')) {
      if (g.rig.locked || g.rig.travelling || !g.rig.overview || g.rig.film) return this.no('map')
      if (g.rig.isWide) g.visit(g.place)
      else g.rig.stepBack()
      this.ui.sound?.tick('press')
    } else if (a === 'hint') d.hint()
  }
  private told = false
  private no(k: string) {
    again(this.ui.buttons[k], 'no')
    this.ui.sound?.engine.play('wood', { gain: 0.3, rate: 0.75, bus: 'effects' })
  }

  update(dt: number) {
    const { g, d, ui } = this
    // How many new things there are to read about.
    const f = g.save.flags
    const n = g.save.found.length - (f.seenFound ?? 0) + g.save.mods.length - (f.seenMods ?? 0)
    const b = ui.buttons.guide
    if (n > 0) b.dataset.n = String(n)
    else delete b.dataset.n
    if (this.told && !this.desk.now) {
      this.told = false
      d.talk.chat('x9')
    }
    // Leaning on the space bar hurries everything along, except the music.
    const lean = g.input.leaning && !this.desk.now
    this.leaning = lean ? this.leaning + dt / (g.pace * g.rush) : 0
    const fast = this.leaning > 0.55 && (d.talk.scene > 0 || !!g.rig.film)
    if (fast) d.talk.skip()
    if (fast !== this.fast) {
      this.fast = fast
      this.hurry.hidden = !fast
      g.rush = fast ? 3.2 : 1
    }
  }
  private fast = false
}
