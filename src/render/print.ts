/** Everything with writing on it: a label, a coin, a note, a postcard. */
import * as T from 'three'
import { hash } from '../core/util'

type C = CanvasRenderingContext2D
export const HAND = "'Gaegu'",
  LOUD = "'Lilita One'",
  ROUND = "'Fredoka Variable'"

/** Fonts that only ever appear on canvases have to be asked for by name. */
export const inks = () =>
  Promise.all(
    [`700 40px ${HAND}`, `400 40px ${HAND}`, `400 40px ${LOUD}`, `600 40px ${ROUND}`].map((f) =>
      document.fonts.load(f),
    ),
  ).catch(() => {})

function paper(w: number, h: number) {
  const e = document.createElement('canvas')
  e.width = w
  e.height = h
  return e.getContext('2d')!
}
function sheet(w: number, h: number, draw: (c: C) => void, colour = true) {
  const c = paper(w, h)
  draw(c)
  return print(c, colour)
}
function print(c: C, colour = true) {
  const t = new T.CanvasTexture(c.canvas)
  t.colorSpace = colour ? T.SRGBColorSpace : T.NoColorSpace
  t.anisotropy = 8
  t.generateMipmaps = true
  t.minFilter = T.LinearMipmapLinearFilter
  return t
}
/** A swatch of thread that fits next to itself, for rows that shift 0.05, 0.1, 0.15 and so on for every step down. */
function swatch(dark: string, slant: number) {
  const s = paper(13, 130)
  s.lineWidth = 2.2
  for (const [from, thread, alpha] of [
    [0.5, dark, 0.5],
    [3.5, '#ffffff', 0.3],
  ] as const) {
    s.strokeStyle = thread
    s.globalAlpha = alpha
    for (let x = from - 130 * slant - 6.5; x < 20; x += 6.5) {
      s.beginPath()
      s.moveTo(x - 9 * slant, -9)
      s.lineTo(x + 139 * slant, 139)
      s.stroke()
    }
  }
  return s.canvas
}
/** Anything drawn inside comes out as rows of thread. */
function sewn(c: C, w: number, h: number, colour: string, dark: string, draw: (c: C) => void, slant = 0.35) {
  const k = paper(w, h)
  k.fillStyle = k.strokeStyle = colour
  draw(k)
  k.globalCompositeOperation = 'source-atop'
  k.fillStyle = k.createPattern(swatch(dark, slant), 'repeat')!
  k.fillRect(0, 0, w, h)
  c.save()
  c.shadowColor = 'rgba(60,20,20,.55)'
  c.shadowBlur = 7
  c.shadowOffsetY = 5
  c.drawImage(k.canvas, 0, 0)
  c.restore()
}
const middle = (c: C, text: string, x: number, y: number, font: string, spacing = 0) => {
  c.font = font
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.letterSpacing = spacing + 'px'
  c.fillText(text, x, y)
}

/** Sewn into the lining, one colour of thread after the other. */
export function* labelArt(): Generator<void, T.CanvasTexture> {
  const c = paper(2048, 1280)
  c.fillStyle = '#fbf3df'
  c.fillRect(0, 0, 2048, 1280)
  // Ribbon weave.
  for (let y = 0; y < 1280; y += 5) {
    c.fillStyle = y % 10 ? 'rgba(180,150,110,.09)' : 'rgba(255,255,255,.35)'
    c.fillRect(0, y, 2048, 2.5)
  }
  yield
  const red = ['#d5402f', '#7d1a1a'] as const,
    navy = ['#2b356f', '#121838'] as const
  sewn(c, 2048, 1280, ...red, (k) => {
    k.lineWidth = 15
    k.strokeRect(58, 58, 2048 - 116, 1280 - 116)
    middle(k, 'POCKET', 1024, 290, `400 350px ${LOUD}`, 14)
    middle(k, 'INDUSTRIES', 1024, 566, `400 236px ${LOUD}`, 10)
  })
  yield
  sewn(
    c,
    2048,
    1280,
    ...navy,
    (k) => {
      middle(k, 'Fine Outerwear', 1024, 760, `600 104px ${ROUND}`, 4)
      middle(k, 'Check pockets before washing', 1024, 1130, `600 80px ${ROUND}`, 2)
      // Care instructions.
      k.lineWidth = 13
      k.lineCap = k.lineJoin = 'round'
      const y = 944
      const at = (i: number) => 1024 + (i - 2) * 250
      const cross_ = (x: number) => {
        k.beginPath()
        k.moveTo(x - 74, y - 66)
        k.lineTo(x + 74, y + 66)
        k.moveTo(x + 74, y - 66)
        k.lineTo(x - 74, y + 66)
        k.stroke()
      }
      // Wash gently.
      let x = at(0)
      k.beginPath()
      k.moveTo(x - 76, y - 34)
      k.lineTo(x - 56, y + 52)
      k.lineTo(x + 56, y + 52)
      k.lineTo(x + 76, y - 34)
      for (let i = 0; i <= 12; i++) k.lineTo(x + 76 - (152 * i) / 12, y - 34 + Math.sin(i * 1.05) * 12)
      k.stroke()
      middle(k, '♥', x, y + 12, `400 62px ${ROUND}`)
      // No drills.
      x = at(1)
      k.fillRect(x - 40, y - 62, 80, 44)
      k.beginPath()
      k.moveTo(x - 27, y - 10)
      k.lineTo(x + 27, y - 10)
      k.lineTo(x, y + 62)
      k.closePath()
      k.fill()
      cross_(x)
      // Do not tumble.
      x = at(2)
      k.strokeRect(x - 58, y - 58, 116, 116)
      k.beginPath()
      k.arc(x, y, 38, 0, 7)
      k.stroke()
      cross_(x)
      // Warm.
      x = at(3)
      k.beginPath()
      k.arc(x, y, 32, 0, 7)
      k.fill()
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2
        k.beginPath()
        k.moveTo(x + Math.cos(a) * 48, y + Math.sin(a) * 48)
        k.lineTo(x + Math.cos(a) * 68, y + Math.sin(a) * 68)
        k.stroke()
      }
      middle(k, 'S', at(4), y + 4, `400 150px ${LOUD}`)
    },
    0.6,
  )
  return print(c)
}

/** Somebody small and round, from the side. Heights, not colours. */
export const coinArt = () =>
  sheet(
    1024,
    1024,
    (soft) => {
      const c = paper(1024, 1024)
      soft.fillStyle = c.fillStyle = '#404040'
      soft.fillRect(0, 0, 1024, 1024)
      c.fillRect(0, 0, 1024, 1024)
      c.strokeStyle = '#c8c8c8'
      c.lineWidth = 30
      c.beginPath()
      c.arc(512, 512, 470, 0, 7)
      c.stroke()
      c.fillStyle = '#ffffff'
      for (let i = 0; i < 72; i++) {
        const a = (i / 72) * Math.PI * 2
        c.beginPath()
        c.arc(512 + Math.cos(a) * 436, 512 + Math.sin(a) * 436, 9, 0, 7)
        c.fill()
      }
      // Head, collar, antenna.
      const g = c.createRadialGradient(480, 430, 20, 512, 480, 230)
      g.addColorStop(0, '#ffffff')
      g.addColorStop(0.75, '#d8d8d8')
      g.addColorStop(1, '#8c8c8c')
      c.fillStyle = g
      c.beginPath()
      c.ellipse(512, 470, 172, 158, 0, 0, 7)
      c.fill()
      c.beginPath()
      c.moveTo(330, 760)
      c.quadraticCurveTo(360, 620, 420, 600)
      c.lineTo(610, 600)
      c.quadraticCurveTo(680, 640, 700, 760)
      c.quadraticCurveTo(512, 830, 330, 760)
      c.fill()
      c.strokeStyle = '#e8e8e8'
      c.lineWidth = 20
      c.lineCap = 'round'
      c.beginPath()
      c.moveTo(520, 318)
      c.quadraticCurveTo(530, 260, 580, 236)
      c.stroke()
      c.beginPath()
      c.arc(592, 226, 32, 0, 7)
      c.fill()
      c.fillStyle = '#303030'
      for (const x of [440, 565]) {
        c.beginPath()
        c.ellipse(x, 462, 23, 30, 0, 0, 7)
        c.fill()
      }
      c.strokeStyle = '#303030'
      c.lineWidth = 13
      c.beginPath()
      c.arc(503, 508, 34, 0.35, 2.8)
      c.stroke()
      c.fillStyle = '#f4f4f4'
      round(c, 'GOOD FOR ONE BISCUIT', 372, `400 82px ${LOUD}`)
      // Worn smooth, all at once. Doing it for every dot takes a second.
      soft.filter = 'blur(3px)'
      soft.drawImage(c.canvas, 0, 0)
    },
    false,
  )
/** Letters round the inside of a circle, along the bottom. */
function round(c: C, text: string, r: number, font: string) {
  c.font = font
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  const wide = [...text].map((ch) => c.measureText(ch).width + 7)
  const all = wide.reduce((a, b) => a + b, 0)
  let at = -all / 2
  for (const [i, ch] of [...text].entries()) {
    const a = (at + wide[i] / 2) / r
    at += wide[i]
    c.save()
    c.translate(512, 512)
    c.rotate(-a)
    c.translate(0, r)
    c.fillText(ch, 0, 0)
    c.restore()
  }
}

/** A reminder, kept where it would be most useful. */
export const noteArt = () =>
  sheet(1400, 1800, (c) => {
    c.fillStyle = '#fffbe9'
    c.fillRect(0, 0, 1400, 1800)
    c.strokeStyle = 'rgba(90,140,220,.42)'
    c.lineWidth = 4
    for (let y = 300; y < 1800; y += 132) {
      c.beginPath()
      c.moveTo(0, y)
      c.lineTo(1400, y)
      c.stroke()
    }
    c.strokeStyle = 'rgba(235,80,90,.5)'
    c.beginPath()
    c.moveTo(210, 0)
    c.lineTo(210, 1800)
    c.stroke()
    c.fillStyle = c.strokeStyle = '#2f3a72'
    c.textBaseline = 'alphabetic'
    const write = (t: string, x: number, y: number, size: number, tilt = 0) => {
      c.save()
      c.translate(x, y)
      c.rotate(tilt)
      c.font = `700 ${size}px ${HAND}`
      // Pressing hard.
      for (let i = 0; i < 3; i++) c.fillText(t, (hash(i) - 0.5) * 5, (hash(i + 9) - 0.5) * 5)
      c.restore()
    }
    write('DO NOT FORGET', 250, 240, 170, -0.015)
    c.lineWidth = 10
    c.beginPath()
    c.moveTo(255, 278)
    c.quadraticCurveTo(700, 250, 1190, 268)
    c.stroke()
    write('milk', 330, 556, 176)
    write('biscuits', 330, 820, 176, 0.01)
    write('solar system', 330, 1084, 176, -0.008)
    for (const y of [506, 770, 1034]) c.strokeRect(236, y - 48, 62, 62)
    c.lineWidth = 15
    for (const y of [500, 764]) {
      c.beginPath()
      c.moveTo(238, y - 22)
      c.lineTo(266, y + 16)
      c.lineTo(330, y - 82)
      c.stroke()
    }
    write('(it is in the', 360, 1300, 168, -0.02)
    write('LEFT pocket!!)', 330, 1500, 190, -0.02)
    c.lineWidth = 10
    c.beginPath()
    c.moveTo(336, 1532)
    c.lineTo(690, 1522)
    c.moveTo(340, 1552)
    c.lineTo(680, 1540)
    c.stroke()
  })

/** A picture with a wavy white border and something written underneath. */
export function postcard(picture: HTMLImageElement | null, caption: string, seed = 1, fine = 1) {
  return sheet(640 * fine, 460 * fine, (c) => {
    c.scale(fine, fine)
    c.imageSmoothingQuality = 'high'
    c.fillStyle = '#fffaf0'
    c.beginPath()
    const wave = (x0: number, y0: number, x1: number, y1: number, n: number) => {
      for (let i = 1; i <= n; i++) {
        const k = i / n
        const s = Math.sin(k * n * Math.PI) * 0
        c.lineTo(
          x0 + (x1 - x0) * k + (y1 === y0 ? 0 : i % 2 ? 7 : 0) + s,
          y0 + (y1 - y0) * k + (x1 === x0 ? 0 : i % 2 ? 7 : 0),
        )
      }
    }
    c.moveTo(4, 4)
    wave(4, 4, 629, 4, 44)
    wave(629, 4, 629, 449, 32)
    wave(629, 449, 4, 449, 44)
    wave(4, 449, 4, 4, 32)
    c.fill()
    if (picture) {
      // As much of it as there is room for. Nobody is squashed.
      const { width: w, height: h } = picture
      const k = Math.max(580 / w, 326 / h)
      c.drawImage(picture, (w - 580 / k) / 2, (h - 326 / k) / 2, 580 / k, 326 / k, 30, 28, 580, 326)
    } else {
      c.fillStyle = '#20284f'
      c.fillRect(30, 28, 580, 326)
    }
    c.fillStyle = '#38406f'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    let size = 58
    c.font = `700 ${size}px ${HAND}`
    while (c.measureText(caption).width > 570 && size > 26) c.font = `700 ${(size -= 2)}px ${HAND}`
    c.save()
    c.translate(320, 404)
    c.rotate((hash(seed) - 0.5) * 0.05)
    c.fillText(caption, 0, 0)
    c.restore()
  })
}

/** One to keep: a picture, what it says underneath, a stamp, and proof of posting. */
export function card(picture: HTMLCanvasElement, caption: string, stamp: CanvasImageSource | null, seed = 1) {
  const W = 1800,
    H = 1290,
    m = 62
  const e = document.createElement('canvas')
  e.width = W
  e.height = H
  const c = e.getContext('2d')!
  // Wavy, like the edges of a proper one.
  c.fillStyle = '#fffaf0'
  c.beginPath()
  const r = 13
  for (let x = r; x < W - r; x += r * 2) c.arc(x + r, r * 1.2, r, Math.PI, 0)
  for (let y = r; y < H - r; y += r * 2) c.arc(W - r * 1.2, y + r, r, -Math.PI / 2, Math.PI / 2)
  for (let x = W - r; x > r; x -= r * 2) c.arc(x - r, H - r * 1.2, r, 0, Math.PI)
  for (let y = H - r; y > r; y -= r * 2) c.arc(r * 1.2, y - r, r, Math.PI / 2, -Math.PI / 2)
  c.fill()
  const w = W - m * 2,
    h = w * 0.6
  c.drawImage(picture, m, m, w, h)
  const glow = c.createLinearGradient(0, m, 0, m + h)
  glow.addColorStop(0, 'rgba(255,244,214,.10)')
  glow.addColorStop(1, 'rgba(255,190,120,.07)')
  c.fillStyle = glow
  c.fillRect(m, m, w, h)
  c.fillStyle = '#333c70'
  c.textAlign = 'left'
  c.textBaseline = 'middle'
  let size = 118
  c.font = `700 ${size}px ${HAND}`
  while (c.measureText(caption).width > w - 360 && size > 44) c.font = `700 ${(size -= 4)}px ${HAND}`
  c.save()
  c.translate(m + 26, m + h + (H - m - h) * 0.47)
  c.rotate(-0.012 + (hash(seed) - 0.5) * 0.02)
  c.fillText(caption, 0, 0)
  c.restore()
  // A stamp, stuck on by somebody in a hurry.
  const sx = W - m - 118,
    sy = m + h + 30
  c.save()
  c.translate(sx, sy)
  c.rotate(0.05 + hash(seed + 3) * 0.05)
  c.shadowColor = 'rgba(40,20,60,.35)'
  c.shadowBlur = 14
  c.shadowOffsetY = 5
  c.fillStyle = '#fff'
  c.beginPath()
  for (let i = 0; i < 9; i++) c.arc(-90 + i * 22.5, -92, 9, Math.PI, 0)
  for (let i = 0; i < 9; i++) c.arc(100, -82 + i * 22.5, 9, -Math.PI / 2, Math.PI / 2)
  for (let i = 0; i < 9; i++) c.arc(90 - i * 22.5, 108, 9, 0, Math.PI)
  for (let i = 0; i < 9; i++) c.arc(-100, 98 - i * 22.5, 9, Math.PI / 2, -Math.PI / 2)
  c.fill()
  c.shadowColor = 'transparent'
  c.fillStyle = '#28356f'
  c.fillRect(-82, -76, 164, 168)
  if (stamp) c.drawImage(stamp, -66, -66, 132, 132)
  c.fillStyle = '#ffd98a'
  c.font = `400 25px ${LOUD}`
  c.textAlign = 'center'
  c.fillText('1 BISCUIT', 0, 78)
  c.restore()
  c.save()
  c.translate(sx - 122, sy + 34)
  c.rotate(-0.2 - hash(seed + 5) * 0.2)
  c.strokeStyle = c.fillStyle = 'rgba(50,50,100,.62)'
  c.lineWidth = 5
  for (const q of [84, 58]) {
    c.beginPath()
    c.arc(0, 0, q, 0, 7)
    c.stroke()
  }
  for (let i = -2; i <= 2; i++) {
    c.beginPath()
    for (let x = 84; x < 214; x += 6) c.lineTo(x, i * 19 + Math.sin(x * 0.075) * 7)
    c.stroke()
  }
  c.font = `600 24px ${ROUND}`
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  const round = 'POCKET POST · POCKET POST · '
  ;[...round].forEach((ch, i) => {
    c.save()
    c.rotate((i / round.length) * Math.PI * 2)
    c.fillText(ch, 0, -71)
    c.restore()
  })
  c.font = `700 44px ${HAND}`
  c.fillText('today', 0, 2)
  c.restore()
  return e
}
