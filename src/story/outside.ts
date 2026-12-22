/** What was on the other side of the lining. */
import * as T from 'three'
import { song, type Singer } from '../audio/theory'
import { BAR, BEAT } from '../core/clock'
import { clamp, hash, lerp, smooth } from '../core/util'
import type { Part } from '../game'
import { party } from '../play/effects'
import type { Crane, Pose } from '../play/track'
import type { LipTrack } from '../render/face'
import { Rays, type Outside } from '../render/outside'
import { Credits, type Card } from '../ui/credits'
import { Title } from './title'
import type { Director } from './director'
import { all, looks, six, type Stage } from './finale'
import { lines, names } from './lines'
import { over, race, type Beat, type Wait } from './runner'
import { around, pose } from './shots'

const Y = new T.Vector3(0, 1, 0)
const v = new T.Vector3(),
  w = new T.Vector3()
type XYZ = [number, number, number]
const at = (...p: XYZ) => new T.Vector3(...p)

/** How far open a mouth is, some way into a line. */
const mouth = (track: LipTrack, t: number) => {
  let i = 0
  while (i < track.length - 1 && track[i + 1][0] < t) i++
  const a = track[i],
    b = track[Math.min(track.length - 1, i + 1)]
  if (!a) return 0
  return t < a[0] ? 0 : lerp(a[1], b[1], clamp((t - a[0]) / Math.max(1e-3, b[0] - a[0])))
}
/** Until somebody has got as far as this in a line that has been started; or a little before. */
const at_ = (d: Director, id: string, t: number): Wait => {
  return () => d.talk.said(id) && (d.talk.now?.line.id !== id || d.talk.clock >= t)
}
const upto = (d: Director, id: string, word: number, lead = 0) => at_(d, id, (lines[id].at[word] ?? 0) - lead)

/** Everything that has to be different once the giant is about. */
export class Beyond {
  readonly o: Outside
  readonly rays = new Rays()
  private readonly kept: { center: T.Vector3; radius: number }[]
  private readonly run: { stop(): void }
  /** How far down the pocket has gone, or how far up we have. */
  sink = 0
  /** Light falling in from above, 0..1. */
  day = 0
  /** Seconds of beeping left. */
  private toot = 0
  private hidden: Map<T.Object3D, boolean> | null = null

  constructor(readonly s: Stage) {
    const { d, c } = s,
      g = d.game
    this.o = c.out!
    this.kept = g.stage.occluders
    g.stage.scene.add(this.rays.mesh)
    const L = g.sew().light
    const gi = this.o.giant
    this.run = d.runner.run((dt) => {
      const n = d.talk.now
      this.toot = Math.max(0, this.toot - dt)
      const open = n?.line.who === 'G' ? mouth(n.line.lips, d.talk.clock) : this.toot > 0 ? 0.8 : 0
      gi.sing = lerp(gi.sing, open, 0.5)
      const k = this.day
      L.uKey.value.set(0.12, 1, 0.1).normalize()
      L.uKeyTint.value.setRGB(1.0 * k, 0.88 * k, 0.68 * k)
      L.uSkyTint.value.setRGB(0.02 + 0.1 * k, 0.025 + 0.13 * k, 0.06 + 0.19 * k)
      this.rays.mesh.material.uniforms.uTime.value = g.time
      const pk = g.sew()
      pk.group.position.y = g.stars.position.y = this.rays.mesh.position.y = -this.sink
      return false
    })
  }
  /** The only thing the giant ever says that needs no translation. */
  beep(mood: 'hi' | 'ask' | 'yes' | 'ow' | 'ooh') {
    this.s.d.sound?.beep(mood, true)
    this.toot = { hi: 0.75, ask: 0.8, yes: 0.7, ow: 0.6, ooh: 1 }[mood]
    this.s.d.game.rig.shake(0.2)
  }
  private readonly tidy: Part = {
    update: () => {
      const { scene, camera } = this.s.d.game.stage
      const stay: T.Object3D[] = [this.o.group, this.o.home.view.root, this.s.air, camera]
      for (const k of scene.children) {
        if (stay.includes(k)) continue
        if (!this.hidden!.has(k)) this.hidden!.set(k, k.visible)
        k.visible = false
      }
    },
  }
  /** Everybody back where they belong, where nobody can see them. */
  tuck(on: boolean) {
    const parts = this.s.d.game.parts
    if (on === !!this.hidden) return
    if (on) {
      this.hidden = new Map()
      parts.push(this.tidy)
      this.tidy.update(0, 0)
    } else {
      parts.splice(parts.indexOf(this.tidy), 1)
      for (const [k, v] of this.hidden!) k.visible = v
      this.hidden = null
    }
  }
  /** More sky for everybody, and less of anything else to make up for it. */
  sky(r: number, g: number, b: number, dim = 0) {
    all(this.s, (p) => {
      p.living.sky.setRGB(r, g, b)
      p.living.dim = dim
    })
  }
  /** Out of the pocket, or back in. */
  out(on: boolean) {
    const g = this.s.d.game,
      st = g.stage,
      o = this.o
    g.sew().group.visible = g.stars.visible = !on
    o.show(on)
    o.giant.floor.value = on ? -1e9 : 186
    o.giant.mine(false)
    st.day = on ? 1 : 0
    st.exposure = on ? 0.84 : 0.66
    st.saturation = on ? 1.24 : 1.14
    st.occluders = on ? [] : this.kept
    if (on) st.sun.copy(o.sun).multiplyScalar(1e6)
    else st.sun.set(0, 0, 0)
    if (g.rig.film) g.rig.film.clip = on ? [1.2, 600000] : undefined
    this.rays.on = 0
  }
  end() {
    this.run.stop()
    this.tuck(false)
    this.o.loose = false
    this.o.topple = 0
    this.o.others.wake = -1
    this.o.others.lamps.material.uniforms.uRing.value = -1e9
    this.o.dusk = 0
    this.o.home.face.snap('asleep')
    this.o.home.face.asleep = true
    this.o.home.face.looking = false
    this.out(false)
    this.s.d.game.stage.scene.remove(this.rays.mesh)
    this.o.show(false)
    this.sink = this.day = 0
    const g = this.s.d.game
    g.sew().group.position.y = g.stars.position.y = 0
    this.sky(0, 0, 0)
  }
}

// ---------------------------------------------------------------- somebody is looking in

export function* giant(s: Stage): Beat {
  const { d, c, P, her, air } = s
  const g = d.game,
    st = g.stage,
    e = d.sound?.engine,
    pk = g.sew()
  void c.outside()
  if (!c.out) {
    st.fadeColor.set('#05040f')
    st.fade = 1
    if (d.ui) d.ui.hushed = true
    yield () => !!c.out
    if (d.ui) d.ui.hushed = false
  }
  const b = new Beyond(s),
    { o } = b,
    gi = o.giant
  const rumble = (gain = 0.5) => {
    e?.play('thunder', { gain: gain * 0.7, rate: 0.55, dark: 420, bus: 'effects', room: 0.4 })
    e?.tone({ from: 41, to: 33, time: 2.4, gain: gain * 0.5, attack: 0.2, bus: 'effects' })
  }
  const chord = (notes: number[], gain = 0.13, len = 4, attack = 1.2) =>
    notes.forEach((note, i) =>
      e?.play(i % 2 ? 'aah' : 'strings', { note, at: e.now + i * 0.05, gain, len, attack, release: 1.6, bus: 'things', room: 0.85, pan: (i / notes.length - 0.4) * 1.1 }),
    ) // prettier-ignore

  yield d.film(function* (crane) {
    const film = g.rig.film!
    d.choir.front = 'all'
    d.music('silence')
    o.show(true, { ground: false, others: false })
    gi.group.visible = false
    gi.floor.value = 186

    // ---- something falls down that is not usually loose
    looks(s, at(0, 30, -20))
    crane.cut(pose([0, 2.4, -9.6], [0, 4, -34], 60))
    crane.go(pose([0, 0.6, -10], [0, 9, -34], 64), 6.5)
    if (st.fade) yield over(0.8, (k) => (st.fade = 1 - k))
    yield 0.5
    rumble(0.55)
    g.rig.shake(0.7)
    all(s, (p) => {
      p.living.face.express('surprise')
      p.living.hop.kick(3)
    })
    const crumbs = d.runner.run(
      over(5, (k) => {
        if (Math.random() > 0.55 * (1 - k * 0.6)) return
        air.emit({
          at: v.set((Math.random() - 0.5) * 70, 22 + Math.random() * 18, -14 - Math.random() * 40),
          vel: w.set((Math.random() - 0.5) * 2, -5 - Math.random() * 6, (Math.random() - 0.5) * 2),
          kind: (['puff', 'flake', 'sparkle'] as const)[Math.floor(Math.random() * 3)],
          colour: ['#cfd8ff', '#fff3d8', '#d79a52'][Math.floor(Math.random() * 3)],
          size: 0.3 + Math.random() * 1.1,
          life: 4,
          weight: 1.6,
          drag: 0.4,
          spin: 1.5,
        })
      }),
    )
    yield 1.1
    all(s, (p) => p.living.face.express('worried'))
    looks(s, at(0, 200, 0))
    const said = d.runner.run(d.say('g1'))
    pk.openTo = 1
    d.runner.run(over(4.6, (k) => {
      b.day = smooth(0, 1, k)
      b.rays.on = 0.8 * smooth(0.1, 1, k)
      b.sky(0.07 * k, 0.09 * k, 0.13 * k, 0.24 * k)
    })) // prettier-ignore
    e?.whoosh({ from: 180, to: 700, time: 2.6, gain: 0.32, attack: 1.2, room: 0.5 })
    for (const n of [1, 2, 4]) {
      yield upto(d, 'g1', n)
      g.rig.shake(0.24)
      e?.tone({ from: 46, to: 38, time: 0.7, gain: 0.16, attack: 0.03, bus: 'effects' })
    }
    yield () => said.done
    crumbs.stop()

    // ---- up
    film.up.set(0, 0, 1)
    crane.cut((): Pose => ({ at: at(0, -17 + 1.5 * Math.sin(g.time * 0.3), -14), to: at(0, 100, -12), fov: 86 }))
    chord([55, 62, 67, 71, 74], 0.1, 7, 2.6)
    yield 1.3
    gi.group.visible = true
    gi.gazing = true
    gi.gaze.set(0, 0, -12)
    gi.reach[0].set(150, 205, -20)
    gi.reach[1].set(-150, 205, -20)
    gi.palm.fill(0)
    const there = at(0, -190, -330),
      hiding = at(-30, -205, -735),
      peeping = at(-12, -196, -548)
    gi.group.position.copy(hiding)
    gi.bend.set(0.42)
    gi.settle()
    // First of all, something on a wire.
    e?.play('pizz', { note: 43, gain: 0.3, bus: 'effects', room: 0.7 })
    yield over(1.5, (k) => {
      gi.group.position.lerpVectors(hiding, peeping, smooth(0, 1, k))
      gi.tilt.to = 0.2 * Math.sin(k * 11)
      b.rays.on = 0.8 - 0.4 * k
    })
    gi.tilt.to = 0
    yield 0.75
    e?.whoosh({ from: 120, to: 420, time: 1.6, gain: 0.4, attack: 0.8, room: 0.5 })
    d.runner.run(
      over(1.7, (k) => {
        const q = 1 - (1 - k) ** 3
        gi.group.position.lerpVectors(peeping, there, q)
        b.rays.on = 0.4 - 0.3 * q
        b.day = 1 - 0.45 * q
      }),
    )
    yield 0.8
    rumble(0.4)
    g.rig.shake(0.35)
    all(s, (p) => {
      p.living.face.express('shock')
      p.living.hop.kick(3)
      p.living.squash.kick(-2)
    })
    her.face.lookAt.set(0, 200, -40)
    yield 1.5
    gi.blink()
    e?.play('claves', { gain: 0.16, rate: 0.5, bus: 'effects', room: 0.7 })
    yield 0.7
    gi.blink()
    e?.play('claves', { gain: 0.16, rate: 0.5, bus: 'effects', room: 0.7 })
    yield 1.2

    // ---- ten thousand years of paperwork, and then they come in person
    film.up.copy(Y)
    const mo = P('mo')
    mo.living.face.express('worried')
    mo.living.face.looking = true
    mo.living.face.lookAt.set(0, 220, -40)
    crane.cut(around(mo, { yaw: 0.24, pitch: 0.1, dist: 3.4, aim: [0, -0.22, 0], fov: 38 }, { dist: 3.1 }, 4))
    yield 0.75
    yield d.say('w15')
    yield 0.7

    // ---- somebody has seen that face before
    const lagoon = P('lagoon')
    lagoon.living.face.express('surprise')
    crane.cut(around(lagoon, { yaw: 0.3, pitch: 0.04, dist: 3.5, aim: [0, -0.24, 0], fov: 38 }, { yaw: 0.18, dist: 3.1 }, 5)) // prettier-ignore
    const know = d.runner.run(d.say('e4'))
    // Meanwhile, on the way up.
    const sc = g.saucer,
      goal = at(0, 286, 96),
      facing = at(0, 0.35, -1),
      lean = { v: 0 }
    gi.bend.to = 0.3
    d.runner.run(over(2.4, (k) => gi.group.position.lerpVectors(there, w.set(0, -330, -330), smooth(0, 1, k))))
    yield upto(d, 'e4', 10, 0.35)
    sc.group.visible = true
    sc.radius = 0.5
    sc.snap = true
    gi.gaze.copy(goal)
    let rise = 0
    const fly = d.runner.run((dt) => {
      rise = Math.min(1, rise + dt / 1.6)
      const q = 1 - (1 - rise) ** 3
      sc.radius = 0.5
      sc.update(dt, g.time, w.copy(goal).add(v.set(lean.v * 0.5, lerp(-9, 0, q) + 0.12 * Math.sin(g.time * 2), 0)), v.set(lean.v, 1, 0).normalize(), facing, null, 1, 14) // prettier-ignore
      sc.beam.visible = false
      return false
    })
    crane.cut((): Pose => {
      const q = 1 - (1 - rise) ** 3
      return { at: at(goal.x + 1.6, goal.y + 0.85, goal.z + 4.6), to: at(goal.x + 0.35, goal.y + lerp(-1.5, 0.75, q), goal.z), fov: 58 }
    }) // prettier-ignore
    b.rays.on = 0
    yield () => know.done
    yield 0.45
    // The only thing either of them can say.
    const hello = function* (mood: 'ask' | 'hi' | 'yes', tilt: number): Beat {
      lean.v = -tilt * 1.3
      sc.jolt.kick(2.4)
      d.sound?.beep(mood)
      yield 0.62
      gi.tilt.to = tilt
      yield 0.34
      b.beep(mood)
      yield 0.95
    }
    yield hello('ask', 0.3)
    yield hello('hi', -0.3)
    d.sound?.beep('yes')
    lean.v = 0
    d.runner.run(over(0.7, (k) => facing.set(Math.sin(k * Math.PI * 2), 0.2, -Math.cos(k * Math.PI * 2))))
    for (let i = 0; i < 16; i++)
      air.emit({ at: v.copy(goal), vel: w.randomDirection().multiplyScalar(2.4), kind: 'star', colour: party[i % 6], size: 0.16, life: 1.1, drag: 1.4, weight: 1 }) // prettier-ignore
    yield 0.55
    gi.tilt.to = 0
    gi.joy = true
    b.beep('yes')
    yield 1.5
    fly.stop()
    sc.group.visible = false

    // ---- opinions
    b.rays.on = 0.1
    const honey = P('honey'),
      frost = P('frost')
    honey.living.face.express('smug', { lid: 0.62 })
    honey.living.face.lookAt.set(-10, 70, 30)
    crane.cut(around(honey, { yaw: -0.3, pitch: 0.06, dist: 3.4, aim: [0, -0.24, 0], fov: 38 }, { yaw: -0.18, dist: 3.1 }, 4)) // prettier-ignore
    yield 0.2
    yield d.say('e5')
    yield 0.2
    frost.living.face.express('calm')
    frost.living.face.lookAt.set(10, 70, 30)
    crane.cut(around(frost, { yaw: 0.2, pitch: 0.02, dist: 3.6, aim: [0, -0.1, 0], fov: 38 }, { yaw: 0.14, dist: 3.4 }, 4)) // prettier-ignore
    yield 0.95
    yield d.say('e6')
    yield 0.8

    // ---- from up there
    gi.joy = false
    gi.mine(true)
    gi.floor.value = -1e9
    gi.group.position.set(0, -250, -300)
    gi.reach[0].set(150, 205, -20)
    gi.reach[1].set(-150, 205, -20)
    gi.bend.set(0.36)
    gi.settle()
    o.show(true, { others: false })
    b.rays.on = 0
    film.clip = [1.2, 40000]
    film.up.set(0, 0, 1)
    looks(s, at(0, 230, -40))
    all(s, (p) => p.living.face.express('delight'))
    let q = 0
    d.runner.run(over(6.2, (k) => (q = k)))
    crane.cut((): Pose => {
      const k = smooth(0.12, 1, q)
      return { at: at(0, lerp(440, 128, k), lerp(-104, -46, k)), to: at(0, lerp(96, 0, k), lerp(-6, -13, k)), fov: lerp(58, 46, k) }
    }) // prettier-ignore
    chord([48, 55, 64, 67, 71, 74], 0.11, 5, 1.4)
    for (const [i, n] of [67, 71, 74, 79, 83, 86].entries())
      e?.play('glock', { note: n, at: e.now + 1.2 + i * 0.16, gain: 0.1, bus: 'things', room: 0.9 })
    yield 2.4
    yield d.say('g2')
    yield 1.7

    // ---- an explanation
    gi.mine(false)
    gi.floor.value = 186
    gi.group.position.set(0, -330, -330)
    gi.bend.set(0.3)
    gi.gaze.copy(goal)
    gi.settle()
    o.show(true, { ground: false, others: false })
    film.clip = undefined
    film.up.copy(Y)
    sc.group.visible = true
    sc.radius = 0.5
    sc.snap = true
    const hover = d.runner.run((dt) => {
      sc.radius = 0.5
      sc.update(dt, g.time, w.copy(goal).add(v.set(0, 0.16 * Math.sin(g.time * 1.7), 0)), Y, facing.set(0, 0.35, -1), null, 1, 14) // prettier-ignore
      sc.beam.visible = false
      return false
    })
    crane.cut(pose([-74, 270, 236], [-2, 292, 0], 60))
    crane.go(pose([-60, 270, 216], [0, 292, 0], 58), 6)
    d.runner.run(d.say('g3'))
    yield at_(d, 'g3', 3)
    // Somewhere over there, for instance.
    gi.gaze.set(420, 330, 260)
    gi.tilt.to = 0.16
    yield upto(d, 'g3', 9, 0.12)
    const note = pk.note
    hover.stop()
    sc.group.visible = false
    note.updateWorldMatrix(true, false)
    const line = v.set(3.4, -25, 3).applyMatrix4(note.matrixWorld).clone(),
      out = new T.Vector3(0, 0, 1).transformDirection(note.matrixWorld)
    crane.cut({ at: line.clone().addScaledVector(out, 46), to: line, fov: 42 })
    crane.go({ at: line.clone().addScaledVector(out, 40), to: line, fov: 42 }, 2.6)
    e?.play('pizz', { note: 55, gain: 0.4, bus: 'effects', room: 0.4 })
    e?.play('pizz', { note: 49, gain: 0.4, at: (e?.now ?? 0) + 0.2, bus: 'effects', room: 0.4 })
    yield () => !d.talk.now
    yield 0.75
    gi.gaze.set(0, 20, 0)
    gi.tilt.to = 0
    gi.blink()

    // ---- up we go
    looks(s, at(0, -30, -20))
    all(s, (p) => p.living.face.express('curious'))
    her.glare = 0.42
    crane.cut(pose([-54, 7, 24], [2, 3, -26], 56))
    crane.go(pose([-46, 5, 38], [2, 4, -29], 57), 4.2)
    gi.haste = 1.9
    gi.palm.fill(1)
    gi.turn[0].set(0, -0.35, 0.4)
    gi.turn[1].set(0, 0.35, -0.4)
    gi.reach[0].set(130, -160, -30)
    gi.reach[1].set(-130, -160, -30)
    gi.settle()
    gi.reach[0].set(46, -44, -14)
    gi.reach[1].set(-46, -44, -14)
    e?.whoosh({ from: 90, to: 260, time: 2.4, gain: 0.45, attack: 1, room: 0.5 })
    yield 1.4
    rumble(0.3)
    g.rig.shake(0.35)
    all(s, (p) => {
      p.living.hop.kick(3.4)
      p.living.squash.kick(-2.4)
      p.living.face.express('surprise')
    })
    yield 0.5
    yield () => !d.talk.now
    d.runner.run(d.say('g4'))
    yield 0.9
    all(s, (p) => p.living.face.express('tender'))
    yield at_(d, 'g4', 1.7)
    // The pocket goes down; or we go up. It depends on who you ask.
    looks(s, at(0, 200, 0))
    let lift = 0
    const start = gi.group.position.clone()
    crane.go(pose([-34, 1, 84], [0, 42, -70], 69), 4.4)
    for (const [i, n] of [55, 59, 62, 67, 71, 74, 79, 83, 86, 91, 95, 98].entries())
      e?.play('harp', { note: n, at: e.now + 0.4 + i * 0.26, gain: 0.12 + i * 0.008, bus: 'things', room: 0.85, pan: -0.5 + i / 12 }) // prettier-ignore
    chord([55, 62, 67, 71, 74, 79], 0.14, 6, 3)
    yield over(4.6, (k) => {
      lift = k * k * (3 - 2 * k)
      b.sink = 460 * lift
      gi.group.position.set(0, lerp(start.y, start.y - 250, lift), lerp(start.z, start.z - 90, lift))
      b.day = lerp(0.6, 1.5, lift)
      b.sky(lerp(0.07, 0.16, lift), lerp(0.09, 0.18, lift), lerp(0.13, 0.22, lift), lerp(0.24, 0.3, lift))
    })
    // And this is how that looks, from in here.
    crane.go(pose([-36, 1, 92], [0, 45, -72], 68), 5)
    yield 0.5
    gi.blink()
    e?.play('claves', { gain: 0.12, rate: 0.5, bus: 'effects', room: 0.7 })
    yield 0.75
    gi.tilt.to = -0.12
    all(s, (p) => p.living.face.express('delight'))
    yield 1.15
    st.fadeColor.set('#fff4dc')
    yield over(1.7, (k) => (st.fade = smooth(0, 1, k)))
    yield 0.5
  }, { saucer: false }) // prettier-ignore
  b.end()
  her.glare = 1
  film_(s)
}
/** Stay white until somebody puts something there to look at. */
const film_ = (s: Stage) => {
  s.d.game.stage.fade = 1
}

// ---------------------------------------------------------------- and out

/** The way out: how far off to be, in powers of e, and what to look at from there. */
const WAY: { r: number; to: XYZ; yaw: number; pitch: number; fov: number }[] = [
  { r: 13, to: [0, -0.6, -32], yaw: 0.52, pitch: 0.06, fov: 42 },
  { r: 30, to: [0, -1, -27], yaw: 0.6, pitch: 0.26, fov: 48 },
  { r: 85, to: [0, -2, -14], yaw: 0.46, pitch: 0.3, fov: 54 },
  { r: 300, to: [0, 22, -80], yaw: 0.28, pitch: 0.16, fov: 56 },
  { r: 800, to: [10, 0, -260], yaw: 0.24, pitch: 0.12, fov: 54 },
  { r: 2100, to: [240, -260, -400], yaw: 0.22, pitch: 0.2, fov: 52 },
  { r: 9500, to: [900, -2600, -1700], yaw: 0.26, pitch: 0.42, fov: 52 },
  { r: 34000, to: [1200, -2600, -3600], yaw: 0.3, pitch: 0.34, fov: 56 },
  { r: 105000, to: [0, 4000, -16000], yaw: 0.2, pitch: 0.3, fov: 58 },
  { r: 225000, to: [0, 22000, -30000], yaw: 0.12, pitch: 0.34, fov: 58 },
]
/** 0: somebody's nose. 1: as far as anybody has ever been. */
function way(u: number): Pose {
  const n = WAY.length
  const l = lerp(Math.log(WAY[0].r), Math.log(WAY[n - 1].r), u)
  let i = 0
  while (i < n - 2 && l > Math.log(WAY[i + 1].r)) i++
  const L = (j: number) => Math.log(WAY[clamp(j, 0, n - 1)].r)
  const h = L(i + 1) - L(i),
    x = clamp((l - L(i)) / h)
  const cubic = (f: (k: (typeof WAY)[0]) => number) => {
    const F = (j: number) => f(WAY[clamp(j, 0, n - 1)])
    const m = (j: number) => (j <= 0 || j >= n - 1 ? 0 : (F(j + 1) - F(j - 1)) / (L(j + 1) - L(j - 1)))
    const x2 = x * x,
      x3 = x2 * x
    return F(i) * (2 * x3 - 3 * x2 + 1) + m(i) * h * (x3 - 2 * x2 + x) + F(i + 1) * (3 * x2 - 2 * x3) + m(i + 1) * h * (x3 - x2) // prettier-ignore
  }
  const r = Math.exp(l),
    yaw = cubic((k) => k.yaw),
    pitch = cubic((k) => k.pitch)
  const to = at(cubic((k) => k.to[0]), cubic((k) => k.to[1]), cubic((k) => k.to[2])) // prettier-ignore
  const cp = Math.cos(pitch)
  return {
    at: to.clone().add(v.set(Math.sin(yaw) * cp * r, Math.sin(pitch) * r, Math.cos(yaw) * cp * r)),
    to,
    fov: cubic((k) => k.fov),
  }
}

/** In order of appearance, which is also the order of the song. */
const players: { id: Singer | 'aurora'; bar: number; until: number; card: Card; shot: { yaw: number; pitch: number; dist: number; aim: XYZ } }[] = [
  { id: 'bram', bar: 0, until: 2, card: { over: 'with', name: 'Bram', colour: '#6cc04a', under: ['as himself'], side: 'left' }, shot: { yaw: 0.5, pitch: 0.08, dist: 4.3, aim: [-0.95, 0, 0] } },
  { id: 'lagoon', bar: 2, until: 4, card: { name: 'Lagoon', colour: '#38a9d9', under: ['as Lagoon,', 'as far as she can remember'], side: 'right' }, shot: { yaw: 0.62, pitch: 0.1, dist: 4.5, aim: [1, 0, 0] } },
  { id: 'honey', bar: 4, until: 6, card: { name: 'Honey', colour: '#f2a63c', under: ['by arrangement with Honey'], side: 'left' }, shot: { yaw: -0.5, pitch: 0.1, dist: 4.5, aim: [-1, 0, 0] } },
  { id: 'frost', bar: 6, until: 8, card: { name: 'Frost', colour: '#7fb4d9', under: ['“Fine.”'], side: 'right' }, shot: { yaw: 0.5, pitch: 0.06, dist: 4.6, aim: [1.05, 0.15, 0] } },
  { id: 'rose', bar: 8, until: 12, card: { name: 'Rose', colour: '#ef5f93', under: ['as Rose', 'and the high note', '(she would like it noted that she was asleep)'], side: 'left' }, shot: { yaw: -0.55, pitch: 0.12, dist: 4.4, aim: [-0.95, 0, 0] } },
  { id: 'mo', bar: 12, until: 14, card: { name: 'Mo', colour: '#b9b2c9', under: ['as Head Office'], side: 'right' }, shot: { yaw: 0.3, pitch: 0.08, dist: 4.6, aim: [1.1, 0, 0] } },
  { id: 'aurora', bar: 14, until: 16, card: { over: 'and introducing', name: 'Aurora', colour: '#ff8a3c', under: ['as the Morning'], side: 'left' }, shot: { yaw: 0.35, pitch: 0.04, dist: 4.4, aim: [-1.1, 0, 0] } },
] // prettier-ignore

const small: Card[] = [
  { label: true, under: ['No planets were drilled in the making of this game.', 'One was drilled a little,', 'and has been very nice about it.'] },
  { label: true, over: 'The band', under: ['VSCO 2 Community Edition', 'by Versilian Studios', 'Upright piano and organ recorded by', 'Simon Dalzell of Ivy Audio'] },
  { label: true, over: 'The voices', under: ['Spoken by ElevenLabs', 'Sung, one note at a time, by the band'] },
  { label: true, over: 'The lettering', under: ['Lilita One · Fredoka · Nunito · Gaegu', 'and all of it drawn sixty times a second', 'with three.js'] },
  { label: true, over: 'Planned, planted, painted, composed', under: ['and sewn together', 'with Claude Code'] },
  { label: true, under: ['For anybody who has ever', 'checked their pockets.'] },
] // prettier-ignore

export function* outside(s: Stage): Beat {
  const { d, c, P, her } = s
  const g = d.game,
    st = g.stage,
    e = d.sound?.engine
  void c.outside()
  st.fadeColor.set('#fff4dc')
  st.fade = 1
  if (d.ui) d.ui.hushed = true
  yield () => !!c.out
  if (d.ui) d.ui.hushed = false
  const b = new Beyond(s),
    { o } = b,
    gi = o.giant
  yield d.film(function* (crane) {
    const film = g.rig.film!
    b.out(true)
    b.day = 1
    b.sky(0.06, 0.07, 0.1, 0.48)
    d.choir.front = 'all'
    all(s, (p) => {
      p.living.company = p.id === 'mo' ? 0.8 : 0.35
      p.living.face.looking = true
    })
    gi.group.position.set(0, -525, -420)
    gi.gazing = true
    gi.gaze.set(0, 0, -14)
    gi.palm.fill(1)
    gi.turn[0].set(0, -0.35, 0.4)
    gi.turn[1].set(0, 0.35, -0.4)
    gi.reach[0].set(46, -44, -14)
    gi.reach[1].set(-46, -44, -14)
    gi.bend.set(0.12)
    gi.tilt.set(0)
    gi.joy = false
    gi.settle()
    her.glare = 0.5

    // ---- it is a good deal brighter than anybody was expecting
    d.music('silence')
    looks(s, at(0, 30, 90))
    all(s, (p) => p.living.face.snap('wince'))
    crane.cut(pose([-26, 24, 74], [0, 5, -34], 58))
    crane.go(pose([-19, 19, 62], [0, 6, -34], 56), 7)
    for (let i = 0; i < 7; i++)
      e?.tone({ from: 2600 + 900 * hash(i), to: 3400 + 900 * hash(i + 7), time: 0.09, at: e.now + 0.9 + i * 0.36 + 0.3 * hash(i + 3), gain: 0.022, bus: 'effects', room: 0.8, pan: hash(i + 5) * 1.6 - 0.8 }) // prettier-ignore
    yield over(2.4, (k) => (st.fade = 1 - smooth(0, 1, k)))
    for (const id of six) {
      P(id).living.face.express(id === 'frost' ? 'surprise' : 'delight')
      yield 0.16
    }
    yield 0.9
    const bram = P('bram')
    bram.living.face.express('surprise')
    crane.cut(() => way(0))
    looks(s, at(9, 6, 60))
    yield 0.5
    yield d.say('e1')

    // ---- and there was more of it, and more of it
    d.choir.together = true
    for (const id of six) if (id !== 'rose' && id !== 'mo') d.choir.resting.add(id)
    d.music('finale', 1)
    if (d.sound) d.sound.score.key = 0
    d.strike(0, 0.7)
    yield () => d.sofar >= 0
    const END = 14 * BAR
    crane.cut(() => {
      const t = clamp(d.sofar / END)
      return way(lerp(t, t * t * (3 - 2 * t), 0.55))
    })
    film.clip = [0.6, 600000]
    const clip = d.runner.run(() => {
      const r = film.at.distanceTo(film.to)
      film.clip = [clamp(r * 0.012, 0.15, 60), 700000]
      o.morning.u.uSeam.value = smooth(40000, 180000, r)
      o.dusk = smooth(14000, 170000, r)
      gi.gaze.set(0, 0, -14)
      return false
    })
    yield d.bar(3)
    all(s, (p) => p.living.face.express('delight'))
    yield d.bar(13.2)
    d.choir.resting.clear()
    yield d.bar(14)
    // Once for every time somebody sings a word of it.
    const ring = o.others.lamps.material.uniforms.uRing
    d.runner.run(over(BAR * 1.05, (k) => (ring.value = 250000 * k)))
    yield d.bar(15)
    d.runner.run(over(BAR * 1.05, (k) => (ring.value = 250000 * k)))
    yield d.bar(15.9)
    d.choir.together = false
    d.music('space', 0.25)
    yield 0.9
    d.talk.radio = true
    yield d.say('e2')
    d.talk.radio = false
    yield 1.4
    clip.stop()

    // ---- who was in it
    const credits = new Credits()
    let bored = false
    const stop = g.input.onAction
    g.input.onAction = (a) => {
      if (a === 'skip') bored = true
      else stop?.(a)
    }
    yield race(() => bored, (function* (): Beat {
      const styles = { bram: 'bram', lagoon: 'lagoon', honey: 'honey', frost: 'frost', rose: 'rose', mo: 'mo', aurora: 'finale' } as const // prettier-ignore
      crane.cut(way(1))
      d.choir.together = true
      d.music('bram', 1)
      d.strike(0, 1.3)
      st.fadeColor.set('#fff4dc')
      yield over(0.7, (k) => (st.fade = smooth(0, 1, k)))
      film.clip = [0.4, 600000]
      yield () => d.sofar >= -0.05
      o.dusk = o.morning.u.uSeam.value = 0
      d.runner.run(over(0.4, (k) => (st.fade = 1 - k)))
      for (const p of players) {
        yield d.bar(p.bar)
        d.music(styles[p.id], 1)
        const sitter = p.id === 'aurora' ? s.sun : P(p.id)
        const f = sitter.living.face
        // Everybody gets a picture to themselves.
        all(s, (q) => (q.living.view.root.visible = q === sitter))
        looks(s, at(0, 60, 200))
        f.lookAt.copy(film.at)
        const a = p.shot
        crane.cut(around(sitter, { ...a, fov: 42 }, { ...a, yaw: a.yaw * 0.72, dist: a.dist * 0.93, fov: 42 }, (p.until - p.bar) * BAR)) // prettier-ignore
        credits.card(p.card)
        const see = d.runner.run(() => (f.lookAt.copy(film.at), false))
        yield d.bar(p.until - 0.12)
        see.stop()
      }
      d.choir.together = false
      all(s, (q) => (q.living.view.root.visible = true))
      // ---- and somebody else we know
      yield d.bar(16)
      gi.gaze.set(420, 420, 1500)
      gi.joy = false
      crane.cut(pose([430, 330, 1420], [330, 150, -300], 46))
      crane.go(pose([330, 320, 1330], [310, 150, -300], 46), 6)
      credits.card({ over: 'and', name: 'You', colour: g.save.colour ?? '#ffb52e', under: ['as You,', 'but lots'], side: 'right' }) // prettier-ignore
      d.music('mo', 0.9)
      yield 0.5
      const hand = gi.reach[1],
        home = hand.clone()
      gi.haste = 7
      yield over(2.6, (k) => {
        gi.eye(v)
        const up = smooth(0, 0.16, k) * smooth(1, 0.84, k)
        hand.lerpVectors(home, w.set(v.x - 330, v.y + 40 + 24 * Math.sin(k * 40), v.z + 160 + 40 * Math.cos(k * 40)), up) // prettier-ignore
        gi.palm[1] = 1 - up
        gi.tilt.to = 0.16 * up
        if (k > 0.3) gi.joy = true
      })
      gi.haste = 3
      gi.palm[1] = 1
      hand.copy(home)
      // ---- and who did what
      yield d.bar(18)
      d.music('honey', 0.9)
      for (const id of six) d.choir.resting.add(id)
      const drift = (): Pose => {
        const t = d.sofar - 18 * BAR
        const a = -0.55 + t * 0.021
        return { at: at(Math.sin(a) * 47000, 9000 + t * 260, Math.cos(a) * 47000 + 6000), to: at(Math.sin(a - 0.75) * 24000, 1500 + t * 60, Math.cos(a - 0.75) * 24000 - 9000), fov: 52 } // prettier-ignore
      }
      film.clip = [60, 700000]
      o.dusk = 0.62
      crane.cut(drift)
      for (const [i, card] of small.entries()) {
        yield d.bar(18 + i * 2)
        if (i === 4) d.music('lagoon', 0.8)
        credits.card(card)
        yield d.bar(18 + i * 2 + 1.8)
        credits.clear()
      }
      yield d.bar(18 + small.length * 2)
    })()) // prettier-ignore
    credits.end()
    all(s, (q) => (q.living.view.root.visible = true))
    g.input.onAction = stop
    d.choir.together = false
    d.choir.resting.clear()
    d.music('silence')
    for (const id of six) d.choir.stop(id)

    st.fadeColor.set('#070516')
    yield over(0.7, (k) => (st.fade = smooth(0, 1, k)))
  }, { saucer: false }) // prettier-ignore
  b.end()
  her.glare = 1
  all(s, (p) => (p.living.company = p.id === 'mo' ? 1 : 0))
}

/** One more thing. */
export function* sting(s: Stage): Beat {
  const { d, c } = s,
    st = d.game.stage
  void c.outside()
  st.fadeColor.set('#070516')
  st.fade = 1
  if (d.ui) d.ui.hushed = true
  yield () => !!c.out
  if (d.ui) d.ui.hushed = false
  const b = new Beyond(s)
  b.out(true)
  yield d.film((crane) => again(s, b, crane), { saucer: false })
  b.end()
}
/** The same thing as before, one size up. */
function* again(s: Stage, b: Beyond, crane: Crane): Beat {
  const { d, air } = s
  const g = d.game,
    st = g.stage,
    e = d.sound?.engine,
    film = g.rig.film!
  const { o } = b,
    gi = o.giant,
    ground = o.home.face

  // Everybody is in the left pocket, which is exactly where the lamp is.
  const start = at(-157, -241, -219)
  gi.mend()
  gi.joy = false
  gi.gazing = true
  gi.palm.fill(0)
  gi.bend.set(0)
  gi.tilt.set(0)
  gi.haste = 5
  gi.group.position.copy(start)
  gi.group.quaternion.identity()
  o.show(true)
  o.topple = 0
  b.tuck(true)
  film.clip = [8, 700000]
  o.morning.u.uSeam.value = 0
  const [left, right] = gi.reach
  const rest = () => {
    gi.spot(0.37, 0.12, 0.12, left)
    gi.spot(-0.37, 0.12, 0.12, right)
  }
  rest()
  gi.gaze.set(-20, 40, 160)
  gi.settle()
  o.update(0, g.time, st.height)
  o.loose = true
  const S = (x: number, y: number, z: number) => at(x, y, z).add(start)
  const cam = (a: XYZ, t: XYZ, fov: number): Pose => ({ at: S(...a), to: S(...t), fov })

  // ---- safe and sound
  if (d.sound) d.sound.muffle = 0.62
  d.choir.resting.clear()
  d.music('bram', 0.5)
  d.strike(0, 0.4)
  const hum = d.runner.run((dt) => {
    if (Math.random() < dt * 3.2)
      air.emit({ at: v.set(Math.random() * 50 - 25, 30, 26), vel: w.set(Math.random() * 60 - 30, 130, 60), kind: Math.random() < 0.5 ? 'note' : 'notes', colour: party[Math.floor(Math.random() * 6)], size: 26, life: 2.2, drag: 0.9, weight: -20 }) // prettier-ignore
    return false
  })
  crane.cut(cam([420, 430, 1250], [80, 330, 60], 42))
  crane.go(cam([330, 420, 1120], [80, 330, 60], 42), 5)
  yield over(0.9, (k) => (st.fade = 1 - k))
  gi.joy = true
  for (let i = 0; i < 3; i++) {
    gi.spot(0.225, 0.2, 0.43, left)
    yield 0.24
    gi.spot(0.215, 0.17, 0.35, left)
    e?.play('kick', { gain: 0.2, dark: 500, bus: 'effects' })
    yield 0.3
  }
  yield 0.9

  // ---- and there was the other thing
  const drill = S(1709, 480, -325)
  gi.joy = false
  rest()
  gi.gaze.copy(drill)
  yield 0.7
  hum.stop()
  d.music('silence')
  e?.play('pizz', { note: 55, gain: 0.4, bus: 'effects', room: 0.4 })
  // One shot for all of it. Nobody should be able to say afterwards that they were not shown.
  crane.cut(cam([960, 1000, 3420], [800, 130, -700], 44))
  crane.go(cam([860, 900, 3000], [770, 110, -700], 44), 20)
  const p = new T.Vector3().copy(start),
    up = new T.Vector3(),
    q = new T.Quaternion()
  let yaw = 0
  /** On its feet, wherever that is. */
  const stand = (x: number, z: number, roll = 0, hop = 0) => {
    o.floor(x, z, p, up)
    gi.group.position.copy(p).addScaledVector(up, hop)
    gi.group.quaternion
      .setFromUnitVectors(Y, up)
      .multiply(q.setFromAxisAngle(Y, yaw))
      .multiply(q.setFromAxisAngle(Z, roll))
  }
  /** One foot after the other. */
  const walk = function* (x: number, z: number, steps: number, step = (_: number) => {}): Beat {
    const x0 = p.x,
      z0 = p.z
    for (let i = 0; i < steps; i++) {
      yield over(0.44, (k) => {
        const n = (i + k) / steps,
          a = Math.sin(k * Math.PI)
        stand(lerp(x0, x, n), lerp(z0, z, n), (i % 2 ? 1 : -1) * 0.075 * a, 34 * a)
        gi.spot(0.36, 0.13, 0.12 + (i % 2 ? 0.14 : -0.14) * a, left)
        gi.spot(-0.36, 0.13, 0.12 + (i % 2 ? -0.14 : 0.14) * a, right)
      })
      e?.tone({ from: 74, to: 36, time: 0.3, gain: 0.34, attack: 0.005, bus: 'effects', room: 0.3 })
      e?.play('kick', { gain: 0.22, dark: 300, rate: 0.7, bus: 'effects', room: 0.3 })
      g.rig.shake(0.22)
      step(i)
    }
  }
  const turn = (to: number, time: number) => {
    const from = yaw
    return over(time, (k) => {
      yaw = lerp(from, to, smooth(0, 1, k))
      stand(p.x, p.z, 0.05 * Math.sin(k * Math.PI * 2))
    })
  }
  stand(start.x, start.z)
  yield 0.8
  yield turn(1.2, 0.5)
  yield walk(start.x + 860, start.z - 120, 4)
  gi.reach[0].copy(drill).add(v.set(-420, 90, 160))
  gi.palm[0] = 0
  e?.play('pizz', { note: 57, gain: 0.4, bus: 'effects', room: 0.4 })
  yield 1.1
  // It has thought of something.
  gi.gaze.set(p.x, 0, p.z + 260)
  yield 0.9
  gi.gaze.copy(drill)
  yield 0.7
  rest()
  for (const [i, x] of [-1, 1, -1].entries()) {
    gi.gaze.copy(drill).add(v.set(0, 0, x * 900))
    if (i < 2) e?.tone({ from: [92, 74][i], to: [84, 66][i], time: 0.3, gain: 0.4, type: 'square', dark: 520, bus: 'effects', room: 0.5 }) // prettier-ignore
    yield 0.34
  }
  yield 0.35

  // ---- home, then
  d.runner.run(turn(-1.25, 0.6))
  yield 0.4
  gi.gaze.copy(S(-1500, 380, 900))
  yield 0.3
  let lean = 0
  const creak = (k: number) => {
    lean = k
    e?.play('ratchet', { gain: 0.16, rate: 0.42, bus: 'effects', room: 0.5 })
  }
  const wobble = d.runner.run((dt) => {
    o.topple = lerp(o.topple, lean * (0.6 + 0.4 * Math.sin(g.time * 9)), 1 - Math.exp(-7 * dt))
    return false
  })
  yield walk(start.x - 40, start.z + 40, 4, (i) => creak([0.03, 0.055, 0.09, 0.16][i]))
  wobble.stop()
  const from = o.topple
  e?.play('ratchet', { gain: 0.3, rate: 0.3, bus: 'effects', room: 0.6 })
  e?.tone({
    from: 320,
    to: 90,
    time: 1.25,
    gain: 0.12,
    type: 'triangle',
    attack: 0.4,
    bus: 'effects',
    room: 0.6,
  })
  yield over(1.15, (k) => (o.topple = lerp(from, 1, k ** 3.2)))
  g.rig.shake(1.4)
  e?.play('kick', { gain: 1, rate: 0.5, bus: 'effects', room: 0.7 })
  e?.play('boom', { gain: 0.9, bus: 'effects', room: 0.7 })
  e?.play('smash', { gain: 0.35, rate: 0.5, bus: 'effects', room: 0.7 })
  const nose = S(1950, -30, -150)
  for (let i = 0; i < 46; i++) {
    const a = hash(i) * Math.PI * 2
    air.emit({ at: v.copy(nose).add(w.set(Math.cos(a) * 200, 40, Math.sin(a) * 200)), vel: w.set(Math.cos(a), 0.25 + 0.5 * hash(i + 60), Math.sin(a)).multiplyScalar(500 + 700 * hash(i + 9)), kind: i % 3 ? 'puff' : 'leaf', colour: i % 3 ? '#fff6e0' : '#8ad45a', size: 90 + 190 * hash(i + 30), life: 2.6, drag: 2.1, spin: 1, weight: 120 }) // prettier-ignore
  }
  yield 0.5

  // ---- nobody moves
  const here = p.clone()
  const G = (x: number, y: number, z: number) => at(here.x + x, here.y + y, here.z + z)
  gi.gaze.copy(G(-900, 420, 1500))
  yaw = -0.5
  stand(p.x, p.z, 0.08)
  gi.spot(0.5, 0.36, 0.16, left)
  gi.spot(-0.5, 0.36, 0.16, right)
  yield 1.25
  e?.tone({ from: 52, to: 30, time: 1.6, gain: 0.5, attack: 0.05, bus: 'effects', room: 0.6 })
  g.rig.shake(0.8)
  const was = names.B
  names.B = 'Bram, but lots'
  yield d.say('e3')
  names.B = was
  yield 1
  // There is somebody behind you.
  ground.asleep = false
  ground.express('surprise', { lid: 1.05 })
  ground.looking = true
  const see = d.runner.run(() => (gi.eye(ground.lookAt), false))
  e?.play('timproll', { gain: 0.3, len: 1.2, bus: 'effects', room: 0.7 })
  e?.play('swell', { gain: 0.18, bus: 'effects', room: 0.7 })
  yield 1.5
  gi.gaze.copy(G(-1600, 300, 200))
  yield 0.75
  gi.gazing = false
  stand(p.x, p.z)
  gi.spot(0.37, 0.12, 0.12, left)
  gi.spot(-0.37, 0.12, 0.12, right)
  yield turn(-Math.PI, 1.3)
  yield 0.5

  // ---- eye to eye
  crane.cut(cam([1240, 420, -640], [-300, 170, -690], 66))
  gi.gazing = true
  gi.gaze.copy(S(-124, 60, -1350))
  rest()
  yield 1
  ground.blink()
  yield 0.7
  b.beep('hi')
  d.runner.run(
    over(1.6, (k) => {
      gi.eye(v)
      left.set(v.x - 190, v.y + 190 + 20 * Math.sin(k * 26), v.z - 40 + 120 * Math.sin(k * 26))
    }),
  )
  yield 1.7

  // ---- and that is what woke everybody up
  ground.express('happy', { lid: 0.95 })
  yield 0.5
  const sky = o.others
  let out = 0,
    wave = -0.05
  crane.cut(() => way(lerp(0.585, 0.925, 1 - (1 - out) ** 2)))
  if (d.sound) {
    d.sound.muffle = 0
    d.sound.score.key = 2
  }
  for (const id of six) d.choir.resting.add(id)
  d.choir.together = false
  d.runner.run(over(6.2, (k) => (out = k)))
  const pops = d.runner.run((dt) => {
    // It starts next door.
    wave = Math.min(1.5, wave + dt * (0.1 + Math.max(0, wave) * 0.62))
    sky.wake = wave
    // And with that, it is morning.
    o.dusk = 0.8 * (1 - smooth(0.05, 0.85, wave)) * smooth(0, 0.35, out)
    const many = wave < 0.02 ? 0 : 5 + 34 * Math.min(1, wave)
    if (Math.random() < dt * many) {
      const scale = [55, 59, 62, 64, 67, 71, 74, 76, 79, 83, 86, 88, 91, 95]
      const n = scale[Math.floor(clamp(wave * 0.8 + 0.3 * Math.random()) * 13.9)]
      e?.play((['xylo', 'marimba', 'glock', 'pizz'] as const)[Math.floor(Math.random() * 4)], { note: n, gain: 0.1 + 0.08 * Math.random(), bus: 'effects', room: 0.7, pan: Math.random() * 1.8 - 0.9 }) // prettier-ignore
    }
    return false
  })
  yield () => wave > 0.62
  d.music('finale', 1)
  d.strike(14, 1.6)
  e?.play('swell', { gain: 0.34, bus: 'effects', room: 0.7 })
  yield d.bar(-0.15)
  const title = new Title(g, d.sound, g.save.colour ?? '#ffb52e')
  // Everybody. Everybody there is.
  const notes = song.find((q) => q.who === 'all')!.notes
  const singing = d.runner.run(() => {
    const t = d.sofar / BEAT
    const n = notes.find((q) => t >= q.at && t < q.at + q.len * 0.86)
    sky.sing = lerp(sky.sing, n ? 1 : 0, 0.35)
    return false
  })
  for (const n of notes)
    for (const [i, up_] of [0, -12, 7, 12].entries())
      e?.play(i % 2 ? 'ooh' : 'aah', { note: n.note + 2 + up_, at: e.now + Math.max(0, n.at * BEAT - d.sofar), gain: 0.2 - 0.03 * i, len: n.len * BEAT, attack: 0.05, release: 0.6, bus: 'music', room: 0.95, pan: (i - 1.5) * 0.45 }) // prettier-ignore
  yield d.bar(0.5)
  title.drop()
  yield d.bar(1.55)
  d.music('hold')
  yield d.bar(2.9)
  title.lift()
  yield 0.5
  st.fadeColor.set('#070516')
  yield over(1.6, (k) => (st.fade = smooth(0, 1, k)))
  pops.stop()
  singing.stop()
  see.stop()
  sky.sing = 0
  d.choir.resting.clear()
  if (d.sound) d.sound.score.key = 0
  d.music('silence')
  gi.group.quaternion.identity()
}
const Z = new T.Vector3(0, 0, 1)
