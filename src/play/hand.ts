/** The only verb: grab. Works out what the pointer is over, carries it, and lets go of it. */
import * as T from 'three'
import { clamp, ease, lerp, smooth } from '../core/util'
import type { FacePart } from '../core/events'
import { reticle, lane } from '../render/fx'
import type { Game } from '../game'
import { giver, type Place, type Scenery } from './place'
import type { Thing } from './thing'

/** Something on the map that is not a world. It may or may not mind being moved. */
export interface Trinket {
  readonly id: string
  readonly title: string
  /** Written underneath when somebody points at it. */
  readonly note?: string
  readonly position: T.Vector3
  readonly living: { readonly size: number }
  readonly fixed?: boolean
  readonly hidden?: boolean
  tap?: () => void
}
const isPlace = (p: Place | Trinket): p is Place => 'things' in p

export type Target =
  | { kind: 'thing'; thing: Thing }
  | { kind: 'scenery'; scenery: Scenery }
  | { kind: 'face'; part: FacePart }
  | { kind: 'world'; place: Place }
  | { kind: 'trinket'; what: Trinket }
  | { kind: 'ground' }
  | { kind: 'space' }

const va = new T.Vector3(),
  vb = new T.Vector3(),
  vc = new T.Vector3(),
  camUp = new T.Vector3(),
  toCam = new T.Vector3(),
  ahead = new T.Vector3(),
  across = new T.Vector3(),
  qa = new T.Quaternion(),
  Z = new T.Vector3(0, 0, 1)

export class Hand {
  held: Thing | null = null
  /** A whole world on the hook. */
  tow: Place | Trinket | null = null
  /** Other things on the map. */
  readonly trinkets: Trinket[] = []
  hover: Target = { kind: 'space' }
  /** Closest the pointer's line comes to the middle of the world, in radii. */
  miss = 9
  /** Where the pointer lands: planet space. */
  readonly point = new T.Vector3(0, 0, 1)
  readonly dir = new T.Vector3(0, 0, 1)
  /** The same, in the world. */
  readonly spot = new T.Vector3()
  /** What the held thing would join. */
  partner: Thing | null = null
  /** Nothing can be picked up, or only certain things. */
  allow: ((t: Target) => boolean) | null = null
  /** Which kinds of heavy lifting the beam can do. */
  enabled = true
  /** Where to wait during a conversation, in screen units from the middle, instead of following the pointer. */
  post: [number, number] | null = null
  /** Even on the map, where it is otherwise too small to be seen. */
  posing = false
  /** Somebody who has asked to be held on to. */
  grip: Place | null = null
  /** Somebody small enough to be picked up from right here. */
  lift: Place | null = null
  /** Told about every tap, whatever it was on. */
  onTap: (() => void) | null = null
  private fresh = false
  private wasDown = false
  private vel = new T.Vector3()
  private last = new T.Vector3()
  private ray = new T.Raycaster()
  private at = new T.Vector2(0, -0.2)
  readonly mark = reticle()
  readonly path = lane()
  private wishedAt = 0

  constructor(readonly game: Game) {
    game.input.wants = () => this.wants()
    game.input.onPress = () => this.press()
    game.input.onRelease = (tap) => this.release(tap)
    game.stage.scene.add(this.path)
  }

  private wants() {
    if (!this.enabled) return false
    if (this.held || this.tow) return true
    if ((this.grip || this.lift) && this.miss < 1.25) return true
    const h = this.hover
    if (h.kind === 'thing' || h.kind === 'scenery') return true
    if (h.kind === 'trinket') return !h.what.fixed
    return h.kind === 'world' && this.game.canTow(h.place)
  }

  private press() {
    if (!this.enabled || this.game.rig.travelling) return
    this.wasDown = true
    this.fresh = false
    if (this.held || this.tow) return
    const g = this.game,
      h = this.hover,
      place = g.rig.place
    if (this.grip) {
      if (this.miss > 1.25) return
      this.tow = this.grip
      g.emit('tow', { id: this.grip.id, held: true })
    } else if (this.lift && this.miss < 1.25) {
      this.tow = this.lift
      this.lift = null
      this.fresh = true
      this.last.copy(this.spot)
      g.emit('tow', { id: (this.tow as Place).id, held: true })
    } else if (h.kind === 'trinket') {
      if (h.what.fixed) return
      this.tow = h.what
      this.fresh = true
      this.last.copy(this.spot)
      g.emit('roll', { what: h.what, held: true })
    } else if (h.kind === 'thing') this.take(h.thing, false)
    else if (h.kind === 'scenery') this.take(place.uproot(h.scenery), true)
    else if (h.kind === 'face') g.emit('poke', { place, part: h.part })
    else if (h.kind === 'world') {
      if (g.canTow(h.place)) {
        this.tow = h.place
        this.fresh = true
        this.last.copy(this.spot)
        g.emit('tow', { id: h.place.id, held: true })
      }
    }
  }
  private release(tap: boolean) {
    if (tap) this.onTap?.()
    if (!this.wasDown) return
    this.wasDown = false
    const g = this.game
    if (this.tow && !isPlace(this.tow)) {
      const what = this.tow
      this.tow = null
      g.emit('roll', { what, held: false })
      if (tap) what.tap?.()
      return
    }
    if (tap && this.hover.kind === 'trinket' && !this.tow) return this.hover.what.tap?.()
    if (this.tow) {
      const p = this.tow
      if (tap && this.fresh && g.rig.far < 0.5) {
        // One click is as good as holding on.
        this.fresh = false
        return
      }
      if (tap && this.fresh) {
        this.tow = null
        g.emit('tow', { id: p.id, held: false })
        g.visit(p)
        return
      }
      this.tow = null
      g.emit('tow', { id: p.id, held: false })
      return
    }
    if (tap && this.hover.kind === 'world' && g.rig.far > 0.5) {
      g.visit(this.hover.place)
      return
    }
    if (!this.held) return
    if (tap && this.fresh) {
      this.fresh = false
      return
    }
    // Nothing falls out of the sky while you are looking at the map. Let go over somebody to deliver it.
    if (g.rig.far > 0.3 || g.rig.travelling) {
      if (this.hover.kind === 'world' && g.rig.far > 0.5) g.visit(this.hover.place)
      return
    }
    this.drop()
  }

  take(t: Thing, scenery: boolean) {
    const g = this.game
    this.held = t
    this.fresh = true
    t.state = 'held'
    t.ring = null
    t.place.fillIn(t)
    t.awake = true
    t.vel.set(0, 0, 0)
    t.squash.kick(-6)
    this.vel.set(0, 0, 0)
    this.last.copy(this.point)
    g.emit('grab', { thing: t, scenery })
  }

  /** Let go. */
  drop() {
    const t = this.held
    if (!t) return
    this.held = null
    this.partner = null
    const speed = this.vel.length()
    const flick =
      speed > 1.5 && !t.solo ? va.copy(this.vel).multiplyScalar(Math.min(0.55, 1.5 / speed)) : null
    if (t.leash) {
      t.state = 'hung'
      t.dir.copy(t.pos).normalize()
    } else t.place.release(t, flick)
    this.game.emit('release', { thing: t })
  }
  /** Take it out of the player's hands without letting it fall. */
  lose() {
    const t = this.held
    this.held = null
    this.partner = null
    return t
  }

  /** What is under the pointer. */
  private look(place: Place): Target {
    const g = this.game,
      cam = g.stage.camera
    const aspect = cam.aspect
    if (g.rig.far > 0.5) {
      let best: Target = { kind: 'space' },
        gap = 1
      for (const p of [...g.places.values(), ...this.trinkets]) {
        if (isPlace(p) ? !p.living.view.root.visible || p.secret : p.hidden) continue
        const s = g.stage.project(p.position, va)
        if (s.z < 0) continue
        const r = p.living.size / (p.position.distanceTo(cam.position) * Math.tan((cam.fov * Math.PI) / 360))
        const d = Math.hypot((s.x * 2 - 1 - this.at.x) * aspect, s.y * 2 - 1 - this.at.y) / (r * 1.25 + 0.02)
        if (d < gap) {
          gap = d
          best = isPlace(p) ? { kind: 'world', place: p } : { kind: 'trinket', what: p }
        }
      }
      return best
    }
    let found: Thing | null = null,
      near = 1
    const view = Math.tan((cam.fov * Math.PI) / 360)
    for (const t of place.things) {
      if (t === this.held || t.fixed || t.state === 'gone' || t.state === 'air') continue
      if (t.heavy > g.power) continue
      const h = t.size * 0.5
      va.copy(t.pos).addScaledVector(t.state === 'orbit' ? t.up : t.dir, h)
      // On the far side?
      vb.copy(va).sub(place.eye)
      const along = vb.length()
      vb.divideScalar(along)
      const k = -place.eye.dot(vb)
      if (k > 0 && k < along) {
        const miss = Math.sqrt(Math.max(0, place.eye.lengthSq() - k * k))
        if (miss < 0.985) continue
      }
      const world = place.living.ground.localToWorld(va)
      const depth = world.distanceTo(cam.position)
      const s = g.stage.project(world, vc)
      if (s.z < 0) continue
      const r = (h * place.living.size) / (depth * view)
      const d =
        Math.hypot((s.x * 2 - 1 - this.at.x) * aspect, s.y * 2 - 1 - this.at.y) /
        (r * 1.15 + (g.input.touch ? 0.05 : 0.022))
      if (d < near) {
        near = d
        found = t
      }
    }
    if (found) return { kind: 'thing', thing: found }
    if (this.miss > 1.04) return { kind: 'space' }
    const s = place.scenery(this.dir, 0.05)
    if (s) return { kind: 'scenery', scenery: s }
    const part = place.facePart(this.dir)
    if (part && part !== 'skin') return { kind: 'face', part }
    return { kind: 'ground' }
  }

  update(dt: number, time: number) {
    const g = this.game,
      rig = g.rig,
      place = rig.place,
      L = place.living,
      cam = g.stage.camera
    this.at.lerp(g.input.pointer, ease(34, dt))
    this.ray.setFromCamera(this.at, cam)
    const { origin, direction } = this.ray.ray
    const ground = L.ground

    // The pointer's line, in planet radii.
    const o = va.copy(origin)
    ground.worldToLocal(o)
    const d = vb.copy(direction).applyQuaternion(qa.setFromRotationMatrix(ground.matrixWorld).invert())
    const along = -o.dot(d)
    const nearest = vc.copy(o).addScaledVector(d, along)
    this.miss = along > 0 ? nearest.length() : 9
    let r = 1.03
    this.point.copy(nearest)
    let hit = false
    for (let i = 0; i < 4; i++) {
      const b = r * r - this.miss * this.miss
      if (b <= 0 || along < 0) break
      this.point.copy(o).addScaledVector(d, along - Math.sqrt(b))
      hit = true
      r = lerp(r, place.floor(this.dir.copy(this.point).normalize()), 0.85)
    }
    if (!hit && this.miss < 1.12) {
      // Just off the edge: hang on to the horizon.
      const floor = place.floor(this.dir.copy(nearest).normalize())
      this.point.setLength(Math.max(floor, this.miss))
    }
    this.dir.copy(this.point).normalize()
    this.hover = g.input.moved && !rig.travelling ? this.look(place) : { kind: 'space' }
    if (this.hover.kind !== 'space' && this.allow && !this.allow(this.hover)) this.hover = { kind: 'ground' }

    // Where that is in the world; on the map, a table top.
    ground.localToWorld(this.spot.copy(this.point))
    if (rig.far > 0.001) {
      const y = 1.5
      const t =
        direction.y < -0.03
          ? Math.min(210, (y - origin.y) / direction.y)
          : lerp(210, 74, smooth(-0.03, 0.4, direction.y))
      vc.copy(origin).addScaledVector(direction, Math.max(5, t))
      this.spot.lerp(vc, rig.far)
    }
    if (rig.travelling) {
      vc.copy(origin).addScaledVector(direction, rig.reach * 0.72)
      const k = Math.sin(Math.PI * clamp(rig.trip!.t))
      this.spot.lerp(vc, smooth(0, 0.35, k))
    }

    for (const t of place.things) t.highlight = 0
    if (this.hover.kind === 'thing' && !this.held && this.enabled) this.hover.thing.highlight = 0.28

    camUp.set(0, 1, 0).applyQuaternion(cam.quaternion)
    toCam.copy(cam.position).sub(this.spot).normalize()
    const outward = va.copy(this.spot).sub(L.position).normalize()
    const near = (1 - rig.far) * (rig.travelling ? 0 : 1)
    outward.lerp(camUp, 1 - near * smooth(1.6, 1.05, this.miss)).normalize()

    if (this.tow) this.haul(this.tow, dt)
    const t = this.held
    const scale = lerp(
      L.size,
      rig.reach / 3.6,
      Math.max(rig.far, rig.travelling ? Math.sin(Math.PI * clamp(rig.trip!.t)) : 0),
    )
    if (t) this.carry(t, dt, time, outward)
    this.guides(t, place, dt, time)

    // The saucer keeps out of the way, a little above and a little nearer.
    const s = g.saucer
    const zoomed = rig.reach / (3.6 * L.size)
    const waiting = !!this.post && !t && !this.tow && !rig.travelling && (rig.far < 0.02 || this.posing)
    let wide = lerp(
      0.082 * L.size * clamp(zoomed, 0.35, 3) ** 0.7,
      0.026 * rig.reach,
      Math.max(rig.far, rig.travelling ? 1 : 0),
    )
    if (rig.travelling) wide = lerp(0.082 * L.size, 0.026 * rig.reach, Math.sin(Math.PI * clamp(rig.trip!.t)))
    // In the front row, everybody looks bigger.
    const row = rig.reach * 0.5,
      high = 2 * row * Math.tan((cam.fov * Math.PI) / 360)
    if (waiting) wide = 0.14 * high * clamp(cam.aspect / 1.6, 0.5, 1)
    this.front = s.snap ? +waiting : lerp(this.front, +waiting, ease(5, dt))
    s.radius = s.snap || this.front < 0.01 ? wide : lerp(s.radius, wide, ease(6, dt))
    s.load = this.tow ? 2 : t ? clamp(0.3 + t.size * 1.6, 0.3, 1) : 0
    const tall = t ? t.size * (t.leash ? 0.5 : 0.95) * scale : this.tow ? this.tow.living.size * 1.75 : 0
    const gap = tall + s.radius * (t || this.tow ? 1.25 : 1.9)
    vb.copy(this.tow ? this.tow.position : this.spot)
      .addScaledVector(camUp, gap * (this.tow ? 1 : 0.86))
      .addScaledVector(outward, this.tow ? 0 : gap * 0.34)
      .addScaledVector(
        toCam,
        this.tow ? this.tow.living.size * 0.2 : t ? tall * 0.25 + s.radius * 0.6 : s.radius * 0.9,
      )
    const upright = vc.copy(camUp).lerp(outward, 0.35).normalize()
    if (waiting) {
      // Off to one side, listening, with half an eye on whoever is watching.
      vb.set(this.post![0], this.post![1], 0.5).unproject(cam).sub(cam.position)
      vb.multiplyScalar(row / Math.max(1e-3, vb.dot(ahead.set(0, 0, -1).applyQuaternion(cam.quaternion))))
      vb.add(cam.position)
      upright.copy(camUp)
      across.set(this.post![0] < 0 ? 1 : -1, 0, 0).applyQuaternion(cam.quaternion)
      toCam
        .copy(cam.position)
        .sub(vb)
        .normalize()
        .multiplyScalar(this.posing ? 4 : 0.62)
        .add(across)
        .normalize()
    }
    const facing = va.copy(toCam).addScaledVector(upright, -toCam.dot(upright)).normalize()
    s.pullTo = t || this.tow ? 1 : g.input.down && this.enabled ? 0.5 : 0
    let to: T.Vector3 | null = null
    let width = s.radius * 0.6
    if (t) {
      t.root.updateWorldMatrix(true, false)
      to = this.beamEnd.setFromMatrixPosition(t.root.matrixWorld)
      width = Math.max(s.radius * 0.55, t.size * scale * 0.55)
    } else if (this.tow) {
      // All the way round, like a cloche.
      to = this.beamEnd.copy(this.tow.position).addScaledVector(camUp, -0.55 * this.tow.living.size)
      width = this.tow.living.size * 1.75
    } else if (s.pull > 0.01) to = this.beamEnd.lerp(this.spot, ease(21, dt))
    if (!s.away)
      s.update(
        dt,
        time,
        vb,
        upright,
        facing,
        to,
        width,
        this.post ? 5.5 : rig.travelling || rig.far > 0.02 ? 24 : 17,
      )
  }
  private beamEnd = new T.Vector3()
  /** 0..1 how much it is in the front row. */
  front = 0

  private carry(t: Thing, dt: number, time: number, outward: T.Vector3) {
    const g = this.game,
      place = t.place,
      ground = place.living.ground
    const low = this.miss < 1.12 && g.rig.far < 0.3 && !g.rig.travelling
    const goal = this.goal
    if (t.leash && low) {
      // Out in front of wherever the pointer is, not on top of it.
      goal.copy(this.dir).multiplyScalar(t.leash)
    } else {
      goal.copy(this.spot)
      ground.updateWorldMatrix(true, false)
      ground.worldToLocal(goal)
      if (low) {
        const lift = 0.055 + Math.min(0.05, t.size * 0.2)
        goal.setLength(Math.max(goal.length(), place.floor(this.dir)) + lift)
      }
      if (t.leash) goal.setLength(t.leash)
    }
    const before = vc.copy(t.pos)
    t.pos.lerp(goal, ease(t.leash ? 7 : 20, dt))
    this.vel.lerp(before.sub(t.pos).multiplyScalar(-1 / Math.max(dt, 1e-3)), ease(14, dt))
    t.dir.copy(t.pos).normalize()
    // Hangs from the beam and swings.
    const inv = qa.setFromRotationMatrix(ground.matrixWorld).invert()
    vb.copy(outward).applyQuaternion(inv).normalize()
    t.up.lerp(vb, ease(10, dt)).normalize()
    const right = va.crossVectors(t.up, place.eye).normalize()
    t.leanZ.to = clamp(-this.vel.dot(right) * 0.28, -0.8, 0.8) + Math.sin(time * 2.3) * 0.05
    t.leanX.to = clamp(this.vel.dot(va.copy(place.eye).normalize()) * 0.2, -0.5, 0.5)
    outward.copy(this.spot).sub(place.living.position).normalize()
    if (g.rig.far > 0 || g.rig.travelling) outward.copy(camUp)

    // Edges of the world come round to meet you.
    if (low && !g.rig.locked && this.miss > 0.86 && this.miss < 1.1) {
      const k = smooth(0.86, 1.0, this.miss) * (1 - smooth(1.04, 1.1, this.miss)) * dt * 1.05
      const n = Math.hypot(this.at.x * g.stage.camera.aspect, this.at.y) || 1
      g.rig.turn(((this.at.x * g.stage.camera.aspect) / n) * k * 60, (this.at.y / n) * k * 48)
    }
  }
  private goal = new T.Vector3()

  private haul(p: Place | Trinket, dt: number) {
    if (this.grip) return
    this.last.lerp(this.spot, ease(5, dt))
    if (this.fresh && this.game.input.down === false && this.game.rig.far > 0.5) return
    this.game.haul(p, this.last, dt)
  }

  /** The circle where it will land, the lane it would fly. */
  private guides(t: Thing | null, place: Place, dt: number, time: number) {
    const g = this.game
    if (this.mark.parent !== place.living.ground) place.living.ground.add(this.mark)
    const u = this.mark.material.uniforms
    const low = this.miss < 1.12 && g.rig.far < 0.2 && !g.rig.travelling && this.enabled && !g.saucer.away
    this.partner = null
    let on = 0
    if (t && low && !t.leash) {
      const other = place.partnerFor(t, this.dir)
      if (other) {
        other.highlight = 0.4
        if (place.wouldMix(t, other)) {
          this.partner = other
          other.leanZ.to = Math.sin(time * 26) * 0.1
          this.wishedAt -= dt
          if (this.wishedAt <= 0) {
            this.wishedAt = 0.55
            vb.copy(other.dir).multiplyScalar(other.pos.length() + other.size * 1.1)
            const kind = giver(t.id) || giver(other.id) ? 'star' : 'ask'
            place.sparks.emit({
              at: vb,
              vel: vc.copy(other.dir).multiplyScalar(0.14),
              life: 0.9,
              size: 0.034,
              kind,
              colour: '#ffe27a',
            })
          }
        }
      }
      on = 1
    } else if (!t && low && !this.allow && this.hover.kind === 'ground' && this.miss < 1) on = 0.32
    for (const o of place.things) if (o !== this.partner && o.state === 'ground' && o.leanZ.to) o.leanZ.to = 0
    u.uOn.value = lerp(u.uOn.value, on, ease(14, dt))
    u.uWish.value = lerp(u.uWish.value, this.partner ? 1 : 0, ease(14, dt))
    ;(u.uTint.value as T.Color).set(this.partner ? '#ffd84a' : '#fff6d8')
    u.uTime.value = time
    this.mark.visible = u.uOn.value > 0.01
    if (this.mark.visible) {
      const n = this.partner ? this.partner.dir : this.dir
      const s = t ? 0.05 + (this.partner ? this.partner.size * 0.62 : t.size * 0.4) : 0.034
      this.mark.position.copy(n).multiplyScalar(place.floor(n) + 0.012)
      this.mark.quaternion.setFromUnitVectors(Z, n)
      this.mark.scale.setScalar(lerp(this.mark.scale.x, s, ease(18, dt)))
    }

    // Out past the edge: a lane, lit up.
    const out = !!t && !t.solo && !t.leash && g.rig.far < 0.2 && !g.rig.travelling && t.pos.length() > 1.3
    const p = this.path,
      pu = p.material.uniforms
    pu.uOn.value = lerp(pu.uOn.value, out ? 1 : 0, ease(12, dt))
    p.visible = pu.uOn.value > 0.01
    if (out) {
      const ring = place.laneFor(t.pos)
      if (p.parent !== place.living.ground) place.living.ground.add(p)
      vb.crossVectors(ring.u, ring.v).normalize()
      p.quaternion.setFromRotationMatrix(m4.makeBasis(ring.u, ring.v, vb))
      pu.uR.value = ring.radius
      pu.uBeads.value = ring.bars * 8
      pu.uAt.value = g.song.position / (ring.bars * 2.5)
      pu.uFull.value = 1
    }
    pu.uTime.value = time
  }
}
const m4 = new T.Matrix4()
