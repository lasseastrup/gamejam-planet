/** The field guide: a soft book, with a patch in it for everything anybody has ever met. */
import { belongs, indoors, items, mods, products, recipe, type Mod } from '../play/catalog'
import type { Album } from '../play/album'
import { geometryOf } from '../play/models'
import { Studio } from '../render/studio'
import { lines, names } from '../story/lines'
import { moments, type Moment } from '../story/moments'
import { pairs, type Body } from '../story/pairs'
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
  { id: 'pals', title: 'Neighbours', felt: '#4b5cb0', dark: '#273070', ids: pairs.map((p) => p.id), empty: 'They have never lived next door to each other.' },
  { id: 'mo', title: 'Mo’s album', felt: '#8b7a6c', dark: '#54443c', ids: moments.map((m) => 'then-' + m.id), empty: '' },
] // prettier-ignore
const total = Object.keys(items).length + mods.length

const isMod = (id: string): id is Mod => id in products
const pairIn = (id: string) => pairs.find((p) => p.id === id)
const momentIn = (id: string) => moments.find((m) => 'then-' + m.id === id)
/** The one she took at the time. If she missed it, one from somebody else's evening. */
export const photo = (m: Moment, album: Album) =>
  h(
    'figure',
    { class: 'photo' },
    h('img', { src: album.of(m.snap) ?? `./art/then/${m.id}.webp`, alt: '', draggable: false }),
    h('figcaption', null, m.caption),
  )
const portraitOf = (id: string) => (id === 'electric' ? 'thunder' : id)
/** What people call each other. */
export const short: Record<Body, string> = {
  bram: names.B,
  lagoon: names.L,
  honey: names.H,
  frost: names.F,
  rose: names.R,
  mo: 'Mo',
  sun: names.A,
  marble: 'Friend',
}
const info = (id: string) => {
  const p = pairIn(id)
  if (p) return { name: p.who.map((w) => short[w]).join(' & '), joke: '' }
  return isMod(id) ? { name: products[id].prefix, joke: products[id].joke } : items[id]
}
const an = (name: string) => (/^[aeiou]/i.test(name) ? 'an ' : 'a ') + name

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
  /** They will say it again, if they are asked nicely. */
  recall: ((pair: string) => void) | null = null
  /** And be there again. */
  relive: ((m: Moment) => void) | null = null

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
    if (momentIn(id)) return true
    if (pairIn(id)) return !!this.save.met?.includes(id)
    return isMod(id) ? this.save.mods.includes(id) : this.save.found.includes(id)
  }
  /** Nobody is anybody's neighbour until people start moving house. */
  private get settled() {
    return this.save.chapter === 'free'
  }
  get count() {
    return (
      new Set(this.save.found).size +
      this.save.mods.length +
      (this.settled ? (this.save.met?.length ?? 0) : 0)
    )
  }
  get total() {
    return total + (this.settled ? pairs.length : 0)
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
    for (const [i, t] of [...this.tabs.children].entries())
      (t as HTMLElement).hidden = !this.settled && (pages[i].id === 'pals' || pages[i].id === 'mo')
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
    const pals = p.id === 'pals',
      album = p.id === 'mo'
    const cols = album || pals ? 5 : n <= 6 ? 3 : n <= 10 ? 5 : n <= 18 ? 6 : 8
    const grid = h('div', { class: `grid ${album ? 'album' : ''}`, style: { '--cols': String(cols), '--most': album ? 'clamp(96px, 17.4vh, 164px)' : pals ? '20vh' : n <= 6 ? '27vh' : n <= 10 ? '20vh' : n <= 18 ? '15.6vh' : '1fr' } }) // prettier-ignore
    this.todo.length = 0
    p.ids.forEach((id, k) => grid.append(this.patch(id, k)))
    this.right.replaceChildren(
      h(
        'header',
        null,
        h('h2', { 'aria-label': p.title }, felt(p.title, { size: 90, colours: ['#fff3d6'], backing: p.dark, thread: '#f6c56a' }) as unknown as Node),
        h('p', null, album ? 'For the form.' : `${got.length} of ${p.ids.length}`),
      ),
      grid,
    ) // prettier-ignore
    if (sound) again(this.right, 'turned')
    this.show(p.ids.includes(this.id) ? this.id : (got[0] ?? p.ids[0]), false)
  }

  private patch(id: string, k: number) {
    const got = this.has(id)
    const pair = pairIn(id),
      then = momentIn(id)
    if (then)
      return h(
        'button',
        {
          class: 'snap',
          'data-id': id,
          'aria-label': then.caption,
          style: { '--tilt': `${((k * 47) % 7) - 3}deg`, '--n': String(k) },
          onclick: () => this.show(id),
          onpointerenter: () => this.ui.sound?.tick('over'),
        },
        photo(then, this.ui.game.album),
      )
    if (pair)
      return h(
        'button',
        {
          class: `patch two ${got ? '' : 'blank'}`,
          'data-id': id,
          'aria-label': info(id).name,
          style: { '--tilt': `${((k * 47) % 7) - 3}deg`, '--n': String(Math.min(k, 24)) },
          onclick: () => this.show(id),
          onpointerenter: () => this.ui.sound?.tick('over'),
        },
        ...this.faces(id),
      )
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

  private faces(id: string) {
    return pairIn(id)!.who.map((w) =>
      w === 'marble' && !this.save.marble ? h('b', null, '?') : badge(w as Badge),
    )
  }
  /** Two people, and what they had to say to each other. */
  private couple(id: string) {
    const got = this.has(id),
      pair = pairIn(id)!
    const known = !pair.who.includes('marble') || !!this.save.marble
    const stage = h('div', { class: `stage two ${got ? '' : 'blank'}` }, ...this.faces(id))
    if (!got)
      return [
        stage,
        h('h3', null, known ? info(id).name : 'Somebody new'),
        h('p', { class: 'joke' }, known ? 'Never lived next door to each other. Yet.' : 'You haven’t met them. Nobody has.'),
      ] // prettier-ignore
    return [
      stage,
      h('h3', null, info(id).name),
      h(
        'div',
        { class: 'said' },
        ...pair.lines.map((l) =>
          h(
            'p',
            { 'data-who': lines[l].who },
            h('b', null, names[lines[l].who]),
            ' ',
            lines[l].words.join(' '),
          ),
        ),
      ),
      this.recall
        ? h(
            'button',
            { class: 'primary small', onclick: () => (this.recall?.(id), this.desk.close()) },
            icon('Volume2'),
            'Hear it again',
          )
        : null,
    ]
  }

  /** One of her pictures, and the way in. */
  private then(m: Moment) {
    return [
      photo(m, this.ui.game.album),
      h('p', { class: 'joke' }, m.form),
      this.relive
        ? h('button', { class: 'primary small', onclick: () => this.relive?.(m) }, icon('RotateCcw'), 'Be there again') // prettier-ignore
        : null,
      h('p', { class: 'from' }, 'This evening will wait.'),
    ]
  }

  /** One of the patches, larger, with everything that is known about it. */
  private show(id: string, sound = true) {
    this.id = id
    for (const b of this.right.querySelectorAll<HTMLElement>('.patch,.snap'))
      b.classList.toggle('here', b.dataset.id === id)
    const then = momentIn(id)
    if (then) {
      if (sound) this.ui.sound?.tick('press')
      this.left.replaceChildren(...(this.then(then).filter((q) => !!q) as Node[]))
      return again(this.left, 'shown')
    }
    if (pairIn(id)) {
      if (sound) this.ui.sound?.tick('press')
      this.left.replaceChildren(...(this.couple(id).filter((q) => !!q) as Node[]), this.tally())
      return again(this.left, 'shown')
    }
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
    parts.push(this.tally())
    this.left.replaceChildren(...parts.filter((q) => !!q))
    again(this.left, 'shown')
  }
  private tally() {
    const { count, total } = this
    return h(
      'p',
      { class: 'tally' },
      h('i', { style: { width: (count / total) * 100 + '%' } }),
      `${count} of ${total}`,
    )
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
    if (!all) return [h('p', { class: 'joke' }, `There’s ${an(items[known[0]].name)} in it, and something you haven’t met.`), sum]
    if (this.told.has(id)) return [h('p', { class: 'joke' }, 'Go on, then.'), h('div', { class: 'sum' }, this.mini(r[0]), h('span', null, '+'), this.mini(r[1]))]
    return [
      h('p', { class: 'joke' }, `There’s ${an(items[known[0]].name)} in it. You’ve met both halves.`),
      sum,
      h('button', { class: 'plain small', onclick: () => (this.told.add(id), this.show(id)) }, 'Tell me'),
    ]
  } // prettier-ignore

  private angle = -0.5
  private pose() {
    const m = this.model
    if (
      !m ||
      !this.id ||
      pairIn(this.id) ||
      momentIn(this.id) ||
      !this.has(this.id) ||
      !m.renderer.domElement.isConnected
    )
      return
    this.spin += (0.55 - this.spin) * 0.045
    this.angle += this.spin * 0.016
    m.pose(geometryOf(portraitOf(this.id)), this.angle, 0.22)
  }
}
