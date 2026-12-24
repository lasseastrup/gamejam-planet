/** Settings, on a label, where anybody would look for care instructions. */
import { device } from '../core/device'
import { tierNames, tierOf, type TierName } from '../render/tiers'
import type { Desk, Sheet } from './desk'
import { fill, filled, h } from './dom'
import type { UI } from './ui'

/** What does what, for whatever somebody has in their hands. */
const keys: Record<'mouse' | 'finger' | 'pad', [string, string][]> = {
  mouse: [
    ['Press and hold', 'pick up'],
    ['Drag the sky', 'look round'],
    ['Scroll', 'nearer, further'],
    ['Space', 'next line; hold to hurry'],
    ['M', 'the neighbourhood'],
    ['G', 'field guide'],
    ['P', 'postcards'],
    ['H', 'a hint'],
  ],
  finger: [
    ['Tap', 'pick up, put down'],
    ['Hold, then drag', 'carry'],
    ['Swipe', 'look round'],
    ['Pinch', 'nearer, further'],
  ],
  pad: [
    ['A', 'pick up, put down'],
    ['Right stick', 'look round'],
    ['Triggers', 'nearer, further'],
    ['X', 'next line; hold to hurry'],
    ['B', 'the neighbourhood'],
    ['Y', 'field guide'],
    ['Back', 'postcards'],
    ['Start', 'this label'],
  ],
}

export class Care implements Sheet {
  readonly root = h('div', { class: 'care', role: 'dialog', 'aria-label': 'Settings' })
  readonly still = true
  /** Once it is all over, it can be shown to somebody. */
  show: (() => void) | null = null
  /** And this is how they stop. */
  home: (() => void) | null = null
  again: () => void = () => {}
  private sure = false

  constructor(
    readonly ui: UI,
    readonly desk: Desk,
  ) {}

  opened() {
    this.sure = false
    this.draw()
  }
  closed() {
    this.ui.game.keep()
  }

  private slider(name: string, k: 'music' | 'things' | 'voices') {
    const o = this.ui.game.save.options
    const show = (e: HTMLInputElement) => e.style.setProperty('--at', e.value + '%')
    const e = h('input', {
      type: 'range',
      min: '0',
      max: '100',
      step: '1',
      value: String(Math.round(o[k] * 100)),
      'aria-label': name,
      oninput: () => {
        o[k] = Number(e.value) / 100
        show(e)
        this.ui.sound?.volumes()
      },
    })
    show(e)
    return h('label', { class: 'row' }, h('span', null, name), e)
  }
  private toggle(name: string, note: string, is: () => boolean, set: (on: boolean) => void) {
    const e = h(
      'button',
      {
        class: 'toggle',
        role: 'switch',
        'aria-checked': String(is()),
        onclick: () => {
          set(!is())
          e.setAttribute('aria-checked', String(is()))
          this.ui.options()
        },
      },
      h('i'),
      h('span', null, name, h('small', null, note)),
    )
    return e
  }

  /** The switch follows the screen, whoever changed it. */
  private fill() {
    if (!document.fullscreenEnabled) return null
    const { touch, pad } = this.ui.game.input
    const how = touch || pad ? 'Nothing else in the way.' : 'F does that too.'
    const e = this.toggle('Fill the screen', how, filled, (on) => void fill(on))
    document.onfullscreenchange = () => e.setAttribute('aria-checked', String(filled()))
    return e
  }

  private draw() {
    const g = this.ui.game,
      o = g.save.options,
      by = g.input
    const now = g.tier.name
    const blurb = h('p', { class: 'blurb' })
    const again = h(
      'button',
      { class: 'plain small', onclick: () => (g.keep(), location.reload()) },
      'Change now',
    )
    const pick = (t: TierName | 'auto') => {
      o.tier = t
      for (const b of seg.children) b.setAttribute('aria-checked', String((b as HTMLElement).dataset.t === t))
      blurb.textContent = (t === 'auto' ? 'Whatever suits this computer.' : tierOf(t).blurb).replace(
        'computer',
        device(),
      )
      if (t === 'auto' && g.wish === 'auto') blurb.append(` (It says ${now}.)`)
      if (t === g.fell) blurb.append(' It was a bit much last time.')
      again.hidden = t === g.wish || t === now
      blurb.append(' ', again)
    }
    const seg = h(
      'div',
      { class: 'seg', role: 'radiogroup', 'aria-label': 'Picture' },
      ...(['auto', ...tierNames] as const).map((t) =>
        h('button', { role: 'radio', 'data-t': t, onclick: () => pick(t) }, t === 'auto' ? 'Auto' : t),
      ),
    )
    this.root.replaceChildren(
      ...([
        h('i', { class: 'stitches' }),
        h('h2', null, 'Care instructions'),
        h('div', { class: 'cols' },
          h('div', null,
            h('h4', null, 'Picture'), seg, blurb,
            h('h4', null, 'Sound'),
            this.slider('The band', 'music'), this.slider('Everybody and everything', 'things'), this.slider('Talking', 'voices'),
          ),
          h('div', null,
            this.toggle('Words', 'Everything that is said, written down.', () => o.subtitles, (on) => (o.subtitles = on)),
            this.toggle('Bigger words', 'For across the room.', () => o.big, (on) => (o.big = on)),
            this.toggle('Calm', 'Less shaking, fewer flashes, and no flying about.', () => o.calm, (on) => (o.calm = on)),
            this.fill(),
          ),
        ),
        h('dl', { class: 'keys' }, ...keys[by.touch ? 'finger' : by.pad ? 'pad' : 'mouse'].map(([k, does]) => h('div', null, h('dt', null, k), h('dd', null, does)))),
        h('footer', null,
          h('button', { class: 'primary', 'data-first': '', onclick: () => this.desk.close() }, 'Carry on'),
          this.show ? h('button', { class: 'plain', onclick: () => this.show!() }, 'Show somebody') : null,
          this.home ? h('button', { class: 'plain', onclick: () => this.home!() }, 'Back to this evening') : this.begin(),
        ),
        h('div', { class: 'symbols', 'aria-hidden': 'true' }, symbols()),
        this.desk.shut(),
      ].filter((e) => !!e) as Node[]),
    ) // prettier-ignore
    pick(o.tier)
  }
  private begin() {
    const b = h('button', {
      class: 'plain',
      onclick: () => {
        if (this.sure) return this.again()
        this.sure = true
        b.textContent = 'Everybody back to sleep? Really?'
        b.classList.add('sure')
      },
    }, 'Start again') // prettier-ignore
    return b
  }
}

/** Wash it like this. The last one is the important one. */
function symbols() {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  s.setAttribute('viewBox', '0 0 250 40')
  s.innerHTML =
    '<g fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M5 12l4 20h28l4-20M5 14q4.500 4 9 0t9 0 9 0 9 0"/><path d="M66 9l28 26M94 9 66 35M80 10 95 34H65Z"/><rect x="118" y="8" width="28" height="26" rx="2"/><circle cx="132" cy="21" r="9"/>' +
    '<circle cx="184" cy="21" r="7"/><path d="M184 7v3M184 32v3M170 21h3M195 21h3M174.500 11.500l2 2M191.500 28.500l2 2M174.500 30.500l2-2M191.500 13.500l2-2"/>' +
    '<path d="M218 9h24v13q0 9-12 12-12-3-12-12Z M218 15h24"/></g>'
  return s
}
