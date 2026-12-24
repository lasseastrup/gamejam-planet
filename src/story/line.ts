/** All five of them in a row, and what is missing; and then a long way out, after a tune. */
import * as T from 'three'
import type { Singer } from '../audio/theory'
import { BAR, BEAT } from '../core/clock'
import { clamp, ease, lerp, smooth, wander } from '../core/util'
import { skip } from '../play/day'
import { burst, party } from '../play/effects'
import { geometryOf } from '../play/models'
import type { Place } from '../play/place'
import { film } from '../play/rig'
import { Track, type Crane, type Key } from '../play/track'
import { toyMaterial } from '../render/toy'
import { Beacon, Mark } from '../render/mark'
import { Torch } from '../render/torch'
import { joins } from './bram'
import type { Company } from './company'
import type { Director } from './director'
import { names } from './lines'
import { over, type Beat } from './runner'
import { around, close, pose } from './shots'

export const five: Singer[] = ['bram', 'lagoon', 'honey', 'frost', 'rose']
const at = (a: number, r: number) => new T.Vector3(Math.sin(a) * r, 0, -Math.cos(a) * r)
/** On the far side of the sun, where the light is on everybody's face. */
export const SEATS = [-0.92, -0.46, 0, 0.46, 0.92].map((a) => at(a, 32))
/** And one more, small, out in front. */
export const FRONT = at(0, 17.5)
const first: Record<Singer, number> = { bram: 50, lagoon: 59, honey: 55, frost: 50, rose: 71, mo: 67 }
const v = new T.Vector3(),
  w = new T.Vector3()

export interface Seat {
  at: T.Vector3
  mark: Mark
  who: Place | null
  small: boolean
}
/** The places where everybody used to be. */
export class Row {
  readonly seats: Seat[]
  readonly group = new T.Group()
  /** Being offered a seat. */
  aim: Seat | null = null
  on = 0

  constructor(readonly d: Director) {
    this.seats = [...SEATS.map((at) => ({ at, r: 7 })), { at: FRONT, r: 2.9 }].map(({ at, r }) => {
      const mark = new Mark(r)
      mark.position.copy(at)
      this.group.add(mark)
      return { at, mark, who: null, small: r < 5 }
    })
    d.game.stage.scene.add(this.group)
    d.game.parts.add({ update: (dt, time) => this.update(dt, time) })
  }
  get front() {
    return this.seats[5]
  }
  seatOf(p: Place) {
    return this.seats.find((s) => s.who === p)
  }
  near(p: T.Vector3, reach = 9) {
    let best: Seat | null = null,
      gap = reach
    for (const s of this.seats) {
      const d = Math.hypot(s.at.x - p.x, s.at.z - p.z) * (s.small ? 1.8 : 1)
      if (d < gap) {
        gap = d
        best = s
      }
    }
    return best
  }
  private update(dt: number, time: number) {
    if (this.on > 0.001 || this.group.visible) this.group.visible = this.on > 0.001
    for (const s of this.seats) {
      const u = s.mark.u
      u.uTime.value = time
      u.uOn.value = lerp(u.uOn.value, this.on * (s === this.aim ? 1.6 : 1), ease(5, dt))
      u.uFull.value = lerp(u.uFull.value, s.who ? 1 : s === this.aim && !s.small ? 0.5 : 0, ease(6, dt))
      u.uPulse.value *= Math.exp(-dt * 1.7)
      u.uNo.value *= Math.exp(-dt * 5)
    }
  }
  /** Make yourself comfortable. */
  *sit(p: Place, s: Seat): Beat {
    s.who = p
    const g = this.d.game,
      e = this.d.sound?.engine
    const from = p.position.clone()
    // Facing everybody, if there is only one of you.
    p.hold = s.small ? 0 : 0.445
    yield over(0.32, (k) => {
      p.position.lerpVectors(from, s.at, k * k * (3 - 2 * k))
      p.position.y += Math.sin(k * Math.PI) * 1.4
    })
    p.position.copy(s.at)
    g.save.moved[p.id] = s.at.toArray()
    g.keep()
    p.living.squash.kick(3.4)
    s.mark.u.uPulse.value = 1
    e?.play('tom', { gain: 0.6, rate: 0.7, bus: 'effects', room: 0.4 })
    e?.play('wood', { gain: 0.4, rate: 0.6, bus: 'effects' })
    const n = first[p.id as Singer]
    e?.play(s.small ? 'hum' : 'aah', {
      note: n,
      gain: 0.3,
      len: 1.2,
      attack: 0.06,
      release: 0.6,
      bus: 'things',
      room: 0.7,
    })
    e?.play('harp', { note: n + 12, gain: 0.35, bus: 'things', room: 0.6 })
    burst(p, v.set(0, 0.5, 0.9), {
      kind: ['star', 'sparkle'],
      n: 16,
      colour: party,
      size: 0.12,
      speed: 1.4,
      up: 0.6,
      life: 1,
      drag: 1.4,
    })
    p.living.face.express('delight')
  }
}

// ---------------------------------------------------------------- everybody

/** Everything the last act needs, however the player got here. */
export function gather(d: Director, c: Company): Row {
  const g = d.game
  g.rig.overview = true
  g.power = 3
  for (const id of five) d.ui?.known.add(id)
  d.ui?.show('map', 'guide', 'photo', 'options')
  g.sew()
  const row = (c.row ??= new Row(d))
  if (d.flag('inline'))
    for (const [i, id] of five.entries()) {
      const p = d.place(id)
      const s = row.seats.slice(0, 5).find((s) => s.at.distanceTo(p.position) < 1) ?? row.seats[i]
      if (s.who !== p) skip(p, 0.445)
      s.who = p
      p.position.copy(s.at)
      row.on = 1
    }
  if (d.flag('home')) {
    const p = d.place('mo')
    row.front.who = p
    p.position.copy(FRONT)
    p.secret = false
    p.living.view.root.visible = true
    d.ui?.known.add('mo')
    names.M = 'Mo'
    d.talk.radio = false
  }
  return row
}

export function* line(d: Director, c: Company): Beat {
  const g = d.game
  yield () => five.every((id) => g.places.has(id)) && g.places.has('mo')
  const row = gather(d, c)
  const mayVisit = g.mayVisit
  g.mayVisit = (p) => {
    p.living.squash.kick(1)
    return false
  }
  yield d.once('inline', () => lineUp(d, row))
  gather(d, c)
  yield d.once('hole', () => hole(d, row))
  yield d.once('found', () => search(d, c, row))
  g.mayVisit = mayVisit
}

function* lineUp(d: Director, row: Row): Beat {
  const g = d.game,
    rig = g.rig
  const all = five.map((id) => d.place(id))
  d.talk.scene++
  d.music('space', 0.45)
  if (!rig.isWide) rig.stepBack()
  const wide = { c: rig.wide.centre.clone(), dist: rig.wide.dist, pitch: rig.wide.pitch }
  d.runner.run(
    over(2.4, (k) => {
      const e = smooth(0, 1, k)
      rig.wide.centre.lerpVectors(wide.c, v.set(0, 0, -9), e)
      rig.wide.dist = lerp(wide.dist, 87, e)
      rig.wide.pitch = lerp(wide.pitch, 0.7, e)
      if (rig.isWide) rig.pitch.to = Math.max(rig.pitch.to, rig.wide.pitch)
    }),
  )
  yield 1.9
  yield d.say('z1')
  row.on = 1
  d.sound?.engine.play('harp', { note: 62, gain: 0.2, bus: 'things', room: 0.8 })
  for (const [i, s] of row.seats.entries()) {
    s.mark.u.uPulse.value = 0.9
    d.sound?.engine.play('pizz', {
      note: [62, 66, 69, 74, 78, 81][i],
      at: d.sound.engine.now + i * 0.12,
      gain: 0.22,
      bus: 'things',
      room: 0.5,
    })
  }
  for (const p of all) g.towable.add(p.id)
  g.onHaul = (p, to, dt) => {
    const home = row.seatOf(p)
    if (home) home.who = null
    // Round to the light, on the way.
    p.hold = 0.445
    const s = row.near(to)
    if (s?.small) {
      // Much too small for anybody here.
      if (row.aim !== s) {
        s.mark.u.uNo.value = 1
        p.living.squash.kick(1.5)
        d.sound?.engine.play('wood', { gain: 0.3, rate: 1.5, bus: 'effects' })
        d.sound?.engine.play('wood', { gain: 0.3, rate: 1.2, bus: 'effects', at: d.sound.engine.now + 0.1 })
      }
    }
    row.aim = s
    const goal = v.copy(s && !s.who && !s.small ? s.at : to)
    goal.y = s && !s.who && !s.small ? 1.4 : 3
    // Over the top of anybody in the way, and never through the sun.
    for (const q of all) {
      if (q === p) continue
      const gap = Math.hypot(q.position.x - p.position.x, q.position.z - p.position.z)
      const sum = q.living.size + p.living.size
      goal.y = Math.max(goal.y, sum * 1.02 * smooth(sum * 1.05, sum * 0.5, gap))
    }
    const r = Math.hypot(goal.x, goal.z),
      min = 8.2 + p.living.size
    if (r < min) goal.multiplyScalar(min / Math.max(r, 0.01)).setY(goal.y)
    p.position.lerp(goal, ease(7, dt))
    p.living.face.express('surprise')
    for (const q of all)
      if (q !== p && row.seatOf(q)) {
        q.living.face.looking = true
        q.living.face.lookAt.copy(p.position)
      }
  }
  let placed = 0
  const extra: Partial<Record<Singer, string>> = { honey: 'z2', lagoon: 'z3' }
  const off = g.on('tow', ({ id, held }) => {
    const p = d.place(id)
    if (held) return
    const s = row.aim
    row.aim = null
    if (s && !s.who && !s.small) {
      d.runner.run(row.sit(p, s))
      const say = extra[id as Singer]
      if (say) {
        delete extra[id as Singer]
        d.runner.run(
          (function* (): Beat {
            yield 0.7
            yield () => !d.talk.now
            yield d.say(say)
          })(),
        )
      }
    } else d.runner.run(over(0.7, (k) => void (p.position.y = lerp(p.position.y, 0, k))))
  })
  let next = 0
  yield d.ask({
    who: 'B',
    text: 'everybody in a line',
    of: 5,
    have: () => (placed = row.seats.filter((s) => s.who && !s.small).length),
    done: () => placed === 5 && !g.hand.tow && !d.talk.now,
    hints: [
      [
        'Point at somebody, hold, and carry them round to a ring of stitches.',
        'Put a finger on somebody, and carry them round to a ring of stitches.',
      ],
      'Everybody goes round the back of the sun, in the rings. Any order will do.',
    ],
    spot: () => row.seats.find((s) => !s.who && !s.small)?.at.clone() ?? null,
    solve: () => {
      const p = all.find((p) => !row.seatOf(p)),
        s = row.seats[[2, 0, 4, 1, 3][next]]
      if (!p || !s || s.who) return
      next++
      row.aim = s
      p.position.copy(s.at).setY(2)
      g.emit('tow', { id: p.id, held: false })
    },
  })
  off()
  g.onHaul = null
  for (const p of all) g.towable.delete(p.id)
  yield 0.5
  // Left to right, one note each. And then there is one more ring.
  const e = d.sound?.engine
  for (const [i, s] of row.seats.entries()) {
    if (s.small) {
      yield 0.25
      s.mark.u.uPulse.value = 0.7
      e?.play('wood', { gain: 0.16, rate: 2.1, bus: 'effects', room: 0.6 })
      break
    }
    s.mark.u.uPulse.value = 1
    s.who!.living.squash.kick(-1.6)
    s.who!.living.hop.kick(2)
    s.who!.living.face.jolt('open', 7)
    e?.play('aah', {
      note: [62, 66, 69, 74, 78][i],
      gain: 0.3,
      len: 0.9,
      attack: 0.04,
      release: 0.5,
      bus: 'things',
      room: 0.7,
      pan: (i - 2) * 0.35,
    })
    e?.play('harp', {
      note: [62, 66, 69, 74, 78][i],
      gain: 0.3,
      bus: 'things',
      room: 0.6,
      pan: (i - 2) * 0.35,
    })
    yield 0.24
  }
  yield 1.6
  for (const p of all) p.living.face.looking = false
  d.talk.scene--
}

// ---------------------------------------------------------------- the song, with a hole in it

/** The band changes hands with the tune. */
const bands = [['bram', 0.62], ['lagoon', 0.6], ['honey', 0.75], ['frost', 0.62], ['rose', 0.7]] as const // prettier-ignore

export function* hole(d: Director, row: Row): Beat {
  const g = d.game
  const P = (id: Singer) => d.place(id)
  yield d.film(function* (crane) {
    for (const id of five) joins(d, id, 1)
    d.choir.resting.clear()
    crane.go(pose([0, 27, 31], [0, 0.5, -20], 42), 2.6)
    // The stitches would only get in the way.
    row.on = 0.55
    d.music('bram', 0.62)
    yield d.cue(0, 1.1, 2)
    const bar = (n: number) => d.bar(n)
    g.aurora.to = 0.34
    yield bar(-0.03)
    d.swell(1.6, BAR * 11)
    /** A picture for everybody who sings, on their first word. It stays where it is, and leans in. */
    const on = (id: Singer, yaw: number, pitch: number) => {
      d.choir.front = id
      crane.cut(around(P(id), { yaw, pitch, dist: 3.45, aim: [0, -0.3, 0] }, { dist: 3.05 }, BAR * 2.2))
    }
    const watch = (id: Singer) => {
      for (const q of five) {
        const f = P(q).living.face
        f.looking = q !== id
        f.lookAt.copy(P(id).position)
      }
    }
    on('bram', 0.12, 0.06)
    watch('bram')
    yield bar(1)
    d.music(...bands[1])
    yield bar(1.97)
    on('lagoon', -0.12, 0.03)
    watch('lagoon')
    g.aurora.to = 0.42
    yield bar(3)
    d.music(...bands[2])
    yield bar(3.97)
    on('honey', 0.1, -0.02)
    watch('honey')
    g.aurora.to = 0.5
    yield bar(5)
    d.music(...bands[3])
    yield bar(5.97)
    on('frost', 0, -0.05)
    watch('frost')
    g.aurora.to = 0.58
    yield bar(7)
    d.music(...bands[4])
    yield bar(7.97)
    on('rose', 0.13, 0.04)
    watch('rose')
    yield bar(9.2)
    // Out, and out, as she goes up.
    crane.go(pose([0, 27, 31], [0, 0.5, -20], 43), 3.6)
    d.choir.front = 'all'
    g.aurora.to = 0.78
    yield bar(11.6)
    crane.cut(pose([1.3, 5.8, -7.4], [0, 0.2, -19], 46))
    crane.go(pose([1, 5.1, -9.2], [0, 0.2, -19], 46), BAR * 3)
    // Where somebody would be.
    for (const q of five) {
      const f = P(q).living.face
      f.looking = true
      f.lookAt.copy(FRONT)
    }
    d.music('space', 0.1)
    d.energy(0.1)
    yield bar(12)
    for (const [note, beat, len] of [
      [67, 0, 1.5],
      [71, 1.5, 2],
      [70, 4, 2.6],
    ] as const)
      // prettier-ignore
      d.runner.run(
        (function* (): Beat {
          yield bar(12 + beat / 4)
          row.front.mark.u.uPulse.value = 1
          d.sound?.engine.play('hum', { note, len: len * BEAT, attack: 0.08, release: 0.3, gain: 0.17, bus: 'voices', room: 0.95, bright: 420, dark: 1700 })
        })(),
      )
    yield bar(13)
    g.aurora.to = 0.26
    yield bar(13.75)
    d.music('silence')
    yield bar(14.6)
    // Nobody.
    d.sound?.engine.play('wood', { gain: 0.2, rate: 0.9, bus: 'effects', room: 0.9 })
    for (const q of five) P(q).living.face.express('worried')
    yield 1.2
    const all = (f: (p: Place) => void) => five.forEach((q) => f(P(q)))
    all((p) => (p.living.face.looking = false))
    crane.cut(close(P('bram'), { dist: 3.1, side: 0.5 }))
    P('bram').living.face.looking = true
    P('bram').living.face.lookAt.copy(FRONT)
    yield 0.5
    yield d.say('z4')
    yield 0.4
    crane.cut(close(P('lagoon'), { dist: 3, side: -0.4 }))
    yield 0.3
    yield d.say('z5')
    crane.cut(close(P('frost'), { dist: 3, up: -0.1 }))
    yield 0.8
    yield d.say('z6')
    yield 0.7
    crane.cut(close(P('honey'), { dist: 3.1, side: 0.35 }))
    yield d.say('z7')
    crane.cut(close(P('rose'), { dist: 3.1, side: -0.35 }))
    yield 0.2
    yield d.say('z8')
    yield 0.4
    crane.cut(close(P('bram'), { dist: 3.3, side: 0.2, up: 0.1 }))
    crane.go(pose([0, 30, 40], [0, -2, -16], 44), 9)
    all((p) => {
      p.living.face.looking = true
      p.living.face.lookAt.set(0, 14, 90)
    })
    yield d.say('z9')
    // Only one person can hear all this, and she is not in the picture.
    yield 1.2
    yield deadAir(d, crane)
    crane.cut(close(P('bram'), { dist: 3.2, side: 0.4 }))
    P('bram').living.face.express('curious')
    P('bram').living.face.lookAt.set(60, 6, -70)
    yield 0.5
    yield d.say('z13')
    crane.cut(close(P('frost'), { dist: 3.1, up: -0.1 }))
    all((p) => p.living.face.lookAt.set(60, 6, -70))
    yield 0.5
    yield d.say('z14')
    yield 0.6
    all((p) => (p.living.face.looking = false))
    if (!g.rig.isWide) {
      g.rig.stepBack()
      g.rig.zoom.set(1)
      g.rig.pitch.set(g.rig.wide.pitch)
    }
  })
}

/** "I've got another call." */
function* deadAir(d: Director, crane: Crane): Beat {
  const g = d.game,
    s = g.saucer,
    e = d.sound?.engine
  const here = new T.Vector3(5, 13, -13)
  s.group.visible = true
  s.radius = 1
  s.snap = true
  const cam = new T.Vector3(3.9, 13.5, -8.1),
    to = new T.Vector3(5, 13.2, -13),
    b = s.pilot
  let k = 0
  s.pilot.stop()
  s.pilot.turned = true
  const hover = d.runner.run((dt) => {
    k += dt
    s.radius = 1
    s.update(
      dt,
      g.time,
      v.copy(here).setY(here.y + Math.sin(g.time * 1.4) * 0.05),
      new T.Vector3(0, 1, 0),
      w.copy(cam).sub(here).setY(0).normalize().clone(),
      null,
      1,
      8,
    )
    return false
  })
  crane.loose = 0.3
  crane.cut(() => ({
    at: cam,
    to,
    fov: 29 - 0.45 * Math.min(k, 14),
    aperture: 0.04,
    focus: cam.distanceTo(here) - 0.4,
  }))
  b.do('phone', { seconds: 3.6 })
  yield 0.7
  yield d.say('z10')
  // Click.
  e?.play('wood', { gain: 0.5, rate: 1.9, bus: 'effects' })
  e?.whoosh({ from: 3400, to: 2600, time: 1.7, gain: 0.12, attack: 0.02, q: 0.4 })
  e?.tone({ from: 440, to: 436, time: 1.5, type: 'sine', gain: 0.03 })
  d.talk.onAir = false
  yield 0.45
  b.stop()
  b.temper = 'worried'
  b.peek(new T.Vector3(1, 13.6, -11), 0.6)
  yield 0.7
  b.peek(new T.Vector3(9.5, 13.4, -10), 0.7)
  yield 0.8
  // Did you do that?
  b.peek(cam, 2.1)
  yield 0.35
  d.sound?.beep('ask')
  b.do('shrug')
  yield 1.65
  // There it is again.
  const mo = new T.Vector3(12, 14.4, -9.5)
  for (const [i, [note, wait]] of (
    [
      [67, 0.94],
      [71, 1.55],
      [70, 1.5],
    ] as const
  ).entries()) {
    e?.play('hum', {
      note,
      len: wait * 0.95,
      attack: 0.08,
      release: 0.2,
      gain: 0.12,
      bus: 'voices',
      room: 1,
      bright: 420,
      dark: 1300,
      pan: 0.6,
    })
    if (i === 0) b.temper = 'awe'
    if (i === 1) b.do('hush', { seconds: 2.4 })
    b.peek(i === 1 ? cam : mo, wait + 0.3)
    yield wait
  }
  b.stop()
  b.turned = false
  b.temper = 'calm'
  hover.stop()
  s.group.visible = false
}

// ---------------------------------------------------------------- after a tune

export const tune = [[67, 0, 1.5], [71, 1.5, 2], [70, 4, 2.6]] as const // prettier-ignore

function* search(d: Director, c: Company, row: Row): Beat {
  const g = d.game,
    rig = g.rig
  const mo = d.place('mo')
  mo.living.view.root.visible = true
  mo.living.face.express('sad')
  void c.fleet
  void c.peg()
  g.grand = 1
  d.music('silence')
  rig.locked = false
  if (!rig.isWide) {
    rig.stepBack()
    rig.zoom.set(1)
    rig.pitch.set(rig.wide.pitch)
  }
  // Seen from any higher up, the light is right behind the buttons on a phone that is lying on its side.
  rig.pitch.to = 0.44
  for (const id of five) {
    const f = d.place(id).living.face
    f.looking = true
    f.lookAt.copy(mo.position)
    f.express('curious')
  }
  const light = new Beacon()
  light.position.copy(mo.position)
  g.stage.scene.add(light)
  light.u.uOn.value = 0.001
  let found = false,
    near = 0
  g.hand.onTap = () => {
    if (near > 0.72) found = true
  }
  const listen = d.runner.run((dt) => {
    light.u.uAspect.value = g.stage.camera.aspect
    light.u.uOn.value = lerp(light.u.uOn.value, 1, ease(1, dt))
    light.u.uBlink.value *= Math.exp(-dt * 2.4)
    light.u.uRing.value += dt * 0.9
    const s = g.stage.project(mo.position, v),
      { aspect } = g.stage.camera
    // Compared to the short side of the screen, whichever that is.
    const gap =
      s.z < 0
        ? 9
        : Math.hypot((s.x * 2 - 1 - g.input.pointer.x) * aspect, s.y * 2 - 1 - g.input.pointer.y) /
          Math.min(1, aspect)
    near = smooth(1.5, 0.08, gap)
    return false
  })
  const humming = d.runner.run(
    (function* (): Beat {
      for (;;) {
        for (const [i, [note, beat, len]] of tune.entries()) {
          if (i) yield (beat - tune[i - 1][1]) * BEAT
          light.u.uBlink.value = 1
          light.u.uRing.value = 0
          const s = g.stage.project(mo.position, v)
          d.sound?.engine.play('hum', {
            note,
            len: len * BEAT,
            attack: 0.07,
            release: 0.2,
            gain: 0.07 + 0.3 * near,
            bus: 'voices',
            room: lerp(1, 0.4, near),
            bright: 380,
            dark: lerp(900, 3000, near * near),
            pan: clamp((s.x * 2 - 1) * 0.9, -0.9, 0.9),
          })
        }
        yield 3.4 * BEAT
      }
    })(),
  )
  yield d.ask({
    who: 'B',
    text: 'you to follow the humming',
    done: () => found,
    hints: [
      [
        'Move about. It gets louder when you are pointing the right way.',
        'Move a finger about. It gets louder when you are pointing the right way.',
      ],
      'There is a very small light, a long way out. Turn the map if you cannot see it.',
      [
        'Out past Rose’s old corner, top right. Point at the light, and click.',
        'Out past Rose’s old corner, top right. Tap the light.',
        'Out past Rose’s old corner, top right. Point at the light, and press A.',
      ],
    ],
    solve: () => (found = true),
  })
  g.hand.onTap = null
  listen.stop()
  humming.stop()
  d.sound?.beep('ooh')
  d.runner.run(
    over(1.5, (k) => {
      light.u.uOn.value = 1 - k
      if (k >= 1) {
        g.stage.scene.remove(light)
        light.dispose()
      }
    }),
  )
  row.on = 0.5
  yield flight(d, c)
}

// ---------------------------------------------------------------- the long way out

/** Past everything that anybody ever dropped. */
const road: Key[] = [
  { t: 3.2, at: [6.8, 8.6, -27], to: [0, 6, -52], fov: 46 },
  { t: 6.4, at: [0, 9, -45], to: [-30, 5, -74], fov: 50 },
  { t: 10, at: [-19, 8, -60], to: [-55, 2, -92], fov: 50 },
  { t: 13.6, at: [-36.5, 5, -74], to: [-55, 0, -92], fov: 52 },
  { t: 17, at: [-47.5, -1, -84.5], to: [-51, -7, -102], fov: 56 },
  { t: 20, at: [-41, -7.5, -98], to: [-29, -9, -118], fov: 52 },
  { t: 23.4, at: [-28.5, -6.5, -110.5], to: [-16, -14, -119], fov: 52 },
  { t: 26.6, at: [-16, -11.5, -117], to: [2, -28, -113], fov: 52 },
  { t: 30, at: [-1.5, -16.6, -116.4], to: [16, -24, -113], fov: 56 },
  { t: 33.4, at: [15, -13.5, -118], to: [38, -14, -122], fov: 50 },
  { t: 36.4, at: [30.5, -8.6, -112.5], to: [46, -9, -114], fov: 50 },
  { t: 39.6, at: [47, -2, -105], to: [63, 1.5, -86], fov: 50 },
  { t: 42.6, at: [61.5, 3.4, -99.5], to: [66, 2.8, -85], fov: 50 },
  { t: 46, at: [70.6, 5.4, -92.6], to: [62.6, 3, -79.5], fov: 46 },
  { t: 50.5, at: [66.6, 4.5, -84.4], to: [62, 3.75, -78], fov: 40 },
  { t: 55, at: [63.35, 4.2, -79.85], to: [62, 3.98, -78], fov: 34 },
]

function* flight(d: Director, c: Company): Beat {
  const g = d.game,
    s = g.saucer,
    e = d.sound?.engine
  const pk = g.sew(),
    L = pk.light
  pk.far(true)
  const cam = g.stage.camera
  const m = film()
  const track = new Track([
    {
      t: 0,
      at: cam.position.toArray(),
      to: g.rig.centre.toArray() as [number, number, number],
      fov: cam.fov,
    },
    ...road,
  ])
  track.sample(0, m)
  d.talk.scene++
  g.rig.locked = true
  g.hand.enabled = false
  g.rig.film = m
  g.grand = 1
  s.away = true
  s.alone = true
  const torch = new Torch(L, { A: 500, AA: 900, AAA: 1500, AAAA: 2400, AAAAA: 4000 }[g.tier.crowd])
  g.stage.scene.add(torch.group)
  const drill = lost(d)
  let t = 0,
    ping = 99,
    spoke = -9,
    lit = 0
  const near = () => smooth(8, 53, t)
  const call = () => {
    if (t < 3 || g.time - spoke < 0.55) return
    spoke = g.time
    ping = 0
    L.uPing.value.set(s.position.x, s.position.y, s.position.z, 0)
    d.sound?.beep('ask')
    // It comes back a few times, from further and further away.
    for (let i = 1; i < 5; i++) {
      const w8 = 0.42 * i + 0.05
      e?.tone({
        from: 640 - i * 6,
        to: 1150 - i * 14,
        time: 0.18,
        at: e.now + w8 + 0.1,
        type: 'triangle',
        gain: 0.07 * 0.55 ** i,
        room: 1,
        pan: i % 2 ? 0.7 : -0.7,
        dark: 2600 - i * 420,
      })
    }
  }
  g.hand.onTap = call
  const beacon = new Beacon()
  beacon.position.copy(d.place('mo').position)
  g.stage.scene.add(beacon)
  const humming = d.runner.run(
    (function* (): Beat {
      yield 2.5
      for (;;) {
        for (const [i, [note, beat, len]] of tune.entries()) {
          if (i) yield (beat - tune[i - 1][1]) * BEAT
          beacon.u.uBlink.value = 1
          beacon.u.uRing.value = 0
          const q = g.stage.project(beacon.position, v)
          const k = near()
          e?.play('hum', {
            note,
            len: len * BEAT,
            attack: 0.07,
            release: 0.2,
            gain: 0.09 + 0.25 * k * k,
            bus: 'voices',
            room: lerp(1, 0.25, k),
            bright: lerp(420, 160, k),
            dark: lerp(1000, 5000, k * k),
            pan: q.z > 0 ? clamp((q.x * 2 - 1) * 0.8, -0.8, 0.8) : -0.5,
          })
        }
        yield 3.4 * BEAT
        // Nearer, somebody is typing.
        if (t > 40)
          for (let i = 0; i < 9; i++)
            e?.play('claves', {
              at: e.now + i * 0.13 + (i % 3) * 0.03,
              gain: 0.03 + 0.07 * smooth(40, 58, t),
              rate: 1.6 + 0.2 * (i % 2),
              bus: 'effects',
              room: 0.4,
            })
      }
    })(),
  )
  const start = cam.position.clone()
  const size0 = s.radius
  s.group.visible = true
  const F = new T.Vector3(),
    X = new T.Vector3(),
    U = new T.Vector3(),
    goal = new T.Vector3(),
    ahead = new T.Vector3()
  const lean = new T.Vector2()
  let last = 0
  yield (dt) => {
    t += dt
    track.sample(t, m)
    // Follow the pointer, a little.
    lean.lerp(g.input.pointer, ease(3, dt))
    F.copy(m.to).sub(m.at).normalize()
    X.crossVectors(F, U.set(0, 1, 0)).normalize()
    U.crossVectors(X, F)
    const reach = m.at.distanceTo(m.to)
    m.to.addScaledVector(X, lean.x * reach * 0.16).addScaledVector(U, lean.y * reach * 0.1)
    F.copy(m.to).sub(m.at).normalize()
    X.crossVectors(F, U.set(0, 1, 0)).normalize()
    U.crossVectors(X, F)
    m.at.addScaledVector(U, wander(t * 0.5, 4) * 0.05).addScaledVector(X, wander(t * 0.45, 7) * 0.05)
    // Out in front, small, with its lamp on.
    const k = smooth(0, 3.4, t),
      late = smooth(43, 53, t)
    const D = lerp(lerp(start.length() * 0.5, 1.25, k), 0.72, late)
    const half = Math.tan((m.fov * Math.PI) / 360) * D
    goal.copy(m.at).addScaledVector(F, D).addScaledVector(X, clamp(g.input.pointer.x, -0.9, 0.9) * half * cam.aspect * 0.55).addScaledVector(U, (clamp(g.input.pointer.y, -0.8, 0.8) * 0.5 - 0.22) * half) // prettier-ignore
    s.radius = lerp(lerp(size0, 0.085, k), 0.036, late)
    ahead
      .copy(F)
      .addScaledVector(X, lean.x * 0.42)
      .addScaledVector(U, lean.y * 0.3 - 0.02)
      .normalize()
    // Stay with the camera; only the steering is springy.
    s.position.add(w.copy(m.at).sub(prev.lengthSq() ? prev : m.at))
    prev.copy(m.at)
    s.update(
      dt,
      g.time,
      goal,
      U.clone(),
      ahead.clone().addScaledVector(U, -ahead.dot(U)).normalize(),
      null,
      1,
      lerp(3, 9, k),
    )
    lit = lerp(lit, smooth(4, 8, t) * (1 - 0.6 * late), ease(2, dt))
    L.uLamp.value.w = lit * 3
    L.uLampReach.value = lerp(15, 7, late)
    torch.aim(s.position, ahead, s.radius, lit, g.stage.height)
    ping += dt
    L.uPing.value.w = ping * 26
    L.uPinged.value = Math.exp(-ping * 0.85) * 1.9 * smooth(0, 0.08, ping)
    if (L.uPinged.value < 0.004) L.uPinged.value = 0
    beacon.u.uAspect.value = cam.aspect
    beacon.u.uOn.value = smooth(1, 4, t) * (1 - smooth(40, 46, t))
    beacon.u.uBlink.value *= Math.exp(-dt * 2.4)
    beacon.u.uRing.value += dt * 0.9
    drill.update(g.time)
    // The first few times, somebody has to think of it.
    if (t > 11 && t < 44 && g.time - spoke > (spoke < 0 ? 0 : 9)) call()
    for (const [when, f] of passing) if (last < when && t >= when) f(d)
    // She is as small as she really is, from here on.
    if (last < 8 && t >= 8) g.rig.jump(d.place('mo'), { yaw: 3 })
    last = t
    g.aurora.to = lerp(0.28, 0.2, smooth(4, 20, t))
    return t >= track.time
  }
  g.hand.onTap = null
  humming.stop()
  g.stage.scene.remove(torch.group, beacon, drill.group)
  torch.dispose()
  beacon.dispose()
  L.uLamp.value.w = 0
  L.uPinged.value = 0
  s.alone = false
  s.away = false
  prev.set(0, 0, 0)
  void c
  g.rig.film = null
  d.talk.scene--
  g.rig.locked = false
  g.hand.enabled = true
}
const prev = new T.Vector3()
/** Things that go past have a sound. */
const passing: [number, (d: Director) => void][] = [
  [3, (d) => d.sound?.engine.whoosh({ from: 200, to: 900, time: 2.4, gain: 0.22, attack: 1, room: 0.8 })],
  [15.6, (d) => d.sound?.engine.play('gong', { gain: 0.16, bus: 'effects', room: 1, rate: 0.6 })],
  [
    21,
    (d) =>
      [0, 1, 2, 3, 4].forEach((i) =>
        d.sound?.engine.play('pizz', {
          note: 50 + i * 5,
          at: d.sound.engine.now + i * 0.21,
          gain: 0.12,
          bus: 'effects',
          room: 0.8,
        }),
      ),
  ],
  [
    28.5,
    (d) =>
      [0, 1, 2, 3, 4, 5, 6].forEach((i) =>
        d.sound?.engine.play('wood', {
          at: d.sound.engine.now + i * 0.17 + Math.random() * 0.1,
          gain: 0.12,
          rate: 0.7 + Math.random() * 0.6,
          bus: 'effects',
          room: 0.7,
          pan: Math.random() * 1.4 - 0.7,
        }),
      ),
  ],
  [34, (d) => d.sound?.engine.play('bells', { gain: 0.09, bus: 'effects', room: 1, rate: 0.7 })],
  [41, (d) => d.sound?.engine.whoosh({ from: 160, to: 420, time: 2, gain: 0.2, attack: 0.8, room: 0.9 })],
]

/** It is always a drill. */
function lost(d: Director) {
  const g = d.game
  const m = toyMaterial(
    g.saucer.light,
    { ...g.tier.defines, SUN_SHADOWS: 0 },
    { doubleSide: true, name: 'Lost' },
  )
  m.uniforms.uLift.value = 0.5
  const mesh = new T.Mesh(geometryOf('drill'), m)
  mesh.scale.setScalar(0.42)
  const group = new T.Group()
  group.add(mesh)
  group.position.set(-24.4, -8.1, -112.6)
  g.stage.scene.add(group)
  return {
    group,
    update(time: number) {
      group.rotation.set(time * 0.31 + 1, time * 0.5, 0.4)
    },
  }
}
