import { halo, sky, glint } from './sky'
import { missing } from './sim'
import type { Siege } from './battle'
import type { Globe } from './planet'

const fx = document.querySelector<HTMLCanvasElement>('#fx')!
const ctx = fx.getContext('2d')!
const bg = document.querySelector<HTMLCanvasElement>('#sky')!
const backdrop = bg.getContext('2d')!
const tau = Math.PI * 2
const bits: { x: number; y: number; vx: number; vy: number; life: number; color: string }[] = []
const sparks: { x: number; y: number; label: string; color: string; life: number }[] = []
export function floating(x: number, y: number, label: string, color: string) {
  sparks.push({ x, y, label, color, life: 1.2 })
}

export function burst(x: number, y: number, color = '#ffde77', n = 16) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * tau,
      speed = 36 + Math.random() * 79
    bits.push({
      x,
      y,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      life: 0.45 + Math.random() * 0.4,
      color,
    })
  }
}
export function resizeSky() {
  const density = Math.min(devicePixelRatio, 2)
  for (const canvas of [fx, bg]) {
    canvas.width = innerWidth * density
    canvas.height = innerHeight * density
    canvas.getContext('2d')!.setTransform(density, 0, 0, density, 0, 0)
  }
  sky(backdrop, innerWidth, innerHeight)
}

function drawCombat(s: Siege, view: Globe, aim?: number) {
  const { center, radius: r } = view
  ctx.save()
  ctx.translate(center.x, center.y)
  const unit = Math.max(0.65, r / 182)
  const radius = r * 1.14
  ctx.beginPath()
  ctx.arc(0, 0, radius, 0, tau)
  ctx.strokeStyle = '#9affdbc9'
  ctx.lineWidth = 2
  ctx.stroke()
  if (aim !== undefined) {
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.arc(0, 0, r * 2.35, aim - 0.65, aim + 0.65)
    const grad = ctx.createRadialGradient(0, 0, r, 0, 0, r * 2.35)
    grad.addColorStop(0, '#83ffcc11')
    grad.addColorStop(0.24, '#95ffde50')
    grad.addColorStop(1, '#64ffe400')
    ctx.fillStyle = grad
    ctx.fill()
  }
  if (s.cooldown > 8.35) {
    ctx.beginPath()
    ctx.arc(0, 0, (1 + (9 - s.cooldown) * 2) * r, 0, tau)
    ctx.strokeStyle = '#8cffe488'
    ctx.lineWidth = 7
    ctx.stroke()
  }
  for (const b of s.blight) {
    const x = Math.cos(b.angle) * b.distance * r,
      y = Math.sin(b.angle) * b.distance * r
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(unit, unit)
    halo(ctx, 0, 0, 49, '#ff247fb3')
    ctx.rotate(s.timer * 1.5)
    ctx.beginPath()
    for (let j = 0; j < 20; j++) {
      const len = (j % 2 ? 12 : 21) * (b.max >= 5 ? 1.27 : 1)
      ctx.lineTo(Math.cos((j * tau) / 20) * len, Math.sin((j * tau) / 20) * len)
    }
    ctx.closePath()
    ctx.fillStyle = b.flash > 0 ? '#fff' : '#391451'
    ctx.strokeStyle = '#ff5ea1'
    ctx.lineWidth = 2
    ctx.fill()
    ctx.stroke()
    ctx.rotate(-s.timer * 1.5)
    ctx.fillStyle = '#ff6c9d'
    ctx.beginPath()
    ctx.ellipse(0, 0, 10, 6, 0, 0, tau)
    ctx.fill()
    ctx.fillStyle = '#200c42'
    ctx.beginPath()
    ctx.arc(0, 0, 4, 0, tau)
    ctx.fill()
    if (b.hp < b.max) {
      ctx.fillStyle = '#fe94be'
      ctx.fillRect(-15, -29, (30 * b.hp) / b.max, 3)
    }
    ctx.restore()
  }
  for (const b of s.beams) {
    ctx.save()
    ctx.rotate(b.a)
    ctx.shadowColor = '#69ffb9'
    ctx.shadowBlur = 15
    ctx.fillStyle = '#e7ffd1'
    ctx.fillRect(radius, -2, b.distance * r - radius, 4)
    glint(ctx, b.distance * r, 0, 35, '#fff')
    ctx.restore()
  }
  for (let i = 0; i < 5; i++) {
    const a = aim === undefined ? s.timer * 0.74 + (i * tau) / 5 : aim + (i - 2) * 0.19
    const x = Math.cos(a) * radius,
      y = Math.sin(a) * radius
    halo(ctx, x, y, 27 * unit, '#54ffbb')
    ctx.beginPath()
    ctx.arc(x, y, 7.5 * unit, 0, tau)
    ctx.fillStyle = '#cffff0'
    ctx.fill()
  }
  ctx.restore()
}

export function paintFX(t: number, dt: number, v: Globe, b?: Siege, aim?: number) {
  ctx.clearRect(0, 0, innerWidth, innerHeight)
  if (b) drawCombat(b, v, aim)
  else if (!document.getElementById('hud')!.hidden) {
    for (const site of v.colony.sites) {
      if (site.importStock || !missing(v.colony, site).length) continue
      const p = v.screen(site.at, 0.18)
      if (!p) continue
      ctx.save()
      ctx.translate(p.x, p.y - Math.max(20, v.radius * 0.16) + 2 * Math.sin(t * 4))
      ctx.fillStyle = '#ffcb55'
      ctx.strokeStyle = '#372746'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(0, 0, 10, 0, tau)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = '#2d1834'
      ctx.font = '1000 17px "Nunito Variable"'
      ctx.textAlign = 'center'
      ctx.fillText('!', 0, 6)
      ctx.restore()
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const spark = sparks[i]
      spark.life -= dt
      spark.y -= dt * 37
      if (spark.life <= 0) {
        sparks.splice(i, 1)
        continue
      }
      ctx.save()
      ctx.font = '1000 18px "Nunito Variable"'
      ctx.textAlign = 'center'
      ctx.fillStyle = spark.color
      ctx.strokeStyle = '#0c163a'
      ctx.lineWidth = 4
      ctx.globalAlpha = Math.min(1, spark.life * 2)
      ctx.strokeText(spark.label, spark.x, spark.y)
      ctx.fillText(spark.label, spark.x, spark.y)
      ctx.restore()
    }
  }
  for (let i = bits.length - 1; i >= 0; i--) {
    const bit = bits[i]
    bit.x += bit.vx * dt
    bit.y += bit.vy * dt
    bit.vy += 86 * dt
    bit.life -= dt
    if (bit.life <= 0) {
      bits.splice(i, 1)
      continue
    }
    glint(ctx, bit.x, bit.y, bit.life * 12, bit.color)
  }
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    for (let i = 0; i < 20; i++) {
      const x = ((0.071 + i * 0.627) % 1) * innerWidth
      if (Math.abs(x - innerWidth / 2) < v.radius * 1.2) continue
      glint(ctx, x, ((0.21 + i * 0.239) % 1) * innerHeight, 2 + Math.cos(t * 1.6 + i) * 2, '#ceddff')
    }
  }
}
