/** From the top. */
import * as T from 'three'
import type { Singer } from '../audio/theory'
import { BAR, BEAT } from '../core/clock'
import { clamp, ease, hash, lerp, smooth, wander } from '../core/util'
import { skip } from '../play/day'
import { burst, party } from '../play/effects'
import type { Place } from '../play/place'
import type { Crane, Pose } from '../play/track'
import type { Aurora } from '../render/aurora'
import type { Button } from '../render/button'
import { Fireworks, type Shape } from '../render/fireworks'
import { Sparks } from '../render/fx'
import { meanwhile, you, type Meanwhile } from './beep'
import { joins } from './bram'
import type { Company } from './company'
import type { Director } from './director'
import { five, gather, type Row } from './line'
import { giant, outside, sting } from './outside'
import { labelDir, wall } from '../render/pocket'
import { seamPole } from '../render/sky'
import { over, type Beat } from './runner'
import { around, pose, type Around, type Sitter } from './shots'

export const six: Singer[] = [...five, 'mo']
const Y = new T.Vector3(0, 1, 0)
const v = new T.Vector3(),
  w = new T.Vector3()
/** Flat on her face. */
const PRONE = -Math.PI / 2

/** What a scene in the middle of everything has to hand. */
export interface Stage {
  d: Director
  c: Company
  row: Row
  her: Aurora
  button: Button
  /** Dust, sparks and confetti that belong to nobody's gravity. */
  air: Sparks
  rockets: Fireworks
  P: (id: Singer) => Place
  sun: Sitter
}

let air: Sparks | null = null
let rockets: Fireworks | null = null
/** Get everybody together, however we got here, and carry on from there. */
export function* together(d: Director, c: Company, next: (s: Stage) => Beat): Beat {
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
  if (!air) {
    const dust = (air = new Sparks(1600, 0))
    g.stage.scene.add(dust)
    g.parts.add({ update: (dt) => dust.update(dt) })
  }
  if (!rockets) {
    const r = (rockets = new Fireworks(g.sew().light))
    g.stage.scene.add(r)
    g.parts.add({
      update: (dt) => r.update(dt, g.stage.camera, g.stage.height, g.stage.bright, g.places.values()),
    })
  }
  const s: Stage = {
    d,
    c,
    row,
    her,
    button,
    air,
    rockets,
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
  row.on = 0
  for (const id of six) joins(d, id, 1)
  if (d.flag('fromthetop')) {
    // Nobody is going back to sleep after that.
    const u = c.fleet.u
    u.uLit.value = u.uWake.value = 1
    swirl(c)
  }
  if (d.flag('awake')) {
    mo.position.copy(GAP)
    skip(mo, 0.47)
    her.yaw.set(Math.PI)
    her.pitch.set(0)
    her.hair.set(1)
    her.face.snap('happy')
    her.face.asleep = false
    g.aurora.is = g.aurora.to = 1
    g.sew().lit()
  }
  her.view.root.visible = true
  her.yaw.set(Math.PI)
  if (!d.flag('awake')) {
    her.pitch.set(PRONE)
    her.face.snap('asleep')
    her.face.asleep = true
    for (const p of button.parts) p.visible = true
  }
  yield next(s)
}

export function* finale(d: Director, c: Company): Beat {
  yield together(d, c, function* (s) {
    yield d.once('fromthetop', () => song(s))
    yield d.once('awake', () => waking(s))
    yield d.once('label', () => label(s))
    yield d.once('giant', () => giant(s))
    yield d.once('outside', () => outside(s))
    yield d.once('sting', () => sting(s))
  })
}

/** There was a gap in the row, between Bram and Rose, and it was exactly this big. */
export const GAP = new T.Vector3(7.1, -0.3, -30.3)
/** Formation flying. */
export const swirl = (c: Company) => {
  c.fleet.u.uBig.value = 0.42
  c.fleet.u.uRing.value.set(0, 6, -14, 41)
}
export const all = (s: Stage, f: (p: Place, id: Singer) => void) => six.forEach((id) => f(s.P(id), id))
export const looks = (s: Stage, at: T.Vector3) =>
  all(s, (p) => {
    p.living.face.looking = true
    p.living.face.lookAt.copy(at)
  })
/** Everybody on somebody's world, up and down, in time. */
export const jig = (s: Stage, id: Singer) => {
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

/** `after`: she is up, and it is only for fun. */
export function* song(s: Stage, after?: (crane: Crane) => Beat): Beat {
  const { d, c, row, her, P } = s
  const g = d.game,
    e = d.sound?.engine,
    p = P('mo')
  const bar = (n: number) => d.bar(n)
  // For an encore she is up already, so it is only the house lights.
  const light = (k: number) => void (g.aurora.to = after ? lerp(k, 1, 0.3) : k)
  yield d.film(function* (crane) {
    if (after) {
      // Hair down: there are people behind her.
      her.hair.set(0.12)
      her.u.uPuff.value = 0.4
      her.facing(v.set(0, 1, -30), true)
      her.face.express('happy')
      her.face.looking = true
      her.face.lookAt.set(0, 0, -30)
    }
    d.choir.resting.clear()
    d.choir.together = true
    d.choir.front = 'all'
    row.on = 0
    d.music('silence')
    light(0.34)
    for (const id of five) skip(P(id), 0.47)
    skip(p, 0.02)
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
    crane.cut(pose([6.4, 6.6, -6.4], [0.3, -1.2, -25], 56))
    crane.go(pose([5, 5, -8.2], [0.2, -0.6, -25], 54), 7.5)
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
    light(0.36)
    yield bar(1.02)
    fountain(P('bram'), ['leaf', 'star'], ['#8ddc5a', '#ffd84a', '#ffffff'], 26)
    yield bar(1.98)
    dancing.stop()

    // ---- Lagoon, and everybody who lives in her
    dancing = on('lagoon')
    d.energy(0.42)
    if (d.sound) d.sound.score.whales = true
    shot('lagoon', { yaw: 0.6, pitch: 0.16, dist: 3.6, aim: [-0.05, -0.2, 0], fov: 42 }, { yaw: 0.16, pitch: -0.02, dist: 3.05, aim: [0, -0.28, 0] }) // prettier-ignore
    light(0.38)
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
    light(0.4)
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
    light(0.42)
    for (let i = 0; i < 7; i++)
      burst(P('frost'), v.randomDirection().setY(1.2).normalize().multiplyScalar(1.5), { kind: 'flake', n: 12, colour: ['#ffffff', '#d5efff'], size: 0.07, speed: 0.5, up: 0.1, life: 3.4, drag: 0.7, weight: 0.4, spin: 2, spread: 0.5, delay: 1.6 }) // prettier-ignore
    yield bar(6.06)
    g.rig.shake(0.34)

    // ---- which wakes some people who had been asleep for a very long time
    yield bar(7.02)
    const fleet = c.fleet,
      u = fleet.u
    u.uLit.value = 0
    swirl(c)
    dancing.stop()
    // Only for as long as it takes to read a shopping list.
    if (!after) g.aurora.is = 0.66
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
    shot('rose', { yaw: 0.36, pitch: -0.12, dist: 3.5, aim: [0, -0.18, 0], fov: 42 }, { yaw: -0.1, pitch: 0, dist: 2.8, aim: [0, -0.26, 0] }) // prettier-ignore
    light(0.44)
    const petals = d.runner.run(
      (function* (): Beat {
        for (;;) {
          burst(P('rose'), v.randomDirection().multiplyScalar(1.25), { kind: 'petal', n: 7, colour: ['#ff8fc0', '#ffd0e4', '#ff5a9a'], size: 0.06, speed: 0.5, up: 0.4, life: 2.6, drag: 0.6, weight: 0.1, spin: 3, spread: 0.3 }) // prettier-ignore
          yield 0.09
        }
      })(),
    )
    yield bar(9.3)
    d.energy(0.95)
    light(0.47)
    yield bar(9.98)
    petals.stop()
    dancing.stop()
    // On the very top note, there is everybody.
    crane.cut(pose([2, 24, 31], [0, 3.2, -20], 52))
    g.stage.blink = 0.18
    g.rig.shake(0.3)
    all(s, (q) => {
      q.living.squash.kick(-3)
      q.living.hop.kick(3)
    })
    for (let i = 0; i < 9; i++)
      firework(s, v.set(((i * 4) % 9 - 4) * 13 + 6 * hash(i), 6 + hash(i + 5) * 17, -52 - hash(i + 8) * 24), i, i * 0.22, { size: 15 + 5 * hash(i + 2) }) // prettier-ignore
    crane.go(pose([-11, 21, 27], [0, 3.4, -21], 54), BAR * 1.9)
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
    crane.cut(around(p, { yaw: 0.05, pitch: -0.05, dist: 4, aim: [0, 0.02, 0], fov: 42 }, { yaw: -0.03, pitch: -0.03, dist: 3.4, aim: [0, 0, 0] }, BAR * 2.1)) // prettier-ignore
    light(0.62)
    yield bar(13.15)
    // Something turns over, behind her.
    if (!after) her.hair.to = 0.32
    her.roll.kick(0.9)
    her.u.uPuff.value = 0.5
    her.hop.kick(1.4)
    yield bar(13.95)

    // ---- all of them, and this is what it looks like from where she is
    d.music('finale', 0.9)
    crane.cut(pose([0, 8.6, -6.4], [0, 0.2, -33], 62))
    crane.go(pose([0, 7.2, -8.4], [0, 0.6, -33], 58), BAR * 2)
    g.stage.blink = 0.12
    const last = six.map((id) => jig(s, id))
    for (let i = 0; i < 7; i++) firework(s, v.set(((i * 3) % 7 - 3) * 12, 7 + hash(i + 2) * 9, -62 - hash(i + 4) * 16), i + 2, BAR * (0.25 + i * 0.13), { size: 15 }) // prettier-ignore
    if (after) {
      // And this is what it looks like from where they are.
      yield bar(14.98)
      her.face.express('bliss')
      her.hair.to = 0.7
      her.u.uPuff.value = 1
      crane.cut(pose([15, 9.5, -56], [0.5, 0.5, -8], 40))
      crane.go(pose([12, 8.5, -53], [0.5, 0.5, -8], 40), BAR * 1.2)
    }
    yield bar(15.75)
    d.music('silence')
    for (const j of last) j.stop()
    yield bar(15.98)
    if (after) g.aurora.to = 1
    else light(0.4)
    for (const id of six) P(id).living.face.burden({})
    if (after) yield after(crane)
  })
  d.choir.together = false
}

/** Straight up out of the top of somebody. */
export function fountain(
  p: Place,
  kind: ('leaf' | 'star' | 'petal' | 'note' | 'heart')[],
  colour: string[],
  n: number,
) {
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
/** In the wide open air, a long way from anybody. It opens after `wait` seconds. */
export function firework(
  s: Stage,
  at: T.Vector3,
  i: number,
  wait = 0,
  o: {
    shape?: Shape
    size?: number
    ink?: string
    second?: string
    loud?: number
    glow?: number
    /** Nobody sees this one coming. */
    sudden?: boolean
  } = {},
) {
  const e = s.d.sound?.engine,
    here = at.clone(),
    ink = o.ink ?? party[i % party.length],
    shape = o.shape ?? shapes[i % shapes.length],
    loud = o.loud ?? 1,
    pan = clamp(at.x / 60, -0.7, 0.7)
  const launch = (wait: number) =>
    s.rockets.launch({ at: here, ink, second: o.second ?? party[(i + 2) % party.length], shape, size: o.size, wait, glow: o.glow }) // prettier-ignore
  if (!o.sudden) launch(wait)
  if (e && wait > 0.5 && !o.sudden) {
    const t = e.now + Math.max(0, wait - 0.85)
    e.whoosh({ from: 700, to: 3400, time: 0.8, gain: 0.05 * loud, attack: 0.5, q: 2, at: t, room: 0.5, pan })
    e.tone({ from: 620 + 300 * hash(i), to: 1500 + 500 * hash(i + 2), time: 0.78, type: 'sine', gain: 0.012 * loud, attack: 0.3, at: t, room: 0.7, pan }) // prettier-ignore
  }
  s.d.runner.run(
    (function* (): Beat {
      yield wait
      if (o.sudden) launch(0)
      s.air.emit({ at: here, kind: 'glow', colour: ink, size: 0.42 * (o.size ?? 13), life: 0.4, power: 4 })
      if (!e) return
      const t = e.now
      e.play('boom', { gain: 0.24 * loud, rate: 0.95 + 0.5 * hash(i), bus: 'effects', room: 0.8, pan })
      e.whoosh({ from: 1500, to: 220, time: 0.7, gain: 0.09 * loud, attack: 0.01, q: 0.5, room: 0.9, pan })
      // Crackling, all the way down.
      if (shape === 'willow' || shape === 'ball')
        for (let k = 0; k < 16; k++)
          e.play('hat', { at: t + 0.75 + 1.1 * hash(k * 3.1 + i), gain: 0.028 * loud, rate: 1.2 + hash(k + i), bus: 'effects', room: 0.7, pan }) // prettier-ignore
      if (shape === 'sheep')
        e.play('baa', { note: 69, at: t + 0.35, gain: 0.3, bus: 'effects', room: 0.9, pan })
    })(),
  )
}
const shapes: Shape[] = ['ball', 'willow', 'ring', 'ball', 'star', 'ball', 'heart']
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
      for (const id of five) skip(P(id), 0.47)
      // She turns round to see.
      d.runner.run(over(2.4, (k) => skip(p, lerp(0.02, 0.47, smooth(0, 1, k)))))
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
      crane.cut(pose([0, 8, -7], [0, 0.4, -33], 60))
      crane.go(pose([0, 7.4, -8], [0, 0.6, -33], 58), 3)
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
      // There is backing away slowly, and there is this.
      const from = p.position.clone()
      d.runner.run(
        (function* (): Beat {
          yield 0.7
          p.living.face.express('worried', { lid: 0.2 })
          yield over(2.3, (k) => {
            const q = k * k * (3 - 2 * k)
            p.position.lerpVectors(from, GAP, q)
            p.position.y += Math.abs(Math.sin(k * Math.PI * 5)) * 0.7 * (1 - k)
          })
          p.living.squash.kick(2.4)
        })(),
      )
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
      crane.cut(pose([4.4, 3.2, -26.6], [0, -1.2, 0], 50))
      crane.go(pose([3.6, 2.4, -24.6], [0, -1.2, 0], 50), 6)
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
      // Four holes, five faces.
      crane.cut(pose([25.6, 8.4, -6.6], [-2, -1.8, -17], 53))
      crane.go(pose([27.4, 6.2, -8.6], [-2, -1.6, -17.6], 51), 5)
      yield 2.6

      // ---- it takes a moment
      search.stop()
      her.yaw.to = her.yaw.x + (Math.atan2(P('honey').position.x, P('honey').position.z) - her.yaw.x) * 0.55
      looks(s, her.position)
      crane.cut(around(P('honey'), { yaw: 0.3, pitch: 0.02, dist: 3.4, aim: [0, -0.24, 0], fov: 38 }, { yaw: 0.2, pitch: 0.02, dist: 2.9 }, 5)) // prettier-ignore
      P('honey').living.face.express('shock')
      yield 0.55
      yield d.say('w9')
      yield 0.25
      // One of them has been missing since before anybody can remember.
      const wide: Meanwhile = { off: 2.9, side: -0.1, up: -0.62, yaw: 0.16, pitch: 0.06, dist: 2.15, low: 0.62, fov: 50, size: 0.07, fill: 0.55, soft: 0.1 } // prettier-ignore
      const lens = { ...wide }
      yield meanwhile(
        d,
        sun,
        function* () {
          const b = g.saucer.pilot
          b.temper = 'awe'
          b.turned = false
          yield 1.2
          b.turned = true
          b.do('missing')
          yield 0.75
          Object.assign(lens, { dist: 1.5, low: 0.55, pitch: 0.16, fov: 30, soft: 0.16, yaw: 0.05 })
          yield 1.35
          Object.assign(lens, wide)
          yield 0.35
          you(d, 1.1)
          yield 1.15
          b.temper = 'calm'
        },
        lens,
      )
      her.yaw.to = Math.PI - 0.4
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
      yield pull(s, dark, crane)
      yield dawn(s, dark, crane)
      void sun
      void button
    },
    { saucer: false },
  )
  dark.stop()
}

/** The last thing anybody has to grab hold of, and then everybody does. */
function* pull(s: Stage, dark: Eclipse, crane: Crane): Beat {
  const { d, c, her, button: b, P } = s
  const g = d.game,
    e = d.sound?.engine,
    inp = g.input,
    cam = g.stage.camera,
    sc = g.saucer,
    f = her.face,
    fleet = c.fleet
  inp.all = true
  inp.moved = true
  /** How far it comes before each thread has had enough. */
  const limits = [0.26, 0.42, 0.58, 0.8]
  let held = false,
    robot = false,
    t = 0,
    snapped = 0,
    straining = 0,
    help = 0,
    last = false,
    bump = 0,
    creak = 0,
    bed = 0,
    idle = 0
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
  const seats = six.map((id) => P(id).position.clone())
  // The camera hangs back as the strain comes on, like everybody else.
  const near = pose([4.6, 3.6, -26.2], [0, -1.6, 0], 54),
    wide = pose([3.6, 17.5, -47], [0, -1.6, -8], 48)
  let back = 0,
    backTo = 0
  crane.cut((): Pose => {
    const k = smooth(0, 1, back)
    return {
      at: v
        .lerpVectors(near.at, wide.at, k)
        .addScaledVector(Z, -2.6 * t)
        .clone(),
      to: w.lerpVectors(near.to, wide.to, k).clone(),
      fov: lerp(near.fov, wide.fov, k),
    }
  })
  const chat = (id: string, who: Singer | null, wait = 0) =>
    d.runner.run(
      (function* (): Beat {
        yield wait
        yield () => !d.talk.now
        all(s, (q) => {
          q.living.squash.kick(-2.2)
          q.living.hop.kick(1.4)
        })
        if (who) P(who).living.hop.kick(3)
        yield d.say(id)
      })(),
    )
  const hands = d.runner.run((dt) => {
    back = lerp(back, backTo, ease(1.5, dt))
    const c0 = g.stage.project(b.group.position, v),
      bx = c0.x * 2 - 1,
      by = c0.y * 2 - 1
    off.set((inp.pointer.x - bx) * cam.aspect, inp.pointer.y - by)
    if (robot) off.set(0.55, -0.62)
    const was = held
    held = robot || last || (inp.down && (held || off.length() < 0.95))
    const far = smooth(0.08, 0.75, off.length())
    idle = held ? 0 : idle + dt
    if (held && !was) {
      sc.jolt.kick(3)
      e?.play('wood', { gain: 0.3, rate: 0.7, bus: 'effects' })
      if (!d.talk.said('w16')) chat('w16', 'bram')
    }
    if (!held && was && t > 0.12) {
      // It goes back where it was, all at once.
      b.wobble.kick(-t * 26)
      her.squash.kick(t * 5)
      g.rig.shake(0.2 + t * 0.4)
      e?.play('tom', { gain: 0.5, rate: 0.62, bus: 'effects', room: 0.4 })
      e?.play('pizz', { note: 40, gain: 0.5, bus: 'effects', room: 0.3 })
      for (const th of b.threads) if (!th.snapped) th.yarn.shiver = 1.2
    }
    const lim = limits[Math.min(3, snapped)]
    if (held) {
      t = Math.min(lim + (last ? 0.2 : 0), t + dt * (last ? 0.2 : 0.1 + 0.26 * far + 0.12 * help))
      straining = t >= lim - 1e-3 ? straining + dt : 0
    } else {
      t = lerp(t, snapped * 0.03, ease(11, dt))
      straining = 0
    }
    // Not while somebody is in the middle of a sentence, unless they go on a bit.
    const ripe = straining > 0.75 && (!d.talk.now || straining > 2.6)
    if (ripe && (snapped < 2 || (snapped === 2 && help > 0.98))) {
      snap(s, snapped)
      bump = 1
      if (snapped === 0) (chat('w17', 'honey', 0.3), chat('w20', 'lagoon', 0.8))
      if (snapped === 1) chat('w22', null, 0.3)
      if (snapped === 2) chat('w18', 'frost', 0.15)
      snapped++
      straining = 0
    }
    bump *= Math.exp(-dt * 5)
    const tight = straining > 0 || last ? 1 : 0.25
    lean.x = lerp(lean.x, held ? clamp(off.x, -0.9, 0.9) : 0, ease(6, dt))
    lean.y = lerp(lean.y, held ? clamp(off.y, -0.9, 0.9) : 0, ease(6, dt))
    const buzz = held ? (0.005 + 0.013 * tight) * (0.3 + t) : 0
    const s1 = Math.sin(g.time * 47) * buzz,
      s2 = Math.sin(g.time * 53) * buzz
    b.pull.set(lean.x * t * 0.3 + s1, lean.y * t * 0.26 + s2, t * 0.95)
    b.tilt.set(lean.x * 0.34 * t, lean.y * 0.34 * t)
    her.yaw.to = Math.PI + lean.x * 0.1 * t
    her.pitch.to = lean.y * 0.07 * t
    her.squash.to = -0.1 * t
    her.glare = 1 + 3.2 * smooth(0.05, 0.8, t) + bump
    f.looking = true
    f.lookAt.copy(b.group.position)
    if (!f.speaking) f.express(held && t > 0.2 ? 'wince' : 'worried', { lid: held ? 0.2 : 0 })
    dark.glow = 1 + 0.9 * t + 0.5 * bump
    dark.beams = 1 + 0.9 * t
    dark.shade = 1 - 0.55 * t
    fleet.u.uStrain.value = lerp(fleet.u.uStrain.value, held ? 0.35 + t : 0, ease(7, dt))
    fleet.u.uAim.value.set(b.group.position.x, b.group.position.y, b.group.position.z, her.radius * 1.1)
    if (d.sound) d.sound.strain = held ? 0.25 + t : 0
    // Everybody leans back.
    six.forEach((id, i) => {
      const q = P(id)
      const k = held ? 1.5 * t : 0
      w.copy(seats[i]).setY(0).normalize().multiplyScalar(k)
      w.x += s1 * 9 * (i % 2 ? 1 : -1)
      q.position.lerp(v.copy(seats[i]).add(w), ease(8, dt))
    })
    if (held && (creak -= dt) <= 0) {
      creak = lerp(0.34, 0.09, tight * t)
      e?.play('ratchet', { gain: 0.05 + 0.08 * t, rate: 0.5 + 0.5 * t + 0.2 * Math.random(), bus: 'effects', room: 0.3 }) // prettier-ignore
    }
    // Something in the strings, that would very much like to be somewhere else.
    if (held && (bed -= dt) <= 0) {
      bed = 0.45
      const [lo, hi] = [
        [52, 71],
        [56, 74],
        [59, 76],
        [62, 80],
      ][Math.min(3, snapped)]
      for (const [note, gain] of [[40, 0.24], [lo, 0.2], [hi, 0.16]])
        e?.play('tremolo', { note, gain: gain * (0.3 + 0.9 * t), len: 0.62, attack: 0.16, release: 0.3, bus: 'things', room: 0.5 }) // prettier-ignore
    }

    // The saucer, out in front, at the other end of all this.
    ray
      .set(robot ? bx + 0.32 : inp.pointer.x, robot ? by - 0.52 : inp.pointer.y, 0.5)
      .unproject(cam)
      .sub(cam.position)
      .normalize()
    const z = lerp(held ? -19 : -17.5, -23, smooth(0, 1, back))
    goal.copy(cam.position).addScaledVector(ray, (z - cam.position.z) / ray.z)
    if (held)
      goal
        .lerp(w.copy(b.group.position).setZ(z), 0.34 - 0.2 * far)
        .addScaledVector(w.randomDirection(), 0.05 * tight)
    sc.radius = 0.92
    see.copy(cam.position).sub(sc.position).setY(0).normalize()
    if (held) see.negate().addScaledVector(X, 0.9).normalize()
    sc.pullTo = held ? 1 : 0
    sc.update(dt, g.time, goal, Y, see, b.group.position, her.radius * 0.8, held ? 9 : 14)
    return false
  })
  // It is one thing to be strong, and another to have four thousand friends.
  d.runner.run(
    (function* (): Beat {
      yield () => snapped >= 2 && d.talk.said('w22') && !d.talk.now && straining > 0.9
      const mo = P('mo')
      mo.living.face.express('cross')
      const said = d.runner.run(d.say('w19'))
      yield 0.5
      backTo = 1
      swirl(c)
      fleet.beams.visible = true
      yield 1.9
      mo.living.face.express('tender')
      e?.whoosh({ from: 240, to: 1400, time: 2.6, gain: 0.3, attack: 1.6, room: 0.6 })
      for (let i = 0; i < 26; i++)
        e?.play('dink', { gain: 0.06, rate: 0.6 + (i / 26) * 1.2 + 0.1 * hash(i), at: e.now + 0.2 + i * 0.085, bus: 'effects', room: 0.7, pan: hash(i + 9) * 1.8 - 0.9 }) // prettier-ignore
      yield over(2.8, (k) => {
        fleet.u.uHaul.value = k
        help = k
      })
      for (const [i, n] of [64, 68, 71, 76, 80, 83].entries())
        e?.play('aah', { note: n, at: e.now + i * 0.04, gain: 0.12, len: 1.4, attack: 0.08, release: 0.8, bus: 'things', room: 0.8, pan: (i - 2.5) * 0.3 }) // prettier-ignore
      g.rig.shake(0.25)
      yield () => said.done
      yield d.say('w21')
    })(),
  )
  yield d.ask({
    who: 'A',
    text: 'some light',
    of: 4,
    have: () => snapped + (last ? 1 : 0),
    done: () => snapped >= 3 && straining > 0.35 && d.talk.said('w18') && !d.talk.now,
    hints: [
      ['Point at the button, and hold.', 'Put a finger on the button, and hold.'],
      'Take hold of the button, drag it away from her, and don’t let go.',
    ],
    solve: () => (robot = true),
    keep: true,
  })
  void idle
  // The band has been waiting ten thousand years for this. Give them a bar.
  last = true
  if (d.sound) d.sound.score.key = 2
  d.strike(8, 1.15)
  e?.play('timproll', { gain: 0.5, len: 1.15, bus: 'effects', room: 0.5 })
  e?.play('swell', { gain: 0.3, bus: 'effects', room: 0.5, from: 1.15 })
  g.rig.shake(0.5)
  yield () => d.sofar >= -0.12
  d.choir.together = true
  d.music('finale', 1)
  d.swell(2.1, BAR * 8.6)
  yield () => d.sofar >= -0.01
  hands.stop()
  inp.all = false
  if (d.sound) d.sound.strain = 0
  sc.pullTo = 0
  sc.beam.visible = false
  her.squash.to = 0
  her.yaw.to = Math.PI
  her.pitch.to = 0
  six.forEach((id, i) => P(id).position.copy(seats[i]))
  // Nobody was expecting it to come off all at once.
  fleet.u.uStrain.value = 0
  fleet.beams.visible = false
  d.runner.run(over(2.4, (k) => (fleet.u.uHaul.value = 1 - k)))
  d.ui?.granted()
}
const Z = new T.Vector3(0, 0, 1)
const X = new T.Vector3(1, 0, 0)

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
  her.glare = 5
  // Off it goes, over everybody's heads.
  const fly = new T.Vector3(-13, 25, -31),
    spin = new T.Vector3(2.3, 1.1, 3.1),
    turn = new T.Quaternion()
  d.runner.run((dt) => {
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
  g.saucer.group.visible = false
  // The light goes out, and does not come back.
  pk.dawn(27)
  const light = d.runner.run(() => {
    dark.wave = Math.max(dark.wave, pk.reach)
    return false
  })
  yield bar(0.5)
  // And there, after ten thousand years of the back of her head, is the front of it.
  crane.cut(pose([2.4, 0.8, -26.4], [0, 0.9, 0], 52))
  crane.go(pose([1.2, 0.2, -22.6], [0, 0.3, 0], 52), 2.6)
  d.runner.run(over(0.9, (k) => (her.glare = 1 + 3 * (1 - k) ** 3)))
  yield 0.22
  f.express('wince')
  yield 0.36
  f.express('delight')
  void g.album.take('awake', 0.42)
  f.looking = true
  f.lookAt.set(0, 0, -40)
  yield bar(1)

  // ---- who gets it first
  crane.cut(pose([0, 5, -10.5], [0, 0.9, -32], 58))
  crane.go(pose([0, 7.5, -9], [0, 1.6, -34], 62), 3)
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
  yield bar(2)

  // ---- and then it gets to places it has never been
  let k = 0
  d.runner.run(over(BAR * 2.02, (q) => void (k = q)))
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
  skip(p, 0.47)
  p.living.face.lookAt.copy(her.position)
  crane.cut(around(p, { yaw: 0.3, pitch: 0.03, dist: 3.5, aim: [0, -0.18, 0], fov: 38 }, { yaw: 0.12, pitch: 0.02, dist: 2.9 }, BAR * 2)) // prettier-ignore
  d.energy(0.5)
  yield bar(5.95)

  // ---- all of it
  d.energy(1)
  // From in front of everybody, straight up over her head and out, until there is no more pocket.
  let up = 0
  d.runner.run(over(BAR * 2.35, (q) => (up = q)))
  crane.cut((): Pose => {
    const q = smooth(-0.05, 1, up)
    v.set(0, 5.6, -9.8).multiplyScalar((1 - q) ** 2)
    v.addScaledVector(w.set(0, 41, -15), 2 * q * (1 - q)).addScaledVector(w.set(0, 41, 27), q * q)
    return {
      at: v.clone(),
      to: new T.Vector3(0, lerp(1.2, 6, q), lerp(-32, -47, q)),
      fov: lerp(62, 72, q),
    }
  })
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
  f.express('tender', { lid: 0.62, smile: 0.15 })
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
}

// ---------------------------------------------------------------- small print

/** A spot on the stitching. `u` goes round the sky, and arrives at the label at nought. */
const east = new T.Vector3().crossVectors(seamPole, labelDir).normalize()
const seam = (u: number, o: T.Vector3) => {
  // The label hangs from it, near enough.
  o.copy(labelDir).multiplyScalar(Math.cos(u)).addScaledVector(east, Math.sin(u)).normalize()
  return o.multiplyScalar(wall(o))
}

function* label(s: Stage): Beat {
  const { d, c, P } = s
  const g = d.game,
    e = d.sound?.engine,
    pk = g.sew(),
    p = P('mo')
  void c.outside()
  yield d.film(
    function* (crane) {
      d.music('space', 0.18)
      const tag = pk.label
      tag.updateWorldMatrix(true, false)
      const out = new T.Vector3(0, 0, 1).transformDirection(tag.matrixWorld)
      const mid = new T.Vector3(0, -24.5, 0).applyMatrix4(tag.matrixWorld)
      // She has been looking at it for ten thousand years, and only just thought to ask.
      const L = P('lagoon')
      looks(s, mid)
      all(s, (q) => q.living.face.express('curious'))
      L.living.face.lookAt.copy(seam(-1.1, v))
      crane.cut(around(L, { yaw: 0.34, pitch: -0.2, dist: 3.4, aim: [0, -0.06, 0], fov: 38 }, { yaw: 0.22, pitch: -0.24, dist: 3 }, 5)) // prettier-ignore
      yield 0.8
      yield d.say('w12')
      yield 0.35

      // ---- it goes all the way round, and somebody did it by hand
      let k = 0
      const from = new T.Vector3(),
        look = new T.Vector3()
      d.runner.run(over(5.4, (q) => (k = q)))
      crane.cut((): Pose => {
        const q = smooth(0, 1, k)
        const near = smooth(0.62, 1, q)
        const u = lerp(-1.5, -0.02, q)
        seam(u, from)
        const r = from.length()
        from.multiplyScalar(1 - lerp(34, 46, q) / r).addScaledVector(seamPole, lerp(12, -8, q))
        seam(Math.min(0, u + 0.34), look)
        from.lerp(v.copy(mid).addScaledVector(out, 58).addScaledVector(Y, -5), near)
        look.lerp(mid, near)
        return { at: from.clone(), to: look.clone(), fov: lerp(58, 46, near) }
      })
      for (let i = 0; i < 15; i++)
        e?.play('harp', { note: [55, 59, 62, 66, 69, 71, 74, 78, 81, 83, 86, 90, 93, 95, 98][i], at: e.now + 0.25 + i * 0.3, gain: 0.16 + 0.006 * i, bus: 'things', room: 0.8, pan: -0.5 + i / 15 }) // prettier-ignore
      yield 5.6
      yield 1.5
      yield d.say('w13')
      yield 1.1

      // ---- everybody has one thing they would rather not have said out loud
      looks(s, p.position)
      const f = p.living.face
      f.looking = true
      f.lookAt.copy(mid)
      f.express('surprise')
      crane.cut(around(p, { yaw: -0.2, pitch: 0.02, dist: 3.5, aim: [0, -0.2, 0], fov: 37 }, { yaw: -0.12, pitch: 0.02, dist: 3.2 }, 5)) // prettier-ignore
      yield 0.9
      f.blink()
      f.express('shy')
      f.lookAt.copy(p.position).add(v.set(-14, -5, 9))
      yield 0.6
      yield d.say('w14')
      yield 1.5
    },
    { saucer: false },
  )
}
