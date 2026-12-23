/** Somebody up there has been thinking about everybody. */
import * as T from 'three'
import type { Sound } from '../audio/sound'
import { chordAt, nearest, song as tune, type Singer } from '../audio/theory'
import { BAR, BEAT, STEP } from '../core/clock'
import { clamp, hash, smooth } from '../core/util'
import { burst, party } from '../play/effects'
import type { Place } from '../play/place'
import type { Thing } from '../play/thing'
import type { Crane, Pose } from '../play/track'
import { decal } from '../render/decal'
import { bigMaterial } from '../render/big'
import { drawing, duckGeometry } from '../render/gifts'
import { GIANT } from '../render/giant'
import { fromLonLat } from '../world/sculpt'
import { firework, fountain } from './finale'
import { STAGE, turn, turned, type Evening } from './free'
import { Beyond } from './outside'
import { Parade } from './parade'
import { bits, over, type Beat } from './runner'
import { around, facing, pose } from './shots'

const Y = new T.Vector3(0, 1, 0)
const v = new T.Vector3(),
  w = new T.Vector3()
type XYZ = [number, number, number]
const at = (...p: XYZ) => new T.Vector3(...p)

/** The giant, with one hand in the pocket. */
class Visit {
  readonly b: Beyond
  readonly crane: Crane
  constructor(
    readonly e: Evening,
    crane: Crane,
  ) {
    this.crane = crane
    this.b = new Beyond(e.s)
  }
  get gi() {
    return this.b.o.giant
  }
  /** From the bottom, looking up. */
  above() {
    this.e.d.game.rig.film!.up.set(0, 0, 1)
    this.crane.cut(pose([0, -17, -14], [0, 100, -12], 80))
  }
  level() {
    this.e.d.game.rig.film!.up.copy(Y)
  }
  private light(k: number) {
    const pk = this.e.d.game.sew(),
      b = this.b
    pk.open = pk.openTo = smooth(0, 0.7, k)
    b.day = 0.55 * smooth(0.1, 0.8, k)
    b.rays.on = 0.45 * smooth(0, 0.4, k) * (1 - 0.75 * k)
    b.sky(0.05 * k, 0.065 * k, 0.1 * k, 0.16 * k)
    this.gi.group.position.lerpVectors(hiding, there, smooth(0.2, 1, k))
  }
  /** Here comes somebody. */
  *arrive(): Beat {
    const { gi, b } = this,
      d = this.e.d,
      e = d.sound?.engine
    b.o.show(true, { ground: false, others: false })
    gi.mend()
    gi.floor.value = 186
    gi.joy = false
    gi.gazing = true
    gi.gaze.set(0, 0, -14)
    gi.group.visible = true
    gi.group.position.copy(hiding)
    gi.palm.fill(0)
    gi.haste = 3.4
    this.rest(0)
    this.rest(1)
    gi.bend.set(0.42)
    gi.tilt.set(0)
    gi.settle()
    this.above()
    d.game.stage.blink = 0.14
    e?.whoosh({ from: 160, to: 640, time: 1.9, gain: 0.34, attack: 0.9, room: 0.5 })
    e?.play('thunder', { gain: 0.2, rate: 0.6, dark: 400, bus: 'effects', room: 0.4 })
    for (const p of this.e.people) {
      p.living.face.express('surprise')
      p.living.face.lookAt.set(0, 200, -30)
    }
    yield over(1.5, (k) => this.light(k))
    yield 0.15
  }
  /** And off again, very pleased. */
  *leave(): Beat {
    const { gi, b } = this
    this.above()
    this.rest(0)
    this.rest(1)
    gi.palm.fill(0)
    gi.gaze.set(0, 0, -14)
    gi.joy = true
    b.beep('yes')
    gi.tilt.to = 0.22
    yield 0.95
    gi.tilt.to = 0
    gi.joy = false
    yield over(1.05, (k) => this.light(1 - k))
  }
  rest(i: 0 | 1) {
    this.gi.reach[i].set(i ? -150 : 150, 205, -20)
    this.gi.palm[i] = 0
  }
  /** The end of a thumb goes here, pointing that way. */
  thumb(i: 0 | 1, to: T.Vector3, way: T.Vector3) {
    const gi = this.gi,
      s = i ? -1 : 1
    const root = at(-s * 0.055, -0.012, 0),
      tip = at(-s * 0.112, 0.022, 0.062)
    const along = tip.clone().sub(root).normalize()
    tip.addScaledVector(along, 0.024)
    const shoulder = gi
      .spot(s * 0.2, 0.42, 0.02)
      .sub(to)
      .normalize()
    const q = basis(way, shoulder).multiply(basis(along, at(0, 0, -1)).invert())
    gi.coat.getWorldQuaternion(quat).invert().multiply(q)
    gi.turn[i].setFromQuaternion(quat)
    gi.palm[i] = 1
    gi.reach[i].copy(to).sub(tip.applyQuaternion(q).multiplyScalar(GIANT))
  }
  end() {
    const pk = this.e.d.game.sew()
    this.gi.haste = 3
    this.gi.joy = false
    this.b.end()
    pk.open = pk.openTo = 0
  }
}
const euler = new T.Euler()
const hiding = at(-30, -205, -735),
  there = at(0, -190, -330)
const quat = new T.Quaternion()
/** A rotation that takes X to `x`, and Y as near to `y` as it will go. */
const basis = (x: T.Vector3, y: T.Vector3) => {
  const a = x.clone().normalize(),
    b = y.clone().addScaledVector(a, -y.dot(a)).normalize()
  return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(a, b, a.clone().cross(b)))
}

/** Everybody in their usual places, somebody looking in, and everybody back where they were. */
function* visit(e: Evening, act: (q: Visit) => Beat): Beat {
  const { d, s } = e,
    g = d.game
  const kept = new Map(e.people.map((p) => [p, p.position.clone()])),
    marble = e.marble.position.clone()
  let q: Visit | null = null
  try {
    yield d.film(function* (crane) {
      d.music('silence')
      for (const p of e.people) {
        p.position.copy(STAGE[p.id as Singer])
        turn(p, turned(p.position, v.set(0, 8, 0)))
        p.living.face.looking = true
      }
      if (e.marble.mesh.visible) e.marble.position.set(-7.4, -1.2, -21)
      s.button.group.visible = false
      s.her.facing(v.set(0, 14, -30), true)
      s.her.face.looking = true
      s.her.face.lookAt.set(0, 200, -40)
      q = new Visit(e, crane)
      yield q.arrive()
      yield act(q)
      yield q.leave()
    })
  } finally {
    ;(q as Visit | null)?.end()
    for (const [p, at] of kept) p.position.copy(at)
    // It may have been given somewhere to be in the meantime.
    if (e.marble.position.z !== marble.z && g.save.marble) e.marble.position.set(...g.save.marble)
    s.button.group.visible = true
    e.after()
  }
}

const sparkle = (e: Evening, p: T.Vector3, n = 12, size = 0.7) => {
  for (let i = 0; i < n; i++)
    e.s.air.emit({ at: v.copy(p), vel: w.randomDirection().multiplyScalar(5 + Math.random() * 5), kind: i % 2 ? 'star' : 'sparkle', colour: party[i % 6], size, life: 1, drag: 2, weight: 2, spin: 3 }) // prettier-ignore
}

// ---------------------------------------------------------------- a plaster

/** Pink, with a soft bit in the middle, and stars. */
function plaster(c: CanvasRenderingContext2D, n: number) {
  c.translate(n / 2, n / 2)
  c.rotate(-0.42)
  const w = n * 0.47,
    h = n * 0.17
  c.shadowColor = 'rgba(60,20,20,.45)'
  c.shadowBlur = 7
  c.shadowOffsetY = 3
  c.fillStyle = '#ff9fae'
  c.beginPath()
  c.roundRect(-w, -h, w * 2, h * 2, h)
  c.fill()
  c.shadowColor = 'transparent'
  c.fillStyle = '#ffd3d6'
  c.beginPath()
  c.roundRect(-n * 0.15, -h * 0.82, n * 0.3, h * 1.64, 9)
  c.fill()
  c.fillStyle = 'rgba(190,60,80,.35)'
  for (const x of [-0.4, -0.35, -0.3, -0.25, 0.25, 0.3, 0.35, 0.4])
    for (const y of [-0.5, 0, 0.5]) {
      c.beginPath()
      c.arc(n * x, h * y, 2.2, 0, 7)
      c.fill()
    }
  const star = (x: number, y: number, r: number, turn_: number, colour: string) => {
    c.fillStyle = colour
    c.beginPath()
    for (let i = 0; i <= 10; i++) {
      const a = turn_ + (i / 10) * Math.PI * 2,
        q = i % 2 ? r * 0.5 : r
      c.lineTo(x + Math.sin(a) * q, y - Math.cos(a) * q)
    }
    c.fill()
  }
  star(0, 0, n * 0.092, 0.1, '#ffd23c')
  star(-n * 0.31, -h * 0.1, n * 0.056, 0.4, '#fff6d8')
  star(n * 0.31, h * 0.12, n * 0.056, -0.3, '#fff6d8')
}
/** It is never coming off. */
export function stickPlaster(p: Place) {
  const dir = v.set(...fromLonLat(0, p.living.who.face.nose.y)).clone()
  const m = decal(p, dir, 0.175, plaster, 0.008)
  m.renderOrder = 3
  p.living.ground.add(m)
  return m
}

function* first(e: Evening): Beat {
  const { d, s } = e,
    g = d.game,
    a = d.sound?.engine,
    P = s.P,
    bram = P('bram'),
    f = bram.living.face
  yield visit(e, function* (q) {
    const { gi, crane } = q
    gi.gaze.copy(bram.position)
    gi.tilt.to = 0.24
    yield d.say('p1')
    // ---- a careful thumb
    q.level()
    const nose = v.set(...fromLonLat(0, bram.living.who.face.nose.y)).clone()
    const tip = () =>
      bram.living.ground.localToWorld(w.copy(nose).multiplyScalar(bram.living.topAt(nose) * 1.0))
    const end = tip().clone(),
      way = facing(bram)
        .clone()
        .multiplyScalar(-0.6)
        .add(at(0, -0.8, 0))
        .normalize()
    f.express('curious')
    f.lookAt.copy(end).addScaledVector(way, -60)
    const aside = [P('rose'), P('mo')].map((p) => p.living.view.root)
    for (const o of aside) o.visible = false
    crane.cut(pose([17.5, -8, -16], [0, 5.6, -28], 56))
    crane.go(pose([16, -7, -17], [0, 4, -28.6], 54), 3.6)
    const hand = at(0, 0, 0)
    q.thumb(1, hand.copy(end).addScaledVector(way, -120), way)
    gi.settle()
    gi.haste = 9
    a?.whoosh({ from: 120, to: 420, time: 1.4, gain: 0.3, attack: 0.8, room: 0.4 })
    yield over(1.5, (k) => {
      const z = -120 * (1 - smooth(0, 1, k)) ** 1.3
      q.thumb(1, hand.copy(end).addScaledVector(way, z), way)
      if (k > 0.45) f.express('worried')
    })
    // ---- there
    bram.living.squash.to = 0.16
    bram.living.squash.kick(2.5)
    f.express('wince')
    g.rig.shake(0.3)
    a?.play('bongo', { gain: 0.5, rate: 0.55, bus: 'effects', room: 0.3 })
    a?.play('kick', { gain: 0.35, dark: 300, bus: 'effects' })
    burst(bram, v.copy(nose).multiplyScalar(1.1), { kind: 'puff', n: 18, colour: '#fff3e6', size: 0.09, speed: 0.9, up: 0.3, weight: 0, drag: 4, life: 0.8 }) // prettier-ignore
    stickPlaster(bram)
    yield 0.62
    bram.living.squash.to = 0
    yield over(0.9, (k) => {
      q.thumb(1, hand.copy(end).addScaledVector(way, -130 * smooth(0, 1, k) ** 1.2), way)
    })
    a?.play('glock', { note: 86, gain: 0.2, bus: 'things', room: 0.8 })
    a?.play('glock', { note: 91, gain: 0.2, at: a.now + 0.12, bus: 'things', room: 0.8 })
    burst(bram, v.copy(nose).multiplyScalar(1.15), { kind: ['star', 'sparkle'], n: 22, colour: ['#ffd23c', '#fff6d8', '#ffb3c0'], size: 0.075, speed: 0.8, up: 0.4, life: 1.1, spin: 4 }) // prettier-ignore
    q.rest(1)
    for (const o of aside) o.visible = true
    // Both eyes on the same thing, and it is very near.
    f.lookAt.copy(end).addScaledVector(facing(bram), 0.35)
    f.express('surprise')
    crane.cut(around(bram, { yaw: 0.16, pitch: 0.04, dist: 3.1, aim: [0, -0.16, 0], fov: 38 }, { yaw: 0.06, dist: 2.75 }, 6)) // prettier-ignore
    yield 0.35
    yield d.say('p2')
    f.express('tender')
    yield 0.15
    yield d.say('p3')
    f.express('delight')
    bram.living.hop.kick(2)
    e.love(bram, 6)
    yield 0.8
  })
}

// ---------------------------------------------------------------- a friend

function* second(e: Evening): Beat {
  const { d, s } = e,
    a = d.sound?.engine,
    m = e.marble,
    P = s.P
  const home = at(-7.4, -1.2, -21)
  yield visit(e, function* (q) {
    const { gi, crane } = q
    m.position.set(16, 128, 4)
    m.mesh.visible = true
    const way = at(-0.1, -1, 0.1).normalize(),
      hold = () => q.thumb(0, w.copy(m.position).addScaledVector(way, -2.6), way)
    gi.haste = 8
    hold()
    gi.settle()
    gi.gaze.copy(m.position)
    const fall = d.runner.run(over(3.2, (k) => (m.position.set(16 - 12 * k, 128 - 52 * smooth(0, 1, k), 4 - 16 * k), hold()))) // prettier-ignore
    a?.play('glock', { note: 93, gain: 0.14, bus: 'things', room: 0.9 })
    yield d.say('p4')
    yield () => fall.done
    // ---- put down very gently
    q.level()
    for (const p of e.people) p.living.face.express('curious')
    const eyes = d.runner.run(() => {
      for (const p of e.people) p.living.face.lookAt.copy(m.position)
      return false
    })
    crane.cut(pose([15, 9, -1], [-5, 1.5, -26], 52))
    crane.go(pose([13, 7, -3], [-6, 1, -26], 50), 4)
    const from = at(-7.4, 66, -21)
    yield over(1.7, (k) => (m.position.lerpVectors(from, home, 1 - (1 - k) ** 2.4), hold()))
    a?.play('dink', { gain: 0.5, rate: 0.8, bus: 'effects', room: 0.6 })
    a?.play('glock', { note: 81, gain: 0.2, bus: 'things', room: 0.9 })
    sparkle(e, home, 14, 0.5)
    yield 0.25
    yield over(0.9, (k) => q.thumb(0, w.copy(home).addScaledVector(way, -2.6 - 130 * k * k), way))
    q.rest(0)
    yield 0.5
    // ---- introductions
    const bram = P('bram')
    turn(bram, turned(bram.position, v.set(12, 0, -20), m.position, 0.55))
    bram.living.face.express('happy')
    crane.cut(pose([12.6, 1.6, -19], [-3.4, -1.5, -26.6], 41))
    crane.go(pose([11.8, 1.5, -19.6], [-3.4, -1.5, -26.6], 39), 6)
    yield 0.3
    yield d.say('p5')
    // Nobody says anything. She turns a little.
    bram.living.face.express('curious')
    yield 1.1
    bram.living.face.blink()
    yield 0.35
    a?.play('dink', { gain: 0.1, rate: 2.1, bus: 'effects', room: 0.9 })
    yield 0.8
    bram.living.face.jolt('browL', 5)
    yield 0.4
    const honey = P('honey')
    honey.living.face.express('smug')
    crane.cut(around(honey, { yaw: 0.26, pitch: 0.05, dist: 3.4, aim: [0, -0.25, 0], fov: 38 }, { yaw: 0.16, dist: 3.15 }, 4)) // prettier-ignore
    yield 0.2
    yield d.say('p6')
    yield 0.35
    const frost = P('frost')
    turn(frost, turned(frost.position, v.set(-16, 0, -9), m.position, 0.45))
    frost.living.face.express('calm')
    crane.cut(pose([-16.4, 2, -8.6], [-11.7, -1.6, -26], 45))
    crane.go(pose([-16, 1.7, -10], [-11.9, -1.6, -26], 43), 5)
    yield 1.1
    yield d.say('p7')
    frost.living.face.express('tender')
    e.love(frost, 6)
    yield 1.1
    eyes.stop()
    // Wherever he lives these days, next door.
    e.keep(m, e.beside(P('frost'), m))
  })
  m.position.set(...d.game.save.marble!)
  e.meet('frost+marble')
}

// ---------------------------------------------------------------- one that floats

/** Somewhere there is deep water, in front of her face. */
export function float(p: Place, sound: Sound | null, drop = 0): Thing {
  const dir = new T.Vector3(),
    best = new T.Vector3(0, 1, 0)
  let least = 9
  for (let i = 0; i < 900; i++) {
    // As near as it can get to the corner of her eye.
    const lon = -1.35 + (i % 30) * 0.09,
      lat = -0.7 + Math.floor(i / 30) * 0.045
    dir.set(...fromLonLat(lon, lat))
    if (!p.wet(dir) || p.facePart(dir, 1.25)) continue
    if (p.living.seaRadius(dir) < p.living.radiusAt(dir) + 0.01) continue
    const far = Math.hypot(lon + 0.72, lat - 0.02)
    if (far < least) {
      least = far
      best.copy(dir)
    }
  }
  const t = p.spawn('duck', best, { geometry: duckGeometry(), own: 0.25, awake: true, drop })
  t.solo = t.mute = true
  const g = p.game
  const say = (loud = 1) => {
    if (!sound) return
    const c = chordAt(Math.floor(g.song.position / STEP) % 128)
    squeak(sound.engine, nearest(c, 84 + Math.floor(Math.random() * 5)), loud)
    t.hum(0.22, 0.8)
  }
  g.on('grab', ({ thing }) => thing === t && say())
  g.on('land', ({ thing }) => thing === t && say(0.8))
  const look = new T.Vector3()
  t.behave = (dt, time) => {
    if (t.state !== 'ground') return
    // It never takes its eyes off her.
    look.set(0, 0, 1).addScaledVector(t.dir, -t.dir.z)
    const ahead = v.copy(p.eye).addScaledVector(t.dir, -p.eye.dot(t.dir)).normalize(),
      side = w.crossVectors(t.dir, ahead)
    t.yaw = Math.atan2(look.dot(side), look.dot(ahead))
    t.leanX.to = 0.1 * Math.sin(time * 1.9)
    t.leanZ.to = 0.13 * Math.sin(time * 1.4 + 1)
    void dt
  }
  return t
}
export function squeak(e: Sound['engine'], note: number, loud = 1, when = 0) {
  const f = 440 * 2 ** ((note - 69) / 12),
    t = (when || e.now) + 0.01
  for (const [k, gain] of [
    [1, 0.2],
    [2.02, 0.09],
    [3.05, 0.05],
  ] as const) {
    e.tone({ from: f * k * 0.72, to: f * k, time: 0.11, at: t, type: 'triangle', gain: gain * loud, attack: 0.012, bus: 'things', room: 0.25 }) // prettier-ignore
    e.tone({ from: f * k, to: f * k * 0.8, time: 0.12, at: t + 0.1, type: 'triangle', gain: gain * 0.6 * loud, attack: 0.02, bus: 'things', room: 0.25 }) // prettier-ignore
  }
  e.whoosh({ from: 3200, to: 5200, time: 0.09, gain: 0.05 * loud, attack: 0.01, bus: 'things' })
}

function* third(e: Evening): Beat {
  const { d, s } = e,
    p = s.P('lagoon'),
    f = p.living.face,
    a = d.sound?.engine
  yield visit(e, function* (q) {
    const { gi, crane } = q
    const toy = new T.Mesh(duckGeometry(), bigMaterial(gi.light, { pale: 0.62 }))
    const g = d.game
    g.stage.scene.add(toy)
    toy.scale.setScalar(5)
    toy.position.set(-12, 120, 0)
    const way = at(0.1, -1, 0.1).normalize(),
      hold = () => q.thumb(1, w.copy(toy.position).setY(toy.position.y + 4.6), way)
    gi.haste = 8
    hold()
    gi.settle()
    gi.gaze.copy(toy.position)
    const fall = d.runner.run(
      over(2.4, (k) => {
        toy.position.set(-12 + 6 * k, 120 - 46 * smooth(0, 1, k), -12 * k)
        toy.rotation.set(-0.9, 0.5 + 0.5 * Math.sin(k * 5), 0)
        hold()
      }),
    )
    if (a) squeak(a, 86)
    yield d.say('p8')
    yield () => fall.done
    g.stage.scene.remove(toy)
    q.level()
    q.rest(1)
    // ---- plop
    f.express('curious')
    f.lookAt.set(p.position.x + 4, 60, p.position.z + 12)
    crane.cut(around(p, { yaw: -0.6, pitch: 0.2, dist: 3.6, aim: [-0.2, -0.04, 0.2], fov: 40 }, { yaw: -0.48, pitch: 0.14, dist: 3.15 }, 5)) // prettier-ignore
    yield 0.4
    const t = float(p, d.sound, 1.6)
    t.grow.set(1)
    let landed = false
    const off = g.on('land', ({ thing }) => void (thing === t && (landed = true)))
    let waited = 0
    const eyes = d.runner.run(() => {
      p.living.ground.localToWorld(f.lookAt.copy(t.pos))
      return false
    })
    yield (dt) => landed || (waited += dt) > 3
    off()
    f.express('surprise')
    f.blink()
    yield 0.9
    f.express('delight')
    yield d.say('p9')
    if (a) squeak(a, 88)
    t.hum(0.3, 1)
    p.living.hop.kick(2)
    yield 0.45
    // ---- a connoisseur
    const rose = s.P('rose')
    rose.living.face.express('curious')
    rose.living.face.lookAt.copy(p.position)
    crane.cut(around(rose, { yaw: -0.28, pitch: 0.05, dist: 3.4, aim: [0, -0.25, 0], fov: 38 }, { yaw: -0.16, dist: 3 }, 5)) // prettier-ignore
    yield 0.3
    if (a) squeak(a, 83)
    yield 0.4
    yield d.say('p10')
    // The beginning of something everybody knows.
    crane.cut(around(p, { yaw: -0.52, pitch: 0.14, dist: 2.9, aim: [-0.24, -0.06, 0.2], fov: 38 }, { yaw: -0.44, dist: 2.7 }, 4)) // prettier-ignore
    f.express('bliss')
    for (const n of tune[0].notes.slice(0, 5)) {
      if (a) squeak(a, n.note + 12)
      t.hum(0.24, 1)
      yield n.len * BEAT * 0.8
    }
    e.love(p, 6)
    yield 0.8
    eyes.stop()
  })
}

// ---------------------------------------------------------------- for when it gets dark

function* fourth(e: Evening): Beat {
  const { d, s } = e,
    g = d.game,
    a = d.sound?.engine,
    glow = e.glow
  let stuck = 0
  yield visit(e, function* (q) {
    const { gi, crane } = q
    glow.mesh.visible = true
    gi.haste = 12
    // ---- one at a time
    q.level()
    const near = glow.at.map((p, i) => ({ p, i })).filter(({ p }) => p.y < 88 && Math.abs(p.x) < 74)
    const row = near.sort((a, b) => a.p.x - b.p.x)
    const pick = [0.2, 0.42, 0.62].map((k) => row[Math.floor(k * row.length)])
    const mid = pick[1].p
    gi.gaze.copy(mid)
    crane.cut(pose([mid.x * 0.3 - 8, 34, -8], [mid.x, mid.y - 2, mid.z], 52))
    crane.go(pose([mid.x * 0.3 - 4, 33, -14], [mid.x, mid.y - 2, mid.z], 52), 6)
    const press = function* (o: { p: T.Vector3; i: number }, seconds: number, note: number): Beat {
      const way = o.p
          .clone()
          .setY(0)
          .normalize()
          .multiplyScalar(0.72)
          .add(at(0, -0.7, 0))
          .normalize(),
        to = at(0, 0, 0)
      yield over(seconds, (k) =>
        q.thumb(0, to.copy(o.p).addScaledVector(way, -42 * (1 - smooth(0, 0.8, k)) - 2), way),
      )
      glow.stick(o.i)
      a?.play('dink', { gain: 0.36, rate: 0.9 + note * 0.01, bus: 'effects', room: 0.4 })
      a?.play('pizz', { note: 74 + note, gain: 0.3, bus: 'things', room: 0.6 })
      yield 0.13
    }
    for (const [i, o] of pick.entries()) yield press(o, i ? 0.5 : 0.8, i * 4)
    // ---- and then rather a lot
    const rest = glow.at.map((_, i) => i).filter((i) => !pick.some((o) => o.i === i))
    rest.sort((i, j) => glow.at[i].distanceTo(mid) - glow.at[j].distanceTo(mid))
    crane.cut(pose([0, 26, 6], [0, 46, -100], 74))
    crane.go(pose([0, 24, 22], [0, 44, -100], 74), 4)
    q.rest(0)
    const scale = [62, 66, 69, 71, 74, 78, 81, 83, 86, 90]
    yield over(2.6, (k) => {
      const want = Math.floor(rest.length * k ** 1.5)
      while (stuck < want) {
        glow.stick(rest[stuck])
        if (stuck % 3 === 0) a?.play('pizz', { note: scale[Math.floor((stuck / rest.length) * 10)] ?? 90, gain: 0.2, bus: 'things', room: 0.6, pan: clamp(glow.at[rest[stuck]].x / 90, -0.8, 0.8) }) // prettier-ignore
        stuck++
      }
    })
    while (stuck < rest.length) glow.stick(rest[stuck++])
    q.above()
    gi.gaze.set(0, 0, -14)
    yield 0.25
    yield d.say('p11')
    // ---- somebody takes the hint
    q.level()
    const her = s.her
    her.face.express('smug')
    her.facing(v.set(4, 3, -40), true)
    her.face.lookAt.set(4, 3, -40)
    crane.cut(pose([4.4, 5.4, -25.6], [0.5, -0.6, 0], 47))
    crane.go(pose([3.4, 4.6, -24.6], [0.4, -0.6, 0], 46), 5)
    yield 0.35
    yield d.say('p12')
    her.face.express('sleepy')
    yield 0.35
    her.face.express('asleep')
    g.aurora.to = 0.2
    her.hair.to = 0.3
    a?.tone({ from: 392, to: 98, time: 1.6, type: 'triangle', gain: 0.12, attack: 0.02, room: 0.8 })
    d.runner.run(over(1.1, (k) => (q.b.day = 0.55 * (1 - k))))
    yield 1.15
    // Everybody turns round to look, so all there is to see of them is the backs of their heads.
    for (const p of e.people) {
      turn(p, Math.PI)
      p.living.face.express('surprise')
      p.living.face.lookAt.set(0, 60, -110)
    }
    crane.cut(pose([0, 19, 18], [0, 31, -100], 70))
    crane.go(pose([0, 15, 8], [0, 35, -100], 68), 6.5)
    for (const [i, n] of tune[0].notes.slice(0, 7).entries())
      a?.play('glock', { note: n.note + 24, at: a.now + 0.5 + n.at * BEAT * 1.1, gain: 0.16 - i * 0.006, bus: 'things', room: 0.95 }) // prettier-ignore
    yield 1
    for (const p of e.people) p.living.face.express('delight')
    yield 3.6
    // ---- all right, then
    crane.cut(pose([-4.6, 5.4, -25.6], [-0.5, -0.6, 0], 47))
    her.facing(v.set(-4, 4, -40), true)
    her.face.asleep = false
    her.face.snap('smug')
    her.hair.to = 1
    g.aurora.to = 1
    d.runner.run(over(0.9, (k) => (q.b.day = 0.55 * k)))
    d.sound?.score.flourish('small')
    yield 1.5
    for (const p of e.people) turn(p, turned(p.position, v.set(0, 8, 0)))
  })
  s.her.face.express('happy')
}

// ---------------------------------------------------------------- everybody

function* fifth(e: Evening): Beat {
  const { d, s } = e,
    a = d.sound?.engine
  let art!: { mesh: T.Mesh; spots: T.Vector3[] }
  yield bits(drawing(d.game.sew().light, d.game.save.colour), (made) => (art = made))
  const { mesh, spots } = art
  yield visit(e, function* (q) {
    const { gi, crane } = q
    d.game.sew().group.add(mesh)
    const home = mesh.position.clone(),
      hung = mesh.quaternion.clone()
    const out = at(0, 0, 1).applyQuaternion(hung)
    // By the top edge, between finger and thumb.
    const way = at(0.1, -0.35, -1).normalize(),
      hold = (back = 0) =>
        q.thumb(
          1,
          at(0, 21, 1)
            .applyQuaternion(mesh.quaternion)
            .add(mesh.position)
            .addScaledVector(way, -1 - back),
          way,
        )
    mesh.position.set(-6, 116, -26)
    mesh.quaternion.setFromEuler(new T.Euler(1.4, 0, 0))
    gi.haste = 8
    hold()
    gi.settle()
    gi.gaze.copy(mesh.position)
    const fall = d.runner.run(
      over(2.4, (k) => {
        mesh.position.set(-6 + 3 * k, 116 - 42 * smooth(0, 1, k), -26 - 4 * k)
        mesh.quaternion.setFromEuler(euler.set(1.4 + 0.05 * Math.sin(k * 9), 0.05 * Math.sin(k * 7), 0.04))
        hold()
      }),
    )
    yield 0.3
    yield d.say('p13')
    yield () => fall.done
    // ---- pinned up
    q.level()
    mesh.quaternion.copy(hung)
    way
      .copy(out)
      .multiplyScalar(-0.24)
      .add(at(0.1, -1, 0))
      .normalize()
    const eye = home
      .clone()
      .addScaledVector(out, 62)
      .add(at(0, -4, 0))
    crane.cut({ at: eye, to: home, fov: 50 })
    crane.go({ at: home.clone().addScaledVector(out, 52), to: home, fov: 50 }, 6)
    const from = home.clone().add(at(6, 70, 14))
    yield over(1.3, (k) => {
      mesh.position.lerpVectors(from, home, 1 - (1 - k) ** 3)
      hold()
    })
    a?.play('wood', { gain: 0.5, rate: 0.6, bus: 'effects', room: 0.4 })
    a?.play('kick', { gain: 0.3, dark: 300, bus: 'effects' })
    yield 0.2
    yield over(0.8, (k) => hold(130 * k * k))
    q.rest(1)
    mesh.position.copy(home)
    yield 1.5
    const look = (n: number, to: T.Vector3, dist: number, seconds: number, n2 = n) => {
      const p = mesh.localToWorld(spots[n].clone()),
        p2 = mesh.localToWorld(spots[n2].clone())
      crane.cut({ at: p.clone().addScaledVector(out, dist).add(to), to: p, fov: 40 })
      crane.go(
        {
          at: p2
            .clone()
            .addScaledVector(out, dist * 0.9)
            .add(to),
          to: p2,
          fov: 40,
        },
        seconds,
      )
    }
    for (const p of e.people) {
      p.living.face.lookAt.copy(home)
      p.living.face.express('curious')
    }
    look(0, at(3, 1, 0), 30, 3.2, 2)
    yield 2
    // ---- and somebody who was not in the last one
    const mo = s.P('mo')
    mo.living.face.express('surprise')
    crane.cut(around(mo, { yaw: 0.22, pitch: 0.06, dist: 3.4, aim: [0, -0.24, 0], fov: 38 }, { yaw: 0.12, dist: 2.9 }, 6)) // prettier-ignore
    yield 0.4
    yield d.say('p14')
    mo.living.face.express('tender')
    look(5, at(0, 0, 0), 17, 3)
    a?.play('harp', { note: 74, gain: 0.25, bus: 'things', room: 0.8 })
    a?.play('harp', { note: 81, gain: 0.25, at: a.now + 0.16, bus: 'things', room: 0.8 })
    yield 1.9
    const bram = s.P('bram')
    bram.living.face.express('delight')
    look(2, at(0, 0, 0), 19, 3)
    yield 0.2
    yield d.say('p15')
    crane.cut(pose([10, 13, -4], [-24, 21, -84], 58))
    crane.go(pose([14, 12, 2], [-24, 21, -84], 58), 4)
    for (const p of e.people) {
      p.living.face.express('happy')
      e.love(p, 3)
    }
    yield 2.2
  })
}

// ---------------------------------------------------------------- everything

/** Nothing left to find. Not one thing. */
export function* everything(e: Evening): Beat {
  const { d, s } = e,
    g = d.game
  const kept = new Map(e.people.map((p) => [p, p.position.clone()])),
    marble = e.marble.position.clone()
  yield d.film(
    function* (crane) {
      for (const p of e.people) {
        p.position.copy(STAGE[p.id as Singer])
        turn(p, turned(p.position, v.set(0, 8, 0)))
        p.living.face.looking = true
        p.living.face.lookAt.set(0, 9, -13)
      }
      s.her.facing(v.set(0, 8, -14), true)
      const mo = s.P('mo')
      crane.cut(around(mo, { yaw: 0.2, pitch: 0.05, dist: 3.3, aim: [0, -0.25, 0], fov: 38 }, { yaw: 0.1, dist: 2.9 }, 6)) // prettier-ignore
      d.music('silence')
      yield 0.4
      yield d.say('q1')
      yield d.say('q2')
      // ---- speech
      const sc = g.saucer,
        goal = at(0, 9, -13)
      sc.group.visible = true
      sc.snap = true
      const fly = d.runner.run((dt) => {
        // Not in front of everybody.
        e.marble.position.lerp(w.set(-33, 5, -52), Math.min(1, dt * 3))
        sc.radius = 1.5
        sc.alone = true
        sc.update(
          dt,
          g.time,
          w.copy(goal).setY(goal.y + 0.2 * Math.sin(g.time * 2)),
          Y,
          v.set(0, 0.1, 1),
          null,
          1,
          9,
        )
        return false
      })
      crane.cut(pose([0, 10.5, -3], [0, 7.4, -26], 52))
      crane.go(pose([0, 10.2, -5], [0, 7.6, -26], 50), 5)
      yield 0.3
      yield d.say('q3')
      crane.cut(pose([1.4, 9.6, -7.4], [0, 8.7, -13], 40))
      yield 0.4
      for (const m of ['ask', 'hi', 'ooh', 'yes'] as const) {
        d.sound?.beep(m)
        sc.singing = 0.5
        sc.jolt.kick(2.4)
        yield 0.62
      }
      yield 0.4
      // ---- the crowd goes wild
      const eng = d.sound?.engine
      d.music('finale', 0.95)
      d.strike(7, 1.55)
      d.swell(1.8, 24)
      eng?.play('timproll', { gain: 0.34, len: 1.6, attack: 0.9, bus: 'effects', room: 0.6 })
      crane.go(pose([0.8, 9.1, -8.4], [0, 8.8, -13], 38), 1.5)
      for (const p of e.people) {
        p.living.face.express('surprise')
        p.living.face.lookAt.copy(sc.position)
      }
      yield d.bar(0)
      g.stage.blink = 0.7
      sc.gild()
      sc.jolt.kick(5)
      d.sound?.beep('ooh')
      eng?.play('crash', { gain: 0.4, bus: 'effects', room: 0.6 })
      eng?.play('gong', { gain: 0.26, bus: 'effects', room: 0.8 })
      sparkle(e, sc.position, 70, 0.5)
      s.air.emit({ at: sc.position, kind: 'ring', colour: '#ffe9a8', size: 6, life: 0.7 })
      yield d.bar(1) // ---- and all of it comes to the party
      const parade = new Parade(s)
      const ride = d.runner.run((dt) => (parade.update(dt), false))
      const hops = d.runner.run(
        (function* (): Beat {
          for (;;)
            for (const p of e.people) {
              p.living.hop.kick(2.6)
              yield BEAT / 2
            }
        })(),
      )
      d.choir.together = true
      d.choir.front = 'all'
      goal.set(0, 15.5, 0)
      const show = (p: Pose, to = p.at) => {
        crane.cut(p)
        s.her.facing(v.copy(to), true)
      }
      const look = (x: number, y: number, z: number) => {
        for (const p of e.people) p.living.face.lookAt.set(x, y, z)
      }
      for (const p of e.people) {
        p.living.face.express('delight')
        fountain(p, ['star', 'heart', 'note'], party, 60)
      }
      look(0, 4, 0)
      s.her.face.express('delight')
      show(pose([0, 27, 29], [0, 0.5, -15], 55))
      crane.go(pose([0, 21, 24], [0, 1.5, -15], 55), BAR * 2)
      yield d.bar(3) // ---- from between Bram and Rose
      show({ ...pose([7.6, 2.6, -28.2], [-1, 2.6, 0], 50), aperture: 0.5, focus: 6 })
      crane.go({ ...pose([1.8, 3.4, -27.6], [-1, 2.8, 0], 50), aperture: 0.5, focus: 6 }, BAR * 2)
      yield d.bar(5) // ---- somebody is having her line
      show({ ...pose([2.6, 2.1, -20.2], [7, -0.1, -30.3], 46), aperture: 0.4, focus: 10.6 }, at(0, 8, -14))
      crane.go({ ...pose([5.6, 2.3, -20.4], [7.1, -0.1, -30.3], 42), aperture: 0.4, focus: 9.8 }, BAR * 1.8)
      yield d.bar(5.9) // ---- lights down
      const boom = (
        x: number,
        y: number,
        z: number,
        wait: number,
        i: number,
        o: Parameters<typeof firework>[4] = {},
      ) => firework(s, v.set(x, y, z), i, wait, { size: 21, loud: 0.8, ...o })
      const until = (n: number) => n * BAR - d.sofar
      g.aurora.to = 0.52
      yield d.bar(6.55)
      show(pose([0, 27, 47], [0, 11, -20], 62))
      crane.go(pose([0, 25, 43], [0, 12, -20], 62), BAR * 1.5)
      look(0, 26, -20)
      boom(0, 39, -56, until(7), 0, { shape: 'willow', ink: '#ffb347', size: 29 })
      boom(-48, 30, -52, until(7.125), 1, { shape: 'ball', ink: '#ff4f7a', second: '#ffd84a' })
      boom(46, 31, -52, until(7.25), 2, { shape: 'ball', ink: '#4fd0ff', second: '#ffffff' })
      boom(-24, 44, -60, until(7.5), 3, { shape: 'ring', ink: '#5fe0c8', second: '#ffd84a' })
      boom(25, 43, -60, until(7.625), 4, { shape: 'ring', ink: '#c78bff', second: '#ffd84a' })
      yield d.bar(7)
      parade.leap()
      yield d.bar(7.75)
      // Everybody's face, by the light of it.
      look(0, 40, 14)
      for (const p of e.people) p.living.face.burden({ lid: 0.34, brow: 0.5, pupil: -0.2, low: -0.2 })
      ;(['#ff4f7a', '#ffd84a', '#5fe0c8', '#6bb8ff', '#ff4f7a', '#ffd84a'] as const).forEach(
        (ink, i) =>
        boom((i % 2 ? 1 : -1) * (7 + 3 * i), 44, 26 + i, until(7.98 + i * 0.16), i + 6, { shape: 'ball', ink, second: '#fff6d8', glow: 2.6, loud: 0.6, sudden: true }), // prettier-ignore
      )
      yield d.bar(7.95)
      show(pose([-6.6, 1.5, -19.6], [-6.2, 0.7, -30.5], 58), at(0, 26, 10))
      crane.go(pose([4.4, 1.3, -20], [5.2, 0.5, -30.5], 58), BAR * 1.1)
      yield d.bar(8.4)
      hops.stop()
      // ---- all of it, and quite a lot of it is pictures
      boom(-62, 32, -50, until(9), 20, { shape: 'heart', ink: '#ff3f7a', second: '#ffb0c8', size: 23 })
      boom(-21, 47, -58, until(9.08), 21, { shape: 'button', ink: '#fff0c4', second: '#ff8a3a', size: 23 })
      boom(24, 48, -58, until(9.16), 22, { shape: 'smile', ink: '#ffd24a', second: '#ff7a4a', size: 23 })
      boom(62, 32, -50, until(9.24), 23, { shape: 'star', ink: '#7fdcff', second: '#ffffff', size: 23 })
      for (let i = 0; i < 9; i++)
        boom((i - 4) * 17 + 9 * hash(i + 8), 26 + 30 * hash(i * 2.3 + 4), -58 - 26 * hash(i), until(9.46 + 0.5 * hash(i * 4.1)), i + 30, { shape: 'willow', ink: i % 2 ? '#ffb347' : '#ffd76a', second: '#fff6d8', size: 19 + 9 * hash(i + 1), loud: 0.45, glow: 0.6 }) // prettier-ignore
      yield d.bar(8.97)
      show(pose([0, 25, 50], [0, 14, -20], 64))
      crane.go(pose([0, 22, 45], [0, 15, -20], 64), BAR * 2)
      look(0, 34, -40)
      yield d.bar(9)
      g.stage.blink = 0.25
      parade.leap()
      d.choir.together = false
      d.choir.front = null
      d.music('silence')
      d.sound?.score.flourish('big')
      yield d.bar(9.7) // ---- and home again, before anybody is missed
      parade.leave()
      goal.set(-14.5, 13, 5)
      yield d.bar(10.35)
      ride.stop()
      parade.done()
      for (const p of e.people) {
        p.living.face.burden({})
        p.living.face.express('happy')
      }
      // One more. There is always one more.
      boom(0, 33, -46, 0.95, 40, { shape: 'sheep', ink: '#ffffff', second: '#a8d8ff', size: 27 })
      yield 3.3
      g.aurora.to = 1
      const rose = s.P('rose')
      crane.cut(around(rose, { yaw: -0.24, pitch: 0.05, dist: 3.4, aim: [0, -0.25, 0], fov: 38 }, { yaw: -0.14, dist: 3 }, 5)) // prettier-ignore
      yield d.say('q4')
      yield 0.8
      fly.stop()
      sc.alone = false
    },
    { saucer: false },
  )
  for (const [p, at] of kept) p.position.copy(at)
  e.marble.position.copy(marble)
  e.after()
}

/** In the order they are thought of. */
export const presents: [flag: string, b: (e: Evening) => Beat][] = [
  ['plaster', first],
  ['friend', second],
  ['duck', third],
  ['stars', fourth],
  ['picture', fifth],
]
