/** Postcards. Hold up a camera, and everybody looks at it. */
import type { Company } from '../story/company'
import type { Director } from '../story/director'
import { items } from '../play/catalog'
import { skip } from '../play/day'
import type { PlanetId } from '../world/cast'
import { card, inks } from '../render/print'
import { badge, type Badge } from './badges'
import type { Desk, Sheet } from './desk'
import { again, h, icon } from './dom'
import type { UI } from './ui'

const words: Record<PlanetId | 'all', string[]> = {
  bram: ['Greetings from Bramblewick', 'The weather is mostly sheep', 'Wish you were here. Bring a hat.', 'He says this is his good side'],
  lagoon: ['Greetings from Lagoon', 'Lovely here. Damp.', 'She says hello. She said it twice.', 'The water’s fine. There’s a lot of it.'],
  honey: ['Honeyvale, as approved by Honeyvale', 'Hot here. Sand in everything.', 'Her good side. (All of them.)', 'Wish you were here, darling'],
  frost: ['Frostholm. “Fine.”', 'He smiled. You had to be there.', 'Cold hands. Warm hat.', 'Wrap up.'],
  rose: ['With love from Rosewood', 'She was asleep for this one', 'Rosewood, pretending not to notice', 'Everything’s pink. Send help. Or don’t.'],
  mo: ['Head Office, looking lovely', 'She says delete it. We won’t.', 'The management', 'Somebody’s little sister'],
  all: ['Everybody', 'The whole neighbourhood', 'All of us. Somebody blinked.', 'Family portrait'],
} // prettier-ignore
const many: Record<string, string> = { sheep: 'sheep', cow: 'cows', penguin: 'penguins', camel: 'camels', frog: 'frogs', tree: 'trees', pine: 'pines', flower: 'flowers', fish: 'fish', cottage: 'cottages', swan: 'swans', lamb: 'lambs', mushroom: 'mushrooms', cloud: 'clouds', rock: 'rocks', cactus: 'cactuses', palm: 'palms' } // prettier-ignore
const numbers = [
  '',
  '',
  '',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
]

/** Long, ordinary, and wide. */
const lenses = [
  { name: 'Ordinary', fov: 42 },
  { name: 'Wide', fov: 68 },
  { name: 'Long', fov: 22 },
]
const lights = [
  { name: 'Now', at: null },
  { name: 'Morning', at: 0.262 },
  { name: 'Noon', at: 0.44 },
  { name: 'Evening', at: 0.735 },
]

export class CameraSheet implements Sheet {
  readonly root = h('div', { class: 'finder' })
  readonly bare = true
  private bar = h('div', { class: 'bar' })
  private result = h('div', { class: 'result', hidden: true })
  private lens = 0
  private light = 0
  /** What time it was before anybody started. */
  private now = 0
  private me = true
  private stop: (() => void)[] = []
  private n = 0
  private showing = false
  private url = ''
  /** Somebody would like a copy. */
  onPost: (first: boolean) => void = () => {}

  constructor(
    readonly ui: UI,
    readonly desk: Desk,
    readonly d: Director,
    readonly c: Company,
  ) {
    this.root.append(h('i', { class: 'corners' }, h('b'), h('b'), h('b'), h('b')), this.bar, this.result)
  }
  /** Not in the middle of somebody's sentence. */
  get allowed() {
    return !this.d.talk.scene && !this.d.game.rig.film && !this.d.game.rig.travelling
  }

  opened() {
    const { game: g } = this.ui
    void inks()
    void porter()
    this.lens = this.light = 0
    this.me = true
    this.showing = false
    this.result.hidden = true
    this.ui.veil(true)
    g.input.el.classList.add('busy')
    g.hand.enabled = false
    g.hand.posing = true
    if (g.hand.held) g.hand.drop()
    this.draw()
    const p = g.place
    const was = { hold: p.hold, tap: g.hand.onTap }
    this.now = p.living.phase
    g.hand.onTap = () => this.snap()
    this.pose(true)
    const run = this.d.runner.run((dt) => {
      this.look(dt)
      return false
    })
    this.stop.push(() => {
      run.stop()
      this.pose(false)
      if (this.light) this.lit(0)
      p.hold = was.hold
      g.hand.onTap = was.tap
      g.hand.enabled = true
      g.hand.post = null
      g.hand.posing = false
      g.saucer.group.visible = true
      g.input.el.classList.remove('busy')
      g.rig.frame({ fov: 42, shift: [0, 0.05], aperture: 0.22 })
      this.ui.veil(false)
    })
  }
  closed() {
    for (const f of this.stop.splice(0)) f()
  }
  back() {
    if (!this.showing) return false
    this.showing = false
    this.result.hidden = true
    this.bar.hidden = false
    return true
  }

  private pose(on: boolean) {
    const g = this.ui.game
    for (const p of g.places.values()) {
      const f = p.living.face
      if (f.asleep || p.secret) continue
      if (on) {
        f.express('delight')
        p.living.hop.kick(2)
      } else {
        f.looking = false
        f.express('happy')
      }
    }
    if (on)
      for (const t of g.place.things)
        if (t.state === 'ground' && t.awake) {
          t.squash.kick(-4)
          t.hum(0.4, 0.8)
        }
  }
  private look(dt: number) {
    const g = this.ui.game
    for (const p of g.places.values()) {
      const f = p.living.face
      if (f.asleep || p.secret) continue
      f.looking = true
      f.lookAt.copy(g.stage.camera.position)
    }
    // Where there is nobody else, and well inside the edges of the card.
    const a = 0.6 * g.stage.camera.aspect
    const [x, y] = g.rig.far > 0.5 ? [0.62, -0.5] : a < 1 ? [0.66, -0.62] : [0.52, 0.3]
    g.hand.post = this.me ? [x * Math.min(1, 1 / a), y * Math.min(1, a)] : null
    // With somebody in front and somebody behind, both would like to be sharp.
    g.rig.aperture.to = this.me ? 0.05 : 0.22
    g.saucer.group.visible = this.me
    void dt
  }

  /** Somebody has seen to the light. Nobody has to wait for the sun. */
  private lit(i: number) {
    const { place, stage } = this.ui.game
    this.light = i
    stage.melt()
    skip(place, lights[i].at ?? this.now)
  }

  private draw() {
    const g = this.ui.game,
      { pad, touch } = g.input
    const button = (label: string, value: string, f: () => void) =>
      h(
        'button',
        { class: 'dial', onclick: () => (f(), this.ui.sound?.tick('press'), this.draw()) },
        h('small', null, label),
        value,
      )
    this.bar.replaceChildren(
      button('Lens', lenses[this.lens].name, () => {
        this.lens = (this.lens + 1) % lenses.length
        g.rig.frame({ fov: lenses[this.lens].fov })
      }),
      button('Light', lights[this.light].name, () => {
        this.lit((this.light + 1) % lights.length)
      }),
      h('button', { class: 'shutter', title: 'Take it (Space)', 'aria-label': 'Take the picture', onclick: () => this.snap() }, h('i')),
      button('You', this.me ? 'In it' : 'Not in it', () => {
        this.me = !this.me
      }),
      h('button', { class: 'dial', onclick: () => this.desk.close() }, h('small', null, pad ? 'Back' : touch ? 'All' : 'Esc'), 'Done'),
    ) // prettier-ignore
  }

  private caption() {
    const g = this.ui.game
    const far = g.rig.far > 0.5
    if (!far) {
      // Whoever there is most of gets a mention.
      const n = new Map<string, number>()
      for (const t of g.place.things) if (many[t.id] && t.state !== 'gone' && t.awake) n.set(t.id, (n.get(t.id) ?? 0) + 1)
      const [id, count] = [...n].sort((a, b) => b[1] - a[1])[0] ?? ['', 0]
      if (count >= 4 && this.n % 2 === 0) return `${g.place.living.who.name}, and ${numbers[count] ?? 'a great many'} ${many[id]}`
      const only = g.place.things.find((t) => t.state === 'ground' && t.awake && !items[t.id]?.from && items[t.id])
      if (only && this.n % 3 === 1) return `${g.place.living.who.name}, with ${items[only.id].name}`
    }
    const list = words[far ? 'all' : g.place.id]
    return list[this.n % list.length]
  } // prettier-ignore

  /** Say cheese. */
  snap() {
    if (this.showing) return
    this.showing = true
    const g = this.ui.game,
      s = this.ui.sound
    const text = this.caption()
    const id = (g.rig.far > 0.5 ? 'bram' : g.place.id) as Badge
    this.n++
    this.pose(true)
    g.develop = (c) => {
      const picture = document.createElement('canvas')
      picture.width = Math.min(2400, c.width)
      picture.height = Math.round(picture.width * 0.6)
      const k = Math.max(picture.width / c.width, picture.height / c.height)
      const x = picture.getContext('2d')!
      x.imageSmoothingQuality = 'high'
      x.drawImage(c, (picture.width - c.width * k) / 2, (picture.height - c.height * k) / 2, c.width * k, c.height * k)
      g.stage.blink = 0.7
      if (s?.ready) {
        s.engine.play('claves', { gain: 0.5, rate: 1.4, bus: 'effects' })
        s.engine.play('snare', { gain: 0.2, rate: 1.7, bus: 'effects', at: s.engine.now + 0.05 })
        s.engine.whoosh({ from: 700, to: 2400, time: 0.5, gain: 0.16, attack: 0.2 })
      }
      const stamp = new Image()
      const done = () => this.show(card(picture, text, stamp.complete && stamp.naturalWidth ? stamp : null, this.n), picture, text)
      stamp.onload = stamp.onerror = done
      stamp.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(badge(id)).replace('<svg', '<svg width="240" height="240"'))
    } // prettier-ignore
  }
  private show(c: HTMLCanvasElement, picture: HTMLCanvasElement, text: string) {
    if (!this.root.isConnected) return
    const file = 'postcard-' + text.toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '') + '.png' // prettier-ignore
    const print = new Promise<Blob | null>((done) => c.toBlob(done))
    void print.then(async (b) => {
      if (!b) return
      URL.revokeObjectURL(this.url)
      // A picture proper can also be kept with the other mouse button, or with a finger held on it.
      const img = h('img', { src: (this.url = URL.createObjectURL(b)), alt: text })
      await img.decode()
      c.replaceWith(img)
    })
    const post = h(
      'button',
      {
        class: 'plain',
        onclick: () => {
          const first = !this.ui.game.save.flags.posted
          this.ui.game.save.flags.posted = 1
          const up = this.ui.game.album.post(picture, text)
          this.result.classList.add('sent')
          this.ui.sound?.tick('open')
          setTimeout(() => {
            this.result.classList.remove('sent')
            this.back()
          }, 620)
          void up.then(() => this.onPost(first))
        },
      },
      this.c.game.save.flags.office ? 'Post it to Mo' : 'Post it to Head Office',
    )
    this.result.replaceChildren(
      h('div', { class: 'card' }, c),
      h(
        'div',
        { class: 'row' },
        h('button', { class: 'primary', onclick: () => void print.then((b) => b && save(b, file)) }, icon('Download'), 'Keep it'),
        post,
        h('button', { class: 'plain', onclick: () => this.back() }, 'Another'),
      ),
    ) // prettier-ignore
    this.result.hidden = false
    this.bar.hidden = true
    again(this.result, 'in')
  }
}

interface Porter {
  save(file: { filename: string; data: Blob }): Promise<unknown>
}
/** A page inside another page may not hand anybody a file. The one around it might, if asked. */
const porter = async () =>
  (window as { claude?: { use(what: string): Promise<Porter | null> } }).claude?.use('downloads')

async function save(data: Blob, filename: string) {
  const p = await porter()
  if (p) return void p.save({ filename, data }).catch(() => {})
  const a = h('a', { href: URL.createObjectURL(data), download: filename })
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 4000)
}
