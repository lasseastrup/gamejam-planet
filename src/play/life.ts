/** What goes on by itself: shops knit, clouds drift, bubbles rise, rockets leave, and mouths chew. */
import * as T from 'three'
import type { Game, Part } from '../game'
import { clamp, drip, ease, lerp, smooth, TAU } from '../core/util'
import type { PlanetId } from '../world/cast'
import { fromLonLat, lonLat } from '../world/sculpt'
import { burst, party } from './effects'
import type { Mod } from './catalog'
import type { Place } from './place'
import type { Thing } from './thing'

const v = new T.Vector3(),
  w = new T.Vector3(),
  q = new T.Quaternion(),
  Y = new T.Vector3(0, 1, 0)

/** As far round as this from whoever is looking, something can still be seen for what it is. A bit further, if it is big. */
const PLAIN = 0.85,
  /** And from here on it cannot be seen at all. */
  HIDDEN = 1.75
/** These do not mind getting their feet wet. */
const swims = new Set(['fish', 'cloud'])

/** Who turns out what, how often, and how many may lie about. */
const makers: Record<string, { mod: Mod; every: number }> = {
  knitwear: { mod: 'hat', every: 9 },
  royalhive: { mod: 'big', every: 11 },
}
const native: Partial<Record<PlanetId, { id: string; most: number; every: number }>> = {
  lagoon: { id: 'bubble', most: 3, every: 7 },
  frost: { id: 'ice', most: 3, every: 9 },
  rose: { id: 'rose', most: 4, every: 8 },
}

export class Life implements Part {
  private timers = new WeakMap<Thing, number>()
  private natives = new Map<Place, number>()
  private cloudy = new Map<Place, number>()
  /** In somebody's mouth. */
  readonly chewing: { place: Place; thing: Thing; t: number }[] = []
  /** Until somebody next looks whether anything has run out. */
  private roll = 4
  /** What it takes to do what somebody has just asked for, if it takes anything in particular. */
  needs: (place: Place) => readonly string[] = () => []
  /** Until somebody next looks whether there is any of that about. */
  private check = 1
  /** On their way over, and where to. */
  private readonly coming = new Map<Thing, T.Vector3>()
  /** Somebody else is dealing with whatever goes into this mouth. */
  swallow: ((place: Place, thing: Thing) => boolean) | null = null
  /** Somebody is having a conversation. */
  hush: () => boolean = () => false
  /** Which natives have started turning up. */
  readonly stocked = new Set<PlanetId>()

  constructor(readonly game: Game) {
    game.parts.add(this)
    game.on('arrive', ({ place }) => this.game.hand.held?.adopt(place))
    game.on('eaten', ({ place, thing }) => {
      if (this.swallow?.(place, thing)) return
      thing.state = 'hung'
      thing.root.visible = false
      this.chewing.push({ place, thing, t: 0 })
    })
    game.on('land', ({ thing }) => {
      if (thing.id === 'rocket' && !thing.behave) this.countdown(thing)
      // Ice gives way when it is dropped from high enough: higher than anything is usually carried, and lower than orbit.
      if (thing.mods.has('ice') && this.fell.get(thing)! > 0.2) this.smash(thing)
    })
    game.on('release', ({ thing }) => this.fell.set(thing, thing.pos.length() - thing.place.floor(thing.dir)))
  }
  readonly fell = new WeakMap<Thing, number>()

  smash(t: Thing) {
    t.takeOff('ice')
    t.awake = true
    burst(t.place, t.pos, {
      kind: ['flake', 'sparkle', 'paper'],
      n: 30,
      colour: ['#dff6ff', '#bfe9ff', '#ffffff'],
      size: 0.028,
      speed: 0.9,
      up: 0.5,
      weight: 2.2,
      spin: 9,
    })
    t.lift.kick(3)
    this.game.emit('smash', { thing: t })
  }

  /** Clouds that were here before anybody, and more whenever some have been taken. */
  overcast(p: Place, most = 6) {
    this.cloudy.set(p, most)
    for (let i = 0; i < most; i++) this.cloud(p, (i / most) * TAU + 0.5, i % 3 ? 0.92 - 0.1 * (i % 2) : -0.72)
  }
  private cloud(p: Place, lon: number, lat: number) {
    const t = p.spawn('cloud', v.set(...fromLonLat(lon, lat)))
    t.heavy = 2
    t.mute = true
    const pace = 0.012 + Math.random() * 0.012
    t.behave = (dt) => {
      if (t.awake) {
        t.mute = false
        t.behave = null
        return
      }
      t.dir.applyQuaternion(q.setFromAxisAngle(Y, pace * dt)).normalize()
      t.pos.copy(t.dir).multiplyScalar(lerp(t.pos.length(), p.floor(t.dir) + t.floats, ease(1.5, dt)))
    }
    return t
  }

  private countdown(t: Thing) {
    let clock = 0
    let said = 0
    const g = this.game
    const smoke = drip()
    t.behave = (dt) => {
      if (t.state === 'held' || t.state === 'orbit' || t.state === 'gone') {
        t.behave = null
        t.leanZ.set(0)
        return
      }
      clock += dt
      if (t.state === 'ground') {
        const k = smooth(0.6, 2.6, clock)
        t.leanZ.x = Math.sin(clock * 60) * 0.05 * k
        const n = smoke(60 * k, dt)
        if (n)
          burst(t.place, t.pos, {
            kind: 'puff',
            n,
            colour: ['#fff6e2', '#e9d9b6'],
            size: 0.035,
            speed: 0.3,
            up: 0.04,
            weight: 0,
            drag: 3,
          })
        if (Math.floor(clock) > said && said < 3) g.emit('count', { thing: t, left: 3 - said++ })
        if (clock > 3) {
          t.state = 'air'
          t.place.fillIn(t)
          t.vel.copy(t.dir).multiplyScalar(0.5)
          g.emit('launch', { thing: t })
        }
        return
      }
      t.vel.addScaledVector(t.dir, 5.4 * dt)
      burst(t.place, v.copy(t.pos).addScaledVector(t.dir, -0.01), {
        kind: ['glow', 'puff', 'star'],
        n: smoke(120, dt),
        colour: ['#ffd05a', '#fff1d8', '#ff8a4a'],
        size: 0.034,
        speed: 0.12,
        up: -0.5,
        weight: 0,
        drag: 1.5,
        power: 1.6,
      })
    }
  }

  update(dt: number, time: number) {
    const g = this.game
    const here = g.place
    // Grass gives way under the saucer.
    const grass = here.living.grass
    if (grass) {
      const h = g.hand
      const low = h.miss < 1 && g.rig.far < 0.2 && !g.rig.travelling && !g.saucer.away && !h.post
      const u = grass.material.uniforms.uPress.value as T.Vector4
      const k = low ? (h.held ? 1 : 0.62) : 0
      if (low) u.set(h.dir.x, h.dir.y, h.dir.z, u.w)
      u.w = lerp(u.w, k, ease(9, dt))
    }

    for (const c of [...this.chewing]) this.chew(c, dt, time)

    // Nobody wants a cloud in their face while they are talking.
    if (this.hush()) {
      const f = here.living.who.face.plate
      for (const t of here.things) {
        if (!t.floats || t.state !== 'ground' || t.fixed || t.dir.z < 0) continue
        const [lon, lat] = lonLat(t.dir.x, t.dir.y, t.dir.z)
        const x = lon / f.w,
          y = (lat - f.y) / f.h
        const r = Math.hypot(x, y)
        if (r > 1.12) continue
        const k = (dt * 0.75) / (r + 0.05)
        t.dir.set(...fromLonLat(lon + (Math.abs(x) < 0.05 ? 0.4 : x) * k * f.w, lat + y * k * f.h * 0.6))
        t.pos.copy(t.dir).multiplyScalar(here.floor(t.dir) + t.floats)
      }
    }

    for (const p of g.places.values()) {
      if (p !== here && !g.rig.travelling && p.things.length > 60) continue
      for (const t of p.things) {
        const m = makers[t.id]
        // Once she has shown everybody how, every royal hive does it.
        const at = t.awake || (t.id === 'royalhive' && (g.save.flags.jelly || this.needs(p).includes(t.id)))
        if (!m || t.state !== 'ground' || !at) continue
        const left = (this.timers.get(t) ?? 3.5) - dt
        this.timers.set(t, left)
        if (left > 0) continue
        this.timers.set(t, m.every)
        const mine = p.things.filter((o) => o.id === m.mod && o.dir.distanceTo(t.dir) < 0.34).length
        if (mine >= 2 || p.count((o) => o.id === m.mod && o.state !== 'orbit') >= 5) continue
        const o = p.spawn(m.mod, t.dir, { awake: true })
        o.grow.x = 0.1
        o.pos.copy(t.pos).addScaledVector(t.dir, t.size * 0.8)
        o.state = 'air'
        w.randomDirection()
        w.addScaledVector(t.dir, -w.dot(t.dir)).normalize()
        o.vel.copy(t.dir).multiplyScalar(0.8).addScaledVector(w, 0.34)
        t.squash.kick(5)
        g.emit('made', { thing: o, by: t })
      }
    }

    const n = native[here.id]
    if (n && this.stocked.has(here.id) && !g.rig.travelling) {
      const left = (this.natives.get(here) ?? 2) - dt
      this.natives.set(here, left)
      if (left < 0) {
        this.natives.set(here, n.every)
        if (here.count((t) => t.id === n.id && t.state !== 'held' && t.state !== 'orbit') < n.most)
          this.crop(here, n.id)
      }
    }

    // Nobody ever runs out of anything.
    if ((this.roll -= dt) < 0 && !g.rig.travelling && !this.hush()) {
      this.roll = 4
      for (const [id, where] of here.locals)
        if (here.left(id) < Math.min(2, where.length)) {
          this.another(here, id, where)
          break
        }
    }

    // And nobody has to go and look for what they have been asked for.
    const { rig } = g,
      wanted = rig.locked || rig.travelling || rig.far > 0.1 || this.hush() ? [] : this.needs(here)
    // Not while anybody is still looking somewhere else. It would be a pity to miss it.
    if (!wanted.length || Math.hypot(rig.yaw.v, rig.pitch.v) > 0.25) this.check = 1.1
    else if ((this.check -= dt) < 0) {
      this.check = 0.7
      const id = wanted.find((id) => !this.handy(here, id))
      if (id) this.fetch(here, id)
    }

    for (const [p, most] of this.cloudy) {
      if (Math.random() > dt * 0.06 || p.count((t) => t.id === 'cloud' && !t.awake) >= most) continue
      const c = this.cloud(p, Math.random() * TAU, Math.random() < 0.6 ? 0.88 : -0.72)
      c.grow.x = 0.01
    }
    this.lights(dt, time)
  }

  /** A flower, somewhere in view. */
  bloom(p: Place) {
    for (let i = 0; i < 14; i++) {
      v.copy(p.gaze).add(w.randomDirection().multiplyScalar(0.85)).normalize()
      if (p.facePart(v, 1.15) || p.wet(v) || p.nearest(v, 0.09)) continue
      const t = p.spawn(Math.random() < 0.65 ? 'flower' : 'bloom', v)
      t.grow.x = 0.01
      t.grow.to = 0.85 + Math.random() * 0.4
      this.game.emit('sprout', { thing: t })
      return t
    }
    return null
  }
  /** One more, near where the last ones were, and nearest to where somebody is looking. */
  private another(p: Place, id: string, where: [number, number][]) {
    const [at] = where.map(([lon, lat]) => p.dry(lon, lat)).sort((a, b) => b.dot(p.gaze) - a.dot(p.gaze))
    const t = p.spawn(id, at)
    t.grow.x = 0.01
    t.lift.kick(3)
    burst(p, t.pos, { kind: 'puff', n: 7, colour: '#fff6e2', size: 0.03, speed: 0.25, up: 0.3 })
    this.game.emit('sprout', { thing: t })
  }
  /** Somebody can see one of those from here, or has got hold of it, or will in a moment. */
  private handy(p: Place, id: string) {
    for (const t of this.coming.keys()) if (t.state !== 'hung') this.coming.delete(t)
    const near = (t: Thing) =>
      t.dir.angleTo(p.gaze) < PLAIN + (t.size > 0.1 ? 0.25 : 0) && this.shown(p, t.dir, 0.02)
    return (
      this.game.hand.held?.id === id ||
      [...this.coming.keys()].some((t) => t.id === id && t.place === p) ||
      p.things.some(
        (t) => t.id === id && !t.fixed && !t.solo && (t.state === 'air' || (t.state === 'ground' && near(t))),
      )
    )
  }
  /** Is that in the picture, and not right at the edge of it? */
  private shown(p: Place, dir: T.Vector3, margin: number) {
    const { x, y, z } = this.game.stage.project(
      p.living.ground.localToWorld(w.copy(dir).multiplyScalar(p.floor(dir) + 0.03)),
      w,
    )
    return z > 0 && Math.max(Math.abs(x - 0.5), Math.abs(y - 0.5)) < 0.5 - margin
  }
  /** One of those comes over. Nobody has called it, but it has heard that somebody might. */
  private fetch(p: Place, id: string) {
    // Whoever has been put somewhere stays there.
    const [idle] = p.things
      .filter((t) => t.id === id && t.state === 'ground' && !t.awake && !t.fixed && !t.solo && !t.mods.size)
      .sort((a, b) => b.dir.dot(p.gaze) - a.dir.dot(p.gaze))
    // It would rather have some room, but it can squeeze in.
    let to: T.Vector3 | null = null
    for (const room of [0.22, 0.13, 0.07, 0]) if ((to = this.clearing(p, id, room, idle?.dir))) break
    if (!to) return
    // From where it was, or if nobody can see that from here, from just over the horizon.
    const from =
      idle && idle.dir.angleTo(p.gaze) < HIDDEN
        ? idle.dir.clone()
        : p.gaze.clone().applyAxisAngle(w.crossVectors(p.gaze, to).normalize(), HIDDEN)
    const t = idle ?? (id === 'cloud' ? this.cloud(p, ...lonLat(from.x, from.y, from.z)) : p.spawn(id, from))
    p.fillIn(t)
    t.grow.set(1)
    this.hop(t, from, to)
  }
  /** Somewhere in the middle of the picture with nobody on it, and as near to somebody as possible. */
  private clearing(p: Place, id: string, room: number, near?: T.Vector3) {
    const right = new T.Vector3().crossVectors(p.above, p.gaze).normalize(),
      up = new T.Vector3().crossVectors(p.gaze, right)
    let best: T.Vector3 | null = null,
      least = Infinity
    for (let i = 0; i < 150; i++) {
      const r = 0.3 + 0.7 * Math.sqrt(i / 150),
        a = i * 2.4
      const at = p.gaze
        .clone()
        .multiplyScalar(Math.cos(r))
        .addScaledVector(right, Math.sin(r) * Math.cos(a))
        .addScaledVector(up, Math.sin(r) * Math.sin(a))
      let bad = Math.abs(r - 0.6) + (near ? 0.5 * at.distanceTo(near) : 0.2 * Math.abs(Math.sin(a)))
      if (bad >= least || p.facePart(at, 1.2) || p.nearest(at, room) || !this.shown(p, at, 0.1)) continue
      if (!swims.has(id) && p.wet(at)) continue
      if ([...this.coming.values()].some((o) => o.distanceTo(at) < room)) continue
      bad += 0.09 * this.screened(p, at)
      if (bad >= least) continue
      least = bad
      best = at
    }
    return best
  }
  /** How many trees somebody would have to look past to see that. */
  private screened(p: Place, at: T.Vector3) {
    const far = at.dot(p.gaze)
    let n = 0
    for (const { positions, count } of p.living.data.props.sets)
      for (let i = 0; i < count; i++) {
        v.fromArray(positions, i * 3).normalize()
        if (v.distanceTo(at) < 0.15 && v.dot(p.gaze) > far) n++
      }
    return n
  }
  /** Whatever it is, it gets there in little jumps. Clouds have never seen the point of those. */
  private hop(t: Thing, from: T.Vector3, to: T.Vector3) {
    const p = t.place,
      { awake, behave } = t,
      round = from.angleTo(to),
      jumps = Math.max(2, Math.round(round / 0.19)),
      high = t.floats > 0.1 ? 0 : t.animal ? 0.075 : 0.05,
      axis = new T.Vector3().crossVectors(from, to).normalize()
    let time = 0,
      jump = 0
    this.coming.set(t, to)
    t.state = 'hung'
    t.awake = true
    t.behave = (dt) => {
      // Somebody could not wait.
      if (t.state !== 'hung') return void (t.behave = behave)
      time = Math.min(jumps, time + dt / 0.3)
      const k = time % 1
      t.dir
        .copy(from)
        .applyAxisAngle(axis, (round * (Math.floor(time) + (high ? smooth(0.12, 1, k) : k))) / jumps)
      t.pos.copy(t.dir).setLength(p.floor(t.dir) + t.floats + high * Math.sin(Math.PI * smooth(0.12, 1, k)))
      t.up.copy(t.dir)
      if (Math.floor(time) === jump) return
      jump = Math.floor(time)
      if (high) t.squash.kick(5)
      if (time < jumps) return void (high && this.game.emit('bounce', { thing: t, speed: 0.22 }))
      // And then it has a nap. It was quite a long way.
      t.behave = behave
      t.awake = awake
      t.stand(to)
      p.tune(t)
      this.game.emit('land', { thing: t, speed: 0.45, water: p.wet(to) })
      p.sparks.emit({ at: t.pos, kind: 'ring', colour: '#fff1a8', size: 0.13, life: 0.9, power: 1 })
    }
  }
  /** Something the ground here gives away. */
  crop(p: Place, id: string) {
    for (let i = 0; i < 12; i++) {
      v.copy(p.gaze).add(w.randomDirection().multiplyScalar(0.75)).normalize()
      if (p.facePart(v, 1.25) || p.nearest(v, 0.16)) continue
      if ((id === 'bubble') !== p.wet(v)) continue
      const t = p.spawn(id, v, { awake: true })
      t.grow.x = 0.01
      if (id === 'bubble') {
        t.pos.copy(t.dir).multiplyScalar(p.floor(t.dir) - 0.02)
        t.behave = (dt) => {
          if (t.state === 'ground')
            t.pos.lerp(w.copy(t.dir).multiplyScalar(p.floor(t.dir) + t.floats), ease(1.1, dt))
        }
        burst(p, t.pos, {
          kind: 'drop',
          n: 8,
          colour: ['#dffcff', '#8ff0ff'],
          size: 0.013,
          speed: 0.2,
          up: 0.4,
          weight: 2,
        })
      } else
        burst(p, t.pos, {
          kind: id === 'ice' ? 'flake' : 'petal',
          n: 7,
          colour: id === 'ice' ? '#e8f8ff' : '#ff8fc0',
          size: 0.02,
          speed: 0.3,
          up: 0.3,
        })
      this.game.emit('sprout', { thing: t })
      return t
    }
    return null
  }

  private chew(c: (typeof this.chewing)[0], dt: number, time: number) {
    const F = c.place.living.face
    const before = c.t
    c.t += dt
    F.open = 0
    // Down, up, down, up, and then a thought.
    if (c.t < 1.5) {
      if (Math.floor(c.t / 0.24) !== Math.floor(before / 0.24)) {
        F.jolt('open', 5)
        F.jolt('wide', -3)
        this.game.emit('chew', { place: c.place, thing: c.thing })
      }
      return
    }
    if (c.t < 2.1) return
    this.chewing.splice(this.chewing.indexOf(c), 1)
    this.spit(c.place, c.thing)
    void time
  }
  /** Back into the light. */
  spit(p: Place, t: Thing) {
    const m = p.living.who.face.mouth
    const F = p.living.face
    F.jolt('open', 13)
    t.root.visible = true
    t.dir.set(...fromLonLat(0, m.y))
    t.pos.copy(t.dir).multiplyScalar(p.floor(t.dir) + 0.03)
    t.state = 'air'
    t.bounces = 0
    t.vel.copy(t.dir).multiplyScalar(1.25)
    t.vel.x += (Math.random() < 0.5 ? -1 : 1) * (0.75 + Math.random() * 0.3)
    t.vel.y -= 0.35
    t.grow.kick(5)
    burst(p, t.pos, { kind: 'drop', n: 12, colour: '#dff3ff', size: 0.014, speed: 0.5, up: 0.7, weight: 2 })
    this.game.emit('spat', { place: p, thing: t })
  }

  // ---------------------------------------------------------------- after dark

  private beams = new Map<Thing, T.Group>()
  private lights(dt: number, time: number) {
    const p = this.game.place
    for (const t of p.things) {
      if (t.state === 'gone') continue
      const night = 1 - p.living.daylight(t.dir)
      if (t.id === 'lighthouse' && t.awake) {
        let b = this.beams.get(t)
        if (!b) {
          b = lamp(t.place)
          t.body.add(b)
          this.beams.set(t, b)
        }
        b.rotation.y = time * 0.9
        const on = lerp((b.userData.on as number) ?? 0, 0.18 + 0.82 * night, ease(2, dt))
        b.userData.on = on
        for (const c of b.children) ((c as T.Mesh).material as T.ShaderMaterial).uniforms.uOn.value = on
      }
      if (t.id === 'campfire' && Math.random() < dt * 9)
        p.sparks.emit({
          at: v.copy(t.pos).addScaledVector(t.dir, t.size * 0.5),
          vel: w.copy(t.dir).multiplyScalar(0.2).add(tiny()),
          kind: 'glow',
          colour: Math.random() < 0.5 ? '#ffb347' : '#ff7a3c',
          size: 0.008,
          life: 1.1,
          power: 2.4,
          drag: 0.6,
        })
      if (t.id === 'hive' || t.id === 'royalhive') {
        if (Math.random() < dt * 2.4)
          p.sparks.emit({
            at: v.copy(t.pos).addScaledVector(t.dir, t.size * 0.6),
            vel: w.copy(t.dir).multiplyScalar(0.05).add(tiny(0.3)),
            kind: 'glow',
            colour: '#ffd84a',
            size: 0.007,
            life: 1.5,
            drag: 0.9,
          })
      }
      if (t.id === 'disco' && t.awake) {
        t.yaw += dt * 1.6
        if (Math.random() < dt * 7)
          p.sparks.emit({
            at: v.copy(t.pos).addScaledVector(t.dir, t.size * 0.6),
            vel: w.randomDirection().multiplyScalar(0.7),
            kind: 'sparkle',
            colour: party[Math.floor(Math.random() * 6)],
            size: 0.024,
            life: 0.7,
            power: 1.8,
            drag: 1.4,
          })
      }
      if (t.id === 'crystal' && Math.random() < dt * 2)
        p.sparks.emit({
          at: v.copy(t.pos).addScaledVector(t.dir, t.size * (0.3 + Math.random() * 0.7)),
          vel: tiny(0.05),
          kind: 'sparkle',
          colour: '#d9b8ff',
          size: 0.018,
          life: 0.8,
          power: 1.6,
        })
      if (t.id === 'frog' && t.awake && t.state === 'ground' && Math.random() < dt * 0.25) t.lift.kick(4.5)
      if (t.mods.has('rose') && Math.random() < dt * 0.9)
        p.sparks.emit({
          at: v.copy(t.pos).addScaledVector(t.dir, t.size),
          vel: w.copy(t.dir).multiplyScalar(0.14).add(tiny(0.04)),
          kind: 'heart',
          colour: '#ff6d9c',
          size: 0.024,
          life: 1.3,
          drag: 0.8,
        })
      if (t.mods.has('electric') && Math.random() < dt * 5)
        p.sparks.emit({
          at: v.copy(t.pos).addScaledVector(t.dir, t.size * Math.random()),
          vel: tiny(0.5),
          kind: 'sparkle',
          colour: '#aef4ff',
          size: 0.02,
          life: 0.25,
          power: 2.2,
        })
    }
    for (const [t, b] of this.beams)
      if (t.state === 'gone') {
        b.removeFromParent()
        this.beams.delete(t)
      }
  }
  static clamp = clamp
}
const small = new T.Vector3()
const tiny = (k = 0.1) => small.randomDirection().multiplyScalar(k)

/** Two arms of light. */
export function lamp(p: Place) {
  const g = new T.Group()
  for (const s of [1, -1]) {
    const c = new T.CylinderGeometry(0.62, 0.05, 4.6, 24, 1, true)
      .translate(0, 2.3, 0)
      .rotateX((Math.PI / 2) * s)
    const m = new T.ShaderMaterial({
      name: 'Lamp',
      uniforms: { uOn: { value: 0 }, uTime: p.living.view.uniforms.uTime },
      vertexShader:
        'varying float vZ; varying vec3 vN; varying vec3 vP; void main(){ vZ = abs(position.z) / 4.6; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader:
        'uniform float uOn; varying float vZ; varying vec3 vN; varying vec3 vP; void main(){ float f = pow(abs(dot(normalize(vN), normalize(cameraPosition - vP))), 1.5); float a = f * pow(1.0 - vZ, 1.7) * uOn * 0.6; gl_FragColor = vec4(vec3(1.0, 0.87, 0.55) * a, a * 0.2); }',
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
    })
    const mesh = new T.Mesh(c, m)
    mesh.renderOrder = 6
    g.add(mesh)
  }
  g.position.y = 0.82
  return g
}
