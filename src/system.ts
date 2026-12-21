import './system.css'
import { Quaternion } from 'three'
import { art, icon } from './art'
import { realms } from './catalog'
import type { Globe } from './planet'
import { $, btn, item, num, planetName } from './screens'
import type { Game } from './sim'
import { glint, halo } from './sky'

const tau = Math.PI * 2
const clamp = (t: number) => Math.min(1, Math.max(0, t))
const smooth = (t: number) => t * t * (3 - 2 * t)

// The first five worlds have deliberately spaced phases so the player can
// read every name at a glance. Later seeds extend the system outwards.
function systemScale(count: number) {
  return 1 / Math.min(1.48, 1 + 0.16 * Math.max(0, count - 5))
}
function orbit(i: number, w: number, h: number, count: number) {
  const portrait = w < h
  const small = h < 520
  const phase = portrait ? [3.14, 0.78, -0.84, 2.14, -1.95] : [3.34, 0.4, -0.79, 2.42, -2.14]
  const fit = systemScale(count)
  const scale = (i < 5 ? (portrait ? 0.52 + i * 0.115 : 0.36 + i * 0.16) : 1 + 0.16 * (i - 4)) * fit
  const rx = w * (portrait ? 0.37 : 0.414) * scale
  const ry = h * (small ? 0.33 : portrait ? 0.34 : 0.37) * scale
  const angle = phase[i] ?? [0, -1.23, 3.14, 0.91, -2.61, 2.14][(i - 5) % 6]
  const size = Math.max(
    39,
    Math.min(w * (portrait ? 0.18 : 0.117), h * (small ? 0.15 : portrait ? 0.121 : 0.178), 195) *
      fit *
      ([1.02, 0.92, 1, 0.88, 0.95][i] ?? 0.8),
  )
  return { rx, ry, x: rx * Math.cos(angle), y: ry * Math.sin(angle), size }
}
function sun(ctx: CanvasRenderingContext2D, r: number, time: number) {
  ctx.save()
  ctx.rotate(time * 0.048)
  halo(ctx, 0, 0, r * 3.9, '#ff853154')
  halo(ctx, 0, 0, r * 2.15, '#ff9636cd')
  for (let i = 0; i < 32; i++) {
    ctx.rotate(tau / 32)
    const end = r * (1.17 + 0.08 * Math.sin(time * 1.6 + i * 3.4) + (i % 4 === 0 ? 0.19 : 0))
    ctx.fillStyle = i % 2 ? '#ff8b38ae' : '#ffce67'
    ctx.beginPath()
    ctx.moveTo(-r * 0.13, r * 0.95)
    ctx.quadraticCurveTo(-r * 0.02, r * 1.08, r * 0.05, end)
    ctx.lineTo(r * 0.12, r * 0.96)
    ctx.fill()
  }
  const core = ctx.createRadialGradient(-r * 0.26, -r * 0.3, 0, 0, 0, r)
  core.addColorStop(0, '#ffffe4')
  core.addColorStop(0.6, '#ffe773')
  core.addColorStop(0.94, '#ffb42b')
  core.addColorStop(1, '#ffef9f')
  ctx.beginPath()
  ctx.arc(0, 0, r, 0, tau)
  ctx.fillStyle = core
  ctx.fill()
  for (let i = 0; i < 9; i++) {
    ctx.rotate(2.4)
    glint(ctx, r * (1.4 + (i % 3) * 0.28), 0, r * (0.06 + 0.05 * Math.sin(i + time * 2)), '#fff2a1')
  }
  ctx.restore()
}

export class StarSystem {
  private root = $('system')
  private canvas = $('orbits') as HTMLCanvasElement
  private ctx = this.canvas.getContext('2d')!
  private world = $('world')
  private planets: HTMLElement[] = []
  private portraits = new WeakMap<Game['planets'][number], HTMLCanvasElement>()
  private phase = 0
  private leaving = false
  private focus = 0
  private selection?: number
  private angle = new Quaternion()
  private backdrop = new Quaternion()
  private reduced = matchMedia('(prefers-reduced-motion: reduce)')
  private offset = { x: 0, y: 0 }
  private drag?: { x: number; y: number; left: number; top: number }
  private touches = new Map<number, PointerEvent>()
  private pinch = 0
  private moved = false
  get active() {
    return !this.root.hidden
  }
  get ready() {
    return this.active && this.leaving && this.phase === 1
  }
  get sky() {
    return this.backdrop
  }
  constructor(
    private view: Globe,
    private choose: (id: number) => void,
  ) {
    const zoom = (target: EventTarget | null) => {
      if (!this.ready) return
      const id = (target as Element)?.closest<HTMLElement>('[data-world]')?.dataset.world
      this.choose(id === undefined ? this.focus : Number(id))
    }
    this.root.onwheel = (e) => {
      e.preventDefault()
      if (e.deltaY < 0) zoom(e.target)
    }
    this.root.onpointerdown = (e) => {
      if (!this.ready) return
      if (!this.touches.size) {
        this.moved = false
        this.drag = { x: e.clientX, y: e.clientY, left: this.offset.x, top: this.offset.y }
      }
      this.touches.set(e.pointerId, e)
      if (this.touches.size === 2) this.pinch = this.span()
    }
    this.root.onpointermove = (e) => {
      if (!this.touches.has(e.pointerId)) return
      this.touches.set(e.pointerId, e)
      if (this.touches.size === 2) {
        this.moved = true
        if (this.span() > this.pinch * 1.2) zoom(null)
      } else if (this.drag && this.planets.length > 8) {
        const { x, y, left, top } = this.drag
        if (Math.hypot(e.clientX - x, e.clientY - y) > 6) {
          this.moved = true
          this.root.setPointerCapture(e.pointerId)
          this.offset.x = left + e.clientX - x
          this.offset.y = top + e.clientY - y
        }
      }
    }
    this.root.onpointerup =
      this.root.onpointercancel =
      this.root.onlostpointercapture =
        (e) => {
          this.touches.delete(e.pointerId)
          this.drag = undefined
        }
    this.root.onclick = (e) => {
      if (!this.ready || (this.moved && e.detail)) e.stopPropagation()
    }
  }
  private span() {
    const [a, b] = this.touches.values()
    return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
  }
  open(g: Game) {
    this.view.camera.stop()
    this.angle.copy(this.view.camera.quaternion)
    this.backdrop.copy(this.angle)
    this.focus = g.here
    this.offset = { x: 0, y: 0 }
    if (this.focus > 7) {
      const orbiting = orbit(this.focus, innerWidth, innerHeight, g.planets.length)
      this.offset = { x: -orbiting.x, y: -orbiting.y }
    }
    this.leaving = true
    this.selection = undefined
    this.moved = false
    this.touches.clear()
    this.root.hidden = false
    $('hud').hidden = true
    this.portraits.set(g.planets[g.here], this.view.portrait())
    this.populate(g)
    this.draw(g, 0, 0)
  }
  populate(g: Game) {
    $('worlds').innerHTML = Array.from({ length: Math.max(realms.length, g.planets.length) }, (_, id) => {
      const r = realms[g.planets[id]?.climate ?? id]
      const status =
        id === g.here
          ? 'Here'
          : g.planets[id]
            ? 'Visit'
            : id === g.planets.length
              ? item('wisp', r.cost)
              : icon('LockKeyhole')
      return (
        '<button data-world="' +
        id +
        '" data-do="world-' +
        id +
        '" aria-label="' +
        planetName(id) +
        '" class="' +
        (id === g.here ? 'here' : '') +
        '"><img alt="" src="./worlds/' +
        r.name +
        '.webp"><span>' +
        planetName(id) +
        '<small>' +
        status +
        '</small></span></button>'
      )
    }).join('')
    this.planets = Array.from($('worlds').children) as HTMLElement[]
    for (const [id, world] of g.planets.entries()) {
      const portrait = this.portraits.get(world)
      if (portrait) this.planets[id].querySelector('img')!.replaceWith(portrait)
    }
    $('systemBar').innerHTML =
      '<h2>' +
      art('map') +
      'Aurora system</h2><span>' +
      art('wisp') +
      '<b id="fleet"></b>' +
      btn('world-' + g.here, icon('X'), 'round') +
      '</span>'
    $('systemBar').querySelector('button')!.ariaLabel = 'Return to ' + planetName(g.here)
    this.update(g)
  }
  select(g: Game, id: number) {
    this.selection = this.selection === id ? undefined : id
    this.update(g)
  }
  update(g: Game) {
    $('fleet').textContent = num(g.bag.wisp)
    if (!this.leaving) return
    const id = this.selection
    let content = ''
    this.planets.forEach((b, i) => b.classList.toggle('selected', i === id))
    if (id === undefined) {
      content =
        g.planets.length >= realms.length
          ? btn('garden', 'Grow a planet ' + item('seed', 5), 'primary')
          : 'Choose a planet to visit or settle'
      if (g.planets.length > 8) content = 'Drag to explore · ' + content
    } else {
      const r = realms[id]
      const locked = id > g.planets.length
      const short = r.cost - g.bag.wisp
      content =
        '<section>' +
        r.name +
        '<small>' +
        r.bonus +
        '</small></section>' +
        (locked
          ? 'Settle ' + planetName(g.planets.length) + ' first'
          : short > 0
            ? 'Need ' + item('wisp', short) + ' more'
            : btn('settle-' + id, 'Settle ' + item('wisp', r.cost), 'primary')) +
        btn('world-' + id, icon('X'), 'close')
    }
    const bar = $('approach')
    if (bar.dataset.content !== content) {
      bar.dataset.content = content
      bar.innerHTML = content
      bar.classList.toggle('chosen-world', id !== undefined)
    }
  }
  land(g: Game) {
    this.leaving = false
    this.focus = g.here
    if (this.focus > 7) {
      const { x, y } = orbit(this.focus, innerWidth, innerHeight, g.planets.length)
      if (Math.abs(x + this.offset.x) > innerWidth / 2 || Math.abs(y + this.offset.y) > innerHeight / 2)
        this.offset = { x: -x, y: -y }
    }
    this.touches.clear()
    this.drag = undefined
    this.view.camera.resetZoom()
    this.root.inert = true
  }
  draw(g: Game, t: number, dt: number) {
    this.phase = clamp(
      this.phase + ((this.leaving ? 1 : -1) * Math.min(0.11, dt)) / (this.reduced.matches ? 0.12 : 0.92),
    )
    if (!this.leaving && !this.phase) {
      this.root.hidden = true
      this.world.style.removeProperty('transform')
      this.world.style.removeProperty('opacity')
      $('hud').hidden = false
      return
    }
    const progress = smooth(this.phase)
    this.backdrop.slerpQuaternions(this.view.camera.quaternion, this.angle, progress)
    this.root.inert = !this.ready
    this.root.style.opacity = String(smooth(clamp((this.phase - 0.2) / 0.72)))
    const w = innerWidth,
      h = innerHeight
    const density = Math.min(2, devicePixelRatio)
    if (this.canvas.width !== Math.round(w * density) || this.canvas.height !== Math.round(h * density)) {
      this.canvas.width = Math.round(w * density)
      this.canvas.height = Math.round(h * density)
    }
    const ctx = this.ctx
    ctx.setTransform(density, 0, 0, density, 0, 0)
    ctx.clearRect(0, 0, w, h)
    const outer = orbit(this.planets.length - 1, w, h, this.planets.length)
    const bounded = (n: number, r: number) => Math.max(-r, Math.min(r, n))
    this.offset.x = bounded(this.offset.x, outer.rx)
    this.offset.y = bounded(this.offset.y, outer.ry)
    const centerX = w / 2 + this.offset.x
    const centerY = h * 0.476 + this.offset.y
    ctx.translate(centerX, centerY)
    const time = this.reduced.matches ? 0 : t
    const fade = smooth(clamp((this.phase - 0.76) / 0.22))
    for (const [id, b] of this.planets.entries()) {
      const { x, y, rx, ry, size } = orbit(id, w, h, this.planets.length)
      const lit = this.selection === id || (this.selection === undefined && id === g.here)
      ctx.lineWidth = lit ? 1.6 : 1
      ctx.strokeStyle = lit ? '#94ffdf98' : '#9cbff952'
      ctx.beginPath()
      ctx.ellipse(0, 0, rx, ry, 0, 0, tau)
      ctx.stroke()
      const a = id * 4.85 + time * (0.17 - 0.016 * Math.min(id, 5))
      for (let i = 0; i < 14; i++) {
        ctx.fillStyle = lit ? '#93ffda' : '#bbe3ff'
        ctx.globalAlpha = 1 - i / 14
        ctx.beginPath()
        ctx.arc(rx * Math.cos(a - i * 0.008), ry * Math.sin(a - i * 0.008), i ? 1 : 2.6, 0, tau)
        ctx.fill()
      }
      ctx.globalAlpha = 1
      // Orbiting pinpoints mark the player's settlements even at a distance.
      if (g.planets[id]) {
        const a = time * 0.75 + id * 2.7
        const sx = x + 0.61 * size * Math.cos(a),
          sy = y + 0.6 * size * Math.sin(a)
        halo(ctx, sx, sy, 11, '#4ef4ce')
        glint(ctx, sx, sy, 5, '#e0fffd')
      }
      b.style.width = size + 'px'
      b.style.left = centerX + x + 'px'
      b.style.top = centerY + y + 'px'
      const edge = 64
      b.style.setProperty(
        '--shift',
        Math.max(0, edge - centerX - x) + Math.min(0, w - edge - centerX - x) + 'px',
      )
      b.style.opacity = String(id === this.focus ? fade : 1)
      if (id === this.focus) {
        const scale = 1 + (size / (2 * this.view.radius) - 1) * progress
        this.world.style.transform =
          'translate(' +
          (centerX + x - this.view.center.x) * progress +
          'px,' +
          (centerY + y - this.view.center.y) * progress +
          'px) scale(' +
          scale +
          ')'
        this.world.style.opacity = String(1 - fade)
      }
    }
    sun(ctx, Math.min(w * 0.06, h * 0.064, 85) * systemScale(this.planets.length), time)
  }
}
