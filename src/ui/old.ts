/** The interface of version one, close enough to fool anybody, and built to be blown off the screen. */
import { hash } from '../core/util'
import { h, icon } from './dom'

const planet =
  '<g transform="rotate(-28 32 32)"><circle cx="32" cy="32" r="23" fill="#e3602e"/><circle cx="32" cy="28" r="20" fill="#ff9442"/><path d="M12 22q16-10 37-2l-5-7q-17-7-28 1" fill="#ffca63"/><path d="M10 26C-28 51 86 47 54 27" stroke="#ffd854" stroke-width="6" fill="none"/><path d="M25 25h22M23 49h17" stroke="#ffba59" stroke-width="4" stroke-linecap="round"/></g><path fill="#fff7ae" d="m51 3 2 6 6 2-6 2-2 6-2-6-6-2 6-2Z"/>'
const coin =
  '<circle r="24" cx="32" cy="34" fill="#cb6514"/><circle r="24" cx="32" cy="30" fill="#ffc325" stroke="#ffe879" stroke-width="3"/><circle r="18" cx="32" cy="30" fill="#ffb315" stroke="#e98a1e" stroke-width="2.5"/><path d="m32 14 5 10 11 2-8 8 2 11-10-5-10 5 2-11-8-8 11-2Z" fill="#fff69d"/>'
const board =
  '<rect x="10" y="10" height="50" width="44" rx="6" fill="#d68739"/><rect x="14" y="12" width="36" height="43" rx="4" fill="#fff3cd"/><rect x="21" y="4" width="22" height="13" rx="5" fill="#ffbf3b"/><path d="m22 34 8 8 14-16" stroke="#22ad8d" stroke-linecap="round" stroke-linejoin="round" stroke-width="6" fill="none"/>'
const art = (inner: string, cls = 'art') => {
  const d = h('div')
  d.innerHTML = `<svg class="${cls}" viewBox="0 0 64 64" aria-hidden="true">${inner}</svg>`
  return d.firstElementChild as SVGElement
}
const bit = (...c: (Node | string)[]) => h('span', { class: 'bit' }, ...c)
const letters = (text: string) => [...text].map((c) => bit(c === ' ' ? '\u00a0' : c))

export const badgeColours: [string, string][] = [
  ['#ff5a3c', 'Coral'],
  ['#ffb52e', 'Marigold'],
  ['#3fbf6e', 'Clover'],
  ['#2fa9e0', 'Bluebell'],
  ['#8b6cf0', 'Thistle'],
  ['#f0689e', 'Rhubarb'],
]

export class Old {
  readonly root = h('div', { id: 'old' })
  private order = h('div', { class: 'order' })
  private count = h('div', { class: 'coins' })
  private dock = h('div', { class: 'dock' })
  private coins = 240
  private veil: HTMLElement | null = null

  constructor() {
    this.root.append(
      h('div', { class: 'location' }, bit(art(planet)), h('span', null, ...letters('Bramblewick')), bit('›')),
      this.count,
      h('div', { class: 'controls' }, bit(icon('Pause')), bit(icon('Settings'))),
      this.order,
      this.dock,
    )
    this.money(240)
    document.body.append(this.root)
  }
  money(n: number) {
    this.coins = n
    if (!this.count.childElementCount) this.count.append(bit(art(coin)))
    while (this.count.childElementCount > 1) this.count.lastElementChild!.remove()
    this.count.append(h('span', null, ...letters(String(n))))
  }
  /** One more, with the little number. */
  earn(n = 1) {
    this.money(this.coins + n)
    const r = this.count.getBoundingClientRect()
    const p = h(
      'span',
      { class: 'plus', style: { left: r.left + 30 + Math.random() * 40 + 'px', top: r.bottom + 4 + 'px' } },
      '+' + n,
    )
    this.root.append(p)
    setTimeout(() => p.remove(), 900)
  }
  mission(text: string) {
    this.order.replaceChildren(bit(art(board)), ...text.split(' ').map((w) => bit(w)))
    this.order.style.columnGap = '4px'
  }
  tool(name: string, picture: string, active = false) {
    this.dock.replaceChildren(
      h(
        'div',
        { class: 'tool bit ' + (active ? 'active' : '') },
        h('img', { src: picture, alt: '' }),
        h('span', null, name),
      ),
    )
  }
  clearDock() {
    this.dock.replaceChildren()
  }

  /** The only choice you will be offered. */
  badge(portrait: (colour: string) => string, pick: (colour: string) => void) {
    const photo = h('img', { src: portrait(badgeColours[0][0]), alt: 'You' })
    const card = h(
      'div',
      { class: 'badge' },
      photo,
      h(
        'div',
        null,
        h('small', null, 'POCKET INDUSTRIES'),
        h('b', null, 'Junior Extractor'),
        h('small', null, 'EMPLOYEE'),
        h('b', null, '4,000,017'),
      ),
      h('em', null, 'HIRED'),
    )
    const tones = h('div', { class: 'swatches', role: 'radiogroup', 'aria-label': 'Badge colour' })
    let chosen = false
    for (const [c, name] of badgeColours) {
      const show = () => {
        if (chosen) return
        photo.src = portrait(c)
        card.style.setProperty('--badge', c)
      }
      tones.append(
        h('button', {
          style: { '--c': c },
          role: 'radio',
          title: name,
          'aria-label': name,
          onpointerenter: show,
          onfocus: show,
          onclick: (e: Event) => {
            if (chosen) return
            show()
            chosen = true
            ;(e.currentTarget as HTMLElement).setAttribute('aria-checked', 'true')
            card.classList.add('stamped')
            pick(c)
          },
        }),
      )
    }
    this.veil = h(
      'div',
      { class: 'veil' },
      h(
        'div',
        { class: 'dialog', role: 'dialog', 'aria-label': 'Your badge' },
        h('header', null, 'Your badge'),
        h('article', null, card, tones),
      ),
    )
    this.root.append(this.veil)
    setTimeout(() => (tones.firstElementChild as HTMLElement).focus({ preventScroll: true }), 50)
  }
  closeDialog() {
    const v = this.veil
    v?.classList.add('gone')
    setTimeout(() => v?.remove(), 400)
    this.veil = null
  }

  private get bits() {
    return [...this.root.querySelectorAll<HTMLElement>('.bit')]
  }
  /** Drawn towards a big breath. x and y are where the mouth is on the screen. `k` 0..1. */
  inhale(k: number, x: number, y: number) {
    this.bits.forEach((b, i) => {
      const cx = +(b.dataset.x ??= String(b.getBoundingClientRect().left + b.offsetWidth / 2)),
        cy = +(b.dataset.y ??= String(b.getBoundingClientRect().top + b.offsetHeight / 2))
      const wob = Math.sin(performance.now() / 34 + i * 1.7) * 5 * k
      const far = 0.14 * k + 0.6 * k ** 5 * (0.75 + 0.35 * hash(i))
      b.style.transform = `translate(${(x - cx) * far + wob}px, ${(y - cy) * far + wob * 0.6}px) rotate(${wob * 2.2}deg) scale(${1 - 0.1 * k})`
    })
  }
  /** Choo. */
  blow(x: number, y: number) {
    const W = innerWidth,
      H = innerHeight
    const bits = this.bits
    for (let i = 0; i < 34; i++) {
      const c = art(coin, 'art coin') as unknown as HTMLElement
      const r = this.count.getBoundingClientRect()
      c.style.left = r.left + hash(i) * r.width + 'px'
      c.style.top = r.top + 'px'
      this.root.append(c)
      bits.push(c)
    }
    let slowest = 0
    bits.forEach((b, i) => {
      const r = b.getBoundingClientRect()
      const cx = r.left + r.width / 2,
        cy = r.top + r.height / 2
      const a = Math.atan2(cy - y, cx - x) + (hash(i * 3.3) - 0.5) * 0.9
      const d = (Math.hypot(W, H) * 0.75 + 200) * (0.8 + hash(i * 7.1) * 0.7)
      // Some of it comes straight at the camera.
      const near = hash(i * 1.9) < 0.42 ? 4 + hash(i) * 7 : 1.2 + hash(i * 5) * 1.4
      const spin = (hash(i * 2.7) - 0.5) * 1700
      const time = 900 + hash(i * 9.1) * 1000
      slowest = Math.max(slowest, time)
      b.animate(
        [
          {
            transform: getComputedStyle(b).transform === 'none' ? 'none' : getComputedStyle(b).transform,
            opacity: 1,
          },
          {
            transform: `translate(${Math.cos(a) * d * 0.5}px, ${Math.sin(a) * d * 0.5 - 40}px) rotate(${spin * 0.55}deg) rotateX(${spin * 0.4}deg) scale(${1 + (near - 1) * 0.5})`,
            opacity: 1,
            offset: 0.45,
          },
          {
            transform: `translate(${Math.cos(a) * d}px, ${Math.sin(a) * d}px) rotate(${spin}deg) rotateX(${spin * 0.8}deg) scale(${near})`,
            opacity: near > 3 ? 0 : 1,
          },
        ],
        { duration: time, easing: 'cubic-bezier(.2,.55,.6,1)', fill: 'forwards' },
      )
    })
    setTimeout(() => this.root.remove(), slowest + 60)
  }
}
