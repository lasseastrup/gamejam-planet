/** The field guide: a soft book, with a patch in it for everything anybody has ever met. */
import { belongs, indoors, items, mods, products, recipe, type Mod } from '../play/catalog'
import { geometryOf } from '../play/models'
import { Studio } from '../render/studio'
import { badge, type Badge } from './badges'
import type { Desk, Sheet } from './desk'
import { again, h, icon } from './dom'
import { felt } from './title'
import type { UI } from './ui'

interface Page {
  id: Badge
  title: string
  felt: string
  dark: string
  ids: string[]
  empty: string
}
const of = (f: (id: string) => boolean) => Object.keys(items).filter(f)
const from = (p: string) => of((id) => belongs(id) === p && !indoors(id))
const pages: Page[] = [
  { id: 'bram', title: 'Bramblewick', felt: '#5aa545', dark: '#2c6a34', ids: from('bram'), empty: 'Lives on Bramblewick.' },
  { id: 'home', title: 'Indoors', felt: '#c4663f', dark: '#7f3424', ids: of(indoors), empty: 'Somebody would have to build it.' },
  { id: 'lagoon', title: 'Lagoon', felt: '#2a9fb3', dark: '#14596f', ids: from('lagoon'), empty: 'Lives on Lagoon.' },
  { id: 'honey', title: 'Honeyvale', felt: '#e09d2c', dark: '#97591a', ids: from('honey'), empty: 'Lives on Honeyvale.' },
  { id: 'frost', title: 'Frostholm', felt: '#7da6cf', dark: '#41648f', ids: from('frost'), empty: 'Lives on Frostholm.' },
  { id: 'rose', title: 'Rosewood', felt: '#db628f', dark: '#8f2c58', ids: from('rose'), empty: 'Lives on Rosewood.' },
  { id: 'tricks', title: 'Tricks', felt: '#7e5cb8', dark: '#472c78', ids: mods, empty: 'A trick. It goes on anything.' },
] // prettier-ignore
export const everything = pages.reduce((n, p) => n + p.ids.length, 0)
const total = Object.keys(items).length + mods.length

const isMod = (id: string): id is Mod => id in products
const portraitOf = (id: string) => (id === 'electric' ? 'thunder' : id)
const info = (id: string) => (isMod(id) ? { name: products[id].prefix, joke: products[id].joke } : items[id])

export class Guide implements Sheet {
  readonly root = h('div', { class: 'book', role: 'dialog', 'aria-label': 'Field guide' })
  private tabs = h('nav', { class: 'tabs', 'aria-label': 'Pages' })
  private left = h('section', { class: 'page about' })
  private right = h('section', { class: 'page patches' })
  private at = 0
  private id = ''
  private model: Studio | null = null
  private frame = 0
  private todo: (() => void)[] = []
  private spin = 0
  private fresh = new Set<string>()
  /** Things that have already been asked about twice. */
  private told = new Set<string>()
  /** Somebody will bring you one. */
  order: ((id: string) => void) | null = null

  constructor(
    readonly ui: UI,
    readonly desk: Desk,
  ) {
    this.tabs.append(
      ...pages.map((p, i) =>
        h(
          'button',
          {
            class: 'tab',
            title: p.title,
            'aria-label': p.title,
            style: { '--felt': p.felt, '--dark': p.dark },
            onclick: () => this.turn(i),
          },
          badge(p.id),
        ),
      ),
    )
    this.root.append(this.left, this.right, this.tabs, desk.shut())
  }

  private get save() {
    return this.ui.game.save
  }
  has(id: string) {
    return isMod(id) ? this.save.mods.includes(id) : this.save.found.includes(id)
  }
  get count() {
    return new Set(this.save.found).size + this.save.mods.length
  }
  static get total() {
    return total
  }

  /** Open it here next time. */
  look(id: string) {
    this.id = id
    this.at = Math.max(
      0,
      pages.findIndex((p) => p.ids.includes(id)),
    )
  }
  opened() {
    const f = this.save.flags
    const news = [...this.save.found.slice(f.seenFound ?? 0), ...this.save.mods.slice(f.seenMods ?? 0)]
    this.fresh = new Set(news)
    f.seenFound = this.save.found.length
    f.seenMods = this.save.mods.length
    this.ui.game.keep()
    if (!this.id && news.length) this.look(news[news.length - 1])
    this.turn(this.at, false)
    const tick = () => {
      this.frame = requestAnimationFrame(tick)
      // A few pictures at a time, so the book opens at once.
      const until = performance.now() + 7
      while (this.todo.length && performance.now() < until) this.todo.shift()!()
      this.pose()
    }
    this.frame = requestAnimationFrame(tick)
  }
  closed() {
    cancelAnimationFrame(this.frame)
    this.todo.length = 0
    this.id = ''
  }

  private turn(i: number, sound = true) {
    this.at = i
    const p = pages[i]
    if (sound) this.ui.sound?.engine.whoosh({ from: 900, to: 2300, time: 0.16, gain: 0.12, attack: 0.03 })
    this.root.style.setProperty('--felt', p.felt)
    this.root.style.setProperty('--dark', p.dark)
    ;[...this.tabs.children].forEach((t, k) => {
      t.classList.toggle('here', k === i)
      t.toggleAttribute('data-first', k === i)
    })
    const got = p.ids.filter((id) => this.has(id))
    const n = p.ids.length
    const cols = n <= 6 ? 3 : n <= 10 ? 5 : n <= 18 ? 6 : 8
    const grid = h('div', { class: 'grid', style: { '--cols': String(cols), '--most': n <= 6 ? '27vh' : n <= 10 ? '20vh' : n <= 18 ? '15.6vh' : '1fr' } }) // prettier-ignore
    this.todo.length = 0
    p.ids.forEach((id, k) => grid.append(this.patch(id, k)))
    this.right.replaceChildren(
      h(
        'header',
        null,
        h('h2', { 'aria-label': p.title }, felt(p.title, { size: 90, colours: ['#fff3d6'], backing: p.dark, thread: '#f6c56a' }) as unknown as Node),
        h('p', null, `${got.length} of ${p.ids.length}`),
      ),
      grid,
    ) // prettier-ignore
    if (sound) again(this.right, 'turned')
    this.show(p.ids.includes(this.id) ? this.id : (got[0] ?? p.ids[0]), false)
  }

  private patch(id: string, k: number) {
    const got = this.has(id)
    const r = isMod(id) ? null : recipe[id]
    // Enough to guess at: a hole the right shape.
    const known = got || !r || r.every((q) => this.has(q))
    const b = h(
      'button',
      {
        class: `patch ${got ? '' : 'blank'} ${this.fresh.has(id) ? 'fresh' : ''}`,
        'data-id': id,
        'aria-label': got ? info(id).name : 'Not met yet',
        style: { '--tilt': `${((k * 47) % 13) - 6}deg`, '--n': String(Math.min(k, 24)) },
        onclick: () => this.show(id),
        onpointerenter: () => this.ui.sound?.tick('over'),
      },
      known ? null : h('b', null, '?'),
    )
    if (known)
      this.todo.push(() =>
        b.append(h('img', { src: this.ui.studio.portrait(portraitOf(id)), alt: '', draggable: false })),
      )
    if (this.fresh.has(id)) this.fresh.delete(id)
    return b
  }

  /** One of the patches, larger, with everything that is known about it. */
  private show(id: string, sound = true) {
    this.id = id
    for (const b of this.right.querySelectorAll<HTMLElement>('.patch'))
      b.classList.toggle('here', b.dataset.id === id)
    const got = this.has(id)
    const p = pages[this.at]
    const it = info(id)
    if (sound) {
      this.ui.sound?.tick('press')
      if (got && !isMod(id)) this.ui.sound?.sample(id)
    }
    const stage = h('div', { class: `stage ${got ? '' : 'blank'}` })
    if (got) {
      this.model ??= new Studio(440)
      const c = this.model.renderer.domElement
      c.onclick = () => (this.ui.sound?.sample(id), (this.spin = 9))
      stage.append(c)
      this.spin = 5
    } else stage.append(h('b', null, '?'))
    const parts: (Node | null)[] = [stage]
    if (got) parts.push(h('h3', null, it.name), h('p', { class: 'joke' }, it.joke), this.made(id))
    else parts.push(h('h3', null, 'Not met yet'), ...this.clue(id, p))
    if (got && this.order && !isMod(id))
      parts.push(
        h('button', { class: 'primary small', onclick: () => (this.order?.(id), this.desk.close()) }, icon('Hand'), 'Send for one'),
      ) // prettier-ignore
    parts.push(
      h(
        'p',
        { class: 'tally' },
        h('i', { style: { width: (this.count / total) * 100 + '%' } }),
        `${this.count} of ${total}`,
      ),
    )
    this.left.replaceChildren(...parts.filter((q) => !!q))
    again(this.left, 'shown')
  }
  private mini(id: string | null) {
    const got = id && this.has(id)
    const b = h(
      'button',
      {
        class: `patch mini ${got ? '' : 'blank'}`,
        'aria-label': got ? info(id).name : 'Something',
        disabled: !got,
        onclick: () => {
          if (!id) return
          this.look(id)
          this.turn(this.at)
        },
      },
      got ? null : h('b', null, '?'),
    )
    if (got)
      this.todo.push(() => b.append(h('img', { src: this.ui.studio.portrait(portraitOf(id)), alt: '' })))
    return h('figure', null, b, h('figcaption', null, got ? info(id).name : '?'))
  }
  private made(id: string) {
    if (isMod(id)) return h('p', { class: 'from' }, `From ${products[id].from}. Put it on anything.`)
    const r = recipe[id]
    if (r) return h('div', { class: 'sum' }, this.mini(r[0]), h('span', null, '+'), this.mini(r[1]))
    return h(
      'p',
      { class: 'from' },
      `Found on ${pages.find((q) => q.id === items[id].from)?.title ?? 'its own'}.`,
    )
  }
  /** What to say about something nobody has met. */
  private clue(id: string, p: Page): Node[] {
    if (isMod(id)) return [h('p', { class: 'joke' }, p.empty)]
    const r = recipe[id]
    if (!r) return [h('p', { class: 'joke' }, p.empty)]
    const known = r.filter((q) => this.has(q))
    if (!known.length) return [h('p', { class: 'joke' }, 'Two things nobody has met yet, put together.')]
    const all = known.length === 2 || (r[0] === r[1] && known.length > 0)
    const sum = h('div', { class: 'sum' }, this.mini(known[0]), h('span', null, '+'), this.mini(null))
    if (!all) return [h('p', { class: 'joke' }, `There’s a ${items[known[0]].name} in it, and something you haven’t met.`), sum]
    if (this.told.has(id)) return [h('p', { class: 'joke' }, 'Go on, then.'), h('div', { class: 'sum' }, this.mini(r[0]), h('span', null, '+'), this.mini(r[1]))]
    return [
      h('p', { class: 'joke' }, `There’s a ${items[known[0]].name} in it. You’ve met both halves.`),
      sum,
      h('button', { class: 'plain small', onclick: () => (this.told.add(id), this.show(id)) }, 'Tell me'),
    ]
  } // prettier-ignore

  private angle = -0.5
  private pose() {
    const m = this.model
    if (!m || !this.id || !this.has(this.id) || !m.renderer.domElement.isConnected) return
    this.spin += (0.55 - this.spin) * 0.045
    this.angle += this.spin * 0.016
    m.pose(geometryOf(portraitOf(this.id)), this.angle, 0.22)
  }
}
