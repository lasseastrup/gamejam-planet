/** For fingers: a few quick stitches round whatever they are on, and what to do with it once it is on the beam. */
import type { Game } from '../game'
import { h } from './dom'

const STITCHES = 14
/** How often somebody has to have done it before they know. */
const KNOWN = 3

export class Hoop {
  private hoop = h('div', { id: 'hoop', 'aria-hidden': 'true' })
  private threads: SVGCircleElement[]
  private sewn = -1
  private r = 0
  private told = h('div', { class: 'tag label other', id: 'told', role: 'status' })
  private waited = 0
  private brushes = 0
  private since = 9
  private hung = false

  constructor(
    readonly game: Game,
    readonly root: HTMLElement,
  ) {
    const thread = (name: string) => `<circle class="${name}" r="46" pathLength="${STITCHES * 10}"/>`
    this.hoop.innerHTML = `<svg viewBox="-50 -50 100 100">${thread('under')}${thread('thread')}</svg>`
    this.threads = [...this.hoop.querySelectorAll('circle')]
    root.append(this.hoop, this.told)
    game.on('grab', () => {
      this.hoop.classList.toggle('tight', game.input.touch)
      this.brushes = 0
      this.since = 9
    })
    // It flew right through the middle.
    game.on('catch', () => this.hoop.classList.add('tight'))
    game.on('release', () => {
      if (this.hung) this.count('put')
      this.hung = false
    })
  }
  private count(k: string) {
    const f = this.game.save.flags
    f[k] = (f[k] ?? 0) + 1
  }

  update(dt: number) {
    const g = this.game,
      { hand, input, rig } = g
    if (!hand) return
    const q = hand.ring,
      on = q.on && q.sure > 0.12 && !g.rig.film
    this.hoop.classList.toggle('on', on)
    if (on) {
      this.hoop.classList.remove('tight')
      // Big enough to be seen round a finger.
      this.r = Math.max(q.r + 16, 44)
      const n = Math.ceil(q.sure * STITCHES)
      if (n !== this.sewn) {
        this.sewn = n
        const dash = '6 4 '.repeat(n) + '0 999'
        for (const c of this.threads) c.style.strokeDasharray = dash
      }
      this.hoop.style.transform = `translate(${q.x - this.r}px, ${q.y - this.r}px)`
      this.hoop.style.width = this.hoop.style.height = `${2 * this.r}px`
    }

    // It is up there. Now what?
    const f = g.save.flags
    let text = ''
    if (hand.hanging && hand.enabled && !rig.travelling) {
      this.hung = true
      this.waited += dt
      if (this.waited > 0.9 && (f.put ?? 0) < KNOWN)
        text = rig.far > 0.5 && hand.held ? 'Tap whoever should have it.' : 'Tap where it should go.'
    } else {
      this.waited = 0
      if (!hand.held && !hand.tow) this.hung = false
    }
    // Somebody keeps trying to take something along, and it keeps staying where it is.
    if (hand.brushed) {
      hand.brushed = false
      this.brushes = this.since < 5 ? this.brushes + 1 : 1
      this.since = 0
    }
    this.since += dt
    if (!text && this.brushes > 1 && this.since < 3.4 && !input.fingers.count && hand.enabled)
      text = 'Tap something to pick it up, or keep your finger on it.'
    this.told.classList.toggle('on', !!text)
    if (!text) return
    if (this.told.textContent !== text) this.told.textContent = text
    const w = g.input.el.clientWidth,
      half = this.told.offsetWidth / 2 + 8
    const x = Math.min(w - half, Math.max(half, hand.beside.x)),
      y = Math.min(g.input.el.clientHeight - 70, Math.max(70, hand.beside.y))
    this.told.style.transform = `translate(-50%, 0) translate(${x}px, ${y}px)`
  }
}
