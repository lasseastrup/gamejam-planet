/** Somewhere to put things down in front of the game: a book, a label, a postcard. One at a time. */
import type { Game } from '../game'
import type { Sound } from '../audio/sound'
import { h, icon } from './dom'

export interface Sheet {
  readonly root: HTMLElement
  /** The game waits while this is up. */
  readonly still?: boolean
  /** No cloth behind it, and the game can still be reached. */
  readonly bare?: boolean
  opened?(): void
  closed?(): void
  /** Anything that wants to happen before closing, such as going back a page. True if that was enough. */
  back?(): boolean
  update?(dt: number): void
}

/** Soft fuzz, for anything made of felt. */
let fuzz = ''
export const felted = () => {
  if (fuzz) return fuzz
  const n = 220
  const c = Object.assign(document.createElement('canvas'), { width: n, height: n })
  const x = c.getContext('2d')!
  for (let i = 0; i < 2600; i++) {
    const a = Math.random() * 7,
      l = 3 + Math.random() * 9
    const px = Math.random() * n,
      py = Math.random() * n
    x.strokeStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.055)' : 'rgba(30,5,40,.05)'
    x.lineWidth = 0.6 + Math.random() * 0.8
    // Over the edges, so that it repeats.
    for (const ox of [-n, 0, n])
      for (const oy of [-n, 0, n]) {
        if (px + ox < -14 || px + ox > n + 14 || py + oy < -14 || py + oy > n + 14) continue
        x.beginPath()
        x.moveTo(px + ox, py + oy)
        x.quadraticCurveTo(
          px + ox + Math.cos(a) * l * 0.6 + 2,
          py + oy + Math.sin(a) * l * 0.6 - 2,
          px + ox + Math.cos(a) * l,
          py + oy + Math.sin(a) * l,
        )
        x.stroke()
      }
  }
  return (fuzz = `url(${c.toDataURL()})`)
}

export class Desk {
  readonly root = h('div', { id: 'desk', hidden: true })
  now: Sheet | null = null
  sound: Sound | null = null
  /** Asked before anything is put down. */
  busy: () => boolean = () => false
  private going = 0
  private arriving = 0
  private before: Element | null = null

  constructor(readonly game: Game) {
    document.documentElement.style.setProperty('--fuzz', felted())
    this.root.addEventListener('pointerdown', (e) => {
      if (e.target === this.root && !this.now?.bare) this.close()
    })
    this.root.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') return
      // Round and round, without falling off the end.
      const all = this.stops()
      if (!all.length) return
      const i = all.indexOf(document.activeElement as HTMLElement)
      const to = e.shiftKey ? i - 1 : i + 1
      e.preventDefault()
      all[(to + all.length) % all.length].focus()
    })
    document.body.append(this.root)
  }
  private stops() {
    return [...this.root.querySelectorAll<HTMLElement>('button,input,a[href]')].filter(
      (e) => e.offsetParent && !(e as HTMLButtonElement).disabled,
    )
  }
  /** A close button for the corner of anything. */
  shut() {
    return h(
      'button',
      { class: 'round shut', title: 'Put it away (Esc)', 'aria-label': 'Close', onclick: () => this.close() },
      icon('X'),
    )
  }

  open(s: Sheet) {
    if (this.now === s) return this.close()
    const had = this.now
    if (had) {
      had.closed?.()
      had.root.remove()
    } else this.before = document.activeElement
    clearTimeout(this.going)
    this.now = s
    this.root.hidden = false
    this.root.className = `${s.bare ? 'bare' : ''} ${this.game.tier.name === 'A' ? 'solid' : ''}`
    this.root.replaceChildren(s.root)
    s.opened?.()
    void this.root.offsetWidth
    this.root.classList.add('on', 'new')
    clearTimeout(this.arriving)
    this.arriving = window.setTimeout(() => this.root.classList.remove('new'), 350)
    if (!s.bare) {
      this.game.input.enabled = false
      this.sound?.tick('open')
      ;(s.root.querySelector<HTMLElement>('[data-first]') ?? this.stops()[0])?.focus({ preventScroll: true })
    }
    this.game.halt(!!s.still || (!s.bare && this.busy()))
    if (this.sound) this.sound.door = s.bare ? 0 : 0.5
  }
  close() {
    const s = this.now
    if (!s || s.back?.()) return
    this.now = null
    this.root.classList.remove('on')
    s.closed?.()
    if (!s.bare) this.sound?.tick('close')
    if (this.sound) this.sound.door = 0
    this.game.input.enabled = true
    this.game.halt(false)
    ;(this.before as HTMLElement | null)?.focus?.({ preventScroll: true })
    if (document.activeElement?.closest('#corner')) (document.activeElement as HTMLElement).blur()
    this.going = window.setTimeout(() => {
      this.root.hidden = true
      s.root.remove()
    }, 260)
  }

  /** The next button that way, for people with a gamepad. */
  nudge(x: number, y: number) {
    const all = this.stops()
    const here = document.activeElement as HTMLElement
    const a = all.includes(here) ? here.getBoundingClientRect() : null
    if (!a) return all[0]?.focus()
    if (here instanceof HTMLInputElement && here.type === 'range' && x) {
      here.value = String(Number(here.value) + x * 5)
      here.dispatchEvent(new Event('input'))
      return
    }
    let best: HTMLElement | null = null,
      least = 1e9
    for (const e of all) {
      if (e === here) continue
      const b = e.getBoundingClientRect()
      const dx = b.x + b.width / 2 - a.x - a.width / 2,
        dy = b.y + b.height / 2 - a.y - a.height / 2
      const on = dx * x + dy * y
      if (on < 4) continue
      const off = Math.abs(dx * y) + Math.abs(dy * x)
      const d = on + off * 2.4
      if (d < least) {
        least = d
        best = e
      }
    }
    best?.focus()
    best?.scrollIntoView({ block: 'nearest' })
  }
  press() {
    const e = document.activeElement as HTMLElement | null
    if (e && this.root.contains(e)) e.click()
  }
}
