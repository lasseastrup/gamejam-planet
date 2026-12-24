/** Rose: asleep. Definitely asleep. */
import * as T from 'three'
import { BAR, BEAT } from '../core/clock'
import { clamp, drip, ease, lerp, mod, out, smooth, TAU } from '../core/util'
import { burst, party } from '../play/effects'
import type { Mod } from '../play/catalog'
import { skip } from '../play/day'
import type { Place } from '../play/place'
import type { Shot } from '../play/rig'
import type { Thing } from '../play/thing'
import type { PlanetId } from '../world/cast'
import { fromLonLat } from '../world/sculpt'
import { meanwhile, you } from './beep'
import { joins, spotOn } from './bram'
import type { Company } from './company'
import { DAY, portrait, type Director } from './director'
import { over, race, type Beat } from './runner'

const v = new T.Vector3(),
  w = new T.Vector3()

export function* rose(d: Director, c: Company): Beat {
  const g = d.game,
    p = d.place('rose'),
    L = p.living,
    f = L.face
  d.talk.rest.R = d.flag('gifts') ? 'happy' : d.flag('peek') ? 'sad' : 'asleep'

  // ---- fast asleep
  yield d.once('peek', function* () {
    d.music('rose', 0.12)
    f.snap('asleep')
    yield d.here('rose')
    d.daylight(p)
    d.ui?.arrive('Rosewood', 'Do not disturb', L.who.colour)
    let doze = d.runner.run(snore(d, p))
    yield 1.9
    yield d.say('r1')
    yield 0.7
    const b = g.saucer.pilot,
      e = d.sound?.engine
    // It is behind you.
    yield meanwhile(
      d,
      p,
      function* () {
        yield 0.5
        const doubts = d.runner.run(d.say('r2'))
        b.do('think', { seconds: 2.4 })
        yield 1.1
        doze.stop()
        f.asleep = false
        f.express('curious')
        f.looking = true
        f.lookAt.copy(g.saucer.position)
        e?.play('pizz', { note: 86, gain: 0.16, bus: 'effects', room: 0.6 })
        e?.play('pizz', { note: 90, gain: 0.13, bus: 'effects', room: 0.6, at: e.now + 0.13 })
        yield () => doubts.done
        yield 0.35
        you(d, 0.7)
        yield 0.85
        b.turned = false
        yield 0.17
        f.express('asleep')
        f.asleep = true
        f.looking = false
        e?.play('wood', { gain: 0.18, rate: 2.2, bus: 'effects' })
        yield 0.75
        f.jolt('browL', 4)
        f.jolt('browR', 4)
        yield d.say('r3')
        b.turned = true
        b.do('stare', { seconds: 2 })
        yield 1.5
      },
      { side: 0, yaw: 0.1 },
    )
    doze = d.runner.run(snore(d, p))
    yield d.say('r4')
    yield peek(d, p)
    doze.stop()
    d.talk.rest.R = 'cross'
    // Red-handed.
    d.sound?.score.cut()
    d.sound?.engine.play('ratchet', { gain: 0.35, bus: 'effects', rate: 2 })
    f.asleep = false
    yield d.scene(
      p,
      { dist: 2.95, pitch: 0.03 },
      (function* () {
        f.snap('shock')
        L.hop.kick(3)
        yield 1.35
        yield d.say('r5')
        d.music('rose', 0.16)
        yield 0.3
        yield d.say('r6')
        yield 0.5
        f.looking = true
        f.lookAt.copy(L.ground.localToWorld(v.set(-2.4, 0.2, 2)))
        yield d.say('r7')
        d.talk.rest.R = 'sad'
        yield 0.4
        // The light goes, the way it did.
        const going = d.runner.run(over(4.5, (k) => void (L.dim = 0.8 * smooth(0, 1, k))))
        g.rig.frame({ dist: 2.6, fov: 34, pace: 0.24 })
        try {
          yield d.say('r8')
          yield 0.6
        } finally {
          going.stop()
          L.dim = 0
        }
        // The two of them, at the end of the day. It happens again while she tells it.
        d.cut(p, { yaw: -1.2, pitch: 0.03, dist: 3.5, fov: 46, shift: [-0.42, -0.03] }, 0.765, false)
        g.rig.frame({ dist: 3.8, pace: 0.2 })
        f.looking = true
        f.lookAt.copy(g.sun.position)
        const was = g.aurora.to
        g.aurora.to = 0.02
        yield 0.5
        yield d.say('r9')
        yield 1.1
        yield d.say('r10')
        yield 0.9
        f.looking = false
        skip(p, 0.62)
        const b = g.saucer.pilot
        yield meanwhile(
          d,
          p,
          function* () {
            b.temper = 'sad'
            yield 0.8
            b.do('heart', { seconds: 3.4 })
            yield d.say('r11')
            b.blink()
            yield 0.7
          },
          { side: -0.12, yaw: -0.14 },
        )
        b.temper = 'calm'
        g.aurora.to = was
        g.rig.cut({ ...portrait, yaw: 0.1, dist: 2.75, fov: 34 })
        g.rig.frame({ dist: 2.6, pace: 0.24 })
        yield 0.4
        yield d.say('r12')
        yield 0.8
      })(),
      { light: 'day' },
    )
  })
  c.manners.up.add('rose')

  // ---- special delivery
  yield d.once('gifts', function* () {
    yield 0.5
    yield d.say('r24')
    if (d.sound)
      for (let i = 0; i < 7; i++)
        d.sound.engine.play('wood', {
          at: d.sound.engine.now + i * 0.13,
          gain: 0.25,
          rate: 1.6 + 0.13 * ((i * 5) % 7),
          bus: 'effects',
        })
    yield 1
    yield post(d, c)
    yield d.scene(
      p,
      { dist: 2.75, pitch: 0.05, pace: 0.7 },
      (function* () {
        f.express('tender')
        yield 1.1
        d.runner.run(tears(p))
        yield d.say('r18')
        yield 1.2
      })(),
    )
    d.talk.rest.R = 'happy'
    d.energy(0.4)
  })
  d.talk.rest.R = 'happy'
  c.life.stocked.add('rose')

  // ---- what went wrong
  yield d.once('frog', function* () {
    yield 1.6
    let frog!: Thing
    yield d.scene(
      p,
      { dist: 2.95, pitch: 0.04 },
      (function* () {
        yield d.say('r29')
        d.energy(0.22)
        const b = g.saucer.pilot
        yield meanwhile(
          d,
          p,
          function* () {
            f.express('shy')
            b.do('nods', { then: 'heart' })
            yield d.cue(8, 2.9, 2)
            f.express('worried', { lid: -0.2 })
          },
          { side: -0.2, yaw: -0.24, dist: 2.95, low: 0.26 },
        )
        g.rig.cut({ yaw: 0, dist: 2.95, pitch: 0.04, fov: 34 })
        f.express('tender')
        yield () => d.sofar >= -0.8
        d.choir.resting.clear()
        joins(d, 'rose', 1)
        g.rig.frame({ dist: 2.45, fov: 32, pace: 0.34 })
        // As far as "all".
        yield 0.8 + BEAT * 7.95
        d.sound?.score.cut()
        d.choir.stop('rose')
        d.choir.resting.add('rose')
        const e = d.sound?.engine
        e?.play('ribbit', { gain: 1.1, note: 57, bus: 'effects', room: 0.75 })
        e?.play('violin', { note: 93, gain: 0.3, bus: 'effects', len: 0.22, room: 0.8 })
        f.jolt('open', 11)
        f.jolt('wide', 7)
        L.hop.kick(5)
        g.rig.shake(0.3)
        g.rig.cut({ dist: 2.45, fov: 32 })
        yield 0.3
        f.express('shock')
        yield 2.1
        yield d.say('r30')
        yield 0.5
        yield d.say('r31')
        frog = lodger(p)
        f.express('worried')
        f.burden({ open: 0.95, wide: 0.1 })
        g.rig.frame({ dist: 2.2, aim: [0, -0.2, 0], pitch: 0, fov: 36, pace: 0.7 })
        yield d.say('r32')
        yield 0.5
        e?.play('ribbit', { gain: 0.6, note: 60, bus: 'effects', room: 0.5 })
        yield 0.6
        yield d.say('r33')
        const out_ = () => frog.state !== 'hung'
        yield d.ask({
          who: 'R',
          text: 'aaaaah',
          done: out_,
          hints: ['There is a frog in her throat.', 'Pick up the frog.'],
          spot: () => L.ground.localToWorld(v.copy(frog.pos)).clone(),
          solve: () => g.hand.take(frog, false),
        })
        f.burden({})
        d.sound?.pop(0, 0.5)
        d.sound?.score.flourish('small')
        frog.grow.to = 1.5
        f.express('shock')
        g.rig.frame({ dist: 2.9, aim: [0, 0, 0], pace: 0.9 })
        f.looking = true
        const watch = d.runner.run(() => (f.lookAt.copy(L.ground.localToWorld(v.copy(frog.pos))), false))
        yield 0.55
        yield d.say('r34')
        d.sound?.engine.play('ribbit', { gain: 0.5, note: 55, bus: 'effects', room: 0.2 })
        frog.hum(0.4)
        yield 0.7
        yield d.say('r35')
        frog.hum(0.5)
        d.sound?.engine.play('ribbit', { gain: 0.45, note: 53, bus: 'effects', room: 0.2 })
        yield 0.8
        watch.stop()
        f.looking = false
      })(),
      { hands: true, light: 'day' },
    )
    d.music('rose', 0.35)
    frog.solo = frog.mute = frog.fixed = false
    frog.grow.to = 1
    if (g.hand.held === frog) {
      let t = 0
      yield (dt) => {
        if (g.hand.held === frog && (t += dt) > 20) {
          g.hand.lose()
          frog.stand(p.dry(-0.8, -0.2))
          p.tune(frog)
        }
        return g.hand.held !== frog
      }
    }
  })

  // ---- the top one
  yield d.once('top', function* () {
    yield 1.4
    yield d.scene(p, { dist: 3.1, pitch: 0.05 }, high(d, p), { hands: true, free: false })
    yield d.scene(
      p,
      { dist: 3, pitch: 0.05 },
      (function* () {
        yield d.say('r20')
        yield 1.1
        // Everybody looks at the sun. The sun does nothing.
        d.sunward(p)
        f.express('worried')
        g.rig.frame({ dist: 3.9, pace: 0.25 })
        d.energy(0.12)
        yield 2.2
        yield d.say('r21')
        yield 1.4
        f.looking = false
      })(),
    )
  })
}

// ---------------------------------------------------------------- not asleep

/** Very loud, very regular breathing. */
function* snore(d: Director, p: Place): Beat {
  const f = p.living.who.face.nose
  for (;;) {
    yield 1.7
    if (!p.living.face.asleep || d.talk.now) continue
    p.living.face.jolt('nose', 2.6)
    p.living.squash.kick(-0.6)
    d.sound?.engine.whoosh({ from: 260, to: 120, time: 0.8, gain: 0.11, q: 3, attack: 0.3 })
    for (let i = 0; i < 3; i++) {
      v.set(...fromLonLat(0.05, f.y)).multiplyScalar(1.12)
      p.sparks.emit({
        at: v,
        vel: w.set(0.16 + i * 0.05, 0.2 + i * 0.07, 0.16),
        kind: 'z',
        colour: '#ffd7ea',
        size: 0.05 + i * 0.018,
        life: 2.4,
        delay: i * 0.28,
        drag: 0.5,
      })
    }
  }
}

/** She opens her eyes whenever you are not looking. Be quick. */
function* peek(d: Director, p: Place): Beat {
  const g = d.game,
    f = p.living.face
  let away = 0,
    open = false,
    shutting = -1,
    misses = 0,
    caught = false,
    robot = 0
  const shut = () => {
    open = false
    shutting = -1
    f.express('asleep')
    f.looking = false
    misses++
    d.sound?.engine.play('wood', { gain: 0.18, rate: 2.2, bus: 'effects' })
    if (misses > 1) d.talk.chat('r36', 9)
  }
  const off = g.on('poke', ({ place, part }) => {
    if (place !== p) return
    if (open && part !== 'mouth') caught = true
    else d.talk.chat('r36', 8)
  })
  yield race(
    d.ask({
      who: 'R',
      text: 'it known that she is asleep',
      done: () => caught,
      hints: [
        [
          'Turn away from her: drag the dark, or use the arrow keys.',
          'Turn away from her: swipe across the dark.',
          'Turn away from her, with the right stick.',
        ],
        'Go round far enough and she opens her eyes to see where you went.',
        'Turn away, wait, and then turn back quickly.',
      ],
      solve: () => {
        // Round the side, and back.
        robot++
        g.rig.yaw.to = robot % 5 ? 1.15 : 0
      },
    }),
    (dt) => {
      const side = g.rig.travelling ? 2 : g.rig.far > 0.35 ? 2 : Math.acos(clamp(p.gaze.z, -1, 1))
      if (!open) {
        away = side > 0.8 ? away + dt : 0
        if (away > 0.7) {
          open = true
          away = 0
          shutting = -1
          f.express('curious')
          f.jolt('lidL', 2)
          d.sound?.engine.play('pizz', { note: 86, gain: 0.16, bus: 'effects', room: 0.6 })
          d.sound?.engine.play('pizz', {
            note: 90,
            gain: 0.13,
            bus: 'effects',
            room: 0.6,
            at: d.sound.engine.now + 0.13,
          })
        }
        return false
      }
      // Where did they go?
      f.looking = true
      f.lookAt.copy(g.saucer.position)
      if (side < 0.7 && shutting < 0) shutting = 0
      if (shutting >= 0) {
        shutting += dt
        // Slower and slower: nobody should be stuck here for long.
        if (side < 0.42) caught = true
        else if (shutting > 0.24 + misses * 0.16) shut()
      }
      return false
    },
  )
  off()
}

// ---------------------------------------------------------------- post

interface Parcel {
  from: PlanetId
  shout: string
  shot: Shot
  id: string
  mods: Mod[]
  thanks: string
  size?: number
}
const parcels: Parcel[] = [
  {
    from: 'bram',
    shout: 'r25',
    shot: { yaw: -0.22, dist: 2.7, pitch: 0.02 },
    id: 'sheep',
    mods: [],
    thanks: 'r14',
  },
  {
    from: 'lagoon',
    shout: 'r26',
    shot: { yaw: 0.25, dist: 2.8, pitch: 0.06 },
    id: 'shell',
    mods: ['bubble'],
    thanks: 'r15',
  },
  {
    from: 'honey',
    shout: 'r27',
    shot: { yaw: -0.18, dist: 2.7, pitch: -0.05 },
    id: 'cactus',
    mods: ['big'],
    thanks: 'r16',
  },
  {
    from: 'frost',
    shout: 'r28',
    shot: { yaw: 0.2, dist: 2.9, pitch: 0.03 },
    id: 'ice',
    mods: [],
    thanks: 'r17',
    size: 0.13,
  },
]

/** Things from friends, by air. */
function* post(d: Director, c: Company): Beat {
  const g = d.game,
    p = d.place('rose'),
    L = p.living,
    f = L.face
  let landed = 0
  let here: Thing | null = null
  const deliver = (function* (): Beat {
    for (const [i, a] of parcels.entries()) {
      const q = d.place(a.from),
        F = q.living.face
      // Meanwhile, elsewhere.
      d.talk.scene++
      g.hand.enabled = false
      if (g.hand.held) g.hand.drop()
      const was = { phase: q.living.phase, hold: q.hold }
      d.cut(q, a.shot, DAY, false)
      g.rig.frame({ dist: a.shot.dist! - 0.35, pace: 0.5 })
      F.express('happy')
      F.looking = false
      const m = q.living.who.face.mouth
      const t = q.spawn(a.id, v.set(...fromLonLat(0.02, m.y)), { awake: true, mods: a.mods, own: a.size })
      t.solo = t.mute = t.fixed = true
      t.state = 'hung'
      t.root.visible = false
      t.behave = () => void t.up.copy(q.above)
      yield d.say(a.shout, { tail: 0.05 })
      // Ptoo.
      t.root.visible = true
      t.grow.set(0.4)
      t.grow.to = 1
      F.express(a.from === 'frost' ? 'calm' : 'choo')
      F.jolt('open', 14)
      q.living.squash.kick(a.mods.includes('big') ? -5 : -3)
      const e = d.sound?.engine
      e?.play(a.from === 'honey' ? 'trombones' : 'tuba', {
        note: a.from === 'frost' ? 45 : 50,
        gain: 0.5,
        len: 0.3,
        bus: 'effects',
      })
      e?.whoosh({ from: 500, to: 2400, time: 0.8, gain: 0.4, attack: 0.05 })
      burst(q, v.set(...fromLonLat(0, m.y)).multiplyScalar(1.12), {
        kind: ['puff', 'drop', 'star'],
        n: 26,
        colour: ['#ffffff', q.living.who.colour, '#ffe27a'],
        size: 0.04,
        speed: 1.3,
        up: 1.3,
        drag: 2,
        life: 0.9,
      })
      const from = v
        .set(...fromLonLat(0.02, m.y))
        .multiplyScalar(q.living.radiusAt(v) + 0.05)
        .clone()
      const pass = q.eye
        .clone()
        .add(w.crossVectors(q.above, q.gaze).multiplyScalar(0.34))
        .addScaledVector(q.above, 0.12)
      yield over(a.from === 'frost' ? 1.2 : 0.75, (k) => {
        t.pos.lerpVectors(from, pass, k * k * 1.12)
        t.leanZ.x = k * (a.from === 'frost' ? 0 : 9)
      })
      q.remove(t)
      q.hold = was.hold
      F.express(
        d.talk.rest[a.from === 'bram' ? 'B' : a.from === 'lagoon' ? 'L' : a.from === 'honey' ? 'H' : 'F'] ??
          'happy',
      )

      // Here it comes.
      d.cut(p, { yaw: 0, dist: 3.7, pitch: 0.1, fov: 42, shift: [0, 0.04] }, 0.38)
      g.hand.post = null
      g.hand.enabled = true
      f.express(i ? 'curious' : 'cross')
      const parcel = p.spawn(a.id, v.set(0, 0, 1), { awake: true, mods: a.mods, own: a.size })
      parcel.mute = true
      // It is for her, and not for whoever lives out there.
      parcel.homing = true
      parcel.state = 'hung'
      parcel.grow.set(1)
      here = parcel
      fly(d, parcel, a.from === 'frost')
      f.looking = true
      const watching = d.runner.run(() => (f.lookAt.copy(L.ground.localToWorld(v.copy(parcel.pos))), false))
      // Somebody quick has caught it, and put it down, before she has finished being surprised.
      const surprised = i
        ? null
        : d.runner.run(
            (function* (): Beat {
              yield 0.9
              yield d.say('r13')
            })(),
          )
      let caught = false
      yield () => {
        if (parcel.state === 'held' && !caught) {
          caught = true
          const big = a.mods.includes('big')
          g.rig.shake(big ? 0.75 : 0.2)
          g.saucer.jolt.kick(big ? 9 : 4)
          e?.play(big ? 'boom' : 'clap', { gain: 0.6, bus: 'effects' })
          d.sound?.score.flourish('small')
          burst(p, parcel.pos, {
            kind: ['star', 'sparkle'],
            n: big ? 30 : 14,
            colour: party,
            size: 0.03,
            speed: 0.9,
            up: 0.3,
            life: 0.9,
          })
          f.express('surprise')
          g.rig.locked = false
        }
        if (surprised && !surprised.done) return false
        // Put down on top of something else, it may well be something else by now.
        if (parcel.state === 'gone') return true
        return parcel.state === 'ground' && (parcel.behave === null || caught)
      }
      watching.stop()
      f.looking = false
      parcel.mute = parcel.homing = false
      if (p.things.includes(parcel)) {
        p.tune(parcel)
        c.life.fell.set(parcel, 0)
      }
      g.rig.locked = true
      d.look(p, { dist: 3.1, pitch: 0.06, shift: [0, 0.14] })
      yield 0.55
      yield d.say(a.thanks)
      landed++
      yield 0.7
      d.energy(0.16 + 0.08 * landed)
      d.talk.scene--
      p.hold = null
    }
    g.rig.free()
  })()
  yield race(
    d.ask({
      who: 'R',
      text: 'to know what all this is',
      of: 4,
      have: () => landed,
      done: () => landed >= 4,
      hints: [
        ['Catch it! Point at it, and hold.', 'Catch it! Tap it.'],
        'Then put it down on Rose. Anywhere will do.',
      ],
      spot: () =>
        here && here.state !== 'held' && here.state !== 'ground'
          ? L.ground.localToWorld(new T.Vector3().copy(here.pos))
          : here?.state === 'held'
            ? spotOn(p, 0.8, 0.1)
            : null,
      solve: () => {
        if (!here) return
        if (here.state === 'held') {
          g.hand.lose()
          here.behave = null
          here.stand(p.dry(-0.75 + landed * 0.45, 0.35))
          p.tune(here)
        } else if (here.state !== 'ground') g.hand.take(here, false)
      },
    }),
    deliver,
  )
}

/** How long it takes to get across: the first time, and the second. */
const PASSES = [6.5, 8.5],
  /** And round the back, where nobody is waiting for it. */
  BACK = 2.8
/**
 * In from the dark, across the front, and round the back if nobody stops it. It is in less of a hurry the second time,
 * and the third time it stops and waits. Somebody has to sign for it.
 */
function fly(d: Director, t: Thing, straight: boolean) {
  const g = d.game,
    p = t.place
  const start = new T.Vector3(straight ? 0.9 : 7, straight ? 0.7 : 4.4, straight ? 9 : -12)
  const near = new T.Vector3(1.15, 0.5, 1.15)
  const end = new T.Vector3(-1.5, 0.35, 0.7)
  const spot = straight ? p.dry(0.62, 0.3) : null
  // The long way, behind her back.
  const from = Math.atan2(end.x, end.z),
    round = Math.atan2(near.x, near.z) - TAU - from
  let time = 0,
    pass = 0,
    since = 0
  const e = d.sound?.engine
  e?.tone({
    from: straight ? 700 : 1500,
    to: straight ? 500 : 620,
    time: straight ? 3 : 2,
    type: 'sine',
    gain: 0.12,
    attack: 0.5,
    wobble: [6, 14],
    room: 0.5,
  })
  t.behave = (dt) => {
    if (t.state !== 'hung') return
    time += dt
    t.up.lerp(p.above, ease(3, dt)).normalize()
    if (straight) {
      // Exactly as far as it needs to go, and not a bit further.
      const k = smooth(0, 4.2, time)
      const down = w.copy(spot!).multiplyScalar(p.floor(spot!) + 0.001)
      t.pos.lerpVectors(start, down, out(k))
      if (time > 4.3) {
        t.stand(spot!)
        t.behave = null
        t.squash.kick(3)
        p.tune(t)
        g.emit('land', { thing: t, speed: 0.3, water: false })
      }
    } else {
      const k = clamp(time / 2.1)
      if (k < 1) t.pos.lerpVectors(start, near, out(k))
      else {
        since += dt
        const long = PASSES[pass]
        if (long === undefined) t.pos.lerpVectors(near, end, 0.28 * out(clamp(since / 3)))
        else if (since < long) t.pos.lerpVectors(near, end, since / long)
        else {
          // Never mind. It will be round again in a moment.
          const back = smooth(0, BACK, since - long),
            a = from + round * back
          t.pos.set(Math.sin(a), 0, Math.cos(a)).multiplyScalar(lerp(end.length(), near.length(), back))
          t.pos.y = lerp(end.y, near.y, back)
          if (since > long + BACK) {
            since = 0
            pass++
            e?.tone({ from: 1100, to: 620, time: 1.4, type: 'sine', gain: 0.08, attack: 0.4, wobble: [6, 14], room: 0.5 }) // prettier-ignore
          }
        }
        const r = t.pos.length()
        t.pos.multiplyScalar(Math.max(r, 1.5) / r)
        if (long === undefined) t.pos.y += 0.03 * Math.sin(since * 2.2)
      }
      t.leanZ.x = Math.sin(time * 2.2) * 0.5 * (1 - k * 0.6)
    }
    if (Math.random() < dt * 40)
      p.sparks.emit({
        at: v.copy(t.pos),
        vel: w.randomDirection().multiplyScalar(0.08),
        kind: Math.random() < 0.5 ? 'star' : 'sparkle',
        colour: party[Math.floor(Math.random() * party.length)],
        size: 0.035,
        life: 1.1,
        drag: 1,
        spin: 4,
      })
  }
  t.dir.copy(start).normalize()
  t.pos.copy(start)
}

function* tears(p: Place): Beat {
  const e = p.living.who.face.eye
  for (let i = 0; i < 10; i++) {
    for (const s of [-1, 1]) {
      v.set(...fromLonLat(s * (e.x + 0.06), e.y - e.r * 0.72)).multiplyScalar(1.1)
      p.sparks.emit({
        at: v,
        vel: w.set(s * 0.05, -0.02, 0.1),
        kind: 'drop',
        colour: '#dff3ff',
        size: 0.024,
        life: 1.3,
        weight: 0.35,
        drag: 0.4,
      })
    }
    yield 0.42
  }
}

// ---------------------------------------------------------------- the frog

function lodger(p: Place) {
  const m = p.living.who.face.mouth
  const t = p.spawn('frog', v.set(...fromLonLat(0.0, m.y - 0.035)), { awake: true })
  t.solo = t.mute = true
  t.state = 'hung'
  t.grow.set(0.01)
  t.grow.to = 1.7
  t.behave = (_, time) => {
    if (t.state !== 'hung') return
    t.up.copy(p.above)
    t.pos.copy(t.dir).multiplyScalar(p.living.radiusAt(t.dir) + 0.005 + 0.004 * Math.sin(time * 2))
  }
  return t
}

// ---------------------------------------------------------------- the top one

/** What time that is. */
const NIGHT = 0.155

function* high(d: Director, p: Place): Beat {
  const g = d.game,
    L = p.living,
    f = L.face
  g.hand.enabled = false
  g.hand.post = [-0.6, -0.34]
  // Night comes down like a curtain.
  const dusk = d.runner.run(
    (function* (): Beat {
      try {
        if (mod(L.phase, 1) > 0.25) yield over(2.2, (k) => void (L.dim = smooth(0, 1, k)))
        g.stage.melt(0.8)
        skip(p, NIGHT)
      } finally {
        L.dim = 0
      }
    })(),
  )
  f.express('worried')
  yield d.say('r19')
  yield () => dusk.done
  g.hand.enabled = true
  g.hand.post = null
  g.hand.grip = p
  let did = false,
    lift = 0,
    fear = 0,
    night = NIGHT
  const holding = () => g.hand.tow === p
  const home = p.position.clone()
  g.onHaul = () => {}
  d.energy(0.3)
  d.choir.resting.delete('rose')
  joins(d, 'rose', 1)
  const shaking = d.runner.run((dt) => {
    // Held, she is steady. Otherwise the ground trembles.
    const near = d.choir.seats.has('rose') ? smooth(6.5 * BAR, 10 * BAR, mod(g.song.position, 16 * BAR)) : 0
    fear = lerp(fear, did ? 0 : holding() ? 0.12 : 0.35 + near, ease(5, dt))
    lift = lerp(lift, holding() ? 0.16 + 0.3 * near : 0, ease(2.4, dt))
    p.position
      .copy(home)
      .add(
        w
          .set(Math.sin(d.time * 61), Math.sin(d.time * 53 + 1), Math.sin(d.time * 47 + 2))
          .multiplyScalar(0.0045 * fear),
      )
      .addScaledVector(v.set(0, 1, 0), lift)
    if (holding() && Math.random() < dt * (14 + 50 * near)) {
      const a = Math.random() * 6.28
      p.sparks.emit({
        at: v.set(Math.cos(a) * 1.15, -0.7 + Math.random() * 0.4, Math.sin(a) * 1.15),
        vel: w.set(-Math.sin(a) * 0.5, 0.75, Math.cos(a) * 0.5),
        kind: 'petal',
        colour: ['#ff9fc6', '#ffd7ea', '#ff6d9c'][Math.floor(Math.random() * 3)],
        size: 0.04,
        life: 2,
        drag: 0.2,
        spin: 4,
      })
    }
    return false
  })
  yield race(
    d.ask({
      who: 'R',
      text: 'you to hold on to her',
      done: () => did,
      hints: ['Press on Rose, and do not let go.', 'Hold her all the way through the high note.'],
      spot: () => L.ground.localToWorld(new T.Vector3(0, 0.3, 1.1)),
      solve: () => {
        if (!holding()) {
          g.hand.tow = p
          g.emit('tow', { id: p.id, held: true })
        }
      },
    }),
    (function* (): Beat {
      for (;;) {
        g.rig.frame({ dist: 4.7, fov: 40, aim: [0, 0.46, 0], shift: [0, 0], pitch: 0.05, pace: 0.6 })
        yield d.cue(6, 0.2)
        yield 0.2 + BAR * 2
        g.rig.frame({ dist: 2.7, fov: 36, aim: [0, 0.02, 0], pace: 0.42 })
        d.swell(1.45, BAR * 2)
        // "And if the night was long, and you were..."
        let had = 0
        let t = 0
        yield (dt) => {
          t += dt
          if (holding()) had += dt
          // It is always darkest just before.
          night = Math.max(night, lerp(NIGHT, 0.212, t / (BEAT * 7.9)))
          skip(p, night)
          return t > BEAT * 7.9
        }
        if (holding() && had > 0.8) {
          did = true
          yield () => false
        }
        // Not without you.
        d.choir.stop('rose')
        d.sound?.score.cut()
        f.express('worried')
        yield 1.4
        d.ui?.nudge()
        d.ui?.hint('Press on Rose, and hold on.')
        d.music('rose', 0.3)
        yield 1.2
      }
    })(),
  )
  // "ALL alone."
  d.energy(0.95)
  d.swell(2, 6.5)
  d.sound?.score.flourish('big')
  g.stage.blink = 0.16
  g.aurora.to = g.aurora.is + 0.16
  f.star.to = 1
  void g.album.take('top', 1.6)
  // And there it is: the morning, right across her face, exactly on the note. Nothing else moves.
  d.runner.run(over(3.2, (k) => void (L.lead = (0.4 - night) * (1 - (1 - k) ** 2))))
  d.runner.run(
    (function* (): Beat {
      yield 0.85
      g.rig.frame({ dist: 5.4, pitch: 0.2, fov: 46, aim: [0, 0.3, 0], pace: 0.5 })
    })(),
  )
  const blossom = drip()
  d.runner.run(
    over(4.2, (k, dt) => {
      // Blossom, all over, from the bottom to the top.
      const y = -1 + 2.3 * k
      for (let i = blossom(780, dt); i > 0; i--) {
        const a = Math.random() * 6.28,
          r = Math.sqrt(Math.max(0.02, 1 - Math.min(1, y * y)))
        v.set(Math.cos(a) * r, clamp(y, -1, 1), Math.sin(a) * r).normalize()
        p.sparks.emit({
          at: v.multiplyScalar(1.05),
          vel: w
            .copy(v)
            .multiplyScalar(0.7 + Math.random() * 0.7)
            .add(tmp.set(-v.z, 0.4, v.x).multiplyScalar(0.6)),
          kind: i % 4 ? 'petal' : 'sparkle',
          colour: ['#ff9fc6', '#ffd7ea', '#ff5f97', '#fff1f7'][i % 4],
          size: 0.06,
          life: 3,
          drag: 0.6,
          spin: 5,
          weight: 0.05,
          power: i % 4 ? 1 : 2,
        })
      }
    }),
  )
  yield BEAT * 2.5
  g.hand.tow = null
  g.emit('tow', { id: p.id, held: false })
  yield BEAT * 5.5
  g.hand.grip = null
  g.onHaul = null
  g.input.down = false
  yield 0.8
  shaking.stop()
  p.position.copy(home)
  f.star.to = 0
  g.aurora.to = 0.28
}
const tmp = new T.Vector3()
