/** Who was in it, and who did what. */
import { felt } from './title'
import { h } from './dom'

export interface Card {
  /** Small print above. */
  over?: string
  name?: string
  colour?: string
  /** Small print below: one line each. */
  under?: string[]
  /** Which side of the picture is free. */
  side?: 'left' | 'right' | 'middle'
  /** Woven, with stitches round it. */
  label?: boolean
}

export class Credits {
  readonly root = h('div', { id: 'credits', role: 'status' })
  private now: HTMLElement | null = null

  constructor() {
    document.body.append(this.root)
  }
  card(c: Card) {
    this.clear()
    const e = h('div', { class: `card ${c.side ?? 'middle'} ${c.label ? 'woven' : ''}` })
    if (c.over) e.append(h('p', { class: 'over' }, c.over))
    if (c.name) {
      const f = felt(c.name, { colours: [c.colour ?? '#ff5a3c'], size: 120 })
      f.setAttribute('role', 'img')
      f.removeAttribute('aria-hidden')
      f.setAttribute('aria-label', c.name)
      e.append(f)
    }
    for (const [i, line] of (c.under ?? []).entries()) {
      const p = h('p', { class: 'under' }, line)
      p.style.setProperty('--i', String(i))
      e.append(p)
    }
    this.root.append(e)
    this.now = e
    requestAnimationFrame(() => requestAnimationFrame(() => e.classList.add('in')))
  }
  clear() {
    const e = this.now
    this.now = null
    if (!e) return
    e.classList.add('out')
    setTimeout(() => e.remove(), 700)
  }
  end() {
    this.clear()
    setTimeout(() => this.root.remove(), 800)
  }
}
