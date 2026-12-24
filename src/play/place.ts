/** A world as somewhere to play: things standing on it, things going round it, and the dawn that sings them. */
import * as T from 'three'
import { STEP, STEPS } from '../core/clock'
import { clamp, ease, mod, TAU, wrap } from '../core/util'
import type { FacePart } from '../core/events'
import { noteAt } from '../audio/theory'
import type { PlanetId } from '../world/cast'
import { baldSpot, fromLonLat, lonLat } from '../world/sculpt'
import { Sparks } from '../render/fx'
import { DECLINATION, type Living } from '../render/living'
import type { PropKind, PropSet } from '../tinyplanet/planet/props'
import type { Kept } from '../core/save'
import type { Game } from '../game'
import type { Aim } from './aim'
import { DAILY, type Day } from './day'
import { becomes, combine, products, type Mod } from './catalog'
import { Thing, type Ring } from './thing'

const GRAVITY = 3.4
/** Half an eighth. */
const SHORT = STEP / 2
/** Distances a lap can be flown at, and how many bars it takes. */
const lanes: [number, number][] = [[1.42, 1], [1.7, 1], [2.05, 2], [2.5, 2], [3.05, 4]] // prettier-ignore
const va = new T.Vector3(),
  vb = new T.Vector3(),
  vc = new T.Vector3(),
  qa = new T.Quaternion()

export interface Scenery {
  set: PropSet
  index: number
  dir: T.Vector3
}
export class Place implements Day {
  readonly id
  readonly things: Thing[] = []
  /** The watcher's position, planet space. */
  readonly eye = new T.Vector3(0, 0, 4)
  /** Towards the watcher, and which way they think is up. Planet space, unit length. */
  readonly gaze = new T.Vector3(0, 0, 1)
  readonly above = new T.Vector3(0, 1, 0)
  readonly thingScale: number
  readonly sparks = new Sparks(2600)
  /** Not on the map yet. */
  secret = false
  /** What is hiding in the bushes round here. */
  hiding = ['flower']
  /** Who lives here, and where they like to be. */
  readonly locals = new Map<string, [number, number][]>()
  private taken = new Set<string>()
  private scheduled = NaN
  private lapScheduled = NaN
  private queue: { at: number; thing: Thing; kind: 'dawn' | 'dusk' | 'lap' }[] = []
  /** Turned down while people are talking. */
  chorus = 1
  /** Things may be dropped into the mouth. */
  hungry = true
  /** What time it is here. */
  hold: number | null = null
  ahead = 0
  going = DAILY
  chosen = false
  /** The sea is on the move: everything standing on it goes up and down. */
  restless = false

  constructor(
    readonly game: Game,
    readonly living: Living,
  ) {
    this.id = living.id as PlanetId
    this.thingScale = 1 / Math.sqrt(living.who.scale)
    living.ground.add(this.sparks)
  }
  get scale() {
    return this.living.who.scale
  }
  get position() {
    return this.living.position
  }

  // ---------------------------------------------------------------- ground

  /** Which part of the face is at this direction, if any. */
  facePart(dir: T.Vector3, grow = 1): FacePart | null {
    if (dir.z < 0.2) return null
    const [lon, lat] = lonLat(dir.x, dir.y, dir.z)
    const f = this.living.who.face
    const eye = f.eye.r * grow
    for (const s of [-1, 1])
      if (Math.hypot((lon - s * f.eye.x) * Math.cos(lat), lat - f.eye.y) < eye) return s < 0 ? 'eyeL' : 'eyeR'
    if (Math.hypot(lon / f.nose.wide, lat - f.nose.y) < f.nose.r * 0.95 * grow) return 'nose'
    if (Math.abs(lon) < f.mouth.w * grow && Math.abs(lat - f.mouth.y) < 0.085 * grow) return 'mouth'
    if (Math.hypot(lon / f.plate.w, (lat - f.plate.y) / f.plate.h) < 0.86) return 'skin'
    return null
  }
  floor(dir: T.Vector3, thing?: Thing) {
    void thing
    return this.living.topAt(dir)
  }
  wet(dir: T.Vector3) {
    return this.living.seaRadius(dir) > this.living.radiusAt(dir) + 0.002
  }
  /** Nearest dry direction to a longitude and latitude. */
  dry(lon: number, lat: number, avoidFace = true) {
    const d = new T.Vector3()
    for (let i = 0; i < 90; i++) {
      const r = i * 0.018,
        a = i * 2.4
      d.set(
        ...fromLonLat(
          lon + (Math.cos(a) * r) / Math.max(0.3, Math.cos(lat)),
          clamp(lat + Math.sin(a) * r, -1.5, 1.5),
        ),
      )
      if (!this.wet(d) && !(avoidFace && this.facePart(d, 1.15)) && !this.nearest(d, 0.07)) return d
    }
    return d.set(...fromLonLat(lon, lat))
  }
  nearest(dir: T.Vector3, within: number, not?: Thing) {
    let best: Thing | null = null,
      gap = within
    for (const t of this.things) {
      if (t === not || t.state !== 'ground') continue
      const d = t.dir.distanceTo(dir)
      if (d < gap) {
        gap = d
        best = t
      }
    }
    return best
  }

  // ---------------------------------------------------------------- things

  spawn(
    id: string,
    dir: T.Vector3,
    o: { awake?: boolean; drop?: number; geometry?: T.BufferGeometry; mods?: Mod[]; own?: number } = {},
  ) {
    const t = new Thing(id, this, o.geometry)
    this.things.push(t)
    t.awake = o.awake ?? false
    t.own = o.own ?? 0
    t.stand(dir)
    for (const m of o.mods ?? []) t.give(m)
    if (o.drop) {
      t.pos.setLength(t.pos.length() + o.drop)
      t.state = 'air'
    } else this.tune(t)
    return t
  }
  /** Things that live here before anybody arrives. `where` is lon,lat in radians. */
  wild(id: string, where: [number, number][]) {
    this.locals.set(id, where)
    return where.map(([lon, lat]) => {
      const t = this.spawn(id, this.dry(lon, lat))
      t.grow.set(1)
      return t
    })
  }
  /** How many of something are still about, or growing. What goes round is spoken for. */
  left(id: string) {
    let n = this.count((t) => t.id === id && t.state !== 'orbit')
    for (const { kind, count } of this.living.data.props.sets) {
      if (becomes[kind] !== id) continue
      n += count
      for (const k of this.taken) if (k.startsWith(kind) && /^\d+$/.test(k.slice(kind.length))) n--
    }
    return n
  }
  remove(t: Thing) {
    const i = this.things.indexOf(t)
    if (i >= 0) this.things.splice(i, 1)
    this.fillIn(t)
    t.dispose()
    this.game.emit('gone', { thing: t })
  }

  /** When it will be sung, and on which note. */
  tune(t: Thing) {
    this.makeRoom(t)
    const [lon, lat] = lonLat(t.dir.x, t.dir.y, t.dir.z)
    const slant = Math.asin(clamp(Math.tan(clamp(lat, -1.35, 1.35)) * Math.tan(DECLINATION), -1, 1))
    t.step = mod(Math.round(((lon - slant + Math.PI / 2) / TAU) * STEPS), STEPS)
    t.dusk = mod(Math.round(((lon + slant + Math.PI * 1.5) / TAU) * STEPS), STEPS)
    t.note = noteAt(lat, t.step - 48)
  }

  /**
   * Whatever is growing where somebody is pointing, and how far-fetched it is that they meant that. If they have got
   * something on the beam: whatever of it that goes with.
   */
  growing(aim: Aim, held: Thing | null): { scenery: Scenery; doubt: number } | null {
    let set: PropSet | null = null,
      index = 0,
      least = Infinity
    const { from, along } = aim
    for (const s of this.living.data.props.sets) {
      if (s.kind === 'house' || s.kind === 'tower') continue
      const p = s.positions
      for (let i = 0; i < s.count; i++) {
        // There are a thousand of them, and nearly all of them are somewhere else.
        const x = p[i * 3] - from.x,
          y = p[i * 3 + 1] - from.y,
          z = p[i * 3 + 2] - from.z
        const far = x * along.x + y * along.y + z * along.z
        if (far <= 0) continue
        const reach = 1.4 * s.scales[i] + (aim.by.reach / 2) * aim.pixel * far
        if (x * x + y * y + z * z - far * far > reach * reach) continue
        // Round the other side.
        if (p[i * 3] * x + p[i * 3 + 1] * y + p[i * 3 + 2] * z > 0) continue
        if (this.taken.has(s.kind + i) || this.hidden(s.kind, i)) continue
        if (held && !this.suits(held, { set: s, index: i, dir: va })) continue
        const box = this.living.view.propBox(s, i),
          k = s.scales[i]
        va.fromArray(p, i * 3)
        vb.fromArray(s.ups, i * 3)
        vc.copy(va).addScaledVector(vb, box.max.y * k)
        va.addScaledVector(vb, box.min.y * k)
        const wide = ((box.max.x - box.min.x + box.max.z - box.min.z) / 2) * k
        const doubt = aim.doubt(va, vc, wide, aim.by.reach / 2)
        if (doubt >= least) continue
        least = doubt
        set = s
        index = i
      }
    }
    if (!set) return null
    const dir = new T.Vector3().fromArray(set.positions, index * 3).normalize()
    return { scenery: { set, index, dir }, doubt: least }
  }
  /** Somebody has got hold of it, or has just been past: so much bigger than it usually is. */
  stir(s: Scenery, by: number) {
    if (this.standing(s)) this.living.view.setPropScale(s.set.kind, s.index, 1 + by)
  }
  /** Is it still there? */
  standing(s: Scenery) {
    return !this.taken.has(s.set.kind + s.index) && !this.hidden(s.set.kind, s.index)
  }
  private hidden(kind: PropKind, i: number) {
    return this.things.some((t) => t.standingOn.some((q) => q[0] === kind && q[1] === i))
  }
  /** What that would turn out to be. */
  private yields(s: Scenery) {
    const id = becomes[s.set.kind]
    return id === 'bush' ? this.hiding[(s.index * 7) % this.hiding.length] : id
  }
  /**
   * Would this make anything of what is growing there? There are not many rocks, and nobody puts one on a tree by
   * accident. But a sheep in a wood is a sheep in a wood, and a cloud is over it.
   */
  suits(t: Thing, s: Scenery) {
    if (t.fixed || t.solo || s.set.kind === 'house' || s.set.kind === 'tower' || !this.standing(s))
      return false
    if (t.id === 'big') return true
    const id = this.yields(s)
    return t.floats < 0.1 && (t.id === 'rock' || id === 'rock') && !!combine(t.id, id)
  }
  /** The nearest of those, if it is right there, and nearer than anybody else it would go with. */
  growingAt(t: Thing, dir: T.Vector3, other: Thing | null): Scenery | null {
    let best: Scenery | null = null,
      least = other && this.wouldMix(t, other) ? other.dir.distanceTo(dir) : Infinity
    for (const set of this.living.data.props.sets)
      for (let index = 0; index < set.count; index++) {
        const gap = va
          .fromArray(set.positions, index * 3)
          .normalize()
          .distanceTo(dir)
        if (gap >= least || gap > 0.02 + 0.6 * set.scales[index]) continue
        const s = { set, index, dir: va.clone() }
        if (!this.suits(t, s)) continue
        least = gap
        best = s
      }
    return best
  }
  /** Pull a tree (or a rock, or whatever was in that bush) out of the landscape. */
  uproot(s: Scenery) {
    const id = this.yields(s)
    this.taken.add(s.set.kind + s.index)
    this.living.view.setPropScale(s.set.kind, s.index, 0)
    const t = this.spawn(id, s.dir, { awake: true })
    t.grow.set(0.6)
    t.grow.to = 1
    return t
  }
  /** Trees step aside for whatever lands on them, and step back when it leaves. */
  private makeRoom(t: Thing) {
    this.fillIn(t)
    const r = t.size * 0.42 + 0.018
    for (const set of this.living.data.props.sets) {
      const p = set.positions
      for (let i = 0; i < set.count; i++) {
        if (this.taken.has(set.kind + i)) continue
        const n = 1 / Math.hypot(p[i * 3], p[i * 3 + 1], p[i * 3 + 2])
        const x = p[i * 3] * n - t.dir.x,
          y = p[i * 3 + 1] * n - t.dir.y,
          z = p[i * 3 + 2] * n - t.dir.z
        if (x * x + y * y + z * z > r * r) continue
        t.standingOn.push([set.kind, i])
        this.living.view.setPropScale(set.kind, i, 0)
      }
    }
  }
  fillIn(t: Thing) {
    for (const [kind, i] of t.standingOn)
      if (
        !this.taken.has(kind + i) &&
        !this.things.some((o) => o !== t && o.standingOn.some((q) => q[0] === kind && q[1] === i))
      )
        this.living.view.setPropScale(kind, i, 1)
    t.standingOn.length = 0
  }
  /** Quietly remove scenery round a spot. */
  clear(dir: T.Vector3, radius: number) {
    for (const set of this.living.data.props.sets)
      for (let i = 0; i < set.count; i++) {
        const p = set.positions
        if (
          va
            .set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2])
            .normalize()
            .distanceTo(dir) < radius
        ) {
          this.taken.add(set.kind + i)
          this.living.view.setPropScale(set.kind, i, 0)
        }
      }
  }

  // ---------------------------------------------------------------- keepsakes

  get takenList() {
    return [...this.taken]
  }
  keep(): Kept[] {
    const n = (v: number) => Math.round(v * 1e4) / 1e4
    return this.things
      .filter(
        (t) =>
          t.awake && t.item && !t.solo && (t.state === 'ground' || t.state === 'orbit' || t.state === 'held'),
      )
      .map((t) => {
        const k: Kept = { id: t.id, at: [n(t.dir.x), n(t.dir.y), n(t.dir.z)] }
        if (t.mods.size) k.mods = [...t.mods]
        if (t.ring)
          k.ring = [
            t.ring.radius,
            t.ring.bars,
            t.ring.slot,
            ...t.ring.u.toArray().map(n),
            ...t.ring.v.toArray().map(n),
          ]
        return k
      })
  }
  restore(kept: Kept[] = [], taken: string[] = []) {
    for (const k of taken) {
      this.taken.add(k)
      const m = /^([a-z]+)(\d+)$/.exec(k)
      if (m) this.living.view.setPropScale(m[1] as PropKind, Number(m[2]), 0)
    }
    const rings = new Map<string, { u: T.Vector3; v: T.Vector3 }>()
    for (const k of kept) {
      const t = this.spawn(k.id, new T.Vector3(...k.at), { awake: true, mods: k.mods })
      t.grow.set(1)
      if (!k.ring) continue
      const [radius, bars, slot, ...uv] = k.ring
      const key = uv.join()
      if (!rings.has(key))
        rings.set(key, {
          u: new T.Vector3(uv[0], uv[1], uv[2]).normalize(),
          v: new T.Vector3(uv[3], uv[4], uv[5]).normalize(),
        })
      t.ring = { radius, bars, slot, ...rings.get(key)! }
      t.state = 'orbit'
    }
  }

  // ---------------------------------------------------------------- letting go

  /** The beam lets go. It falls, or goes round. */
  release(t: Thing, throwing: T.Vector3 | null) {
    const r = t.pos.length()
    t.dir.copy(t.pos).normalize()
    t.bounces = 0
    t.meant = true
    if (r > 1.33 && !t.solo && !t.homing) return this.intoOrbit(t)
    t.state = 'air'
    t.vel.set(0, 0, 0)
    if (throwing) t.vel.copy(throwing)
  }

  /** The lap something would fly if it were let go here. */
  laneFor(pos: T.Vector3): Pick<Ring, 'u' | 'v' | 'radius' | 'bars'> {
    const r = pos.length()
    const [radius, bars] = lanes.reduce((a, b) => (Math.abs(b[0] - r) < Math.abs(a[0] - r) ? b : a))
    // Join a lap that is already being flown at this height if it is roughly the same way round.
    const p = va.copy(pos).normalize()
    for (const o of this.things) {
      if (!o.ring || o.ring.radius !== radius) continue
      if (Math.abs(vb.crossVectors(o.ring.u, o.ring.v).dot(p)) < 0.42)
        return { u: o.ring.u, v: o.ring.v, radius, bars }
    }
    const e = vb.copy(this.eye).normalize()
    e.addScaledVector(p, -e.dot(p)).normalize()
    const w = vc.crossVectors(e, p)
    if (Math.abs(w.y) > 0.35 ? w.y < 0 : w.x < 0) w.negate()
    const u = new T.Vector3()
      .copy(e)
      .multiplyScalar(Math.cos(0.42))
      .addScaledVector(w, -Math.sin(0.42))
      .normalize()
    const v = p.clone()
    const right = new T.Vector3().crossVectors(new T.Vector3(0, 1, 0), e)
    if (Math.abs(right.dot(v)) > 0.4 ? right.dot(v) < 0 : v.y < 0) v.negate()
    return { u, v, radius, bars }
  }

  intoOrbit(t: Thing) {
    t.meant = false
    const { u, v, radius, bars } = this.laneFor(t.pos)
    const p = va.copy(t.pos).normalize()
    const laps = bars * 8
    const angle = Math.atan2(p.dot(v), p.dot(u))
    const now = this.game.song.position / STEP
    // Take the nearest empty eighth.
    const want = mod(Math.round(now - (angle / TAU) * laps), laps)
    const busy = new Set(
      this.things
        .filter((o) => o !== t && o.ring?.radius === radius && o.ring.u === u)
        .map((o) => o.ring!.slot),
    )
    let slot = want
    for (let i = 0; i < laps && busy.has(slot); i++)
      slot = mod(want + (i % 2 ? -1 : 1) * Math.ceil((i + 1) / 2), laps)
    t.ring = { radius, bars, slot, u, v }
    t.state = 'orbit'
    t.vel.set(0, 0, 0)
    this.game.emit('orbit', { thing: t })
  }

  private lapAngle(t: Thing, position: number) {
    const laps = t.ring!.bars * 8
    return (TAU * (position / STEP - t.ring!.slot)) / laps
  }
  /** How something that goes round will have turned by then, or had turned: so many seconds from now. */
  swing(t: Thing, seconds: number, out: T.Quaternion) {
    const { u, v, bars } = t.ring!
    return out.setFromAxisAngle(vc.crossVectors(u, v).normalize(), (TAU * seconds) / (bars * 8 * STEP))
  }

  /** It has come to rest: does anything happen? */
  private settle(t: Thing, speed: number) {
    const g = this.game
    const water = this.wet(t.dir)
    const reach = 0.035 + t.size * 0.42
    // Bouncy castle rules.
    const part = this.facePart(t.dir, 0.92)
    if (part && part !== 'skin' && !t.solo && !t.floats) {
      if (part === 'mouth' && this.hungry && this.living.face.open > 0.25) {
        g.emit('eaten', { place: this, thing: t })
        return
      }
      g.emit('poke', { place: this, part, thing: t })
      // Slides off to the side.
      const off = vb.set(t.dir.x * 1.6 || 0.3, part === 'mouth' ? -1 : 0.55, 0).normalize()
      t.vel.copy(t.dir).multiplyScalar(0.85).addScaledVector(off, 0.62)
      t.pos.addScaledVector(t.dir, 0.01)
      return
    }
    const other = this.partnerFor(t, t.dir)
    const wild = t.meant && this.growingAt(t, t.dir, other)
    t.meant = false
    if (wild) return void this.mix(t, this.uproot(wild))
    if (other && !t.solo && !other.solo) {
      const made = this.mix(t, other)
      if (made) return
      if (other.id === 'bouncer' || other.id === 'stool') {
        t.vel.copy(t.dir).multiplyScalar(2.1 + Math.random() * 0.3)
        va.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5)
        t.vel.addScaledVector(va.addScaledVector(t.dir, -va.dot(t.dir)), 1.1)
        t.pos.addScaledVector(t.dir, 0.02)
        other.squash.kick(9)
        g.emit('boing', { thing: t, on: other })
        return
      }
      // Make room.
      va.copy(t.dir).sub(other.dir)
      if (va.lengthSq() < 1e-5) va.set(0.01, 0.004, 0)
      va.normalize().multiplyScalar(reach + other.size * 0.45 + 0.012)
      t.dir.copy(other.dir).add(va).normalize()
      other.squash.kick(3)
      g.emit('refuse', { thing: t, on: other })
    }
    t.stand(t.dir)
    t.squash.kick(clamp(speed * 5, 2, 9))
    this.tune(t)
    // Neighbours feel the thump.
    for (const o of this.things)
      if (o !== t && o.state === 'ground' && o.dir.distanceTo(t.dir) < 0.3)
        o.lift.kick(0.35 * Math.min(1, speed))
    g.emit('land', { thing: t, speed, water })
  }

  /** Whatever this would land on if it were let go here. */
  partnerFor(t: Thing, dir: T.Vector3) {
    let best: Thing | null = null,
      gap = 9
    const reach = 0.035 + t.size * 0.42
    for (const o of this.things) {
      if (o === t || o.state !== 'ground' || o.fixed) continue
      const d = o.dir.distanceTo(dir) - o.size * 0.45
      if (d >= reach) continue
      // Whoever happens to be standing at the door is not who the sheep was for.
      const far = d + +!this.wouldMix(t, o)
      if (far < gap) {
        gap = far
        best = o
      }
    }
    return best
  }

  /** What would happen if these met? */
  wouldMix(a: Thing, b: Thing): string | null {
    if (a.fixed || b.fixed || a.solo || b.solo) return null
    const made = combine(a.id, b.id)
    if (made) return made
    // The one product worth improving.
    if (a.id !== b.id && [a.id, b.id].every((k) => k === 'hat' || k === 'big'))
      return (a.id === 'hat' ? a : b).mods.has('big') ? null : 'big'
    const gift = giver(a.id) ?? giver(b.id)
    if (!gift) return null
    const to = giver(a.id) ? b : a
    return giver(to.id) && giver(a.id) ? null : to.mods.has(gift) || !to.item ? null : gift
  }

  private mix(a: Thing, b: Thing): Thing | null {
    const g = this.game
    const made = combine(a.id, b.id)
    if (made) {
      const mods = new Set<Mod>([...a.mods, ...b.mods])
      const dir = b.dir.clone()
      const from: [string, string] = [a.id, b.id]
      this.remove(a)
      this.remove(b)
      const t = this.spawn(made, dir, { awake: true, mods: [...mods] })
      t.grow.set(0.2)
      t.grow.to = 1
      t.grow.kick(9)
      t.squash.kick(-7)
      const fresh = !g.save.found.includes(made)
      if (fresh) g.save.found.push(made)
      g.emit('make', { thing: t, from, fresh })
      return t
    }
    if (!this.wouldMix(a, b)) return null
    const [gift, to] =
      b.id === 'hat' && a.id !== 'big' ? [b, a] : b.id === 'big' ? [b, a] : giver(a.id) ? [a, b] : [b, a]
    const m = giver(gift.id)!
    if (!to.give(m)) return null
    to.awake = true
    const at = b.dir.clone()
    this.remove(gift)
    to.stand(at)
    this.tune(to)
    const fresh = !g.save.mods.includes(m)
    if (fresh) g.save.mods.push(m)
    g.emit('give', { thing: to, mod: m, fresh })
    return to
  }

  // ---------------------------------------------------------------- time

  /** Eighths of a day since midnight at the face, never wrapping. */
  private get day() {
    return this.living.phase * STEPS
  }

  /** Where the camera is, seen from here. */
  private see() {
    const cam = this.game.stage.camera
    this.living.ground.updateWorldMatrix(true, false)
    this.living.ground.worldToLocal(this.eye.copy(cam.position))
    this.gaze.copy(this.eye).normalize()
    this.above
      .set(0, 1, 0)
      .applyQuaternion(cam.quaternion)
      .applyQuaternion(this.living.ground.getWorldQuaternion(qa).invert())
  }
  /** The camera is somewhere else all of a sudden, and everybody is looking there already. */
  face(time: number) {
    this.see()
    for (const t of this.things) t.orient(time, 1)
  }

  update(dt: number, time: number) {
    const g = this.game
    this.see()
    const song = g.song.position
    for (const t of [...this.things]) {
      if (t.state === 'air') {
        const r = t.pos.length()
        t.dir.copy(t.pos).divideScalar(r)
        t.vel.addScaledVector(t.dir, -GRAVITY * dt)
        t.pos.addScaledVector(t.vel, dt)
        t.dir.copy(t.pos).normalize()
        const floor = this.floor(t.dir, t) + t.floats
        const into = -t.vel.dot(t.dir)
        t.leanX.to = clamp(t.vel.length() * 0.12, 0, 0.5) * Math.sin(time * 9)
        if (t.pos.length() <= floor && into > -0.2) {
          t.pos.setLength(floor)
          if (into > 0.75 && t.bounces < 2 && !this.wet(t.dir) && !t.floats) {
            t.bounces++
            t.vel.addScaledVector(t.dir, into * 1.36)
            t.vel.addScaledVector(va.copy(t.vel).addScaledVector(t.dir, -t.vel.dot(t.dir)), -0.45)
            t.squash.kick(clamp(into * 5, 2, 9))
            g.emit('bounce', { thing: t, speed: into })
          } else {
            t.leanX.to = 0
            this.settle(t, into)
          }
        }
        if (t.pos.length() > 1.5 && t.vel.dot(t.dir) > 0 && !t.solo && !t.homing) this.intoOrbit(t)
      } else if (t.state === 'orbit' && t.ring) {
        const a = this.lapAngle(t, song)
        va.copy(t.ring.u)
          .multiplyScalar(Math.cos(a))
          .addScaledVector(t.ring.v, Math.sin(a))
          .multiplyScalar(t.ring.radius)
        t.pos.lerp(va, ease(9, dt))
        t.dir.copy(t.pos).normalize()
        t.up.copy(t.dir)
        t.leanX.to = 0
        t.leanZ.to = 0
      } else if (this.restless && t.state === 'ground')
        t.pos.copy(t.dir).multiplyScalar(this.floor(t.dir) + t.floats)
      if (t.state !== 'gone') t.update(dt, time)
    }
    this.sparks.update(dt)
    this.sequence(song, dt)
  }

  /** Look a little way ahead and hand notes to the band early enough to be exactly on time. */
  private sequence(song: number, dt: number) {
    const g = this.game
    const ahead = 0.14
    // The day may be running fast, slow or not at all. Or it is suddenly another time, and what was in between is not sung.
    const day = this.day
    const speed = dt > 0 ? (day - this.lastDay) / dt : 0
    this.lastDay = day
    if (Number.isNaN(this.scheduled) || speed < -1 || speed > 60 || Math.abs(this.scheduled - day) > 40)
      this.scheduled = day
    else if (speed > 0.05) {
      const to = day + speed * ahead
      for (let s = Math.floor(this.scheduled) + 1; s <= to; s++) {
        // The light may be a little early or a little late. Nobody who sings to it ever is.
        let at = Math.round((song + (s - day) / speed) / SHORT) * SHORT
        if (at < song) at += SHORT
        const k = mod(s, STEPS)
        for (const t of this.things) {
          if (t.state !== 'ground' || !t.awake || t.mute) continue
          if (t.step === k) this.cue(t, at, 'dawn')
          else if (t.dusk === k) this.cue(t, at, 'dusk')
        }
      }
      this.scheduled = Math.max(this.scheduled, to)
    }
    const beat = song / STEP
    if (Number.isNaN(this.lapScheduled) || Math.abs(this.lapScheduled - beat) > 4) this.lapScheduled = beat
    const to = beat + ahead / STEP
    for (let s = Math.floor(this.lapScheduled) + 1; s <= to; s++)
      for (const t of this.things)
        if (t.state === 'orbit' && t.ring && !t.mute && mod(s - t.ring.slot, t.ring.bars * 8) === 0)
          this.cue(t, s * STEP, 'lap')
    this.lapScheduled = Math.max(this.lapScheduled, to)

    for (let i = this.queue.length - 1; i >= 0; i--) {
      const q = this.queue[i]
      if (q.at > song) continue
      this.queue.splice(i, 1)
      if (q.thing.state === 'gone') continue
      q.thing.hum(q.kind === 'lap' ? 0.16 : q.kind === 'dawn' ? 0.55 : 0.4, q.kind === 'dusk' ? 0.5 : 1)
      if (q.kind !== 'lap') g.sparkle(q.thing, q.kind)
    }
  }
  private lastDay = 0
  private cue(thing: Thing, at: number, kind: 'dawn' | 'dusk' | 'lap') {
    this.queue.push({ at, thing, kind })
    this.game.emit('sing', { thing, when: at, kind })
  }

  /** How many awake things are standing within a patch. */
  count(f: (t: Thing) => boolean) {
    return this.things.reduce((n, t) => n + (t.state !== 'gone' && f(t) ? 1 : 0), 0)
  }
  get orbiting() {
    return this.things.filter((t) => t.state === 'orbit')
  }
}

/** Does carrying this change other things? */
export const giver = (id: string): Mod | null =>
  id === 'thunder' ? 'electric' : id in products ? (id as Mod) : null
export const bald = (dir: T.Vector3) => {
  const [lon, lat] = lonLat(dir.x, dir.y, dir.z)
  return Math.hypot(wrap(lon - baldSpot[0]) * Math.cos(lat), lat - baldSpot[1]) / baldSpot[2]
}
