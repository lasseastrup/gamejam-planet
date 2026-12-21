import './system.css'
import { Quaternion } from 'three'
import { art, icon } from './art'
import { realms } from './catalog'
import { Globe } from './planet'
import { Flight, layout, smooth, type Layout } from './flight'
import { Orrery } from './star'
import { $, btn, item, num, planetName } from './screens'
import { colony, type Game } from './sim'
import type { WorldData } from './generate'

const clamp = (t: number) => Math.min(1, Math.max(0, t))
export class StarSystem {
  private root = $('system')
  private course = new Flight()
  private orbits = new Orrery()
  private layout!: Layout
  private globes = new Map<number, Globe>()
  private worker?: Worker
  private planets: HTMLElement[] = []
  private lean = { x: 0, y: 0 }
  private initial = { x: 0, y: 0 }
  private closingTo?: Quaternion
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
        this.initial = { ...this.lean }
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
      } else if (this.drag) {
        const { x, y, left, top } = this.drag
        if (Math.hypot(e.clientX - x, e.clientY - y) > 6) {
          this.moved = true
          this.root.setPointerCapture(e.pointerId)
          if (this.planets.length > 8) {
            this.offset.x = left + e.clientX - x
            this.offset.y = top + e.clientY - y
          } else {
            this.lean.x = Math.max(
              -0.34,
              Math.min(0.34, this.initial.x - ((e.clientX - x) * 1.5) / innerWidth),
            )
            this.lean.y = Math.max(
              -0.23,
              Math.min(0.23, this.initial.y - ((e.clientY - y) * 1.3) / innerHeight),
            )
          }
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
  prime(g: Game) {
    this.worker?.terminate()
    for (const body of this.globes.values()) if (body !== this.view) body.dispose()
    this.globes.clear()
    this.globes.set(g.here, this.view)
    // Keep the five primary worlds ready for travel. The worker transfers
    // generated vertex data, never rendered frames.
    const build = (id: number, data?: WorldData) => {
      if (this.globes.has(id)) return
      const body = new Globe(this.view.canvas, this.view)
      body.load(g.planets[id] ?? colony(id), this.view.quality, data, true)
      this.globes.set(id, body)
    }
    const ids = Array.from({ length: Math.max(realms.length, g.planets.length) }, (_, id) => id).filter(
      (i) => i !== g.here,
    )
    const fallback = () => {
      this.worker?.terminate()
      this.worker = undefined
      for (const id of ids) build(id)
    }
    try {
      const worker = (this.worker = new Worker(new URL('./world.worker.ts', import.meta.url), {
        type: 'module',
      }))
      worker.onmessage = ({ data: { id, world } }) => {
        if (this.worker !== worker) return
        build(id, world)
        if (id === ids.at(-1)) {
          worker.terminate()
          this.worker = undefined
        }
      }
      worker.onerror = () => {
        if (this.worker === worker) fallback()
      }
      for (const id of ids) {
        const { climate, seed } = g.planets[id] ?? colony(id)
        worker.postMessage({ id, climate, seed, bake: this.view.quality === 'low' })
      }
    } catch {
      fallback()
    }
  }
  planet(id: number) {
    return this.globes.get(id)?.colony
  }
  resize() {
    this.view.resize(this.active)
    if (!this.active) return
    this.view.flightViewport()
    this.layout = layout(innerWidth, innerHeight, this.planets.length)
    this.orbits.arrange(this.layout)
  }
  open(g: Game) {
    this.view.camera.stop()
    this.lean = { x: 0, y: 0 }
    this.closingTo = undefined
    this.angle.copy(this.view.camera.quaternion)
    this.backdrop.copy(this.angle)
    this.focus = g.here
    this.offset = { x: 0, y: 0 }
    if (this.focus > 7) {
      const map = layout(innerWidth, innerHeight, g.planets.length)
      const point = map.paths[this.focus].center
      this.offset = {
        x: (-point.x * map.focal) / (map.depth - point.z),
        y: (point.y * map.focal) / (map.depth - point.z),
      }
    }
    this.leaving = true
    this.selection = undefined
    this.moved = false
    this.touches.clear()
    this.root.hidden = false
    $('hud').inert = true
    this.populate(g)
    this.root.inert = true
    this.root.style.opacity = '0'
  }
  populate(g: Game) {
    $('worlds').innerHTML = Array.from({ length: Math.max(realms.length, g.planets.length) }, (_, id) => {
      const r = realms[id]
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
        '"><span>' +
        planetName(id) +
        '<small>' +
        status +
        '</small></span></button>'
      )
    }).join('')
    this.planets = Array.from($('worlds').children) as HTMLElement[]
    this.resize()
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
          : 'Drag to orbit · Select a planet to visit or settle'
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
    this.selection = undefined
    let body = this.globes.get(g.here)
    if (!body) {
      // A freshly grown world is the only one without an orbit yet.
      body = new Globe(this.view.canvas, this.view)
      body.load(g.planets[g.here], this.view.quality, undefined, true)
      this.globes.set(g.here, body)
    }
    this.view = body
    this.view.resize(true)
    this.view.camera.resetZoom()
    this.closingTo = this.view.camera.quaternion.clone()
    this.touches.clear()
    this.drag = undefined
    this.root.inert = true
    return this.view
  }
  redirect(g: Game, outward: boolean) {
    if (!this.active || this.ready || this.leaving === outward) return
    this.leaving = outward
    // A landing commits the destination when it starts. Turning around
    // midway should show that world's status, even on first settlement.
    if (outward && this.closingTo) this.populate(g)
  }
  draw(g: Game, t: number, dt: number, partial: number) {
    const step = Math.min(0.12, dt) / (this.reduced.matches ? 0.16 : 1.16)
    // On a cold start, ease through the first part of the flight while
    // the worker finishes, before any neighbouring planets enter the frame.
    if (this.leaving && this.globes.size < this.planets.length)
      this.phase += (0.34 - this.phase) * (1 - Math.exp(-step / 0.34))
    else this.phase = clamp(this.phase + (this.leaving ? step : -step))
    if (!this.leaving && !this.phase) {
      this.root.hidden = true
      this.view.resize()
      $('hud').inert = false
      $('hud').hidden = false
      $('hud').style.removeProperty('opacity')
      return
    }
    const progress = smooth(this.phase)
    const system = this.layout
    const outer = system.paths.at(-1)!
    const bound = (a: number, r: number) => Math.max(-r, Math.min(r, a))
    this.offset.x = bound(this.offset.x, (outer.rx * system.focal) / system.depth)
    this.offset.y = bound(this.offset.y, (outer.ry * system.focal) / system.depth)
    const { camera } = this.course
    const focal = this.course.frame(
      system,
      this.focus,
      this.view.camera,
      this.view.center.y,
      progress,
      this.lean.x,
      this.lean.y,
      this.offset,
    )
    this.backdrop.copy(this.angle)
    if (this.closingTo) this.backdrop.slerp(this.closingTo, 1 - progress)
    this.backdrop.multiply(camera.quaternion)
    const guides = smooth(clamp((this.phase - 0.45) / 0.48))
    const hud = $('hud')
    if (this.phase >= 0.34) hud.hidden = true
    else if (!this.leaving) hud.hidden = false
    hud.style.opacity = String(1 - smooth(clamp(this.phase / 0.34)))
    this.root.inert = !this.ready
    this.root.style.opacity = String(smooth(clamp((this.phase - 0.64) / 0.36)))
    this.orbits.update(
      system,
      this.selection ?? g.here,
      this.reduced.matches ? 0 : t,
      guides,
      this.course.spread,
    )
    const renderer = this.view.renderer
    renderer.autoClear = false
    renderer.clear()
    renderer.render(this.orbits.scene, camera)
    for (const [id, b] of this.planets.entries()) {
      const point = this.course.position(system.paths[id].center)
      const { x, y, radius, depth } = this.course.project(point, system, focal)
      const visible =
        depth > 0 &&
        x > -radius * 2 &&
        x < system.w + radius * 2 &&
        y > -radius * 2 &&
        y < system.h + radius * 2
      b.hidden = !visible
      const body = this.globes.get(id)
      if (!body || !visible) continue
      const local = this.course.relativeTo(point, body.camera.quaternion)
      const distant = id !== this.focus || (progress > 0.2 && radius < (body.soft ? 165 : 112))
      body.draw(t, dt, partial, local, distant, !!g.planets[id])
      const edge = 68
      b.style.width = 2 * radius + 'px'
      b.style.left = x + 'px'
      b.style.top = y + 'px'
      b.style.setProperty('--shift', Math.max(0, edge - x) + Math.min(0, system.w - edge - x) + 'px')
    }
    renderer.autoClear = true
  }
}
