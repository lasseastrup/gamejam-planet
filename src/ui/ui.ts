/** What is written on the screen. After the sneeze there is very little of it, and all of it is sewn on. */
import { Vector3 } from 'three'
import type { Game, Part } from '../game'
import type { Through } from '../audio/engine'
import type { Sound } from '../audio/sound'
import { clamp } from '../core/util'
import { items, products, type Mod } from '../play/catalog'
import { advise, type Advice } from '../story/advice'
import { colours, names, type Line } from '../story/lines'
import { Studio } from '../render/studio'
import type { PlanetId } from '../world/cast'
import { badge, type Badge } from './badges'
import { Hoop } from './hoop'
import { again, h, icon } from './dom'

const at = new Vector3()
export interface Card {
  kicker: string
  title: string
  text: string
  id: string
  /** Faces, instead of a picture. */
  who?: Badge[]
}

const first: Record<PlanetId, string> = {
  bram: 'Bram',
  lagoon: 'Lagoon',
  honey: 'Honey',
  frost: 'Frost',
  rose: 'Rose',
  mo: 'Mo',
}

export class UI implements Part {
  readonly root = h('div', { id: 'ui' })
  private speech = h('div', { id: 'speech', 'aria-live': 'polite' })
  private chip = h('span', { class: 'who label' })
  private said = h('p', { class: 'said' })
  private spans: HTMLSpanElement[] = []
  private shown = 0
  private fading = 0
  private wishBox = h('div', { id: 'wish', class: 'label', role: 'status' })
  private pips: HTMLElement[] = []
  private wished = ''
  private cards: Card[] = []
  private cardBox = h('div', { id: 'card', class: 'patch-card' })
  private cardFor = 0
  /** How long it has been there for anybody to see. */
  private cardOn = 0
  private card = ''
  private titleBox = h('div', { id: 'place' })
  private titleFor = 0
  private hintBox = h('div', { id: 'hint' })
  readonly corner = h('nav', { id: 'corner', 'aria-label': 'Menu' })
  readonly buttons: Record<string, HTMLButtonElement> = {}
  private studioMade: Studio | null = null
  /** Names on the map. */
  private tags = new Map<PlanetId, HTMLElement>()
  /** Everybody by their first name. */
  friendly = false
  sound: Sound | null = null
  /** Told when somebody wants to know more about something new. */
  onCard: (id: string) => void = () => {}
  /** Nothing on screen at all. */
  private veiled = false
  private readonly hoop: Hoop

  constructor(readonly game: Game) {
    this.speech.append(this.chip, this.said)
    this.root.append(this.titleBox, this.wishBox, this.speech, this.cardBox, this.hintBox, this.corner)
    document.body.append(this.root)
    this.hoop = new Hoop(game, this.root)
    this.cardBox.onclick = () => this.onCard(this.card)
    // Fingers go right through it, or it would be in the way of everything behind it. Only a tap is meant for it.
    game.hand.onTop = (x, y) => {
      if (!this.readable) return null
      const r = this.cardBox.getBoundingClientRect(),
        id = this.card
      return x > r.left && x < r.right && y > r.top && y < r.bottom ? () => this.onCard(id) : null
    }
    for (const [k, glyph, title] of [
      ['map', 'Map', 'Neighbourhood (M)'],
      ['guide', 'BookOpen', 'Field guide (G)'],
      ['photo', 'Camera', 'Postcard (P)'],
      ['options', 'Settings', 'Settings (Esc)'],
    ] as const) {
      const b = h(
        'button',
        {
          class: 'round',
          title,
          'aria-label': title.replace(/ \(.*/, ''),
          hidden: true,
          onclick: () => (game.input.onAction(k), b.blur()),
          onpointerenter: () => this.sound?.tick('over'),
        },
        icon(glyph),
      )
      this.buttons[k] = b
      this.corner.append(b)
    }
    this.options()
    window.addEventListener('resize', () => ((this.taken = null), this.stack()))
    for (const k of ['pointermove', 'pointerdown'] as const)
      window.addEventListener(k, () => void (this.still = 0), { passive: true })
    game.parts.add(this)
  }
  /** Whatever was chosen in the settings. */
  options() {
    const o = this.game.save.options
    document.documentElement.classList.toggle('big', o.big)
    document.documentElement.classList.toggle('calm', o.calm)
    this.game.stage.calm = o.calm
    this.speech.classList.toggle('off', !o.subtitles)
    document.documentElement.style.setProperty('--badge', this.game.save.colour)
  }
  get studio() {
    return (this.studioMade ??= new Studio(320))
  }
  veil(on: boolean) {
    this.veiled = on
    this.root.classList.toggle('veiled', on)
  }

  // ---------------------------------------------------------------- speech

  speak(line: Line, through: Through) {
    const big = line.who === 'G'
    this.speech.className = `${line.who === 'M' && through === 'radio' ? 'radio' : ''} ${big ? 'giant' : ''} ${line.who === 'F' ? 'deep' : ''}`
    this.speech.style.setProperty('--who', colours[line.who])
    this.chip.textContent = names[line.who]
    this.chip.hidden = !names[line.who]
    this.spans = line.words.map((w) => h('span', { class: /[A-Z]{3}/.test(w) ? 'loud' : '' }, w))
    this.said.replaceChildren(...this.spans.flatMap((s) => [s, document.createTextNode(' ')]))
    this.shown = 0
    this.fading = 0
    this.taken = null
    this.speech.classList.add('on')
    this.speech.classList.toggle('off', !this.game.save.options.subtitles)
  }
  words(t: number, line: Line) {
    while (this.shown < this.spans.length && line.at[this.shown] <= t + 0.04)
      this.spans[this.shown++].classList.add('in')
  }
  hush() {
    this.fading = 0.35
  }
  /** Whether something this wide at `x`, `y` would be standing on what somebody is saying. */
  private talkedOver(x: number, y: number, w: number) {
    if (!this.speech.classList.contains('on') || !this.game.save.options.subtitles) return false
    if (!this.taken) {
      const all = document.createRange()
      all.selectNodeContents(this.said)
      const text = all.getBoundingClientRect(),
        chip = this.chip.getBoundingClientRect()
      const left = Math.min(text.left, chip.width ? chip.left : Infinity),
        top = Math.min(text.top, chip.height ? chip.top : Infinity)
      this.taken = new DOMRect(left, top, Math.max(text.right, chip.right) - left, text.bottom - top)
    }
    const t = this.taken
    return x + w > t.left - 6 && x - w < t.right + 6 && y + 30 > t.top && y < t.bottom + 6
  }
  private taken: DOMRect | null = null

  // ---------------------------------------------------------------- what somebody would like

  /** A wish, with a button to sew on for each part of it. */
  wish(text: string | null, o: { who?: string; colour?: string; of?: number } = {}) {
    if (text === null) {
      if (!this.wished) return
      this.wished = ''
      this.wishBox.classList.remove('on', 'nudge')
      this.stack()
      return
    }
    if (this.wished === text) return
    this.wished = text
    this.pips = Array.from({ length: o.of ?? 0 }, () => h('i', { class: 'pip' }))
    this.wishBox.replaceChildren(
      o.who ? h('small', null, o.who) : '',
      h('b', null, text),
      this.pips.length ? h('span', { class: 'pips', 'aria-hidden': 'true' }, ...this.pips) : '',
    )
    this.wishBox.style.setProperty('--thread', o.colour ?? '#d9543a')
    this.wishBox.classList.remove('done')
    again(this.wishBox, 'on')
    this.stack()
    this.game.emit('wish', { text })
  }
  progress(n: number) {
    this.pips.forEach((p, i) => {
      if (i < n && !p.classList.contains('sewn')) {
        p.classList.add('sewn')
        this.sound?.engine.play('marimba', {
          note: 74 + [0, 4, 7, 12, 16, 19, 24, 28][i % 8],
          gain: 0.4,
          bus: 'effects',
          room: 0.3,
        })
      } else if (i >= n) p.classList.remove('sewn')
    })
  }
  /** Granted. */
  granted() {
    if (!this.wished) return
    this.progress(this.pips.length)
    this.wishBox.classList.add('done')
    this.wished = ''
    setTimeout(() => !this.wished && (this.wishBox.classList.remove('on'), this.stack()), 900)
  }
  nudge() {
    again(this.wishBox, 'nudge')
  }
  /** How to do it, for anyone still wondering. */
  hint(text: Advice | null) {
    this.hintBox.textContent = text ? advise(text, this.game.input) : ''
    this.hintBox.classList.toggle('on', !!text)
    this.stack()
  }
  /** One under the other, however many lines they need. */
  private stack() {
    const high = (box: HTMLElement) => (box.classList.contains('on') ? box.offsetHeight : 0)
    const wish = high(this.wishBox),
      hint = high(this.hintBox)
    this.root.style.setProperty('--tall', `${wish}px`)
    this.root.style.setProperty('--told', `${hint ? wish + hint + 26 : 0}px`)
  }

  // ---------------------------------------------------------------- something new

  discovered(id: string) {
    const it = items[id]
    if (it) this.cards.push({ kicker: 'New', title: it.name, text: it.joke, id })
  }
  given(mod: Mod) {
    const p = products[mod]
    this.cards.push({
      kicker: 'New trick',
      title: `${p.prefix}`,
      text: p.joke,
      id: mod,
    })
  }
  /** Two people who had never spoken. */
  met(id: string, title: string, text: string, who: Badge[]) {
    this.cards.push({ kicker: 'Neighbours', title, text, id, who })
  }
  private next() {
    const c = this.cards.shift()
    if (!c) return
    this.card = c.id
    this.cardOn = 0
    this.cardFor = this.cards.length > 2 ? 2.2 : 4.2
    this.cardBox.replaceChildren(
      c.who
        ? h('span', { class: 'pair' }, ...c.who.map((w) => badge(w)))
        : h('img', { src: this.studio.portrait(c.id === 'electric' ? 'thunder' : c.id), alt: '' }),
      h('div', null, h('small', null, c.kicker), h('b', null, c.title), h('p', null, c.text)),
    )
    this.cardBox.classList.add('on')
    again(this.cardBox, 'pop')
  }

  /**
   * There is a card, and a book to look it up in. Whoever was about to touch something when it came up was not
   * after the card.
   */
  private get readable() {
    return (
      this.cardFor > 0 && this.cardOn > 0.7 && !this.cutaway && !this.veiled && !this.buttons.guide.hidden
    )
  }

  /** The name of wherever you have just arrived. */
  arrive(name: string, sub: string, colour: string) {
    this.titleBox.style.setProperty('--who', colour)
    this.titleBox.replaceChildren(
      h(
        'h2',
        null,
        ...[...name].map((c, i) => h('span', { style: { '--i': String(i) } }, c === ' ' ? '\u00a0' : c)),
      ),
      h('p', null, sub),
    )
    again(this.titleBox, 'on')
    this.titleFor = 4.4
  }

  update(dt: number) {
    if (this.fading > 0 && (this.fading -= dt) <= 0) this.speech.classList.remove('on')
    if (this.cardFor > 0) {
      if (!this.cutaway) {
        this.cardFor -= dt
        this.cardOn += dt
      }
      if (this.cardFor <= 0) this.cardBox.classList.remove('on')
    } else if (this.cards.length && !this.veiled && (this.cardFor -= dt) < -0.35) this.next()
    if (this.titleFor > 0 && (this.titleFor -= dt) <= 0) this.titleBox.classList.remove('on')
    this.root.classList.toggle('film', this.hushed || !!this.game.rig.film)
    this.root.classList.toggle('aside', this.cutaway)
    this.cardBox.classList.toggle('free', this.readable && !this.game.input.touch)
    // While somebody is talking there is nothing to press, until you go looking for it.
    this.still = this.game.hand.enabled ? 0 : this.still + dt
    this.root.classList.toggle('quiet', this.still > 1.6)
    this.label()
    this.hoop.update(dt)
  }
  /** Nothing in the corners, as if this were a film. */
  hushed = false
  /** And nothing sewn to the top of the picture either. */
  cutaway = false
  /** Seconds since the pointer last moved during a conversation. */
  private still = 0
  /** Who has been woken up, and may be called by name. */
  readonly known = new Set<PlanetId>(['bram'])
  private label() {
    const g = this.game
    const on = g.rig.far > 0.55 && g.rig.up < 0.3 && g.stage.fade < 0.4 && !this.veiled && !g.rig.film
    this.trinket(on)
    const placed: { x: number; y: number; w: number }[] = []
    for (const [id, p] of g.places) {
      let t = this.tags.get(id)
      const show = on && !p.secret && p.living.view.root.visible
      if (!show) {
        t?.classList.remove('on')
        continue
      }
      if (!t) {
        t = h('div', { class: 'tag label' })
        t.style.setProperty('--thread', `color-mix(in srgb, ${p.living.who.colour} 60%, #6b3a20)`)
        this.tags.set(id, t)
        this.root.append(t)
      }
      const name = this.known.has(id) ? (this.friendly ? first[id] : p.living.who.title) : '?'
      if (t.textContent !== name) {
        t.textContent = name
        t.dataset.w = String(t.offsetWidth / 2 + 5)
      }
      const s = g.stage.project(at.copy(p.position))
      const cam = g.stage.camera
      const r = p.living.size / (p.position.distanceTo(cam.position) * Math.tan((cam.fov * Math.PI) / 360))
      const w = Number(t.dataset.w),
        x = s.x * innerWidth
      let y = (1 - s.y) * innerHeight + r * innerHeight * 0.5 + 8
      // Nobody stands on anybody else's name.
      for (const q of placed.sort((a, b) => a.y - b.y))
        if (Math.abs(q.x - x) < q.w + w && Math.abs(q.y - y) < 34) y = q.y + 34
      placed.push({ x, y, w })
      t.style.transform = `translate(-50%, 0) translate(${x}px, ${y}px)`
      t.classList.toggle('on', s.z > 0 && !this.talkedOver(x, y, w))
      const h0 = g.hand.hover
      t.classList.toggle('hot', h0.kind === 'world' && h0.place === p)
    }
  }
  /** Anything else up there only says who it is when asked. */
  private other = h('div', { class: 'tag label other' })
  private trinket(on: boolean) {
    const g = this.game,
      h0 = g.hand.hover
    const what = on && g.hand.enabled && !g.hand.tow && h0.kind === 'trinket' ? h0.what : null
    this.other.classList.toggle('on', !!what)
    if (!what) return
    if (!this.other.isConnected) this.root.append(this.other)
    if (this.other.dataset.is !== what.id + what.note) {
      this.other.dataset.is = what.id + what.note
      this.other.replaceChildren(what.title, what.note ? h('small', null, what.note) : '')
    }
    const s = g.stage.project(at.copy(what.position)),
      cam = g.stage.camera
    const r =
      what.living.size / (what.position.distanceTo(cam.position) * Math.tan((cam.fov * Math.PI) / 360))
    this.other.style.transform = `translate(-50%, 0) translate(${s.x * innerWidth}px, ${(1 - s.y) * innerHeight + r * innerHeight * 0.5 + 8}px)`
  }
  show(...which: string[]) {
    for (const k of which) this.buttons[k].hidden = false
  }
  static clamp = clamp
}
