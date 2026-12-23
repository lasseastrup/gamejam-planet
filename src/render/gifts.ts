/** Presents that had to be made. */
import * as T from 'three'
import { hash, TAU } from '../core/util'
import { bigMaterial, type BigLight } from './big'
import { Kit } from './kit'
import { sheetGeometry, wall } from './pocket'
import { HAND } from './print'

let rubber: T.BufferGeometry | null = null
/** One tall, floating a little way down, looking along +Z. */
export function duckGeometry() {
  if (rubber) return rubber
  const k = new Kit(88),
    skin = { gloss: 0.85 },
    y = '#ffcf1f'
  k.ball(y, [0, 0.2, -0.04], 0.42, [0.92, 0.72, 1.12], skin, 2.4)
  k.ball(y, [0, 0.36, -0.42], 0.17, [0.75, 0.72, 1.1], skin, 1.6)
  for (const s of [-1, 1]) k.at([s * 0.36, 0.27, -0.08], [0.12, s * 0.24, s * 0.2], 1, () => k.ball(y, [0, 0, 0], 0.2, [0.4, 0.8, 1.35], skin, 1.6)) // prettier-ignore
  k.ball(y, [0, 0.69, 0.16], 0.29, [1, 0.97, 1], skin, 2.4)
  k.ball(y, [0, 0.98, 0.1], 0.06, [0.6, 1.3, 1], skin, 1)
  k.ball('#ff7a1c', [0, 0.625, 0.47], 0.115, [1.25, 0.42, 1], skin, 1.6)
  k.ball('#f2600e', [0, 0.585, 0.44], 0.09, [1.15, 0.4, 0.9], skin, 1.4)
  k.face([0, 0.75, 0.425], 0.2, { white: true, cheeks: true, mouth: false })
  return (rubber = k.geometry())
}

type C = CanvasRenderingContext2D
type P2 = [number, number]
/** A wax crayon, held in a fist. */
class Crayon {
  private n = 1
  constructor(readonly c: C) {}
  private r() {
    return hash(this.n++ * 0.731)
  }
  line(pts: P2[], colour: string, width = 15, press = 0.86) {
    const { c } = this
    c.fillStyle = colour
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1],
        [x1, y1] = pts[i]
      const long = Math.hypot(x1 - x0, y1 - y0),
        n = Math.max(1, Math.round(long / 3))
      for (let j = 0; j < n; j++) {
        const k = j / n
        for (let q = 0; q < width * 0.5; q++) {
          const a = this.r() * TAU,
            d = Math.sqrt(this.r()) * width * 0.5
          c.globalAlpha = press * (0.25 + 0.75 * this.r())
          c.fillRect(x0 + (x1 - x0) * k + Math.cos(a) * d, y0 + (y1 - y0) * k + Math.sin(a) * d, 2.6, 2.6)
        }
      }
    }
    c.globalAlpha = 1
  }
  /** Round, more or less. */
  ring(x: number, y: number, r: number, colour: string, width = 15, from = 0, to = TAU * 1.04, flat = 1) {
    const pts: P2[] = [],
      s = this.r() * 9
    for (let i = 0; i <= 44; i++) {
      const a = from + ((to - from) * i) / 44
      const q = r * (1 + 0.035 * Math.sin(a * 2 + s) + 0.02 * Math.sin(a * 5 + s * 2))
      pts.push([x + Math.cos(a) * q, y + Math.sin(a) * q * flat])
    }
    this.line(pts, colour, width)
  }
  /** Coloured in, mostly inside the lines. */
  fill(x: number, y: number, r: number, colour: string, slant = -0.9, step = 15) {
    const c = Math.cos(slant),
      s = Math.sin(slant)
    const pts: P2[] = []
    for (let d = -r, i = 0; d < r; d += step, i++) {
      const h = Math.sqrt(Math.max(0, r * r - d * d)) * (0.94 + 0.13 * this.r()),
        q = i % 2 ? -h : h
      for (const k of [q, -q]) pts.push([x + c * k - s * d, y + s * k + c * d])
    }
    this.line(pts, colour, 17, 0.66)
  }
  dot(x: number, y: number, r: number, colour: string) {
    this.fill(x, y, r, colour, 0.4, 5)
    this.fill(x, y, r, colour, -1.1, 5)
  }
  write(text: string, x: number, y: number, size: number, colour: string, tilt = 0) {
    const { c } = this
    let at = x - this.wide(text, size) / 2
    for (const [i, ch] of [...text].entries()) {
      c.font = `700 ${size}px ${HAND}`
      c.save()
      c.translate(at, y + (this.r() - 0.5) * size * 0.14)
      c.rotate(tilt + (this.r() - 0.5) * 0.16)
      c.fillStyle = colour
      c.textAlign = 'left'
      c.textBaseline = 'alphabetic'
      for (let q = 0; q < 5; q++) {
        c.globalAlpha = 0.5
        c.fillText(ch, (this.r() - 0.5) * 9, (this.r() - 0.5) * 9)
      }
      c.restore()
      c.font = `700 ${size}px ${HAND}`
      at += c.measureText(ch).width + size * 0.05
      void i
    }
    c.globalAlpha = 1
  }
  private wide(text: string, size: number) {
    this.c.font = `700 ${size}px ${HAND}`
    return this.c.measureText(text).width + text.length * size * 0.05
  }
}

const W = 2048,
  H = 1600
/** Everybody, holding hands. It takes a while to do it this well, so it can be done a bit at a time. */
function* picture(colour: string) {
  const e = document.createElement('canvas')
  e.width = W
  e.height = H
  const c = e.getContext('2d')!
  c.fillStyle = '#fffdf3'
  c.fillRect(0, 0, W, H)
  const k = new Crayon(c)
  const ink = '#2a2440'
  // The ground, which there is not any of.
  const hill: P2[] = Array.from({ length: 30 }, (_, i) => [30 + i * 69, 1270 + 16 * Math.sin(i * 0.8)])
  k.line(hill, '#3fa04a', 26)
  yield
  for (let i = 0; i < 44; i++) k.line([[50 + i * 45, 1272], [44 + i * 45 + 14 * hash(i), 1234 - 16 * hash(i + 3)]], '#4fb356', 11) // prettier-ignore
  for (const [i, x] of [120, 700, 1210, 1475, 1770].entries()) {
    k.line([[x, 1262], [x + 4, 1178]], '#3fa04a', 10) // prettier-ignore
    for (let a = 0; a < 5; a++) k.dot(x + 4 + 21 * Math.cos(a * 1.257), 1168 + 21 * Math.sin(a * 1.257), 12, ['#ff6b8a', '#ffb02e', '#a06be0'][i % 3]) // prettier-ignore
    k.dot(x + 4, 1168, 10, '#ffe04a')
    yield
  }
  // Her.
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * TAU + 0.1
    k.line([[1024 + 226 * Math.cos(a), 330 + 226 * Math.sin(a)], [1024 + (292 + 26 * (i % 2)) * Math.cos(a), 330 + (292 + 26 * (i % 2)) * Math.sin(a)]], '#ff9a1f', 21) // prettier-ignore
  }
  yield
  k.fill(1024, 330, 194, '#ffd02e', -0.7, 14)
  yield
  k.ring(1024, 330, 200, '#ff9a1f', 17)
  for (const s of [-1, 1]) {
    k.ring(1024 + s * 72, 316, 34, ink, 13, Math.PI * 1.05, Math.PI * 1.95)
    k.dot(1024 + s * 120, 372, 25, '#ff8a5c')
  }
  k.ring(1024, 352, 82, ink, 14, 0.25, Math.PI - 0.25)
  k.line([[772, 118], [812, 92], [842, 130], [812, 176], [772, 140], [742, 110], [724, 144], [772, 206]], '#ff5a7a', 13) // prettier-ignore

  type Who = { x: number; r: number; c: string; edge: string; name: string }
  const row: Who[] = [
    { x: 212, r: 128, c: '#55c4dc', edge: '#1a7fa6', name: 'LAGOON' },
    { x: 530, r: 156, c: '#a5cbea', edge: '#3f72a8', name: 'FROST' },
    { x: 850, r: 126, c: '#86cf55', edge: '#3c8a3a', name: 'BRAM' },
    { x: 1092, r: 78, c: '#b3a99d', edge: '#6f6257', name: 'MO' },
    { x: 1326, r: 122, c: '#f58ab4', edge: '#c23a74', name: 'ROSE' },
    { x: 1612, r: 136, c: '#ffc04a', edge: '#c9791a', name: 'HUNNY' },
    { x: 1884, r: 104, c: '#ffe2c4', edge: ink, name: 'ME' },
  ]
  const top = (o: Who) => 1160 - o.r * 1.18
  // Hands first: everybody is holding somebody's.
  for (let i = 0; i + 1 < row.length; i++) {
    const a = row[i],
      b = row[i + 1]
    const y0 = top(a) + 20,
      y1 = top(b) + (b.name === 'ME' ? 128 : 20),
      m: P2 = [(a.x + a.r + b.x - b.r) / 2, Math.max(y0, y1) + 44]
    k.line([[a.x + a.r - 4, y0], m, [b.x - b.r * (b.name === 'ME' ? 0.6 : 1) + 4, y1]], ink, 12)
    k.dot(m[0], m[1], 13, ink)
    yield
  }
  for (const [i, o] of row.entries()) {
    const y = top(o)
    if (o.name === 'ME') {
      // Somebody rather like you.
      for (const s of [-1, 1]) {
        k.line([[o.x + s * 36, y + 220], [o.x + s * 38, 1246]], ink, 22) // prettier-ignore
        k.dot(o.x + s * 48, 1246, 25, '#e0341f')
      }
      for (let q = 0; q < 9; q++) k.line([[o.x - 56 - q * 4, y + 100 + q * 16], [o.x + 56 + q * 4, y + 100 + q * 16]], colour, 19, 0.6) // prettier-ignore
      k.line([[o.x - 52, y + 92], [o.x - 96, y + 246], [o.x + 96, y + 246], [o.x + 52, y + 92]], ink, 11) // prettier-ignore
      for (const q of [128, 172, 216]) k.dot(o.x, y + q, 12, '#ffe9b0')
      k.line([[o.x + 60, y + 120], [o.x + 128, y + 44]], colour, 24) // prettier-ignore
      k.dot(o.x + 132, y + 34, 19, '#ffe2c4')
      k.line([[o.x + 8, y - 100], [o.x + 16, y - 158], [o.x + 40, y - 186]], ink, 12) // prettier-ignore
      k.dot(o.x + 48, y - 196, 25, colour)
    } else
      for (const s of [-1, 1]) {
        k.line([[o.x + s * o.r * 0.34, y + o.r * 0.94], [o.x + s * o.r * 0.38, 1248]], ink, 12) // prettier-ignore
        k.line([[o.x + s * o.r * 0.38, 1248], [o.x + s * o.r * 0.38 + s * 30, 1250]], ink, 14) // prettier-ignore
      }
    yield
    k.fill(o.x, y, o.r * 0.95, o.c, -0.9 + 0.2 * (i % 3), 13)
    yield
    k.ring(o.x, y, o.r, o.edge, 14)
    const eye = o.r * 0.34
    for (const s of [-1, 1]) {
      k.dot(o.x + s * eye, y - o.r * 0.12, Math.max(12, o.r * 0.12), ink)
      if (o.name === 'LAGOON' || o.name === 'ROSE')
        for (const a of [-0.5, 0, 0.5]) k.line([[o.x + s * eye + Math.sin(a) * 18, y - o.r * 0.12 - Math.cos(a) * 18], [o.x + s * eye + Math.sin(a) * 36, y - o.r * 0.12 - Math.cos(a) * 36]], ink, 6) // prettier-ignore
      if (o.name === 'MO') k.ring(o.x + s * eye, y - o.r * 0.12, 25, '#f0683a', 9)
    }
    if (o.name === 'HUNNY' || o.name === 'ROSE') {
      k.dot(o.x, y + o.r * 0.42, o.r * 0.2, '#e0263c')
      k.line([[o.x - o.r * 0.34, y + o.r * 0.38], [o.x + o.r * 0.34, y + o.r * 0.38]], '#e0263c', 15) // prettier-ignore
    } else k.ring(o.x, y + o.r * 0.16, o.r * 0.42, ink, 12, 0.35, Math.PI - 0.35)
    if (o.name === 'FROST') {
      for (let q = 0; q < 8; q++) k.line([[o.x - 112 + q * 9, y - 116 - q * 15], [o.x + 112 - q * 9, y - 116 - q * 15]], q % 3 === 1 ? '#ffffff' : '#e0342a', 18, 0.7) // prettier-ignore
      k.dot(o.x, y - 250, 30, '#e8e4ff')
      k.ring(o.x, y - 250, 30, '#9aa6c8', 8)
    }
    if (o.name === 'BRAM') {
      // Very important.
      k.line([[o.x - 48, y + 26], [o.x + 48, y + 10]], '#ff8fa6', 34, 0.95) // prettier-ignore
      k.dot(o.x, y + 18, 12, '#ffd21f')
      for (const [a, b] of [[-70, -76], [62, -84], [84, 40], [-88, 30]] as P2[]) k.dot(o.x + a, y + b, 11, '#fffdf0') // prettier-ignore
    }
    if (o.name === 'LAGOON') {
      k.line([[o.x - 80, y + 64], [o.x - 40, y + 78], [o.x, y + 66], [o.x + 40, y + 78], [o.x + 80, y + 62]], '#1a7fa6', 10) // prettier-ignore
      k.line([[o.x + 40, y - 122], [o.x + 52, y - 196]], '#8a5a2c', 13) // prettier-ignore
      for (const a of [-2.7, -2, -1.2, -0.4]) k.line([[o.x + 52, y - 196], [o.x + 52 + 56 * Math.cos(a), y - 190 + 40 * Math.sin(a)]], '#3fa04a', 13) // prettier-ignore
    }
    if (o.name === 'MO') {
      k.ring(o.x, y - 6, 92, '#f0683a', 11, Math.PI * 1.08, Math.PI * 1.92)
      k.line([[o.x - 88, y - 8], [o.x - 74, y + 40], [o.x - 34, y + 50]], '#f0683a', 9) // prettier-ignore
    }
    yield
    k.write(o.name, o.x + (o.name === 'ME' ? 6 : 0), 1372 + 18 * (i % 2), 92, o.name === 'ME' ? ink : o.edge)
  }
  yield
  // You, on the way past.
  const [ux, uy] = [548, 420]
  k.dot(ux, uy - 62, 34, '#ffe2c4')
  for (const s of [-1, 1]) k.dot(ux + s * 12, uy - 64, 6, ink)
  k.line([[ux, uy - 96], [ux + 14, uy - 128]], ink, 8) // prettier-ignore
  k.dot(ux + 18, uy - 134, 11, colour)
  for (let q = 0; q < 4; q++) k.line([[ux - 100 + q * 13, uy - 24 + q * 14], [ux + 100 - q * 13, uy - 24 + q * 14]], colour, 18, 0.75) // prettier-ignore
  k.ring(ux, uy - 6, 108, ink, 10, 0, TAU * 1.03, 0.36)
  k.ring(ux, uy - 36, 66, '#7fb8e6', 9, Math.PI, TAU, 1.25)
  k.write('YOU', ux - 4, uy + 122, 92, ink, -0.04)
  yield
  // And two more who asked to be in it.
  k.fill(384, 1216, 36, '#bfe8ee', -0.6, 9)
  k.ring(384, 1216, 40, '#5a9fb0', 9)
  k.line([[364, 1200], [390, 1214], [376, 1236], [404, 1232]], '#ff5a30', 9) // prettier-ignore
  k.dot(82, 1212, 32, '#ffd21f')
  k.dot(100, 1172, 21, '#ffd21f')
  k.line([[118, 1172], [138, 1176]], '#ff7a1c', 12) // prettier-ignore
  k.dot(104, 1167, 4, ink)
  yield
  k.write('EVERYBODY', 1024, 1536, 172, '#e0341f', -0.012)
  // Five of these, one at the top for luck.
  for (const [i, [x, y]] of ([[250, 220], [1490, 250], [1830, 380], [1660, 560], [330, 610]] as P2[]).entries()) {
    const pts: P2[] = []
    for (let q = 0; q <= 5; q++) {
      const a = q * TAU * 0.4 - Math.PI / 2 + i * 0.3
      pts.push([x + 52 * Math.cos(a), y + 52 * Math.sin(a)])
    }
    k.line(pts, ['#ffb02e', '#8f7fe0', '#4fb8d8'][i % 3], 11)
    yield
  } // prettier-ignore
  const t = new T.CanvasTexture(e)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 8
  t.generateMipmaps = true
  t.minFilter = T.LinearMipmapLinearFilter
  return t
}

/** A safety pin, for safety. */
function pin() {
  const k = new Kit(412),
    gold = '#e8b64a',
    shine = { gloss: 1 }
  const y = TALL / 2 - 2.6
  k.at([0, y, 1.4], [0, 0, 0.09], 1, () => {
    const loop: [number, number, number][] = [[-6.6, 0, 0], [0, 0.1, 0.5], [6, 0, 0.2]] // prettier-ignore
    for (let i = 0; i <= 14; i++) {
      const a = -Math.PI / 2 + (i / 14) * Math.PI * 3
      loop.push([6.6 + 1.05 * Math.cos(a), 1.2 + 1.2 * Math.sin(a), 0.2 + i * 0.05])
    }
    loop.push([1, 2.9, 0.7], [-6.4, 2.5, 0.5])
    k.rope(gold, loop, 0.34, 0.34, shine, 90)
    k.ball(gold, [-6.9, 1.25, 0.3], 1.9, [0.72, 1.1, 0.52], shine, 2)
  })
  return k.geometry()
}

const WIDE = 62,
  TALL = WIDE * (H / W)
/** A spot in the picture, on the sheet. */
const on = (x: number, y: number) => new T.Vector3((x / W - 0.5) * WIDE, (0.5 - y / H) * TALL, 1.2)
/** The picture, and where it goes: up on the lining, where everybody can see it. */
export function* drawing(light: BigLight, colour: string) {
  const art = yield* picture(colour)
  const mesh = new T.Mesh(
    sheetGeometry(WIDE, TALL, 48, 40, (x, y, o) => {
      // One pin, so the bottom corners have ideas of their own.
      const low = Math.max(0, 0.5 - y / TALL)
      o.set(x, y, 0.6 + 0.7 * Math.sin(x * 0.09 + 0.6) * low + 5.5 * low ** 2 * (x / WIDE) ** 2 * 4)
    }, '#fffdf3', { soft: 0.7 }),
    bigMaterial(light, { kind: 'paper', grain: 1.1, art, at: [0, 0, WIDE, TALL], both: true, pale: 0.4 }),
  ) // prettier-ignore
  const dir = new T.Vector3(-56, 50, -104).normalize()
  mesh.position.copy(dir).multiplyScalar(wall(dir) * 0.93)
  mesh.lookAt(mesh.position.x * 0.12, mesh.position.y * 0.45, 0)
  mesh.rotateZ(0.045)
  mesh.updateMatrixWorld()
  mesh.add(new T.Mesh(pin(), bigMaterial(light, { kind: 'metal' })))
  const spots = [on(1024, 400), on(1884, 900), on(850, 1010), on(548, 400), on(384, 1216), on(1092, 1060)]
  return { mesh, spots }
}
