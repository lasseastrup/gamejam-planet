/** Somebody has been keeping pictures. */
import type { Game } from '../game'
import { moments } from '../story/moments'

export interface Snap {
  id: string
  caption: string
  /** A small picture, written down as text. */
  picture: string
  /** The player's own go after whatever had just happened. */
  after?: number
}
/** They are heavy, so each has a place of its own, and nothing is lifted that has not changed. */
const SHELF = 'pocket-industries-2-album-'
const W = 800,
  H = 500
/** How many of the player's own. Any more and a browser might refuse to remember them. */
const MINE = 4

const isMine = (s: Snap) => s.id.startsWith('mine')
const place = (s: Snap) => {
  const n = moments.findIndex((m) => m.snap === s.id)
  return n < 0 ? (s.after ?? moments.length) : n
}

/** Everything on the shelf, in the order it happened. */
function shelf(): Snap[] {
  try {
    return Object.keys(localStorage)
      .filter((k) => k.startsWith(SHELF))
      .sort()
      .map((k) => JSON.parse(localStorage.getItem(k)!) as Snap)
      .sort((a, b) => place(a) - place(b))
  } catch {
    return []
  }
}

const written = (c: HTMLCanvasElement) =>
  new Promise<string>((done, lost) => {
    const as = (type: string) =>
      c.toBlob(
        (b) => {
          if (!b) return lost()
          // Some browsers have never heard of it, and quietly hand over something enormous.
          if (b.type !== type) return as('image/jpeg')
          const r = new FileReader()
          r.onload = () => done(r.result as string)
          r.onerror = lost
          r.readAsDataURL(b)
        },
        type,
        0.82,
      )
    as('image/webp')
  })

export class Album {
  readonly all: Snap[]
  /** Somebody is only being shown all this. What they get up to stays between them and Mo. */
  private readonly guest: boolean
  /** And these have not been taken yet, as far as they know. */
  private readonly later = new Set<string>()
  private readonly due: { at: number; snap: Omit<Snap, 'picture'>; done: () => void }[] = []

  constructor(readonly game: Game) {
    const { save } = game
    this.guest = !!save.kept
    this.all = shelf()
    // A first day starts with an empty one.
    if (!save.chapter && !this.guest) for (const s of [...this.all]) this.drop(s)
    // They used to be kept with everything else.
    for (const s of save.album ?? []) if (!this.of(s.id)) this.add(s)
    delete save.album
    if (this.guest)
      for (const m of moments) if (m.from ? !save.flags[m.from] : !save.chapter) this.later.add(m.snap)
    game.on('line', ({ id }) => {
      const m = moments.find((m) => m.snap === id && m.after !== undefined)
      if (m) void this.take(id, m.after)
    })
  }
  /** What there is so far, in the order it happened. */
  get list() {
    return this.all.filter((s) => !this.later.has(s.id))
  }
  /** The picture of something, if anybody thought to take one. */
  of(id: string) {
    return this.all.find((s) => s.id === id)?.picture
  }

  /** Now, please. Or in a moment. */
  take(id: string, after = 0) {
    if (this.of(id) && !this.guest) return Promise.resolve()
    const { caption } = moments.find((m) => m.snap === id)!
    return new Promise<void>((done) =>
      this.due.push({ at: this.game.time + after, snap: { id, caption }, done }),
    )
  }
  /** One of the player's own, taken properly, with a camera. */
  post(picture: HTMLCanvasElement, caption: string) {
    const after = Math.max(-1, ...this.list.map(place)) + 0.01
    return this.print({ id: 'mine' + Date.now().toString(36), caption, after }, picture)
  }
  /** Straight after a picture has been drawn, while it is still there to be copied. */
  after(canvas: HTMLCanvasElement) {
    for (const d of this.due.filter((d) => this.game.time >= d.at)) {
      this.due.splice(this.due.indexOf(d), 1)
      void this.print(d.snap, canvas).then(d.done)
    }
  }

  private async print(snap: Omit<Snap, 'picture'>, from: HTMLCanvasElement) {
    try {
      const c = Object.assign(document.createElement('canvas'), { width: W, height: H })
      const x = c.getContext('2d')!
      const k = Math.max(W / from.width, H / from.height),
        w = from.width * k,
        h = from.height * k
      x.imageSmoothingQuality = 'high'
      x.drawImage(from, (W - w) / 2, (H - h) / 2, w, h)
      this.add({ ...snap, picture: await written(c) })
      for (const s of this.all.filter(isMine).slice(0, -MINE)) this.drop(s)
    } catch {
      // A picture is not worth stopping for.
    }
  }
  private add(s: Snap) {
    this.later.delete(s.id)
    const had = this.all.findIndex((o) => o.id === s.id)
    if (had >= 0) this.all[had] = s
    else {
      const at = this.all.findIndex((o) => place(o) > place(s))
      this.all.splice(at < 0 ? this.all.length : at, 0, s)
    }
    // A guest's pictures go home with the guest, unless it is one she had missed.
    if (this.guest && (had >= 0 || isMine(s))) return
    try {
      localStorage.setItem(SHELF + s.id, JSON.stringify(s))
    } catch {
      // It can stay on the table until bedtime.
    }
  }
  private drop(s: Snap) {
    this.all.splice(this.all.indexOf(s), 1)
    if (!this.guest) localStorage.removeItem(SHELF + s.id)
  }
}
