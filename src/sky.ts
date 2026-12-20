import { Simplex3 } from './tinyplanet/core/noise'
import { Rng } from './tinyplanet/core/rng'

type Context = CanvasRenderingContext2D

export function halo(ctx: Context, x: number, y: number, radius: number, color: string) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius)
  gradient.addColorStop(0, color)
  gradient.addColorStop(1, 'transparent')
  ctx.fillStyle = gradient
  ctx.fillRect(x - radius, y - radius, 2 * radius, 2 * radius)
}

export function glint(ctx: Context, x: number, y: number, size: number, color: string) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(x, y - size)
  for (const [dx, dy] of [
    [0.66, 0],
    [0, 1],
    [-0.66, 0],
    [0, -1],
  ]) {
    ctx.quadraticCurveTo(x, y, x + dx * size, y + dy * size)
  }
  ctx.fill()
}

// Draw the dust only on resize. Use a much smaller buffer than the stars
// so that soft clouds cost very little on high-density screens.
function nebula(ctx: Context, width: number, height: number) {
  const dust = document.createElement('canvas')
  const w = (dust.width = 530)
  const h = (dust.height = 360)
  const c = dust.getContext('2d')!
  const pixels = c.createImageData(w, h)
  const noise = new Simplex3(new Rng(119).next)
  const gaussian = (v: number) => Math.exp(-v * v)
  for (let y = 0, k = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = x / w,
        v = y / h
      const n = noise.fbm(u * 3, v * 2.8, 1, 6, 2.08, 0.61)
      const mist = noise.fbm(u * 6 + n, v * 5 + n, 5, 5)
      const band = v + 0.72 * u - 0.88 + n * 0.26
      const cloud = Math.max(0, 0.56 + n * 0.68 + mist * 1.05)
      const light = gaussian(band * 4.7) * cloud + gaussian(band * 2.6) * 0.28
      const blue = gaussian((u - 0.38) * 2.7) * light
      const purple =
        gaussian((u - 0.89) * 3) * light + 0.37 * gaussian((u - 0.13) * 4) * gaussian((v - 0.89) * 5) * cloud
      const sky = gaussian((v - 0.5) * 2.6) * gaussian((u - 0.5) * 1.6)
      pixels.data[k++] = 7 + 7 * sky + blue * 9 + purple * 59 + 5 * n
      pixels.data[k++] = 11 + 12 * sky + blue * 35 + purple * 16 + 6 * n
      pixels.data[k++] = 35 + 22 * sky + blue * 68 + purple * 80 + 14 * n
      pixels.data[k++] = 255
    }
  }
  c.putImageData(pixels, 0, 0)
  ctx.drawImage(dust, 0, 0, width, height)
}

export function sky(ctx: Context, w: number, h: number) {
  nebula(ctx, w, h)
  const rng = new Rng(125)
  const k = Math.min(1.5, Math.max(0.77, Math.sqrt(w * h) / 1050))
  const colors = ['#b2d8ff', '#fffce9', '#c4beff', '#86beff', '#ffe2b7']
  for (let i = 0; i < (w * h) / 420; i++) {
    const x = rng.next() * w,
      y = rng.next() * h
    const radius = (0.28 + Math.pow(rng.next(), 6) * 1.15) * k
    ctx.globalAlpha = rng.range(0.18, 0.86)
    ctx.fillStyle = rng.pick(colors)
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
    ctx.fill()
    if (radius > 1.1 * k) halo(ctx, x, y, 6 * k, '#81aaff6b')
  }
  ctx.globalAlpha = 1
  for (const [u, v, size] of [
    [0.06, 0.36, 7],
    [0.25, 0.236, 5],
    [0.37, 0.535, 8],
    [0.545, 0.14, 6],
    [0.895, 0.224, 7],
    [0.71, 0.69, 6],
    [0.94, 0.76, 9],
    [0.285, 0.885, 5],
    [0.12, 0.84, 4],
    [0.492, 0.816, 5],
    [0.78, 0.51, 5],
    [0.61, 0.62, 4],
  ]) {
    halo(ctx, u * w, v * h, size * k * 3, '#849bff7d')
    glint(ctx, u * w, v * h, size * k, '#ebf3ff')
  }
  for (const [u, v, length] of [
    [0.16, 0.27, 130],
    [0.9, 0.68, 94],
    [0.62, 0.8, 53],
    [0.33, 0.16, 39],
  ]) {
    ctx.save()
    ctx.translate(u * w, v * h)
    ctx.rotate(-0.43)
    const streak = ctx.createLinearGradient(0, 0, length * k, 0)
    streak.addColorStop(0, '#9fd4ffe6')
    streak.addColorStop(0.14, '#80c6ff6e')
    streak.addColorStop(1, '#79a7ff00')
    ctx.fillStyle = streak
    ctx.beginPath()
    ctx.moveTo(0, -k)
    ctx.lineTo(length * k, 0)
    ctx.lineTo(0, k)
    ctx.fill()
    halo(ctx, 0, 0, 7 * k, '#a7dfff8c')
    ctx.restore()
  }
}
