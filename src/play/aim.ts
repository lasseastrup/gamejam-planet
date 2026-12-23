/** Which one somebody means, when they point at a crowd. */
import * as T from 'three'

/** How well people can point with it, in the pixels of a page. */
export interface Pointer {
  /** How far out they usually are. */
  shake: number
  /** This far outside something, and it is not what they meant. */
  reach: number
}
export const mouse: Pointer = { shake: 3, reach: 9 }
/** A millimetre and a half, and most of a fingertip. */
export const finger: Pointer = { shake: 9, reach: 20 }

/**
 * What something looks like from here: from one end to the other, and round at both. In pixels from the pointer, up is
 * up, and `far` is how far off it is.
 */
export interface Outline {
  ax: number
  ay: number
  bx: number
  by: number
  half: number
  far: number
}

const e = new T.Vector3()

/** How far a spot is from the line down the middle of something, less half its width. Below nothing is on it. */
function outside(o: Outline, x: number, y: number) {
  // Exactly as tall as it is. From straight above, only round.
  const tall = Math.hypot(o.bx - o.ax, o.by - o.ay),
    inset = tall ? Math.min(o.half, tall / 2) / tall : 0,
    dx = (o.bx - o.ax) * (1 - 2 * inset),
    dy = (o.by - o.ay) * (1 - 2 * inset),
    cx = o.ax + (o.bx - o.ax) * inset - x,
    cy = o.ay + (o.by - o.ay) * inset - y
  const t = Math.min(1, Math.max(0, -(cx * dx + cy * dy) / Math.max(dx * dx + dy * dy, 1e-9)))
  return Math.hypot(cx + dx * t, cy + dy * t) - o.half
}

/** A line of sight, with a picture round it to measure in. */
export class Aim {
  readonly from = new T.Vector3()
  readonly along = new T.Vector3()
  private readonly right = new T.Vector3()
  private readonly up = new T.Vector3()
  /** How big a pixel is, one unit away. */
  pixel = 1e-3
  by = mouse
  /** Of whatever was asked about last: where its middle is, from the pointer, and how big it is. Pixels, up is up. */
  x = 0
  y = 0
  size = 0
  outline: Outline = { ax: 0, ay: 0, bx: 0, by: 0, half: 0, far: 0 }

  look(from: T.Vector3, along: T.Vector3, up: T.Vector3, pixel: number, by: Pointer) {
    this.from.copy(from)
    this.along.copy(along).normalize()
    this.right.crossVectors(this.along, up).normalize()
    this.up.crossVectors(this.right, this.along)
    this.pixel = pixel
    this.by = by
  }

  /**
   * How far-fetched it is that they meant something standing from `foot` to `head`, and `wide` across. The lowest wins,
   * and Infinity is not at all. Everybody aims for the middle, more or less: the bigger it is the less they bother, and
   * nobody can do better than whatever they are pointing with allows.
   */
  doubt(foot: T.Vector3, head: T.Vector3, wide: number, reach = this.by.reach): number {
    const near = e.copy(foot).sub(this.from),
      z0 = near.dot(this.along),
      x0 = near.dot(this.right),
      y0 = near.dot(this.up)
    e.copy(head).sub(this.from)
    const z1 = e.dot(this.along)
    if (z0 <= 0 || z1 <= 0) return Infinity
    const k0 = 1 / (z0 * this.pixel),
      k1 = 1 / (z1 * this.pixel)
    const o = (this.outline = {
      ax: x0 * k0,
      ay: y0 * k0,
      bx: e.dot(this.right) * k1,
      by: e.dot(this.up) * k1,
      half: (wide / 4) * (k0 + k1),
      far: (z0 + z1) / 2,
    })
    this.x = (o.ax + o.bx) / 2
    this.y = (o.ay + o.by) / 2
    this.size = Math.max(o.half, Math.hypot(o.bx - o.ax, o.by - o.ay) / 2)
    return outside(o, 0, 0) > reach ? Infinity : this.weigh(o, this.x, this.y, 1)
  }

  /** The same in a crowd. Where somebody is standing half behind somebody else, it is the other half people aim for. */
  among(o: Outline, crowd: readonly Outline[]): number {
    const front = crowd.filter((q) => q !== o && q.far < o.far),
      n = 7
    // As wide as it is, and as tall.
    const wide = Math.max(Math.abs(o.bx - o.ax), 2 * o.half),
      high = Math.max(Math.abs(o.by - o.ay), 2 * o.half),
      mx = (o.ax + o.bx) / 2,
      my = (o.ay + o.by) / 2
    let all = 0,
      left = 0,
      x = 0,
      y = 0
    for (let i = 0; i < n * n; i++) {
      const px = mx + (((i % n) + 0.5) / n - 0.5) * wide,
        py = my + ((Math.floor(i / n) + 0.5) / n - 0.5) * high
      if (outside(o, px, py) > 0) continue
      all++
      if (front.some((q) => outside(q, px, py) < 0)) continue
      left++
      x += px
      y += py
    }
    if (left === all) return this.weigh(o, mx, my, 1)
    // Hardly anybody means what they can hardly see.
    if (left < all * 0.12) return this.weigh(o, mx, my, 1) + 3
    return this.weigh(o, x / left, y / left, left / all)
  }

  /** `much` of it shows, with its middle there. */
  private weigh(o: Outline, x: number, y: number, much: number) {
    const tall = Math.hypot(o.bx - o.ax, o.by - o.ay)
    const spread = this.by.shake ** 2 + 0.06 * much * 2 * o.half * Math.max(tall, 2 * o.half)
    return (x * x + y * y) / (2 * spread) + Math.log(spread)
  }
}
