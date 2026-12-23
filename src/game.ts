/** Everything, once a frame. */
import * as T from 'three'
import { FIRST_LIGHT, LOOP, Transport } from './core/clock'
import { Bus, type Happenings } from './core/events'
import { Governor } from './core/governor'
import { readSave, writeSave, type Save } from './core/save'
import { atOnce } from './core/slowly'
import { clamp, ease, lerp, smooth } from './core/util'
import { Album } from './play/album'
import { effects } from './play/effects'
import { Hand, type Trinket } from './play/hand'
import { Input } from './play/input'
import { Place } from './play/place'
import { Rig } from './play/rig'
import { Saucer } from './play/saucer'
import type { Thing } from './play/thing'
import type { Big } from './render/big'
import { guessTier } from './render/guess'
import { Living } from './render/living'
import { Pocket } from './render/pocket'
import { paintSky, starField } from './render/sky'
import { Stage } from './render/stage'
import { Sun } from './render/sun'
import { tierNames, tiers, type Tier, type TierName } from './render/tiers'
import { cast, type PlanetId } from './world/cast'
import type { WorldData } from './world/generate'
import { loadWorld } from './world/load'

/** Something that wants to be told about every frame. */
export interface Part {
  update(dt: number, time: number): void
}

/** How much bigger worlds are drawn on the map. */
const MAP = 4.1

export class Game {
  readonly stage: Stage
  readonly bus = new Bus()
  readonly song = new Transport()
  readonly places = new Map<PlanetId, Place>()
  readonly input: Input
  readonly saucer: Saucer
  readonly sun = new Sun()
  readonly parts = new Set<Part>()
  save: Save
  tier: Tier
  rig!: Rig
  hand!: Hand
  time = 0
  /** Slow motion. */
  pace = 1
  /** Somebody is leaning on the space bar. */
  rush = 1
  /** 1 things, 2 clouds and moons, 3 worlds. */
  power = 1
  /** How awake the sun is. */
  readonly aurora = { is: 0.28, to: 0.28 }
  towable = new Set<PlanetId>()
  onHaul: ((p: Place, to: T.Vector3, dt: number) => void) | null = null
  onRoll: ((what: Trinket, to: T.Vector3, dt: number) => void) | null = null
  /** Worlds that would rather not have visitors yet. */
  mayVisit: (p: Place) => boolean = () => true
  readonly album: Album
  readonly stars: ReturnType<typeof starField>
  /** Everything that is further out than anybody goes. */
  pocket: Pocket | null = null
  /** Worlds stay as big as they look on the map, however close the camera is. */
  grand = 0
  paused = false
  private lastDraw = 0
  /** Leave the picture size alone. */
  steady = false
  /** What was asked for when all this started. */
  readonly wish: TierName | 'auto'
  private readonly governor = new Governor()

  constructor(canvas: HTMLCanvasElement, o: { tier?: TierName; sky?: number } = {}) {
    this.save = readSave()
    this.wish = o.tier ?? this.save.options.tier
    this.tier = tiers[this.wish === 'auto' ? this.best() : this.wish]
    this.stage = new Stage(canvas, this.tier)
    this.input = new Input(canvas)
    this.saucer = new Saucer(this.tier.defines)
    this.saucer.paint(this.save.colour)
    const big = tierNames.indexOf(this.tier.name)
    this.stage.scene.background = paintSky(this.stage.renderer, o.sky ?? [512, 768, 1024, 2048, 4096][big])
    this.stars = starField(600, [3000, 5000, 7000, 9000, 12000][big])
    this.stage.scene.add(this.stars, this.sun, this.saucer.group, this.saucer.beam, this.saucer.dust)
    this.stage.sun.set(0, 0, 0)
    this.album = new Album(this)
    this.resize()
    addEventListener('resize', () => this.resize())
  }

  on<K extends keyof Happenings>(k: K, f: (e: Happenings[K]) => void) {
    return this.bus.on(k, f)
  }
  emit<K extends keyof Happenings>(k: K, e: Happenings[K]) {
    this.bus.emit(k, e)
  }

  resize() {
    this.stage.resize(innerWidth, innerHeight)
    // Nobody else is going to.
    if (this.paused) this.draw(1 / 60)
  }

  /** As much as this computer can manage, going by what happened last time. */
  private best(): TierName {
    const probe = document
      .createElement('canvas')
      .getContext('webgl2', { powerPreference: 'high-performance' })
    if (!probe) return 'A'
    const guess = guessTier(probe)
    probe.getExtension('WEBGL_lose_context')?.loseContext()
    const { rated } = this.save
    return rated && tierNames.indexOf(rated) < tierNames.indexOf(guess) ? rated : guess
  }

  /** The graphics card has given up. Ask for a bit less next time, even if somebody insisted. False if this is the least. */
  humbler() {
    const less = tierNames[tierNames.indexOf(this.tier.name) - 1]
    if (!less) return false
    this.save.rated = less
    if (this.save.options.tier !== 'auto') this.save.options.tier = less
    this.keep()
    return true
  }

  /** Make a world and hang it up. `first` gets to see what it is made of before anybody lives there. */
  async bring(id: PlanetId, first?: (data: WorldData) => Promise<unknown>) {
    const had = this.places.get(id)
    if (had) return had
    const data = await loadWorld(id, this.tier)
    await first?.(data)
    const L = new Living(data, this.tier)
    const at = this.save.moved[id]
    if (at) L.position.set(...at)
    const p = new Place(this, L)
    p.secret = id === 'mo'
    this.places.set(id, p)
    this.stage.scene.add(L.view.root)
    this.stage.addAir(L.view)
    this.stage.occluders.push({ center: L.position, radius: cast[id].scale })
    L.phase = FIRST_LIGHT
    if (!this.rig) {
      this.rig = new Rig(this, p)
      this.hand = new Hand(this)
      effects(this)
    }
    return p
  }
  get place() {
    return this.rig.place
  }
  /** Make the edges of everything, a stitch at a time. They stay out of sight until it is time. */
  readonly sewing = this.stitches()
  private *stitches(): Generator<void> {
    const p = new Pocket(this.stars)
    yield* p.build(this.stage.scene.background as T.CubeTexture, this.tier)
    this.stage.scene.add(p.group)
    this.pocket = p
  }
  /** The edges of everything, with whatever is still missing done at once. */
  sew() {
    if (!this.pocket) atOnce(this.sewing)
    return this.pocket!
  }

  // ---------------------------------------------------------------- getting about

  visit(p: Place) {
    if (this.rig.travelling || this.rig.locked) return
    if (!this.mayVisit(p)) return
    this.rig.zoom.k = 30
    this.rig.go(p)
  }
  enterNearest() {
    const h = this.hand.hover
    if (h.kind === 'world') return this.visit(h.place)
    let best = this.place,
      gap = 9e9
    const s = new T.Vector3()
    for (const p of this.places.values()) {
      if (p.secret || !p.living.view.root.visible) continue
      this.stage.project(p.position, s)
      const d = Math.hypot(s.x * 2 - 1 - this.input.pointer.x, s.y * 2 - 1 - this.input.pointer.y)
      if (s.z > 0 && d < gap) {
        gap = d
        best = p
      }
    }
    this.visit(best)
  }
  canTow(p: Place) {
    return this.power >= 3 && this.towable.has(p.id)
  }
  haul(p: Place | Trinket, to: T.Vector3, dt: number) {
    if (!('things' in p)) this.onRoll?.(p, to, dt)
    else if (this.onHaul) this.onHaul(p, to, dt)
    else {
      p.position.x = lerp(p.position.x, to.x, ease(6, dt))
      p.position.z = lerp(p.position.z, to.z, ease(6, dt))
    }
  }

  // ---------------------------------------------------------------- time

  private advance(p: Place, dt: number) {
    const L = p.living
    if (p.hold !== null) {
      const gap = (((p.hold - L.phase) % 1) + 1) % 1
      // A little late is as good as on time; nobody wants to sit through another night.
      if (gap < 0.93) L.phase += Math.min(gap, (gap * 2 + 0.03) * dt)
      return
    }
    const want = FIRST_LIGHT + this.song.position / LOOP + p.dayOffset
    const lag = (((want - L.phase) % 1) + 1) % 1
    if (lag < 0.012 || lag > 0.988) L.phase += lag > 0.5 ? (lag - 1) * ease(8, dt) : lag * ease(12, dt)
    else L.phase += dt / LOOP + Math.min(lag, (lag * 1.7 + 0.03) * dt)
  }

  step(real: number) {
    const dt = clamp(real, 0, 0.05) * this.pace * this.rush
    this.time += dt
    this.save.played += clamp(real, 0, 0.05)
    this.song.tick(clamp(real, 0, 0.05))
    const inp = this.input,
      rig = this.rig
    inp.poll(Math.max(real, 1e-3))
    rig.turn(inp.turnX / Math.max(real, 1e-3), inp.turnY / Math.max(real, 1e-3))
    if (inp.zoom) rig.pinch(inp.zoom)
    inp.clear()

    const a = this.aurora
    a.is = lerp(a.is, a.to, ease(1.1, dt))
    this.sun.u.uAwake.value = a.is
    const wide = Math.max(rig.far, this.grand)
    this.sun.scale.setScalar(lerp(1, 1.7, wide))
    for (const p of this.places.values()) {
      const L = p.living
      this.advance(p, dt)
      // Somebody who has not come home yet is only ever as big as she is, except on the map.
      L.mag = lerp(1, MAP * L.big, p.secret ? rig.far : wide)
      L.light = lerp(0.78, 1.12, a.is)
      L.focus = p === rig.place
      L.turn()
      L.view.root.updateMatrixWorld()
      const near = p.position.distanceTo(this.stage.camera.position) / L.size
      if (L.grass)
        L.grass.visible = rig.film
          ? near < 7
          : (p === rig.place && rig.far < 0.75) || (rig.travelling && near < 14)
    }
    this.stage.occluders.forEach((o, i) => (o.radius = [...this.places.values()][i].living.size))
    rig.update(dt)
    this.hand.update(dt, this.time)
    for (const p of this.places.values()) {
      const F = p.living.face
      if (p === rig.place && !F.looking) {
        F.lookAt.copy(this.saucer.position)
      }
      p.update(dt, this.time)
      p.living.update(this.time, dt)
    }
    this.sun.update(this.time, dt, this.stage.camera.position)
    const w = this.stars.material.uniforms
    w.uTime.value = this.time
    w.uPx.value = Math.max(1, this.stage.height / 900)
    const pk = this.pocket
    if (pk) {
      const up = smooth(0.28, 1, a.is)
      pk.light.uSun.value.set(lerp(0.1, 6.5, up), lerp(34, 175, up))
      pk.light.uSkyTint.value.setRGB(lerp(0.02, 0.2, up), lerp(0.025, 0.19, up), lerp(0.06, 0.3, up))
      pk.light.uFloorTint.value.setRGB(lerp(0.03, 0.26, up), lerp(0.015, 0.17, up), lerp(0.03, 0.18, up))
      // Nobody has ever noticed it. It is only a place with no stars.
      ;(pk.note.material as Big).uniforms.uHush.value = smooth(0.45, 0.95, a.is)
      this.stage.bright = smooth(60, 330, pk.reach) * smooth(0.3, 0.9, a.is)
      pk.motesSize(this.stage.height)
      pk.update(dt, this.time)
    }
    if (this.saucer.alone) this.saucer.outside(a.is)
    else this.saucer.daylight(rig.place.living.view.uniforms, rig.place.id)
    for (const p of this.parts) p.update(dt, this.time)
    rig.expose()
    const cam = this.stage.camera.position
    const cut = cam.distanceTo(this.stood) > 0.1 * cam.distanceTo(rig.film?.to ?? rig.centre)
    this.stood.copy(cam)
    if (cut) for (const p of this.places.values()) p.face(this.time)
    this.stage.tick(real)
  }
  /** Where the camera was a moment ago. */
  private readonly stood = new T.Vector3()

  draw(real: number) {
    const p = this.star
    for (const q of this.places.values()) if (q !== p) q.living.view.restShadows()
    p?.living.view.renderShadows(this.stage.renderer, this.stage.scene)
    this.stage.render(this.time, real)
    this.album.after(this.stage.renderer.domElement)
    this.develop?.(this.stage.renderer.domElement)
    this.develop = null
  }
  /** Whoever fills the picture, if anybody does. */
  get star(): Place | null {
    if (!this.rig.film) return this.rig.far < 0.9 ? this.place : null
    let best: Place | null = null,
      near = 9
    for (const p of this.places.values()) {
      const d = p.position.distanceTo(this.rig.film.at) / p.living.size
      if (d < near && p.living.view.root.visible) {
        near = d
        best = p
      }
    }
    return best
  }

  /** Keep the frame rate by trading a little sharpness for it. */
  private govern(real: number) {
    if (this.steady || document.hidden || real > 0.4) return
    const G = this.governor
    if (G.frame(real)) {
      this.stage.resolution = G.scale
      this.resize()
    }
    if (this.wish !== 'auto') return
    const now = tierNames.indexOf(this.tier.name)
    if (G.drowning > 2 && now > 0) {
      // Less of everything, then, and start with that next time.
      G.drowning = 0
      this.save.rated = tierNames[now - 1]
      this.tier = tiers[this.save.rated]
      this.stage.setTier(this.tier)
    } else if (G.easy > 400 && this.save.rated === this.tier.name) {
      // It might have been having a bad day.
      const up = tierNames[now + 1]
      if (up) this.save.rated = up
      else delete this.save.rated
      G.easy = -Infinity
    }
  }

  /** Hold everything, and everybody's breath. */
  halt(on: boolean) {
    if (this.paused === on) return
    this.paused = on
    this.lastDraw = 0
    this.emit('halt', { on })
  }
  /** Straight after the next picture has been drawn, while it is still there to be copied. */
  develop: ((c: HTMLCanvasElement) => void) | null = null

  loop = (now: number) => {
    const real = this.lastDraw ? (now - this.lastDraw) / 1000 : 1 / 60
    this.lastDraw = now
    if (!this.paused) {
      this.step(real)
      // A change of size wipes the picture, so that comes before the drawing and never after.
      this.govern(real)
      this.draw(real)
    } else {
      this.input.poll(1 / 60)
      this.input.clear()
    }
    requestAnimationFrame(this.loop)
  }

  // ---------------------------------------------------------------- keepsakes

  sparkle(t: Thing, kind: 'dawn' | 'dusk') {
    const p = t.place
    const up = t.dir
    const at = tmp.copy(t.pos).addScaledVector(up, t.size * 0.95)
    const bright = kind === 'dawn'
    const hue = ((t.note * 5) % 12) / 12
    const c = tint.setHSL(hue, 0.85, bright ? 0.68 : 0.55)
    p.sparks.emit({
      at,
      vel: tmp2.copy(up).multiplyScalar(0.2).add(tmp3.randomDirection().multiplyScalar(0.05)),
      life: bright ? 1.5 : 1.1,
      size: bright ? 0.034 : 0.022,
      kind: Math.random() < 0.6 ? 'note' : 'notes',
      colour: c,
      drag: 1.6,
    })
    if (!bright) return
    for (let i = 0; i < 4; i++)
      p.sparks.emit({
        at,
        vel: tmp2.copy(up).multiplyScalar(0.12).add(tmp3.randomDirection().multiplyScalar(0.16)),
        life: 0.5 + Math.random() * 0.5,
        size: 0.012 + Math.random() * 0.016,
        kind: 'sparkle',
        colour: '#ffe9a8',
        power: 1.5,
        drag: 3,
      })
  }

  keep() {
    if (this.moving) return
    for (const [id, p] of this.places) {
      this.save.things[id] = p.keep()
      this.save.taken[id] = p.takenList
    }
    writeSave(this.save)
  }
  private moving = false
  /** Live somebody else's life, from the top. What is standing about here stays here. */
  become(s: Save, straight = false) {
    writeSave((this.save = s))
    this.moving = true
    // Nobody has to be asked in at the door twice.
    if (straight) location.hash = 'on'
    location.reload()
  }
}
const tmp = new T.Vector3(),
  tmp2 = new T.Vector3(),
  tmp3 = new T.Vector3(),
  tint = new T.Color()
