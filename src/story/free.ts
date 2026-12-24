/** Nobody needs anything. This is where it stops being a story and is somewhere to be. */
import * as T from 'three'
import { atOnce } from '../core/slowly'
import { clamp, ease, lerp, mod, smooth, TAU, wrap } from '../core/util'
import type { Singer } from '../audio/theory'
import type { Style } from '../audio/score'
import { skip } from '../play/day'
import { burst } from '../play/effects'
import type { Trinket } from '../play/hand'
import type { Place } from '../play/place'
import { NARROW } from '../play/rig'
import { Saucer } from '../play/saucer'
import type { Pose } from '../play/track'
import { drawing } from '../render/gifts'
import { GlowStars } from '../render/glowstars'
import { Hole } from '../render/hole'
import { Marble } from '../render/marble'
import type { Badge } from '../ui/badges'
import { Guide, short } from '../ui/guide'
import { lonLat } from '../world/sculpt'
import { advise, type Advice } from './advice'
import type { Company } from './company'
import type { Director } from './director'
import { GAP, six, song, swirl, together, type Stage } from './finale'
import { FRONT, SEATS } from './line'
import { lines } from './lines'
import { Beyond } from './outside'
import { pairOf, pairs, type Pair } from './pairs'
import { everything, float, presents, stickPlaster } from './presents'
import { over, type Beat } from './runner'
import { around, type Sitter } from './shots'

/** Anything that can hang somewhere. */
export interface Body {
  readonly id: string
  readonly position: T.Vector3
  readonly living: { readonly size: number }
}
/** This close, edge to edge, is next door. */
const DOOR = 4.6
/** As far out as anybody would want to live. */
const EDGE = 57
/** Everybody's place in the band. */
export const STAGE: Record<Singer, T.Vector3> = {
  lagoon: SEATS[0],
  frost: SEATS[1],
  bram: SEATS[2],
  rose: SEATS[3],
  honey: SEATS[4],
  mo: GAP,
}
/** And where they are when it has only just stopped being a story: anywhere, with room between. */
const HOMES: Record<Singer, T.Vector3> = {
  lagoon: new T.Vector3(-32, 0, 0),
  frost: new T.Vector3(-26, 0, -23),
  bram: new T.Vector3(-6, 0, -34),
  mo: new T.Vector3(9, 0, -27),
  rose: new T.Vector3(23, 0, -23),
  honey: new T.Vector3(33, 0, 1),
}
const Y = new T.Vector3(0, 1, 0)
const v = new T.Vector3(),
  w = new T.Vector3(),
  u = new T.Vector3(),
  e = new T.Vector3()
const styles: Partial<Record<string, Style>> = {
  bram: 'bram',
  lagoon: 'lagoon',
  honey: 'honey',
  frost: 'frost',
  rose: 'rose',
  mo: 'mo',
}
/** Things people say when nobody has asked them anything. */
const idle = [['i3'], ['i6'], ['i4', 'i5'], ['i8'], ['i9'], ['i7']]

/** Which way to face so that there is light on it and somebody can see it. `toward` is worth a glance. */
export const turned = (at: T.Vector3, eye: T.Vector3, toward?: T.Vector3 | null, most = 0.42) => {
  const sun = Math.atan2(-at.x, -at.z)
  let want = Math.atan2(eye.x - at.x, eye.z - at.z)
  if (toward) want += clamp(wrap(Math.atan2(toward.x - at.x, toward.z - at.z) - want), -most, most)
  return sun + clamp(wrap(want - sun), -1.25, 1.25)
}
/** Turn somebody round, by letting the day do it. No further than `most` at a time, in radians. */
export const turn = (p: Place, yaw: number, k = 1, most = 9) => {
  const L = p.living
  // Whoever has only just been put somewhere has the sun on the other side.
  if (k === 1) L.turn()
  skip(p, L.phase + clamp(wrap(L.angle - yaw) * k, -most, most) / TAU)
}

export class Evening {
  readonly people: Place[]
  readonly d: Director
  readonly c: Company
  readonly marble: Marble
  readonly glow: GlowStars
  readonly hole: Hole
  /** Everybody who can be a neighbour. */
  readonly bodies: Body[]
  /** Whoever is being carried is about to live next to this. */
  private next: Body | null = null
  private wide = false
  /** How far up everybody has their chin, to see who is up there. */
  private chin = 0
  private filming = false
  private going = false
  /** Somebody has put the button back. */
  night = false
  /** Seconds since anything in particular happened. */
  lull = 0
  /** And how long somebody has been looking at the map, all told. */
  private mapped = 0
  private hearts = 0
  private asked = false
  /** Off to see what is through there. */
  private leaving = false
  private wanted: string[] = []
  private taps = 0
  private boy: Saucer | null = null
  private drift = -0.4

  constructor(readonly s: Stage) {
    const { d, c, her, button: b } = s,
      g = d.game
    this.d = d
    this.c = c
    this.people = six.map((id) => s.P(id))
    this.marble = new Marble(g.stage.scene.background as T.CubeTexture)
    this.marble.mesh.visible = false
    this.glow = new GlowStars(g.sew().light)
    this.glow.mesh.visible = false
    g.stage.scene.add(this.marble.mesh, this.glow.mesh)
    this.bodies = [...this.people, this.marble]
    this.hole = new Hole(g.sew(), new T.Vector3(-55.7, -101.5, -65.8))
    this.hole.tap = () => (this.leaving = true)
    let clanks = 0
    this.hole.onClank = () => {
      const e = d.sound?.engine
      e?.play(['anvil', 'ratchet', 'anvil', 'wood'][clanks % 4], { gain: 0.07, rate: 0.7 + 0.1 * (clanks % 3), dark: 900, room: 0.9, bus: 'effects' }) // prettier-ignore
      clanks++
    }
    g.sew().group.add(this.hole.group)

    const self = this
    const aurora: Trinket = {
      id: 'sun',
      title: 'Aurora',
      get note() {
        return advise(['Click for the song', 'Tap for the song', 'A for the song'], g.input)
      },
      position: her.position,
      living: her,
      fixed: true,
      get hidden() {
        return self.night
      },
      tap: () => (this.asked = true),
    }
    const button: Trinket = {
      id: 'button',
      title: 'The button',
      get note() {
        return self.night ? undefined : 'It still fits'
      },
      position: b.group.position,
      living: {
        get size() {
          return b.group.scale.x
        },
      },
      tap: () => (this.night ? this.morning() : this.flick()),
    }
    this.marble.tap = () => {
      d.sound?.engine.play('glock', { note: 93, gain: 0.12, bus: 'things', room: 0.9 })
      d.sound?.engine.play('dink', { gain: 0.22, rate: 1.9, bus: 'effects', room: 0.5 })
    }
    g.hand.trinkets.push(aurora, button, this.marble, this.hole)
    g.onHaul = (p, to, dt) => this.carry(p, to, dt)
    g.onRoll = (what, to, dt) => {
      if (what === button) this.wear(to, dt)
      else this.carry(what as Marble, to, dt)
    }
    g.on('tow', ({ id, held }) => {
      if (!held) this.put(s.P(id as Singer))
      else s.P(id as Singer).living.face.express('surprise')
    })
    g.on('roll', ({ what, held }) => {
      if (held) this.lull = 0
      if (held && what === button && this.night) this.morning()
      if (held) return
      if (what === button) this.letGo()
      else this.put(what as Marble)
    })
    g.on('arrive', ({ place }) => {
      if (g.rig.far < 0.5) d.music(styles[place.id] ?? 'bram', 0.5)
    })
    g.on('zoom', ({ far }) => far && d.music('space', this.night ? 0.12 : 0.42))
    for (const k of ['make', 'give', 'grab', 'land', 'line'] as const) g.on(k, () => (this.lull = 0))
    g.hand.onTap = () => this.tapped()
    g.parts.add({ update: (dt, time) => this.update(dt, time) })
  }

  // ---------------------------------------------------------------- where everybody lives

  /** Put everybody where they were left. */
  settleIn() {
    const { d, s } = this,
      g = d.game,
      b = s.button
    const first = !d.flag('evening')
    for (const p of this.people) {
      const at = g.save.moved[p.id]
      if (!first && at) p.position.fromArray(at)
      else {
        p.position.copy(HOMES[p.id as Singer])
        g.save.moved[p.id] = p.position.toArray()
      }
      d.open.add(p.id)
      g.towable.add(p.id)
      d.ui?.known.add(p.id)
      p.secret = false
      p.hungry = true
    }
    if (g.save.marble) this.hang(new T.Vector3(...g.save.marble))
    // Everything that was ever given is still about.
    if (d.flag('stars')) {
      this.glow.mesh.visible = true
      this.glow.all()
    }
    if (d.flag('plaster')) stickPlaster(s.P('bram'))
    if (d.flag('duck')) float(s.P('lagoon'), d.sound).grow.set(1)
    if (d.flag('picture')) g.sew().group.add(atOnce(drawing(g.sew().light, g.save.colour)).mesh)
    if (d.flag('gold')) g.saucer.gild()
    g.power = 3
    g.grand = 0
    g.sew().openTo = 0
    g.sew().open = 0
    d.choir.resting.clear()
    for (const id of ['B', 'L', 'H', 'R', 'M', 'A'] as const) d.talk.rest[id] = 'happy'
    d.talk.rest.F = 'calm'
    // One moon more than there was.
    b.free = true
    b.u.uFree.value = 1
    b.u.uGlow.value = b.u.uRays.value = 0
    for (const t of b.threads) {
      t.snapped = true
      t.gone = 1
    }
    for (const p of b.parts) p.visible = true
    if (first) {
      d.mark('base', this.count)
      d.mark('evening')
    }
  }
  /** The marble has somewhere to be. */
  hang(at: T.Vector3) {
    this.marble.position.copy(at)
    this.marble.mesh.visible = true
  }
  keep(b: Body, at = b.position) {
    const save = this.d.game.save,
      to = at.toArray().map((n) => Math.round(n * 100) / 100) as [number, number, number]
    if (b === this.marble) save.marble = to
    else save.moved[b.id as Singer] = to
    this.d.game.keep()
  }
  get count() {
    const s = this.d.game.save
    return new Set(s.found).size + s.mods.length + (s.met?.length ?? 0)
  }
  static get total() {
    return Guide.total + pairs.length
  }
  private others(b: Body) {
    return this.bodies.filter((q) => q !== b && (q !== this.marble || this.marble.mesh.visible))
  }

  /** Carry somebody about: over the top of anybody in the way, and round the sun, not through it. */
  private carry(b: Body, to: T.Vector3, dt: number) {
    const goal = v.copy(to).setY(3)
    let gap = DOOR
    this.next = null
    for (const q of this.others(b)) {
      const far = Math.hypot(q.position.x - b.position.x, q.position.z - b.position.z),
        sum = q.living.size + b.living.size
      goal.y = Math.max(goal.y, sum * 1.02 * smooth(sum * 1.05, sum * 0.5, far))
      if (far - sum < gap) {
        gap = far - sum
        this.next = q
      }
    }
    const least = this.sun.living.size + 0.5 + b.living.size,
      r = Math.hypot(goal.x, goal.z)
    if (r < least) goal.multiplyScalar(least / Math.max(r, 0.01)).setY(goal.y)
    if (r > EDGE) goal.multiplyScalar(EDGE / r).setY(goal.y)
    b.position.lerp(goal, ease(7, dt))
    if (Math.hypot(b.position.x, b.position.z) - least < Math.min(gap, 2.6)) this.next = this.sun
    this.lull = 0
    if (!this.next || (this.hearts -= dt) > 0) return
    this.hearts = 0.42
    this.love(b, 1)
    this.love(this.next, 1)
  }
  /** Hair and all. */
  readonly sun: Body = { id: 'sun', position: new T.Vector3(), living: { size: 11 } }

  /** Down again, wherever there is room. */
  private put(b: Body) {
    const g = this.d.game
    this.next = null
    const from = b.position.clone(),
      at = from.clone().setY(0)
    for (let i = 0; i < 40; i++) {
      let shoved = false
      for (const q of this.others(b)) {
        const need = q.living.size + b.living.size + 0.8
        w.copy(at).sub(q.position).setY(0)
        const far = w.length()
        if (far >= need) continue
        if (far < 0.05) w.set(0, 0, 1)
        at.addScaledVector(w.normalize(), need - far + 0.02)
        shoved = true
      }
      const r = Math.hypot(at.x, at.z),
        least = this.sun.living.size + 0.8 + b.living.size
      if (r < least) {
        at.multiplyScalar((least + 0.02) / Math.max(r, 0.01))
        shoved = true
      } else if (r > EDGE + 6) at.multiplyScalar((EDGE + 6) / r)
      if (!shoved) break
    }
    this.keep(b, at)
    const e = this.d.sound?.engine
    e?.play('tom', { gain: 0.3, rate: 0.9, bus: 'effects', room: 0.4, at: e.now + 0.3 })
    this.d.runner.run(
      over(0.55, (k) => {
        if (g.hand.tow === (b as unknown)) return
        b.position.lerpVectors(from, at, k * k * (3 - 2 * k))
      }),
    )
    const p = this.people.find((p) => p === b)
    if (p) {
      p.living.squash.kick(2)
      p.living.face.express('happy')
    }
    // Who is that, over there?
    let gap = DOOR,
      near: Body | null = null
    for (const q of this.others(b)) {
      const far = Math.hypot(q.position.x - at.x, q.position.z - at.z) - q.living.size - b.living.size
      if (far < gap) {
        gap = far
        near = q
      }
    }
    if (Math.hypot(at.x, at.z) - this.sun.living.size - b.living.size < Math.min(gap, 3.2)) near = this.sun
    if (near) this.d.runner.run(this.greet(b, near))
  }

  love(b: Body, n: number) {
    const p = this.people.find((p) => p === b)
    if (p)
      burst(p, v.set(0, 1.02, 0.2), {
        kind: 'heart',
        n,
        colour: ['#ff6f91', '#ff9ab0', '#ffd0d8'],
        size: 0.17,
        speed: 0.22,
        up: 0.6,
        weight: -0.2,
        life: 1.5,
        drag: 1.6,
        spread: 0.3,
      })
    else
      for (let i = 0; i < n; i++)
        this.s.air.emit({
          at: v
            .copy(b.position)
            .add(w.randomDirection().multiplyScalar(b.living.size * 0.5))
            .setY(b.position.y + b.living.size * 1.05),
          vel: w.randomDirection().multiplyScalar(1).setY(2.6),
          kind: 'heart',
          colour: '#ff6f91',
          size: 0.8,
          life: 1.5,
          weight: -0.5,
          drag: 1.4,
        })
  }

  // ---------------------------------------------------------------- people who had never spoken

  private *greet(a: Body, b: Body): Beat {
    const { d } = this,
      g = d.game
    yield 0.62
    const pair = pairOf(a.id, b.id)
    const met = (g.save.met ??= [])
    if (!pair || met.includes(pair.id) || d.talk.scene || this.night || g.hand.tow || g.rig.far < 0.5) {
      this.love(a, 4)
      this.love(b, 4)
      for (const q of [a, b]) this.hop(q)
      d.sound?.engine.play('harp', { note: 79, gain: 0.2, bus: 'things', room: 0.7 })
      d.sound?.engine.play('harp', { note: 83, gain: 0.2, at: d.sound.engine.now + 0.12, bus: 'things', room: 0.7 }) // prettier-ignore
      return
    }
    const first = !met.length
    yield () => !d.talk.now
    yield this.chat(pair)
    met.push(pair.id)
    g.keep()
    const last = lines[pair.lines[pair.lines.length - 1]]
    const by = (id: string): Badge => id as Badge
    d.ui?.met(
      pair.id,
      pair.who.map((id) => short[id]).join(' & '),
      `“${last.words.join(' ')}” ${met.length} of ${pairs.length}.`,
      pair.who.map(by),
    )
    g.emit('met', { id: pair.id })
    if (first) {
      yield 0.8
      yield d.say('j3')
    }
  }
  /** Introduced by somebody else. */
  meet(id: string) {
    const g = this.d.game,
      met = (g.save.met ??= [])
    if (!met.includes(id)) met.push(id)
    g.keep()
  }
  /** Room for somebody, next door to somebody else. */
  beside(p: Body, who: Body) {
    const r = who.living.size
    const saved = (b: Body) =>
      new T.Vector3(...(this.d.game.save.moved[b.id as Singer] ?? b.position.toArray()))
    if (p === this.sun)
      return saved(who)
        .setY(0)
        .setLength(this.sun.living.size + r + 2.2)
    const far = p.living.size + r + 1.5,
      home = saved(p)
    const all = this.people.filter((q) => q !== p && q !== who)
    for (let i = 0; i < 40; i++) {
      // In front, and then further and further round.
      const a = Math.atan2(-home.z, -home.x) + (i % 2 ? 1 : -1) * (0.9 + i * 0.055)
      const at = new T.Vector3(home.x + Math.cos(a) * far, 0, home.z + Math.sin(a) * far)
      const free = all.every((q) => {
        const o = saved(q)
        return Math.hypot(o.x - at.x, o.z - at.z) > q.living.size + r + 0.9
      })
      if (free && Math.hypot(at.x, at.z) > this.sun.living.size + r + 0.8) return at
    }
    return home.clone().setY(p.living.size + r + 1.4)
  }
  /** Everything back to how it was before the camera came out. */
  after() {
    const g = this.d.game
    g.grand = 0
    g.stage.blink = 0.14
    if (g.rig.far > 0.5) {
      const { centre, dist, pitch } = g.rig.wide
      this.s.her.facing(v.set(0, Math.sin(pitch), Math.cos(pitch)).multiplyScalar(dist).add(centre), true)
      return this.d.music('space', this.night ? 0.12 : 0.42)
    }
    for (const p of this.people) {
      p.hold = null
      p.living.face.looking = false
    }
    this.d.music(styles[g.place.id] ?? 'bram', 0.5)
  }
  private hop(b: Body) {
    const p = this.people.find((p) => p === b)
    p?.living.hop.kick(2.4)
    p?.living.face.express('delight')
  }
  body(id: string): Body {
    return id === 'sun' ? this.sun : this.bodies.find((b) => b.id === id)!
  }

  /** What they said, with a camera on it. */
  *chat(pair: Pair, again = false): Beat {
    const { d, s } = this,
      g = d.game
    const [a, b] = pair.who.map((id) => this.body(id)),
      both = [a, b]
    this.tea = b === this.sun
    const kept = a.position.clone()
    if (again) a.position.copy(this.beside(b, a))
    const hidden = new Map<T.Object3D, boolean>()
    const self = this
    yield d.film(function* (crane) {
      d.music('space', 0.25)
      /** Nobody in front of the camera who is not in the picture. */
      const clear = (p: Pose) => {
        for (const [o, on] of hidden) o.visible = on
        hidden.clear()
        const hide = (o: T.Object3D) => {
          hidden.set(o, o.visible)
          o.visible = false
        }
        w.copy(p.to).sub(p.at)
        const long = w.length()
        w.divideScalar(long)
        const inWay = (q: Body, room: number) => {
          const t = clamp(u.copy(q.position).sub(p.at).dot(w), 0, long * 0.9)
          return u.copy(p.at).addScaledVector(w, t).distanceTo(q.position) < q.living.size * 1.15 + room
        }
        const wide = Math.max(a.living.size, b.living.size)
        for (const q of self.people) if (!both.includes(q) && inWay(q, wide * 0.7)) hide(q.living.view.root)
        if (!both.includes(self.marble) && inWay(self.marble, wide * 0.7)) hide(self.marble.mesh)
        if (inWay({ id: '', position: s.button.group.position, living: { size: 8.6 } }, wide)) hide(s.button.group) // prettier-ignore
        if (!both.includes(self.sun) && inWay(self.sun, wide * 0.6)) {
          hide(g.sun)
          hide(s.her.view.root)
        }
      }
      /** Both of them in one picture, from the side the light is on. */
      const two = (push: number): Pose => {
        const fov = 38,
          sa = a.living.size,
          sb = b.living.size
        const across = b.position.clone().sub(a.position).setY(0),
          far = across.length()
        across.divideScalar(far)
        const mid = a.position.clone().addScaledVector(across, (far + sb - sa) / 2)
        const light = v
          .copy(b === self.sun ? a.position : mid)
          .setY(0)
          .normalize()
          .negate()
        const n = new T.Vector3(-across.z, 0, across.x)
        if (n.dot(light) < 0) n.negate()
        // Never from behind her: there is a good deal of her.
        n.multiplyScalar(0.86)
          .addScaledVector(light, b === self.sun ? -0.06 : 0.5)
          .normalize()
        const D = ((far + sa + sb) / 2 / (Math.tan((fov * Math.PI) / 360) * Math.max(g.stage.camera.aspect, NARROW))) * 1.14 + Math.max(sa, sb) * 0.8 // prettier-ignore
        return {
          at: mid
            .clone()
            .addScaledVector(n, D * push)
            .addScaledVector(Y, D * 0.1),
          to: mid.clone().addScaledVector(Y, -0.3 * Math.max(sa, sb)),
          fov,
        }
      }
      const poise = (at: T.Vector3, now: boolean) => {
        for (const [i, q] of both.entries()) {
          const other = both[1 - i]
          if (q === self.sun) s.her.facing(v.copy(at).lerp(other.position, 0.3), now)
          const p = self.people.find((p) => p === q)
          if (!p) continue
          turn(p, turned(p.position, at, other.position), now ? 1 : 0.06)
          p.living.face.looking = true
          p.living.face.lookAt.copy(other.position)
        }
        s.her.face.looking = both.includes(self.sun)
        if (s.her.face.looking) s.her.face.lookAt.copy(both[both[0] === self.sun ? 1 : 0].position)
      }
      const shoot = (from: number, to: number, seconds: number) => {
        const p = two(from)
        poise(p.at, true)
        crane.cut(p)
        clear(p)
        crane.go(two(to), seconds)
      }
      g.stage.blink = 0.14
      shoot(1.06, 0.92, 5)
      d.sound?.engine.play('pizz', { note: 62, gain: 0.3, bus: 'effects', room: 0.5 })
      yield 0.6
      for (const [i, id] of pair.lines.entries()) {
        const who = lines[id].who
        const speaker: Sitter = who === 'A' ? s.sun : d.who(who)
        if (i === 1) {
          const mine = who === 'A' ? self.sun : both.find((q) => q.id === speaker.living.id)!,
            other = both.find((q) => q !== mine)!
          // Which side the other one is on.
          const f = who === 'A' ? s.her.yaw.x : speaker.living.angle
          const side = Math.sign(wrap(Math.atan2(other.position.x - mine.position.x, other.position.z - mine.position.z) - f)) || 1 // prettier-ignore
          const big = who === 'A' ? 1.25 : 1
          const pose = around(speaker, { yaw: -side * 0.3, pitch: 0.05, dist: 3.35 * big, aim: [side * 0.12, -0.26, 0], fov: 38 }, { yaw: -side * 0.18, dist: 3.1 * big }, 4) // prettier-ignore
          clear(pose())
          crane.cut(pose)
          yield 0.25
        }
        if (i === 2) shoot(0.98, 0.9, 4)
        yield d.say(id)
        yield pair.lines[i + 1] ? 0.12 : 0
      }
      if (pair.lines.length === 2) shoot(0.95, 0.9, 3)
      if (pair.who[1] === 'marble') yield 0.9
      for (const q of both) {
        self.love(q, 7)
        self.hop(q)
      }
      const e = d.sound?.engine
      for (const [i, n] of [74, 79, 83, 86].entries())
        e?.play('harp', { note: n, at: e.now + i * 0.09, gain: 0.26, bus: 'things', room: 0.7 })
      yield 1.35
    })
    for (const [o, on] of hidden) o.visible = on
    if (again) a.position.copy(kept)
    this.after()
  }

  // ---------------------------------------------------------------- the button

  /** It goes back on, if somebody insists. */
  private wear(to: T.Vector3, dt: number) {
    const { her, button: b } = this.s
    const near = Math.hypot(to.x, to.z) < her.radius * 1.7
    const goal = v.copy(to).setY(6)
    if (near) {
      b.free = false
      b.seat(goal)
      b.free = true
      goal.multiplyScalar(1.12).applyMatrix4(her.view.root.matrixWorld)
      her.face.express('worried')
    } else her.face.express(goal.distanceTo(her.position) < 26 ? 'curious' : 'happy')
    b.group.position.lerp(goal, ease(8, dt))
    b.group.quaternion.slerp(near ? her.view.root.quaternion : quat.setFromEuler(euler.set(-0.6, 0, 0.2)), ease(8, dt)) // prettier-ignore
    this.over = near
    this.lull = 0
  }
  private over = false
  private tea = false
  private letGo() {
    if (this.over) this.bedtime()
    this.over = false
    // It goes on from wherever it is.
    const p = this.s.button.group.position
    this.drift = Math.atan2((p.z + 20) / 30, p.x / 54)
  }
  private bedtime() {
    const { d, s } = this,
      { her, button: b } = s,
      g = d.game,
      e = d.sound?.engine
    this.night = true
    b.free = false
    b.pull.set(0, 0, 0)
    b.tilt.set(0, 0)
    b.wobble.kick(-9)
    b.u.uFree.value = 0
    b.u.uGlow.value = 0.9
    b.u.uRays.value = 0.55
    her.squash.kick(2.5)
    her.face.express('asleep')
    her.hair.to = 0.25
    her.u.uPuff.value = 0.6
    g.aurora.to = 0.28
    g.rig.shake(0.35)
    e?.play('kick', { gain: 0.5, dark: 400, bus: 'effects', room: 0.4 })
    e?.play('claves', { gain: 0.3, rate: 0.6, bus: 'effects', room: 0.5 })
    e?.tone({ from: 420, to: 110, time: 1.5, type: 'triangle', gain: 0.16, attack: 0.02, room: 0.7 })
    d.music('hold', 0.1)
    d.runner.run(
      (function* (self: Evening): Beat {
        yield 0.5
        // One yawn, and then everybody has it.
        const row = [...self.people].sort((a, b) => a.position.x - b.position.x)
        for (const [i, p] of row.entries()) {
          if (!self.night) return
          const f = p.living.face
          f.express('sleepy')
          f.jolt('open', 9)
          p.living.squash.kick(-1.2)
          e?.play('aah', { note: 74 - i * 3, gain: 0.16, len: 0.7, attack: 0.14, release: 0.5, bus: 'things', room: 0.8, pan: clamp(p.position.x / 40, -0.8, 0.8) }) // prettier-ignore
          yield 0.34
        }
        yield 0.7
        if (!self.night) return
        for (const p of row) p.living.face.express('asleep')
        if (g.rig.far > 0.5) d.music('space', 0.12)
      })(this),
    )
  }
  morning() {
    if (!this.night) return
    const { d, s } = this,
      { her, button: b } = s,
      g = d.game,
      e = d.sound?.engine
    this.night = false
    b.free = true
    b.u.uFree.value = 1
    b.u.uGlow.value = b.u.uRays.value = 0
    this.drift = Math.PI / 2 - her.yaw.x
    her.face.snap('surprise')
    her.hair.to = 1
    her.u.uPuff.value = 1
    her.hop.kick(2)
    g.aurora.to = 1
    d.runner.run(over(0.7, (k) => (g.stage.flash = 0.35 * (1 - k) ** 2)))
    d.sound?.score.flourish('big')
    e?.whoosh({ from: 300, to: 2600, time: 0.9, gain: 0.4, attack: 0.05, room: 0.6 })
    for (const p of this.people) {
      p.living.face.asleep = false
      p.living.face.express('surprise')
      p.living.hop.kick(2.6)
    }
    if (g.rig.far > 0.5) d.music('space', 0.42)
    d.runner.run(
      (function* (self: Evening): Beat {
        yield 0.9
        her.face.express('happy')
        for (const p of self.people) p.living.face.express('happy')
        yield 0.5
        if (d.talk.scene || d.talk.now) return
        yield d.say('i1')
        yield d.say('i2')
      })(this),
    )
  }
  /** Round it goes. */
  private flick() {
    const e = this.d.sound?.engine
    this.spin = 9
    e?.play('claves', { gain: 0.3, rate: 0.8, bus: 'effects', room: 0.5 })
    e?.play('ratchet', { gain: 0.12, bus: 'effects', room: 0.4 })
  }
  private spin = 0

  // ---------------------------------------------------------------- once a frame

  private update(dt: number, time: number) {
    const { d, s } = this,
      g = d.game,
      rig = g.rig,
      her = s.her,
      b = s.button
    this.marble.mesh.material.uniforms.uDay.value = smooth(0.2, 1, g.aurora.is)
    this.marble.update(dt, time)
    this.glow.update(dt, smooth(0.8, 0.35, g.aurora.is) * (this.glow.mesh.visible ? 1 : 0))
    // The button goes round, like anything else out here.
    if (b.free) {
      const held = g.hand.tow === g.hand.trinkets[1]
      this.spin *= Math.exp(-dt * 0.9)
      if (!held && !g.rig.film) {
        this.drift += dt * 0.017
        const a = this.drift
        // Under the table, so to speak, and never out of the picture.
        v.set(Math.cos(a) * 54, 3 * Math.sin(a * 2 + 1) - 15, Math.sin(a) * 30 - 20)
        b.group.position.lerp(v, ease(1.1, dt))
        quat.setFromEuler(euler.set(0.3 * Math.sin(time * 0.21), time * 0.16, 0.24))
        b.group.quaternion.slerp(quat, ease(1.5, dt))
      }
      b.group.rotateZ(this.spin * dt)
      b.group.scale.setScalar(1.1 * her.radius)
    }
    const over_ = g.hand.hover
    this.hole.update(
      dt,
      time,
      g.hand.enabled && !g.hand.tow && over_.kind === 'trinket' && over_.what === this.hole,
    )
    if (rig.film) {
      if (!this.filming) {
        for (const p of this.people) {
          p.living.nod.identity()
          p.living.big = 1
        }
        // Up close, over a cup of tea, she is not so bright.
        g.sun.blaze = this.tea ? 0.1 : 1
        g.stage.shafts = this.tea ? 0.25 : 0.5
      }
      this.filming = true
      return void (this.wide = false)
    }
    if (this.filming) this.tea = false
    this.filming = false
    s.P('mo').living.big = 1.5
    g.sun.blaze = lerp(1, 0.32, rig.far)
    g.stage.shafts = lerp(0.5, 0.12, rig.far)

    const wide = rig.far > 0.02,
      opens = wide && !this.wide,
      eye = rig.up > 0 ? g.stage.camera.position : rig.lookout(e)
    // Everybody looks this way before the map is there. Nobody has to be seen turning round.
    if (opens)
      for (const p of this.people) {
        turn(p, turned(p.position, eye))
        p.living.face.looking = true
      }
    if (!wide && this.wide)
      for (const p of this.people) {
        if (p !== g.place || !rig.travelling) p.hold = null
        p.living.face.looking = false
      }
    // Off to see somebody: whatever time it looked like on the map is the time it is.
    if (rig.travelling && !this.going && (wide || this.wide)) this.arrive(g.place)
    this.going = rig.travelling
    this.wide = wide
    // Chins up: that is where you are. And down again, on the way to somebody.
    this.chin = wide ? 1 : lerp(this.chin, 0, ease(1.1, dt))
    for (const p of this.people) {
      w.set(p.position.z - eye.z, 0, eye.x - p.position.x).normalize()
      p.living.nod.setFromAxisAngle(w, 0.62 * this.chin)
      if (!wide || (rig.travelling && p === g.place)) continue
      const f = p.living.face
      const to = this.friend(p, time)
      turn(p, turned(p.position, eye, to?.position, to ? 0.5 : 0), ease(2, dt), 0.6 * dt)
      f.lookAt.lerp(to ? to.position : g.saucer.position, ease(8, dt))
    }
    her.facing(
      wide ? (this.night ? eye : u.copy(eye).lerp(g.saucer.position, 0.25)) : g.place.position,
      opens,
    )
    her.face.looking = !this.night
    her.face.lookAt.copy(wide ? g.saucer.position : g.place.position)

    // How long since anybody did anything.
    const busy = d.talk.scene > 0 || !!d.talk.now || rig.travelling || !!g.hand.held || !!g.hand.tow
    this.lull = busy ? 0 : this.lull + dt
    if (wide && !d.talk.scene) this.mapped += dt
    if (this.night && Math.random() < dt * 0.9) {
      const p = this.people[Math.floor(Math.random() * 6)]
      burst(p, v.set(0.3, 0.75, 0.75), { kind: 'z', n: 1, colour: '#e8eeff', size: 0.2, speed: 0.1, up: 0.4, weight: -0.12, life: 2.6, drag: 0.8 }) // prettier-ignore
    }
  }
  /** Whoever somebody is looking at, if it is not you. */
  private friend(p: Place, time: number): Body | null {
    const tow = this.d.game.hand.tow as Body | null
    if (tow && this.next) {
      if (p === tow) return this.next
      if (p === (this.next as unknown)) return tow
    }
    if (tow) return p === tow ? null : tow
    // A look over the fence, now and then.
    const i = this.people.indexOf(p)
    if (Math.sin(time * 0.37 + i * 2.1) < 0.86) return null
    let best: Body | null = null,
      gap = DOOR
    for (const q of this.others(p)) {
      const far = q.position.distanceTo(p.position) - q.living.size - p.living.size
      if (far < gap) {
        gap = far
        best = q
      }
    }
    return best
  }
  private arrive(p: Place) {
    const { game, runner } = this.d
    p.hold = clamp(mod(p.living.phase, 1), 0.3, 0.6)
    runner.run(
      (function* (): Beat {
        yield () => !game.rig.travelling
        if (game.place === p) p.hold = null
      })(),
    )
  }

  // ---------------------------------------------------------------- the whole thing, whenever anybody likes

  private *concert(): Beat {
    const { d, s } = this,
      g = d.game,
      e = d.sound?.engine
    const n = d.flag('encore')
    if (n < 2) yield d.say(n ? 'c3' : 'c1')
    const from = new Map(this.people.map((p) => [p, p.position.clone()]))
    const seat = (p: Place) => (p.id === 'mo' ? FRONT : STAGE[p.id as Singer])
    const fly = (to: (p: Place) => T.Vector3) => {
      const start = new Map(this.people.map((p) => [p, p.position.clone()]))
      e?.whoosh({ from: 200, to: 900, time: 1.4, gain: 0.35, attack: 0.5, room: 0.5 })
      for (const [i, note] of [62, 66, 69, 74, 78, 81].entries())
        e?.play('harp', { note, at: e.now + 0.3 + i * 0.13, gain: 0.24, bus: 'things', room: 0.7 })
      return over(1.9, (k) => {
        for (const [i, p] of this.people.entries()) {
          const t = smooth(0, 1, clamp((k * 1.9 - i * 0.12) / 1.25)),
            a = start.get(p)!
          p.position.lerpVectors(a, to(p), t)
          p.position.y += Math.sin(t * Math.PI) * (6 + 3 * (i % 3))
        }
      })
    }
    const marble = this.marble.position.clone()
    d.talk.scene++
    g.hand.enabled = false
    if (this.marble.mesh.visible)
      d.runner.run(over(1.2, (k) => this.marble.position.lerpVectors(marble, v.set(-33, 5, -52), smooth(0, 1, k)))) // prettier-ignore
    yield fly(seat)
    yield 0.25
    d.talk.scene--
    yield song(s, () => soon(d, n ? 'c4' : 'c2', 0.1))
    s.her.hair.to = 1
    this.after()
    d.mark('encore', n + 1)
    d.talk.scene++
    d.runner.run(
      over(1.2, (k) => this.marble.position.lerpVectors(v.set(-33, 5, -52), marble, smooth(0, 1, k))),
    )
    g.hand.enabled = false
    yield fly((p) => from.get(p)!)
    g.hand.enabled = true
    d.talk.scene--
  }

  // ---------------------------------------------------------------- up there

  private tapped() {
    const { d } = this
    if (d.game.rig.up > 0.45) this.taps++
  }
  /** Somebody is usually about. */
  private *sky(): Beat {
    const { d, c, s } = this,
      g = d.game,
      rig = g.rig
    const up = () => rig.up > 0.3 && !rig.film && !d.talk.scene && !rig.travelling
    for (;;) {
      yield () => up() && !!c.out
      const b = new Beyond(s),
        gi = b.o.giant,
        pk = g.sew(),
        e = d.sound?.engine
      const hiding = new T.Vector3(-30, -205, -735),
        there = new T.Vector3(0, -190, -330)
      b.o.show(true, { ground: false, others: false })
      gi.mend()
      gi.floor.value = 186
      gi.joy = false
      gi.gazing = true
      gi.gaze.copy(g.saucer.position)
      gi.group.visible = true
      gi.group.position.copy(hiding)
      gi.palm.fill(0)
      gi.reach[0].set(150, 205, -20)
      gi.reach[1].set(-150, 205, -20)
      gi.bend.set(0.42)
      gi.settle()
      let here = 0
      const light = (k: number) => {
        pk.open = pk.openTo = smooth(0, 0.7, k)
        b.day = 0.55 * smooth(0.1, 0.8, k)
        b.rays.on = 0.5 * smooth(0, 0.4, k) * (1 - 0.7 * k)
        b.sky(0.05 * k, 0.065 * k, 0.1 * k, 0.16 * k)
        gi.group.position.lerpVectors(hiding, there, smooth(0.25, 1, k))
      }
      e?.whoosh({ from: 160, to: 600, time: 1.8, gain: 0.3, attack: 0.9, room: 0.5 })
      const n = d.flag('skyward')
      this.taps = 0
      let away = 0,
        said = false,
        answered = 0
      yield (dt) => {
        here = clamp(here + (away > 0.9 ? -dt / 0.8 : dt / 1.5))
        light(here)
        away = up() ? 0 : away + dt
        gi.gaze.lerp(g.saucer.position, ease(5, dt))
        if (here === 1 && !said) {
          said = true
          d.mark('skyward', n + 1)
          b.beep('hi')
          for (const p of this.people) {
            p.living.face.lookAt.set(0, 200, -40)
            if (n < 1) p.living.face.express('delight')
          }
          if (n < 3) d.runner.run(soon(d, ['u1', 'u2', 'u3'][n]))
        }
        if (this.taps > answered && here === 1) {
          const k = answered++
          const mood = (['hi', 'ask', 'yes', 'ooh'] as const)[k % 4]
          d.sound?.beep(mood)
          g.saucer.jolt.kick(3)
          g.saucer.singing = 0.4
          d.runner.run(
            (function* (): Beat {
              yield 0.5
              gi.tilt.to = k % 2 ? -0.26 : 0.26
              b.beep(mood)
              if (k % 4 === 3) gi.joy = true
              // Somebody has been at the biscuits.
              for (let i = 0; i < 16; i++)
                s.air.emit({ at: v.set((Math.random() - 0.5) * 40, 150 + Math.random() * 30, -20 + Math.random() * 20), vel: w.set((Math.random() - 0.5) * 6, -14, 0), kind: 'flake', colour: '#d79a52', size: 0.8 + Math.random(), life: 5, weight: 5, drag: 0.3, spin: 2 }) // prettier-ignore
              yield 1.3
              gi.tilt.to = 0
              gi.joy = false
            })(),
          )
        }
        return away > 0.9 && here <= 0
      }
      b.end()
      pk.open = pk.openTo = 0
    }
  }

  // ---------------------------------------------------------------- sent for

  order(id: string) {
    this.wanted.push(id)
  }
  /** Say that again. */
  recall(id: string) {
    this.heard = pairs.find((p) => p.id === id) ?? null
  }
  private heard: Pair | null = null
  private *delivery(id: string): Beat {
    const { d } = this,
      g = d.game,
      cam = g.stage.camera
    const boy = (this.boy ??= new Saucer(g.tier.defines))
    const n = d.flag('orders')
    d.mark('orders', n + 1)
    boy.paint(['#3fc0b4', '#ffc93c', '#ff8fb8', '#8f7fe0', '#7fcf4e'][n % 5])
    const wide = g.rig.far > 0.5,
      p = g.place,
      L = p.living
    // Well in front of everybody: it is not often that anybody gets a parcel.
    const far = wide ? g.rig.reach * 0.42 : g.rig.reach - L.size * 1.1
    const corner = (x: number, y: number) =>
      new T.Vector3(x, y, 0.5)
        .unproject(cam)
        .sub(cam.position)
        .normalize()
        .multiplyScalar(far)
        .add(cam.position)
    const from = corner(-1.25, 0.75),
      out = () => corner(1.4, 1.1)
    const dir = new T.Vector3()
    if (!wide) {
      const [lon, lat] = lonLat(p.gaze.x, p.gaze.y, p.gaze.z)
      dir.copy(
        p.dry(lon + (Math.random() - 0.5) * 0.7, clamp(lat - 0.1 + (Math.random() - 0.5) * 0.4, -1, 1)),
      )
    }
    const spot = (o: T.Vector3) => {
      if (!wide) return L.ground.localToWorld(o.copy(dir).multiplyScalar(1.2).addScaledVector(p.gaze, 0.45))
      return o.copy(corner(0.42, -0.24))
    }
    let k = 0,
      leaving = 0
    const goal = new T.Vector3(),
      up = new T.Vector3(),
      facing = new T.Vector3()
    g.stage.scene.add(boy.group, boy.beam)
    boy.position.copy(from)
    boy.snap = true
    boy.group.visible = true
    const flying = d.runner.run((dt) => {
      if (leaving) leaving = Math.min(1, leaving + dt / 1.1)
      else k = Math.min(1, k + dt / 1.15)
      goal.lerpVectors(from, spot(v), smooth(0, 1, k))
      if (leaving) goal.lerp(out(), smooth(0, 1, leaving))
      boy.radius = (wide ? 0.055 : 0.04) * far
      boy.daylight(L.view.uniforms, p.id)
      up.set(0, 1, 0).applyQuaternion(cam.quaternion)
      facing.copy(cam.position).sub(boy.position).normalize().addScaledVector(up, -facing.dot(up)).normalize()
      boy.update(dt, g.time, goal, up, facing, null, 1, 9)
      return false
    })
    if (n < 2) yield d.say(n ? 'j2' : 'j1')
    else yield () => k >= 1
    boy.jolt.kick(4)
    d.sound?.pop(0, 0.4)
    const t = p.spawn(id, wide ? p.gaze.clone() : dir, { awake: true, drop: wide ? 0 : 0.42 })
    t.grow.set(0.1)
    t.grow.to = 1
    if (wide) {
      p.fillIn(t)
      g.hand.take(t, false)
      for (let i = 0; i < 18; i++)
        this.s.air.emit({ at: v.copy(boy.position).lerp(g.saucer.position, i / 18), kind: 'star', colour: i % 2 ? '#ffe08a' : '#ffffff', size: 0.5, life: 0.5 + i * 0.03, delay: i * 0.012 }) // prettier-ignore
    }
    burst(p, t.pos, { kind: ['star', 'puff'], n: 12, colour: ['#fff', '#ffe08a'], size: 0.03, speed: 0.4, up: 0.2, life: 0.7 }) // prettier-ignore
    yield 0.3
    d.sound?.beep('hi')
    boy.singing = 0.5
    yield 0.5
    leaving = 0.001
    yield () => leaving >= 1
    flying.stop()
    g.stage.scene.remove(boy.group, boy.beam)
  }

  // ---------------------------------------------------------------- and that is the evening

  /** Head first. What is on the other side is another page, and another game altogether. */
  private *through(): Beat {
    const { d, hole } = this,
      g = d.game,
      sound = d.sound
    d.mark('through')
    g.keep()
    yield d.film(function* (crane) {
      d.music('space', 0.1)
      crane.go({ at: hole.above(62, 16), to: hole.above(0), fov: 42 }, 2.8)
      yield 0.5
      const talk = d.runner.run(d.say('k1'))
      yield 2.6
      crane.go({ at: hole.above(40, 5), to: hole.above(-4), fov: 42 }, 1.9)
      yield 1.7
      sound?.engine.whoosh({ from: 260, to: 1500, time: 1.5, gain: 0.5, attack: 1.2 })
      const from = hole.above(40, 5),
        aim = hole.above(-4),
        { at, to, fov } = hole.end
      yield over(1.35, (k) => {
        const e = k ** 2.6
        crane.cut({
          at: from.clone().lerp(at, e),
          to: aim.clone().lerp(to, Math.min(1, k * 1.4)),
          fov,
        })
      })
      talk.stop()
      d.talk.hush()
      location.assign('./classic.html#through')
      let waited = 0
      yield (dt) => (waited += dt) > 20
    })
  }
  /** Up out of the hole, backwards, until it is all in the picture again. */
  private *surface(): Beat {
    const { d, c, hole } = this,
      st = d.game.stage
    c.back = false
    const map = { at: new T.Vector3(0, 59.1, 48.7), to: new T.Vector3(0, 0, -11), fov: 42 }
    yield d.film(function* (crane) {
      crane.cut(hole.end)
      yield over(0.5, (k) => (st.fade = 1 - k))
      d.sound?.engine.whoosh({ from: 1300, to: 240, time: 1.5, gain: 0.4, attack: 0.05 })
      crane.go({ at: hole.above(60, 14), to: hole.above(0), fov: 42 }, 2.1)
      yield 1.75
      crane.go(map, 2.6)
      yield 2.6
    })
  }
  /** You were gone ages. */
  private *returned(): Beat {
    const { d } = this
    yield d.say('k2')
    yield 0.25
    d.sound?.beep('hi')
    yield 0.9
    yield d.say('k3')
    yield 0.5
    yield d.say('k4')
  }

  *run(): Beat {
    const { d, c } = this,
      g = d.game,
      st = g.stage,
      rig = g.rig
    const first = !d.flag('evening')
    this.settleIn()
    void c.outside()
    st.fadeColor.set('#070516')
    st.fade = 1
    rig.wide.centre.set(0, 0, -11)
    rig.wide.dist = 84
    rig.wide.pitch = 0.8
    rig.deep = -1
    rig.above = {
      at: new T.Vector3(0, -17, -14),
      q: new T.Quaternion().setFromRotationMatrix(
        new T.Matrix4().lookAt(
          new T.Vector3(0, -17, -14),
          new T.Vector3(0, 100, -12),
          new T.Vector3(0, 0, 1),
        ),
      ),
      fov: 80,
    }
    rig.formal = true
    rig.locked = false
    rig.free()
    rig.stepBack()
    rig.zoom.set(1)
    rig.pitch.set(rig.wide.pitch)
    rig.pitch.to = rig.wide.pitch
    d.music('space', 0.42)
    if (c.back) yield this.surface()
    else {
      yield 0.4
      yield over(1.6, (k) => (st.fade = 1 - k))
    }
    if (d.ui) d.ui.hushed = false
    if (d.flag('through') && !d.flag('returned')) {
      d.mark('returned')
      yield 0.8
      yield this.returned()
    }
    if (first) {
      yield 0.4
      yield d.say('x1')
      yield 0.5
      yield d.say('i10')
      d.ui?.wish('anything', { who: 'Nobody would like', colour: '#8a7050' })
      yield 5
      d.ui?.granted()
      d.ui?.hint([
        'Hold on to somebody, and put them next to somebody else.',
        'Put a finger on somebody, and carry them over to somebody else.',
      ])
      let waited = 0
      yield (dt) => (waited += dt) > 9 || !!g.hand.tow
      d.ui?.hint(null)
    }
    d.runner.run(this.sky())
    let last = 0,
      since = 30,
      told = 0
    const tips: [string, number, string | null, Advice][] = [
      ['encore', 50, 'c5', ['Click on Aurora.', 'Tap Aurora.', 'Point at Aurora, and press A.']],
      ['skyward', 95, null, 'You can look up, too.'],
      ['orders', 140, null, 'Anything in the field guide can be sent for.'],
    ]
    for (;;) {
      yield 0.2
      since += 0.2
      const free = !d.talk.scene && !d.talk.now && !rig.film && !rig.travelling
      if (!free || this.night) {
        if (this.wanted.length && free) yield this.delivery(this.wanted.shift()!)
        this.asked = this.leaving = false
        continue
      }
      if (this.leaving) {
        this.leaving = false
        yield this.through()
        continue
      }
      if (this.asked) {
        this.asked = false
        if (g.save.met) g.keep()
        yield this.concert()
        continue
      }
      if (this.heard) {
        const pair = this.heard
        this.heard = null
        yield this.chat(pair, true)
        continue
      }
      if (this.wanted.length && !g.hand.held && !g.hand.tow) {
        yield this.delivery(this.wanted.shift()!)
        continue
      }
      // Somebody up there has had an idea.
      const n = presents.findIndex(([k]) => !d.flag(k))
      if (n >= 0 && this.lull > 4 && since > 25 && c.out && rig.up < 0.1 && this.due(n, since)) {
        const [k, b] = presents[n]
        yield b(this)
        d.mark(k)
        since = 0
        continue
      }
      if (n < 0 && !d.flag('gold') && this.count >= Evening.total && this.lull > 1.5) {
        yield everything(this)
        d.mark('gold')
        continue
      }
      const tip = tips.find(([k, at]) => !d.flag(k) && this.mapped > at && !this.tipped.has(k))
      if (tip && this.lull > 6 && rig.far > 0.9 && rig.up < 0.1) {
        this.tipped.add(tip[0])
        if (tip[2]) yield d.say(tip[2])
        d.ui?.hint(tip[3])
        yield 7
        d.ui?.hint(null)
        continue
      }
      if (this.lull > 34 && g.time - last > 60) {
        last = g.time
        const list = idle[told++ % idle.length]
        if (rig.far > 0.5) for (const id of list) yield d.say(id)
      }
    }
  }
  private tipped = new Set<string>()
  /** Whether there has been enough to do since the last one. */
  private due(n: number, since: number) {
    const base = this.d.flag('base'),
      left = Math.max(1, Evening.total - base)
    const need = Math.min([1, 5, 10, 16, 24][n], Math.ceil(left * [0.02, 0.1, 0.25, 0.5, 0.8][n]))
    return this.count - base >= need || since > 260
  }
}
const quat = new T.Quaternion(),
  euler = new T.Euler()

/** As soon as nobody else is talking. */
function* soon(d: Director, id: string, wait = 0.5): Beat {
  yield wait
  yield () => !d.talk.now
  yield d.say(id)
  yield 0.6
}

export function* free(d: Director, c: Company): Beat {
  // Lights out until everybody is in.
  const st = d.game.stage
  st.fadeColor.set('#070516')
  st.fade = 1
  if (d.ui) {
    d.ui.hushed = true
    d.ui.friendly = true
  }
  yield together(d, c, (s) => {
    swirl(c)
    c.fleet.tidy()
    const evening = new Evening(s)
    c.evening = evening
    c.onEvening?.(evening)
    return evening.run()
  })
}
