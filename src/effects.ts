import type { Plan } from './construction'
import { halo, glint } from './sky'
import { canRoute, missing, type Building } from './sim'
import { machines, type Direction } from './catalog'
import { smoothBends } from './belts'
import { sizeOf } from './terrain'
import type { Siege } from './battle'
import type { Globe } from './planet'

const fx = document.querySelector<HTMLCanvasElement>('#fx')!
const ctx = fx.getContext('2d')!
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
export function resizeEffects() {
  const density = Math.min(devicePixelRatio, 2)
  fx.width = innerWidth * density
  fx.height = innerHeight * density
  ctx.setTransform(density, 0, 0, density, 0, 0)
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

type Point = { x: number; y: number }
type Routing = { supplier?: Building; cursor?: Point; stroke: Direction[]; drawing: boolean }
const tags: (Point & { width: number; site: Building })[] = []

// A stroke can begin and end on a label as well as a machine.
export function beltPort(x: number, y: number) {
  return tags.find((tag) => Math.abs(x - tag.x) <= tag.width / 2 && Math.abs(y - tag.y) <= 10)?.site
}

function drawPorts(view: Globe, { supplier, cursor, stroke, drawing }: Routing, time: number) {
  const pointer = cursor && view.pick(cursor.x, cursor.y)
  const hover = cursor && (beltPort(cursor.x, cursor.y) ?? pointer?.building)
  tags.length = 0
  ctx.save()
  if (supplier && (drawing || stroke.length)) {
    const tip = stroke.at(-1)
    const target = hover !== supplier ? hover : undefined
    const dest = target?.at ?? ((drawing && pointer?.at) || tip)
    if (dest) {
      ctx.beginPath()
      let visible = false
      for (const p of view.beltPreview(supplier, dest, smoothBends(supplier.at, stroke, dest))) {
        if (p) {
          if (visible) ctx.lineTo(p.x, p.y)
          else ctx.moveTo(p.x, p.y)
        }
        visible = !!p
      }
      ctx.save()
      ctx.lineWidth = 4
      ctx.strokeStyle = '#091936ae'
      ctx.stroke()
      ctx.setLineDash([6, 5])
      ctx.lineDashOffset = -time * 28
      ctx.lineWidth = 3
      ctx.strokeStyle = !target ? '#fff1aa' : canRoute(supplier, target) ? '#74ffcd' : '#ff7772'
      ctx.stroke()
      ctx.restore()
    }
    if (tip && !drawing) {
      const p = view.screen(tip, 0.013)
      if (p) {
        halo(ctx, p.x, p.y, 17, '#ffe074ab')
        ctx.beginPath()
        ctx.arc(p.x, p.y, 5, 0, tau)
        ctx.fillStyle = '#ffdc73'
        ctx.fill()
        ctx.strokeStyle = '#13233b'
        ctx.lineWidth = 2
        ctx.stroke()
      }
    }
  }
  ctx.font = '800 12px "Nunito Variable", sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const ports = view.colony.sites.flatMap((site) => {
    const active = site === supplier
    if (!active && !(supplier ? canRoute(supplier, site) : machines[site.kind].output)) return []
    const p = view.screen(site.at, sizeOf(site.kind))
    if (!p) return []
    return [{ site, active, ...p, radius: Math.max(10, view.radius * sizeOf(site.kind) * 1.5) }]
  })
  // Prioritize the selected port and the one under the cursor in dense layouts.
  const rank = (site: Building) => (site === hover ? 2 : site === supplier ? 1 : 0)
  ports.sort((a, b) => rank(b.site) - rank(a.site))
  for (const { site, x, y, radius, active } of ports) {
    const color = active ? '#ffca52' : supplier ? '#70ffcb' : site.target === null ? '#ffe18a' : '#a9dbff'
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, tau)
    ctx.lineWidth = 3.5
    ctx.strokeStyle = '#0a1a39da'
    ctx.stroke()
    ctx.lineWidth = site === hover ? 2.8 : 1.6
    ctx.strokeStyle = color
    ctx.stroke()

    const text = machines[site.kind].name
    const width = Math.ceil(ctx.measureText(text).width) + 15
    for (const side of [-1, 1]) {
      const cy = y + side * (radius + 14)
      if (tags.some((t) => Math.abs(t.x - x) < (width + t.width) / 2 + 4 && Math.abs(cy - t.y) < 23)) continue
      if (
        ports.some(
          (p) =>
            p.site !== site && Math.abs(p.x - x) < width / 2 + p.radius && Math.abs(p.y - cy) < 11 + p.radius,
        )
      )
        continue
      tags.push({ site, x, y: cy, width })
      ctx.beginPath()
      ctx.roundRect(x - width / 2, cy - 10, width, 20, 8)
      ctx.fillStyle = site === hover ? color : '#0a1937ef'
      ctx.fill()
      ctx.lineWidth = 1
      ctx.strokeStyle = color
      ctx.stroke()
      ctx.fillStyle = site === hover ? '#142442' : '#fffbed'
      ctx.fillText(text, x, cy + 0.5)
      break
    }
  }
  ctx.restore()
}

function drawWarnings(view: Globe) {
  for (const site of view.colony.sites) {
    if (!machines[site.kind].output) continue
    const idle = site.target === null
    if (!idle && (site.importStock || !missing(view.colony, site).length)) continue
    const p = view.screen(site.at, sizeOf(site.kind))
    if (!p) continue
    const r = Math.max(8, view.radius * sizeOf(site.kind) * 1.3)
    ctx.save()
    ctx.translate(p.x + r * 0.82, p.y - r * 0.82)
    ctx.fillStyle = idle ? '#ffda74' : '#ff9468'
    ctx.strokeStyle = '#322e48'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.arc(0, 0, idle ? 4 : 6, 0, tau)
    ctx.fill()
    ctx.stroke()
    if (!idle) {
      ctx.fillStyle = '#191d35'
      ctx.font = '1000 11px "Nunito Variable"'
      ctx.textAlign = 'center'
      ctx.fillText('!', 0, 4)
    }
    ctx.restore()
  }
}

export interface ConstructionOverlay {
  dots: Direction[]
  plan?: Plan
  row?: boolean
}

function drawConstruction(view: Globe, { dots, plan, row }: ConstructionOverlay) {
  ctx.save()
  const outline = '#0a213cdd'
  const mint = '#85ffdb'
  // Only draw the nearby district. A dark rim keeps the lights legible
  // against both pale beaches and forest shadows.
  ctx.lineWidth = 1.4
  ctx.strokeStyle = outline
  ctx.fillStyle = '#b7ffe6cf'
  for (const at of dots) {
    const p = view.screen(at, 0.008)
    if (!p) continue
    ctx.beginPath()
    ctx.arc(p.x, p.y, Math.max(2, Math.min(3, view.radius * 0.011)), 0, tau)
    ctx.fill()
    ctx.stroke()
  }
  if (plan) {
    const size = Math.max(6, view.radius * sizeOf(plan.kind) * 1.43)
    let prev = plan.anchor && view.screen(plan.anchor.at, 0.015)
    for (const lot of plan.lots) {
      const p = view.screen(lot.at, 0.015)
      if (p) {
        const color = lot.error ? '#ff8984' : mint
        if (prev) {
          ctx.beginPath()
          const angle = Math.atan2(p.y - prev.y, p.x - prev.x)
          const dx = Math.cos(angle) * size,
            dy = Math.sin(angle) * size
          ctx.moveTo(prev.x + dx, prev.y + dy)
          ctx.lineTo(p.x - dx, p.y - dy)
          ctx.setLineDash([3, 3])
          ctx.strokeStyle = color
          ctx.lineWidth = 2
          ctx.stroke()
          ctx.setLineDash([])
        }
        ctx.beginPath()
        ctx.arc(p.x, p.y, size, 0, tau)
        if (lot.error) {
          const d = size * 0.46
          ctx.moveTo(p.x - d, p.y - d)
          ctx.lineTo(p.x + d, p.y + d)
          ctx.moveTo(p.x - d, p.y + d)
          ctx.lineTo(p.x + d, p.y - d)
        }
        ctx.lineWidth = 3.8
        ctx.strokeStyle = outline
        ctx.stroke()
        ctx.lineWidth = row || plan.pole ? 2 : 1.5
        ctx.strokeStyle = color
        ctx.stroke()
      }
      prev = p
    }
  }
  ctx.restore()
}

export function paintFX(
  t: number,
  dt: number,
  v: Globe,
  b?: Siege,
  aim?: number,
  routing?: Routing,
  construction?: ConstructionOverlay,
) {
  ctx.clearRect(0, 0, innerWidth, innerHeight)
  if (!routing) tags.length = 0
  if (b) drawCombat(b, v, aim)
  else if (!document.getElementById('hud')!.hidden) {
    if (routing) drawPorts(v, routing, t)
    else if (construction) drawConstruction(v, construction)
    else drawWarnings(v)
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
}
