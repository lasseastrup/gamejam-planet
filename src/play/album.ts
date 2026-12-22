/** Somebody has been keeping pictures. */
import type { Game } from '../game'

export interface Snap {
  id: string
  caption: string
  /** A small JPEG. */
  picture: string
}
/** Which words to wait for, how long after them, and what to write underneath. */
const moments: Record<string, [number, string]> = {
  ow3: [1.3, 'He said OW!!!'],
  a7: [1.4, 'Bram. Both eyes!'],
  n4: [1.6, 'he has made friends'],
  s5: [1.8, 'he remembered his song'],
  l5: [1.2, 'Lagoon, up for air'],
  l14: [1.4, 'somebody left a light on'],
  d9: [1.2, 'Honey, after the rain'],
  d14: [2.2, 'eleven trumpets'],
  f13: [0.9, 'nice hat'],
  f15: [0.8, 'Frost has friends!'],
  r16: [1.4, 'post for Rose'],
  r20: [1.1, 'she did the top one'],
}
const W = 320,
  H = 200
/** Any more and a browser might refuse to remember them. */
const AUTO = 9,
  MINE = 4

export class Album {
  private due: { id: string; caption: string; at: number; mine: boolean } | null = null
  private small: HTMLCanvasElement | null = null

  constructor(readonly game: Game) {
    game.on('line', ({ id }) => {
      const m = moments[id]
      if (m && !this.has(id)) this.due = { id, caption: m[1], at: game.time + m[0], mine: false }
    })
  }
  get list(): Snap[] {
    return (this.game.save.album ??= [])
  }
  has(id: string) {
    return this.list.some((s) => s.id === id)
  }
  /** Now, please. */
  take(id: string, caption: string) {
    if (!this.has(id)) this.due = { id, caption, at: 0, mine: false }
  }
  /** One of the player's own. */
  mine(caption: string) {
    this.due = { id: 'mine' + Date.now().toString(36), caption, at: 0, mine: true }
  }
  /** One that has been taken properly, with a camera. */
  post(picture: HTMLCanvasElement, caption: string) {
    this.keep({ id: 'mine' + Date.now().toString(36), caption, at: 0, mine: true }, picture)
  }
  /** Straight after a picture has been drawn, while it is still there to be copied. */
  after(canvas: HTMLCanvasElement) {
    const d = this.due
    if (!d || this.game.time < d.at) return
    this.due = null
    this.keep(d, canvas)
  }
  private keep(d: { id: string; caption: string; mine: boolean; at: number }, canvas: HTMLCanvasElement) {
    try {
      const c = (this.small ??= Object.assign(document.createElement('canvas'), { width: W, height: H }))
      const x = c.getContext('2d')!
      const k = Math.max(W / canvas.width, H / canvas.height)
      x.imageSmoothingQuality = 'high'
      x.drawImage(
        canvas,
        (W - canvas.width * k) / 2,
        (H - canvas.height * k) / 2,
        canvas.width * k,
        canvas.height * k,
      )
      const l = this.list
      l.push({ id: d.id, caption: d.caption, picture: c.toDataURL('image/jpeg', 0.72) })
      const extra = l.filter((s) => s.id.startsWith('mine') === d.mine)
      if (extra.length > (d.mine ? MINE : AUTO)) l.splice(l.indexOf(extra[d.mine ? 0 : 1]), 1)
      this.game.keep()
    } catch {
      // A picture is not worth stopping for.
    }
  }
}
