/** From the top. */
import * as T from 'three'
import type { Singer } from '../audio/theory'
import { BAR, BEAT } from '../core/clock'
import { clamp, ease, hash, lerp, smooth, wander } from '../core/util'
import { burst, party } from '../play/effects'
import type { Place } from '../play/place'
import type { Crane, Pose } from '../play/track'
import type { Aurora } from '../render/aurora'
import type { Button } from '../render/button'
import { Sparks } from '../render/fx'
import { joins } from './bram'
import type { Company } from './company'
import type { Director } from './director'
import { five, gather, type Row } from './line'
import { over, type Beat } from './runner'
import { around, pose, type Around, type Sitter } from './shots'

const six: Singer[] = [...five, 'mo']
const Y = new T.Vector3(0, 1, 0)
const v = new T.Vector3(),
  w = new T.Vector3()
/** Flat on her face. */
const PRONE = -Math.PI / 2

/** What a scene in the middle of everything has to hand. */
interface Stage {
  d: Director
  c: Company
  row: Row
  her: Aurora
  button: Button
  /** Dust, sparks and confetti that belong to nobody's gravity. */
  air: Sparks
  P: (id: Singer) => Place
  sun: Sitter
}

export function* finale(d: Director, c: Company): Beat {
  const g = d.game
  yield () => six.every((id) => g.places.has(id))
  const row = gather(d, c)
  let ready = false
  void c.aurora().then(() => (ready = true))
  void c.peg()
  void c.fleet
  yield () => ready
  const her = g.sun.her!,
    button = g.sun.button!
  const air = new Sparks(1600, 0)
  g.stage.scene.add(air)
  g.parts.push({ update: (dt) => air.update(dt) })
  const s: Stage = {
    d,
    c,
    row,
    her,
    button,
    air,
    P: (id) => d.place(id),
    sun: { game: g, living: her, position: her.position },
  }

  // However we got here, this is how things stand.
  const mo = s.P('mo')
  mo.living.company = 1
  mo.living.view.root.visible = true
  c.office.shine = 1.6
  d.talk.rest.M = 'tender'
  d.talk.radio = false
  g.sew().far(true)
  for (const id of six) joins(d, id, 1)
  her.view.root.visible = true
  her.yaw.set(Math.PI)
  if (!d.flag('awake')) {
    her.pitch.set(PRONE)
    her.face.snap('asleep')
    her.face.asleep = true
    for (const p of button.parts) p.visible = true
  }
  yield d.once('fromthetop', () => song(s))
  yield d.once('awake', () => waking(s))
}

const all = (s: Stage, f: (p: Place, id: Singer) => void) => six.forEach((id) => f(s.P(id), id))
const looks = (s: Stage, at: T.Vector3) =>
  all(s, (p) => {
    p.living.face.looking = true
    p.living.face.lookAt.copy(at)
  })
/** Everybody on somebody's world, up and down, in time. */
const jig = (s: Stage, id: Singer) => {
  const p = s.P(id)
  let last = -1
  return s.d.runner.run(() => {
    const beat = Math.floor(s.d.game.song.beat + 0.06)
    if (beat === last) return false
    last = beat
    for (const [i, t] of p.things.entries())
      if (t.state === 'ground' && !t.fixed) {
        t.hum(0.3, 0.9)
        t.leanZ.kick((beat + i) % 2 ? 3.5 : -3.5)
      }
    p.living.squash.kick(beat % 2 ? 0.5 : -0.5)
    return false
  })
}

// ---------------------------------------------------------------- the song, with nothing missing

function* song(s: Stage): Beat {
  const { d, c, row, her, P } = s
  const g = d.game,
    e = d.sound?.engine,
    p = P('mo')
  const bar = (n: number) => d.bar(n)
  yield d.film(function* (crane) {
    d.choir.resting.clear()
    d.choir.together = true
    d.choir.front = 'all'
    row.on = 0
    d.music('silence')
    g.aurora.to = 0.34
    for (const id of five) P(id).hold = 0.47
    p.hold = 0.02
    looks(s, p.position)
    all(s, (q) => q.living.face.express('happy'))
    p.living.face.lookAt.copy(P('bram').position)
    // Nobody is going to look tired today.
    for (const id of six)
      P(id).living.face.burden({
        smile: 0.22,
        lid: id === 'bram' || id === 'lagoon' ? 0.28 : 0.08,
        open: 0.12,
      })

    // ---- the conductor, from behind
    crane.cut(pose([4.6, 5, -7.6], [-0.9, -1, -25], 58))
    crane.go(pose([3, 3.4, -8.9], [-0.6, -0.4, -25], 56), 7.5)
    yield 0.9
    yield d.cue(0, 4 * BEAT + 0.15, 2)
    for (let i = 0; i < 4; i++) {
      yield () => d.sofar >= (i - 4) * BEAT - 0.01
      e?.play('claves', { gain: 0.42, rate: i === 3 ? 1.75 : 1.5, bus: 'effects', room: 0.35 })
      p.living.hop.kick(i === 3 ? 3 : 1.8)
      p.living.squash.kick(i === 3 ? -2.4 : 1.6)
      s.air.emit({
        at: v.copy(p.position).setY(2.6),
        kind: 'ring',
        colour: '#ffe9a8',
        size: 0.9,
        life: 0.4,
        power: 0.8,
      })
      if (i === 2)
        for (const id of five) {
          P(id).living.squash.kick(-1.8)
          P(id).living.face.express('surprise')
        }
    }
    yield () => d.sofar >= -0.12
    d.music('finale', 0.3)

    const shot = (id: Singer, a: Around, b: Around, bars = 2) => crane.cut(around(P(id), a, b, bars * BAR))
    const on = (id: Singer) => {
      for (const q of six) {
        const f = P(q).living.face
        f.looking = q !== id
        f.lookAt.copy(P(id).position)
      }
      const f = P(id).living.face
      f.looking = true
      f.lookAt.copy(p.position)
      return jig(s, id)
    }

    // ---- Bram, and all his sheep
    yield bar(-0.02)
    let dancing = on('bram')
    shot('bram', { yaw: -0.52, pitch: -0.1, dist: 3.7, aim: [0.05, -0.2, 0], fov: 42 }, { yaw: -0.12, pitch: 0.06, dist: 3.05, aim: [0, -0.28, 0] }) // prettier-ignore
    g.aurora.to = 0.36
    yield bar(1.02)
    fountain(P('bram'), ['leaf', 'star'], ['#8ddc5a', '#ffd84a', '#ffffff'], 26)
    yield bar(1.98)
    dancing.stop()

    // ---- Lagoon, and everybody who lives in her
    dancing = on('lagoon')
    d.energy(0.42)
    if (d.sound) d.sound.score.whales = true
    shot('lagoon', { yaw: 0.6, pitch: 0.16, dist: 3.6, aim: [-0.05, -0.2, 0], fov: 42 }, { yaw: 0.16, pitch: -0.02, dist: 3.05, aim: [0, -0.28, 0] }) // prettier-ignore
    g.aurora.to = 0.38
    for (const [i, a] of [-0.95, 0.9, -1.25, 1.2].entries()) {
      yield bar(2.02 + i * 0.5)
      spout(s, P('lagoon'), a, 0.35 + 0.1 * (i % 2))
    }
    yield bar(3.98)
    dancing.stop()
    if (d.sound) d.sound.score.whales = false

    // ---- Honey, in bloom
    dancing = on('honey')
    d.energy(0.52)
    shot('honey', { yaw: -0.45, pitch: 0.26, dist: 3.5, aim: [0, -0.16, 0], fov: 41 }, { yaw: 0.22, pitch: 0.02, dist: 3.05, aim: [0, -0.28, 0] }) // prettier-ignore
    g.aurora.to = 0.4
    yield bar(4.5)
    fountain(P('honey'), ['petal', 'star'], ['#ffd34d', '#ff9a4a', '#fff1b8'], 30)
    yield bar(5.5)
    fountain(P('honey'), ['petal', 'note'], ['#ff7fa6', '#ffd34d', '#ffffff'], 30)
    yield bar(5.98)
    dancing.stop()

    // ---- Frost, who is felt rather than heard
    dancing = on('frost')
    d.energy(0.56)
    shot('frost', { yaw: 0, pitch: -0.24, dist: 4, aim: [0, 0.22, 0], fov: 44 }, { yaw: 0, pitch: -0.2, dist: 3.5, aim: [0, 0.12, 0] }, 1.2) // prettier-ignore
    g.aurora.to = 0.42
    for (let i = 0; i < 7; i++)
      burst(P('frost'), v.randomDirection().setY(1.2).normalize().multiplyScalar(1.5), { kind: 'flake', n: 12, colour: ['#ffffff', '#d5efff'], size: 0.07, speed: 0.5, up: 0.1, life: 3.4, drag: 0.7, weight: 0.4, spin: 2, spread: 0.5, delay: 1.6 }) // prettier-ignore
    yield bar(6.06)
    g.rig.shake(0.34)

    // ---- which wakes some people who had been asleep for a very long time
    yield bar(7.02)
    const fleet = c.fleet,
      u = fleet.u
    u.uLit.value = 0
    u.uBig.value = 0.42
    u.uRing.value.set(0, 6, -14, 41)
    dancing.stop()
    rows(s, crane)
    d.runner.run(over(BAR * 0.8, (k) => (u.uLit.value = k)))
    d.runner.run(
      (function* (): Beat {
        yield BAR * 0.2
        yield over(BAR * 2.6, (k) => (u.uWake.value = k))
      })(),
    )
    for (let i = 0; i < 18; i++)
      e?.play('dink', { gain: 0.05, rate: 0.7 + hash(i) * 1.1, at: e.now + 0.1 + i * 0.09, bus: 'effects', room: 0.8, pan: hash(i + 9) * 1.8 - 0.9 }) // prettier-ignore
    e?.whoosh({ from: 180, to: 900, time: 2.4, gain: 0.16, attack: 1.2, room: 0.6 })
    yield bar(7.98)

    // ---- Rose, who has been waiting for this
    dancing = on('rose')
    d.energy(0.74)
    shot('rose', { yaw: 0.42, pitch: -0.12, dist: 3.4, aim: [0, -0.18, 0], fov: 42 }, { yaw: -0.2, pitch: 0, dist: 3.0, aim: [0, -0.26, 0] }, 1.5) // prettier-ignore
    g.aurora.to = 0.44
    const petals = d.runner.run(
      (function* (): Beat {
        for (;;) {
          burst(P('rose'), v.randomDirection().multiplyScalar(1.25), { kind: 'petal', n: 7, colour: ['#ff8fc0', '#ffd0e4', '#ff5a9a'], size: 0.06, speed: 0.5, up: 0.4, life: 2.6, drag: 0.6, weight: 0.1, spin: 3, spread: 0.3 }) // prettier-ignore
          yield 0.09
        }
      })(),
    )
    yield bar(9.3)
    // Up, and out, and there is everybody.
    const wide = pose([0, 25, 30], [0, 1.5, -20], 50)
    crane.go(wide, BAR * 0.86)
    d.energy(0.95)
    g.aurora.to = 0.47
    yield bar(9.98)
    petals.stop()
    dancing.stop()
    g.stage.blink = 0.18
    g.rig.shake(0.3)
    all(s, (q) => {
      q.living.squash.kick(-3)
      q.living.hop.kick(3)
    })
    for (let i = 0; i < 9; i++)
      firework(s, v.set((hash(i) - 0.5) * 74, 10 + hash(i + 5) * 17, -24 - hash(i + 8) * 26), i, i * 0.22)
    crane.go(pose([-11, 21, 27], [0, 1.5, -21], 52), BAR * 1.9)
    const jigs = five.map((id) => jig(s, id))
    yield bar(11.3)
    d.energy(0.3)
    yield bar(11.9)
    for (const j of jigs) j.stop()

    // ---- and then only one
    d.music('hold', 0.1)
    for (const id of five) {
      const f = P(id).living.face
      f.looking = true
      f.lookAt.copy(p.position)
    }
    p.living.face.looking = true
    p.living.face.lookAt.copy(P('bram').position)
    yield bar(11.97)
    crane.cut(around(p, { yaw: 0.05, pitch: -0.05, dist: 3.9, aim: [0, -0.16, 0], fov: 42 }, { yaw: -0.03, pitch: -0.03, dist: 3.2, aim: [0, -0.2, 0] }, BAR * 2.1)) // prettier-ignore
    g.aurora.to = 0.62
    yield bar(13.15)
    // Something turns over, behind her.
    her.hair.to = 0.32
    her.roll.kick(0.9)
    her.u.uPuff.value = 0.5
    her.hop.kick(1.4)
    yield bar(13.95)

    // ---- all of them, and this is what it looks like from where she is
    d.music('finale', 0.9)
    crane.cut(pose([0, 5.4, -9.4], [0, 0.4, -30], 62))
    crane.go(pose([0, 3.4, -10.6], [0, 0.6, -30], 56), BAR * 2)
    g.stage.blink = 0.12
    const last = six.map((id) => jig(s, id))
    for (let i = 0; i < 7; i++) firework(s, v.set((i - 3) * 9, 13 + hash(i + 2) * 6, -40 - hash(i + 4) * 14), i + 2, BAR * (0.25 + i * 0.13)) // prettier-ignore
    yield bar(15.75)
    d.music('silence')
    for (const j of last) j.stop()
    yield bar(15.98)
    g.aurora.to = 0.4
    for (const id of six) P(id).living.face.burden({})
  })
  d.choir.together = false
}

/** Straight up out of the top of somebody. */
function fountain(p: Place, kind: ('leaf' | 'star' | 'petal' | 'note')[], colour: string[], n: number) {
  for (const a of [-1.15, 1.15, -0.5, 0.5])
    burst(p, v.set(Math.sin(a), Math.cos(a) * 0.9, 0.25).normalize().multiplyScalar(1.05), { kind, n: Math.round(n / 4), colour, size: 0.055, speed: 0.3, up: 1.1, life: 1.9, drag: 0.9, weight: 0.9, spin: 5, spread: 0.1, delay: 0.3 }) // prettier-ignore
}
/** Somebody very large, just under the surface. */
function spout(s: Stage, p: Place, lon: number, lat: number) {
  const e = s.d.sound?.engine
  const at = v
    .set(Math.sin(lon) * Math.cos(lat), Math.sin(lat), Math.cos(lon) * Math.cos(lat))
    .multiplyScalar(1.01)
    .clone()
  burst(p, at, { kind: 'drop', n: 34, colour: ['#ffffff', '#bff4ff', '#7fdcff'], size: 0.035, speed: 0.13, up: 1.35, life: 1.25, drag: 0.5, weight: 2.4, delay: 0.35 }) // prettier-ignore
  burst(p, at, { kind: 'puff', n: 9, colour: '#e9fbff', size: 0.07, speed: 0.1, up: 0.9, life: 1.1, drag: 1.4, weight: 0.2, delay: 0.3 }) // prettier-ignore
  e?.play('splash', {
    gain: 0.22,
    rate: 0.8 + Math.random() * 0.5,
    bus: 'effects',
    room: 0.4,
    pan: lon > 0 ? 0.4 : -0.4,
  })
}
/** In the wide open air, a long way from anybody. */
function firework(s: Stage, at: T.Vector3, i: number, wait = 0) {
  const e = s.d.sound?.engine
  const here = at.clone(),
    c = party[i % party.length]
  s.d.runner.run(
    (function* (): Beat {
      yield wait
      s.air.emit({ at: here, kind: 'glow', colour: c, size: 7, life: 0.5, power: 1.4 })
      for (let j = 0; j < 46; j++) {
        w.randomDirection().multiplyScalar(9 + 4 * Math.random())
        s.air.emit({ at: here, vel: w, kind: j % 3 ? 'sparkle' : 'star', colour: j % 4 ? c : '#fff6d8', size: 0.55 + Math.random() * 0.4, life: 1.5 + Math.random() * 0.9, drag: 1.7, weight: 1.6, spin: 3 }) // prettier-ignore
      }
      e?.play('boom', { gain: 0.1, rate: 1.4 + 0.5 * hash(i), bus: 'effects', room: 0.9 })
    })(),
  )
}
/** Rows and rows of them, sitting up. */
function rows(s: Stage, crane: Crane) {
  const home = v.set(62, 4, -78).clone(),
    back = home.clone().setY(0).normalize(),
    side = new T.Vector3().crossVectors(Y, back)
  const t0 = s.d.game.time
  const field = (out: number, x: number, up: number) =>
    home
      .clone()
      .addScaledVector(back, out)
      .addScaledVector(side, x)
      .add(w.set(0, up, 0))
  crane.cut((): Pose => {
    const k = clamp((s.d.game.time - t0) / BAR)
    return { at: field(lerp(1.5, 1.3, k), lerp(-0.5, 0.4, k), lerp(-0.45, 0.35, k * k)), to: field(5, lerp(0.1, 0.2, k), lerp(-0.75, 1.3, k * k)), fov: 52 } // prettier-ignore
  })
}

// ---------------------------------------------------------------- good morning

/** Something is standing in the light, and it moves when she does. */
class Eclipse {
  /** 0 nothing in the way, 1 right in front of her. */
  shade = 0
  beams = 0
  glow = 1
  /** Once it is off: how far out the light has got. */
  wave = -1
  private readonly task
  private last = 0
  constructor(readonly s: Stage) {
    const { her, button, d } = s,
      g = d.game
    this.task = d.runner.run((dt) => {
      const open = her.face.speaking ? her.face.mouth : 0
      const u = button.u
      u.uGlow.value = lerp(
        u.uGlow.value,
        this.glow * (0.86 + 0.5 * open) + 0.05 * wander(g.time * 5),
        ease(20, dt),
      )
      u.uRays.value = lerp(u.uRays.value, this.beams * (0.75 + 0.6 * open), ease(9, dt))
      if (open > 0.3 && g.time - this.last > 0.22) {
        this.last = g.time
        button.wobble.kick(0.7)
      }
      ahead.set(0, 0, 1).transformDirection(her.view.root.matrixWorld)
      for (const id of six) {
        const p = s.P(id),
          L = p.living
        const r = p.position.length()
        const seen = 1 - smooth(0.14, 0.46, w.copy(p.position).normalize().angleTo(ahead))
        const to =
          this.wave >= 0
            ? 0.95 * smooth(this.wave - 6, this.wave + 1, r)
            : this.shade * (0.95 - 0.52 * seen * this.beams)
        L.dim = this.wave >= 0 ? Math.min(L.dim, to) : lerp(L.dim, to, ease(7, dt))
      }
      return false
    })
  }
  stop() {
    this.task.stop()
    for (const id of six) this.s.P(id).living.dim = 0
  }
}
const ahead = new T.Vector3()

function* waking(s: Stage): Beat {
  const { d, her, button, P, sun } = s
  const g = d.game,
    e = d.sound?.engine,
    p = P('mo'),
    f = her.face
  const dark = new Eclipse(s)
  yield d.film(
    function* (crane) {
      d.music('silence')
      d.choir.front = null
      g.aurora.to = 0.42
      her.pitch.set(PRONE)
      her.pitch.k = 4
      her.pitch.c = 3
      f.asleep = true
      for (const id of five) P(id).hold = 0.47
      // She turns round to see.
      p.hold = 0.47
      looks(s, her.position)
      all(s, (q) => q.living.face.express('curious'))
      crane.cut(pose([10, 9.5, -50], [0.4, 0.4, -5], 42))
      crane.go(pose([8, 8.6, -47], [0.2, 0.2, -5], 42), 9)
      yield 1.9

      // ---- somebody very large, very fast asleep
      g.rig.shake(0.22)
      e?.play('boom', { gain: 0.35, rate: 0.5, bus: 'effects', room: 0.7 })
      her.hop.kick(1.6)
      her.hair.to = 0.3
      her.u.uPuff.value = 0.55
      her.roll.kick(1.3)
      yield 0.85
      her.u.uPuff.value = 0.4
      const morning = d.runner.run(
        (function* (): Beat {
          yield d.say('w7')
        })(),
      )
      g.aurora.to = 0.56
      yield 0.95
      crane.cut(pose([0, 4.4, -10], [0, 0.3, -30], 58))
      crane.go(pose([0, 3.8, -11], [0, 0.4, -30], 55), 3)
      all(s, (q) => {
        q.living.face.express('delight')
        q.living.hop.kick(3.4)
        q.living.squash.kick(-2.4)
      })
      for (const [i, n] of [62, 66, 69, 74, 78, 81].entries())
        e?.play('aah', { note: n, at: e.now + 0.1 + i * 0.03, gain: 0.13, len: 1.1, attack: 0.05, release: 0.7, bus: 'things', room: 0.8, pan: (i - 2.5) * 0.3 }) // prettier-ignore
      yield () => morning.done
      yield 0.55

      // ---- and over she goes
      crane.cut(pose([9, 13.5, -59], [0, 0.6, -6], 42))
      crane.go(pose([6.5, 11.5, -56], [0, 0.4, -6], 42), 8)
      yield 0.45
      her.pitch.to = 0
      her.roll.kick(-1.2)
      e?.whoosh({ from: 120, to: 420, time: 1.7, gain: 0.34, attack: 0.7, room: 0.6 })
      e?.play('brush', { gain: 0.3, rate: 0.6, bus: 'effects', room: 0.5 })
      const rolling = d.runner.run(() => {
        dark.shade = smooth(-1.1, -0.3, her.pitch.x)
        return false
      })
      yield 0.75
      d.sound?.windDown()
      g.aurora.to = 0.33
      yield 1.1
      g.rig.shake(0.3)
      e?.play('gong', { gain: 0.3, rate: 0.55, bus: 'effects', room: 0.9 })
      all(s, (q) => q.living.face.express('surprise'))
      yield 2.1
      rolling.stop()
      dark.shade = 1

      // ---- hello?
      const face = pose([5.4, 5.2, -29], [-0.2, -1.4, 0], 50)
      crane.cut(pose([5.8, 5.6, -31], [-0.2, -1.2, 0], 50))
      crane.go(face, 6)
      yield 0.7
      f.asleep = false
      f.express('sleepy')
      f.looking = true
      f.lookAt.set(0, 3, -60)
      e?.play('wood', { gain: 0.16, rate: 1.7, bus: 'effects', room: 0.6 })
      dark.beams = 0.45
      yield 0.55
      f.blink()
      yield 0.4
      f.blink()
      f.express('curious')
      dark.beams = 1
      e?.play('swell', { gain: 0.06, bus: 'effects', room: 0.8, from: 1.6 })
      const search = d.runner.run((dt) => {
        void dt
        const t = g.time * 0.9
        her.yaw.to = Math.PI + Math.sin(t) * 0.3
        her.pitch.to = 0.07 * Math.sin(t * 1.7)
        f.lookAt.set(-Math.sin(t) * 26, 4 * Math.sin(t * 1.7), -50)
        return false
      })
      yield 0.7
      yield d.say('w8')
      yield 0.5
      crane.cut(pose([-37, 15, -39], [1, -1, -12], 44))
      crane.go(pose([-33, 13, -41], [0, -1, -13], 44), 5)
      yield 2.1

      // ---- it takes a moment
      search.stop()
      her.yaw.to = her.yaw.x + (Math.atan2(P('honey').position.x, P('honey').position.z) - her.yaw.x) * 0.55
      looks(s, her.position)
      crane.cut(around(P('honey'), { yaw: 0.3, pitch: 0.02, dist: 3.4, aim: [0, -0.24, 0], fov: 38 }, { yaw: 0.2, pitch: 0.02, dist: 2.9 }, 5)) // prettier-ignore
      P('honey').living.face.express('shock')
      yield 0.55
      yield d.say('w9')
      yield 0.45
      her.yaw.to = Math.PI + 0.1
      crane.cut(around(P('rose'), { yaw: -0.3, pitch: 0.02, dist: 3.2, aim: [0, -0.24, 0], fov: 38 }, { yaw: -0.16, pitch: 0.02, dist: 2.9 }, 5)) // prettier-ignore
      P('rose').living.face.express('shock')
      yield 0.3
      yield d.say('w10')
      yield 0.25
      // Ten thousand years, for that.
      crane.cut(around(p, { yaw: -0.24, pitch: 0.0, dist: 3.5, aim: [0, -0.18, 0], fov: 37 }, { yaw: -0.12, pitch: 0.0, dist: 2.8 }, 4)) // prettier-ignore
      p.living.face.express('surprise')
      yield 1.15
      p.living.face.blink()
      p.living.face.express('delight')
      p.living.hop.kick(1.6)
      e?.play('hum', { note: 74, len: 0.28, attack: 0.03, release: 0.2, gain: 0.3, bus: 'voices', room: 0.2, bright: 200, dark: 5000 }) // prettier-ignore
      yield 1.2

      // ---- well, then
      crane.cut(pose([6.4, 5, -27.6], [-0.3, -1.5, -1.5], 54))
      yield pull(s, dark)
      yield dawn(s, dark, crane)
      void sun
      void button
    },
    { saucer: false },
  )
  dark.stop()
}

/** The last thing anybody has to grab hold of. */
function* pull(s: Stage, dark: Eclipse): Beat {
  const { d, her, button: b } = s
  const g = d.game,
    e = d.sound?.engine,
    inp = g.input,
    cam = g.stage.camera,
    sc = g.saucer,
    f = her.face
  const wants = inp.wants
  inp.wants = () => true
  inp.moved = true
  const limits = [0.3, 0.5, 0.72, 0.96]
  let held = false,
    robot = false,
    t = 0,
    snapped = 0,
    straining = 0,
    last = false,
    over_ = 0
  const off = new T.Vector2(),
    lean = new T.Vector2(),
    goal = new T.Vector3(),
    ray = new T.Vector3(),
    see = new T.Vector3()
  sc.group.visible = true
  sc.alone = true
  sc.snap = true
  her.yaw.to = Math.PI
  her.pitch.to = 0
  f.express('worried')
  let creak = 0
  const hands = d.runner.run((dt) => {
    const c = g.stage.project(b.group.position, v)
    off.set((inp.pointer.x - (c.x * 2 - 1)) * cam.aspect, inp.pointer.y - (c.y * 2 - 1))
    if (robot) off.set(0.7, -0.5)
    const was = held
    held = robot || last || (inp.down && (held || off.length() < 0.95))
    const far = smooth(0.12, 0.95, off.length())
    if (held && !was) {
      sc.jolt.kick(3)
      f.express('surprise')
      e?.play('wood', { gain: 0.3, rate: 0.7, bus: 'effects' })
      if (!d.talk.said('w16')) d.runner.run(shout(s, 'w16'))
    }
    if (!held && was) {
      // It goes back where it was, all at once.
      if (t > 0.12) {
        b.wobble.kick(-t * 26)
        her.squash.kick(t * 5)
        f.express('wince')
        g.rig.shake(0.2 + t * 0.4)
        e?.play('tom', { gain: 0.5, rate: 0.62, bus: 'effects', room: 0.4 })
        e?.play('pizz', { note: 38, gain: 0.5, bus: 'effects', room: 0.3 })
        for (const th of b.threads) if (!th.snapped) th.yarn.shiver = 1.2
      }
      straining = 0
    }
    const lim = limits[Math.min(3, snapped)]
    if (held) {
      t = Math.min(last ? 1.12 : lim, t + dt * (last ? 0.16 : 0.12 + 0.34 * far))
      straining = t >= lim - 1e-3 ? straining + dt : 0
    } else t = lerp(t, snapped * 0.045, ease(11, dt))
    if (held && straining > 0.42 && snapped < 3) {
      snap(s, snapped)
      snapped++
      straining = 0
      t += 0.06
      over_ = 1
    }
    over_ *= Math.exp(-dt * 5)
    const tight = straining > 0 || last ? 1 : 0.25
    lean.x = lerp(lean.x, held ? off.x : 0, ease(6, dt))
    lean.y = lerp(lean.y, held ? off.y : 0, ease(6, dt))
    const buzz = held ? (0.006 + 0.012 * tight) * (0.3 + t) : 0
    b.pull.set(
      lean.x * t * 0.42 + Math.sin(g.time * 47) * buzz,
      lean.y * t * 0.36 + Math.sin(g.time * 53) * buzz,
      t * 1.25,
    )
    b.tilt.set(lean.x * 0.34 * t, lean.y * 0.34 * t)
    her.yaw.to = Math.PI + lean.x * 0.1 * t
    her.pitch.to = lean.y * 0.07 * t
    her.squash.to = -0.11 * t
    if (held) f.express(t > 0.35 ? 'wince' : 'surprise', { lid: 0.2 })
    f.looking = true
    f.lookAt.copy(b.group.position)
    dark.glow = 1 + 0.75 * t + 0.5 * over_
    dark.beams = 1 + 0.7 * t
    dark.shade = 1 - 0.42 * t
    if (d.sound) d.sound.strain = held ? 0.25 + t : 0
    if (held && (creak -= dt) <= 0) {
      creak = lerp(0.34, 0.08, tight * t)
      e?.play('ratchet', { gain: 0.05 + 0.08 * t, rate: 0.5 + 0.5 * t + 0.2 * Math.random(), bus: 'effects', room: 0.3 }) // prettier-ignore
    }

    // The saucer, out in front, at the other end of all this.
    const reach = (z: number) => {
      ray
        .set(robot ? c.x * 2 - 1 + 0.4 : inp.pointer.x, robot ? c.y * 2 - 1 - 0.5 : inp.pointer.y, 0.5)
        .unproject(cam)
        .sub(cam.position)
        .normalize()
      return goal.copy(cam.position).addScaledVector(ray, (z - cam.position.z) / ray.z)
    }
    reach(held ? -18.5 : -17)
    if (held)
      goal
        .lerp(w.copy(b.group.position).setZ(-16.5), 0.3 - 0.2 * far)
        .addScaledVector(w.randomDirection(), 0.05 * tight)
    sc.radius = 0.92
    see.copy(cam.position).sub(sc.position).setY(0).normalize()
    if (held) see.negate().addScaledVector(X, 0.9).normalize()
    sc.pullTo = held ? 1 : 0
    sc.update(dt, g.time, goal, Y, see, b.group.position, her.radius * 0.8, held ? 9 : 14)
    return false
  })
  yield d.ask({
    who: 'A',
    text: 'some light',
    of: 4,
    have: () => snapped + (last ? 1 : 0),
    done: () => snapped >= 3 && straining > 0.3,
    hints: [
      'Point at the button, and hold.',
      'Take hold of the button, drag it away from her, and don’t let go.',
    ],
    solve: () => (robot = true),
    keep: true,
  })
  // The band has been waiting ten thousand years for this. Give them a bar.
  last = true
  f.express('wince')
  if (d.sound) d.sound.score.key = 2
  d.strike(8, 1.15)
  e?.play('timproll', { gain: 0.5, len: 1.15, bus: 'effects', room: 0.5 })
  e?.play('swell', { gain: 0.3, bus: 'effects', room: 0.5, from: 1.15 })
  g.rig.shake(0.5)
  yield () => d.sofar >= -0.12
  d.choir.together = true
  d.music('finale', 1)
  yield () => d.sofar >= -0.01
  hands.stop()
  inp.wants = wants
  if (d.sound) d.sound.strain = 0
  sc.pullTo = 0
  her.squash.to = 0
  her.yaw.to = Math.PI
  her.pitch.to = 0
  d.ui?.granted()
}
const X = new T.Vector3(1, 0, 0)

/** As soon as nobody else is saying anything. */
function* shout(s: Stage, id: string): Beat {
  yield () => !s.d.talk.now
  const who = { w16: 'bram', w17: 'honey', w18: 'frost' }[id] as Singer
  all(s, (q) => {
    q.living.squash.kick(-2.6)
    q.living.hop.kick(1.6)
  })
  s.P(who).living.hop.kick(3)
  yield s.d.say(id)
}
function snap(s: Stage, i: number) {
  const { d, button: b, her, air } = s,
    g = d.game,
    e = d.sound?.engine
  const order = [2, 0, 3, 1]
  const th = b.threads[order[i]]
  th.snap()
  b.wobble.kick(5)
  her.hop.kick(2)
  her.u.uPuff.value = 0.5
  her.hair.to = 0.3 + 0.12 * (i + 1)
  g.rig.shake(0.42)
  g.stage.blink = 0.16
  g.saucer.jolt.kick(4)
  e?.play('pizz', { note: 55 + i * 5, gain: 0.7, bus: 'effects', room: 0.5 })
  e?.play('spoons', { gain: 0.5, rate: 1.2, bus: 'effects' })
  e?.play('harp', { note: 74 + i * 5, gain: 0.5, bus: 'effects', room: 0.7 })
  e?.whoosh({ from: 900, to: 2600, time: 0.25, gain: 0.2, attack: 0.01 })
  for (let j = 0; j < 40; j++) {
    w.randomDirection().multiplyScalar(5 + 7 * Math.random())
    w.z -= 3
    air.emit({ at: th.end, vel: w, kind: j % 2 ? 'sparkle' : 'star', colour: j % 3 ? '#ffd76a' : '#ff8f4a', size: 0.3 + Math.random() * 0.35, life: 0.7 + Math.random() * 0.8, drag: 2.2, weight: 2, spin: 5 }) // prettier-ignore
  }
  air.emit({ at: th.end, kind: 'ring', colour: '#ffe9a8', size: 3.4, life: 0.5 })
  if (i === 0) d.runner.run(shout(s, 'w17'))
  if (i === 1) d.runner.run(shout(s, 'w18'))
}

// ---------------------------------------------------------------- and there was

function* dawn(s: Stage, dark: Eclipse, crane: Crane): Beat {
  const { d, her, button: b, P, air, sun } = s
  const g = d.game,
    e = d.sound?.engine,
    f = her.face,
    pk = g.sew(),
    p = P('mo')
  const bar = (n: number) => d.bar(n)
  // ---- pop
  snap(s, 3)
  b.free = true
  b.u.uFree.value = 0.4
  dark.beams = 0
  dark.wave = 0
  g.stage.blink = 1
  g.rig.shake(1.1)
  d.sound?.pop(1)
  e?.play('crash', { gain: 0.45, bus: 'effects', room: 0.6 })
  e?.play('gong', { gain: 0.35, bus: 'effects', room: 0.9, rate: 0.9 })
  g.aurora.is = 0.75
  g.aurora.to = 1
  her.hair.to = 1
  her.hair.kick(9)
  her.u.uPuff.value = 1.1
  her.squash.kick(-5)
  her.hop.kick(6)
  f.snap('shock')
  // Off it goes, over everybody's heads.
  const fly = new T.Vector3(9, 15, -30),
    spin = new T.Vector3(2.3, 1.1, 3.1),
    turn = new T.Quaternion()
  const flight = d.runner.run((dt) => {
    b.group.position.addScaledVector(fly, dt)
    fly.multiplyScalar(Math.exp(-dt * 0.22))
    turn.setFromAxisAngle(w.copy(spin).normalize(), spin.length() * dt)
    b.group.quaternion.premultiply(turn)
    b.u.uFree.value = lerp(b.u.uFree.value, 1, ease(3, dt))
    if (b.group.position.length() > 420) b.group.visible = false
    return !b.group.visible
  })
  for (let j = 0; j < 160; j++) {
    w.randomDirection().multiplyScalar(8 + 22 * Math.random())
    air.emit({ at: v.set(0, 0, -7), vel: w, kind: j % 3 ? 'sparkle' : 'star', colour: party[j % 6], size: 0.4 + Math.random() * 0.7, life: 1 + Math.random() * 1.6, drag: 1.2, weight: 0.6, spin: 4 }) // prettier-ignore
  }
  crane.cut(pose([2.2, 1.6, -30], [0, 1.2, 0], 52))
  crane.go(pose([1.2, 0.6, -25.5], [0, 0.6, 0], 52), 2.6)
  g.saucer.group.visible = false
  yield 0.34
  f.express('wince')
  yield 0.4
  f.express('delight')
  f.looking = true
  f.lookAt.set(0, 0, -40)
  // The light goes out, and does not come back.
  pk.dawn(34)
  const light = d.runner.run(() => {
    dark.wave = Math.max(dark.wave, pk.reach)
    return false
  })
  yield 1.15

  // ---- who gets it first
  crane.cut(pose([0, 6.4, -9.6], [0, 0.6, -30], 60))
  crane.go(pose([0, 9.5, -8.4], [0, 1.4, -34], 62), 3)
  all(s, (q, id) => {
    const wait = Math.max(0, (q.position.length() - pk.reach) / 30)
    d.runner.run(
      (function* (): Beat {
        yield wait
        q.living.face.express(id === 'frost' ? 'happy' : 'bliss')
        q.living.squash.kick(-3.4)
        q.living.hop.kick(4)
        fountain(q, ['petal', 'star'], ['#ff8fc0', '#ffd34d', '#ffffff', '#8ddc5a'], 44)
        for (const t of q.things) if (t.state === 'ground') t.hum(1.4, 1)
        yield 1.4
        q.living.face.express('delight')
      })(),
    )
  })
  yield bar(1.05)

  // ---- and then it gets to places it has never been
  let k = 0
  d.runner.run(over(BAR * 2.9, (q) => void (k = q)))
  crane.cut((): Pose => {
    const a = smooth(0, 1, k)
    const out = lerp(-22, -66, a)
    return {
      at: v.set(lerp(-34, 30, a), lerp(17, 20, a), out).clone(),
      to: v.set(lerp(-50, 74, a), lerp(-2, 6, a) + 6 * Math.sin(a * Math.PI), lerp(-92, -112, a)).clone(),
      fov: 60,
    }
  })
  yield bar(3.95)

  // ---- so was she
  p.hold = 0.47
  p.living.face.lookAt.copy(her.position)
  crane.cut(around(p, { yaw: 0.3, pitch: 0.03, dist: 3.5, aim: [0, -0.18, 0], fov: 38 }, { yaw: 0.12, pitch: 0.02, dist: 2.9 }, BAR * 2)) // prettier-ignore
  d.energy(0.5)
  yield bar(5.95)

  // ---- all of it
  d.energy(1)
  crane.cut(pose([-26, 30, 58], [4, 6, -40], 62))
  crane.go(pose([-62, 58, 96], [6, 4, -26], 66), BAR * 2.3)
  const jigs = six.map((id) => jig(s, id))
  for (let i = 0; i < 12; i++) firework(s, v.set((hash(i + 31) - 0.5) * 120, 16 + hash(i + 35) * 60, -30 - hash(i + 38) * 70), i, i * 0.3) // prettier-ignore
  yield bar(8.05)
  for (const j of jigs) j.stop()
  d.choir.together = false
  d.music('space', 0.2)
  yield 1.6

  // ---- there you are
  light.stop()
  looks(s, her.position)
  all(s, (q) => q.living.face.express('tender'))
  f.express('tender')
  crane.cut(around(sun, { yaw: 0.22, pitch: -0.02, dist: 3.6, aim: [0, 0.02, 0], fov: 44 }, { yaw: 0.08, pitch: 0, dist: 3.2 }, 7)) // prettier-ignore
  const seeing = d.runner.run(
    (function* (): Beat {
      for (const id of ['bram', 'rose', 'honey', 'frost', 'lagoon', 'mo'] as Singer[]) {
        f.lookAt.copy(P(id).position)
        yield 0.62
      }
    })(),
  )
  yield 1
  yield d.say('w11')
  yield () => seeing.done
  yield 0.7
  void flight
}
