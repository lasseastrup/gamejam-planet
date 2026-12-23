/** Head Office, population one; and how she got home. */
import * as T from 'three'
import type { Singer } from '../audio/theory'
import { BEAT } from '../core/clock'
import { clamp, ease, lerp, smooth, TAU } from '../core/util'
import { burst } from '../play/effects'
import type { Place } from '../play/place'
import { Beacon } from '../render/mark'
import type { Pose } from '../play/track'
import { elsewhere, meanwhile } from './beep'
import type { Company } from './company'
import type { Director } from './director'
import { five, FRONT, gather, tune, type Row } from './line'
import { names } from './lines'
import { over, race, type Beat } from './runner'
import { around, close, facing, pose } from './shots'

const Y = new T.Vector3(0, 1, 0)
const F = new T.Vector3(),
  X = new T.Vector3(),
  v = new T.Vector3(),
  w = new T.Vector3()

export function* mo(d: Director, c: Company): Beat {
  const g = d.game
  yield () => [...five, 'mo' as const].every((id) => g.places.has(id))
  const row = gather(d, c)
  const p = d.place('mo')
  p.living.view.root.visible = true
  void c.fleet
  g.sew().far(true)
  g.grand = 1
  d.talk.radio = false
  if (!d.flag('carried')) g.rig.jump(p, {})
  // Everybody's pictures, up on the line before anybody looks.
  let hung = false
  void c.peg().then(() => (hung = true))
  yield race(() => hung, 2)
  yield d.once('office', () => office(d, c, p))
  yield d.once('carried', () => carried(d, p, row))
  yield d.once('home', () => reunion(d, c, p, row))
}

/** What she does all day, and what it sounds like from right beside her. */
function* working(d: Director, p: Place, loud = 1): Beat {
  const e = d.sound?.engine,
    L = p.living
  for (let round = 0; ; round++) {
    for (const [i, [note, beat, len]] of tune.entries()) {
      if (i) yield (beat - tune[i - 1][1]) * BEAT
      e?.play('hum', {
        note,
        len: len * BEAT,
        attack: 0.07,
        release: 0.2,
        gain: 0.34 * loud,
        bus: 'voices',
        room: 0.12,
        bright: 120,
        dark: 5600,
      })
      L.hop.kick(0.45)
      L.squash.kick(-0.3)
      p.sparks.emit({
        at: v.set(0.15, -0.3, 1.18),
        vel: w.set(0.25, 0.3, 0.12),
        kind: i % 2 ? 'notes' : 'note',
        colour: '#ffd9a0',
        size: 0.075,
        life: 1.6,
        drag: 0.9,
      })
    }
    yield 2.6 * BEAT
    for (let i = 0, n = 6 + ((round * 5) % 4); i < n; i++) {
      e?.play('claves', {
        gain: 0.17 * loud * (0.75 + 0.25 * Math.sin(i * 7)),
        rate: 1.55 + 0.18 * (i % 2),
        bus: 'effects',
        room: 0.08,
        pan: -0.35,
      })
      L.squash.kick(i % 2 ? 0.45 : -0.45)
      yield 0.085 + 0.05 * ((i * 7 + round) % 3)
    }
    yield 0.16
    e?.play('dink', { gain: 0.24 * loud, bus: 'effects', room: 0.2, pan: -0.35 })
    yield 0.3
    e?.play('ratchet', { gain: 0.09 * loud, rate: 1.5, bus: 'effects', room: 0.1, pan: -0.35 })
    yield 0.75
  }
}

/** The clothes line, `a` radians round from her nose. */
const pegged = (p: Place, a: number, r: number, up: number) => {
  v.set(Math.sin(a) * r, 0, Math.cos(a) * r).applyAxisAngle(w.set(1, 0, 0), -0.56)
  v.y += up
  return p.living.ground.localToWorld(v.clone())
}

function* office(d: Director, c: Company, p: Place): Beat {
  const g = d.game,
    L = p.living,
    f = L.face,
    s = g.saucer,
    e = d.sound?.engine,
    fleet = c.fleet
  d.music('silence')
  p.hold = 0.42
  L.phase = 0.42
  f.snap('sleepy')
  d.talk.rest.M = 'shy'
  const sun = g.sun.position
  yield d.film(
    function* (crane) {
      g.rig.jump(p, {})
      // Where the saucer is, in her radii: sideways, up, and out in front.
      const at = new T.Vector3(1.3, -0.95, -1.35),
        see = new T.Vector3(),
        goal = new T.Vector3()
      /** Or somewhere else altogether, looking at something else. */
      let post: { at: () => T.Vector3; see: () => T.Vector3 } | null = null
      let brisk = 2.4,
        lens = false
      s.snap = true
      const flying = d.runner.run((dt) => {
        if (elsewhere()) return false
        const r = L.size
        facing(p, F).setY(0).normalize()
        X.crossVectors(Y, F).normalize()
        s.radius = 0.082 * r
        goal
          .copy(p.position)
          .addScaledVector(X, (at.x + clamp(g.input.pointer.x, -1, 1) * 0.1) * r)
          .addScaledVector(Y, (at.y + clamp(g.input.pointer.y, -1, 1) * 0.08) * r)
          .addScaledVector(F, at.z * r)
        if (post) goal.copy(post.at())
        see
          .copy(post ? post.see() : p.position)
          .sub(s.position)
          .setY(0)
          .normalize()
        if (lens) f.lookAt.copy(g.stage.camera.position)
        s.update(dt, g.time, goal, Y, see, null, 1, brisk)
        return false
      })
      // She has not noticed.
      const work = d.runner.run(working(d, p))
      f.looking = true
      f.lookAt.copy(L.ground.localToWorld(v.set(-0.9, -0.5, 2)))
      crane.cut(around(p, { yaw: -0.5, pitch: 0.16, dist: 4.9, aim: [0.15, 0.1, 0], fov: 38, soft: 0.2 }, { yaw: -0.3, pitch: 0.08, dist: 3.85, aim: [0.2, -0.02, 0], soft: 0.3 }, 13)) // prettier-ignore
      yield 1
      d.ui?.arrive('Head Office', 'Staff on duty: 1', '#3fc0b4')
      yield 2.2
      at.set(1.5, 0.95, -0.15)
      yield 2.4
      brisk = 1.9
      at.set(1.02, 0.22, 1.75)
      yield 2
      // Somebody has to say something.
      let rung = false
      g.hand.onTap = () => (rung = true)
      yield race(
        () => rung,
        (function* (): Beat {
          yield 4.5
          d.ui?.hint(['Click to say hello.', 'Tap to say hello.', 'Press A to say hello.'])
          yield 6
        })(),
      )
      d.ui?.hint(null)
      g.hand.onTap = null
      d.sound?.beep('hi')
      s.singing = 0.5
      s.jolt.kick(4)
      work.stop()
      yield 0.12
      e?.play('claves', { gain: 0.3, rate: 1.5, bus: 'effects', room: 0.1, pan: -0.35 })
      f.snap('shock')
      f.lookAt.copy(s.position)
      L.squash.kick(-4)
      L.hop.kick(3)
      yield 0.5
      e?.play('dink', { gain: 0.3, bus: 'effects', room: 0.3, pan: -0.35 })
      yield 1.15
      f.blink()
      yield 0.55

      // ---- caught
      const behind = (): Pose => {
        const q = w.copy(s.position).sub(p.position)
        return {
          at: p.position.clone().addScaledVector(q, 1.52).addScaledVector(Y, 0.24 * L.size).addScaledVector(X, -0.5 * L.size), // prettier-ignore
          to: p.position
            .clone()
            .addScaledVector(Y, -0.28 * L.size)
            .addScaledVector(X, 0.22 * L.size),
          fov: 40,
          aperture: 0.14 * L.size,
          focus: q.length() * 1.52 - 0.95 * L.size,
        }
      }
      crane.cut(behind)
      yield 0.45
      yield d.say('m1')
      f.lookAt.copy(L.ground.localToWorld(v.set(0.2, -1.6, 2)))
      yield 0.9
      crane.cut(around(p, { yaw: 0.4, pitch: 0.0, dist: 3.3, aim: [0.05, -0.3, 0], fov: 37, soft: 0.26 }, { yaw: 0.34, pitch: -0.02, dist: 2.95 }, 7)) // prettier-ignore
      yield 0.5
      f.lookAt.copy(s.position)
      yield 0.25
      yield d.say('m2')
      yield 0.2
      // Four million of them, and this is the first time anybody has seen her wave.
      yield meanwhile(
        d,
        p,
        function* () {
          const b = s.pilot
          b.do('stare', { seconds: 1.1 })
          yield 1
          b.do('tiny', { seconds: 2 })
          yield 0.3
          d.sound?.beep('hi')
          s.singing = 0.4
          f.express('tender')
          yield 1.9
        },
        { side: 0.1, yaw: 0.18, dist: 3 },
      )

      // ---- the tour
      d.music('mo', 0.12)
      f.lookAt.copy(L.ground.localToWorld(v.set(-1.4, 0.9, 1.6)))
      crane.cut(around(p, { yaw: -1.3, pitch: 0.5, dist: 3.5, aim: [-0.62, 0.42, 0.2], fov: 36, soft: 0.2, sharp: 1.2 }, { yaw: -0.62, pitch: 0.42, dist: 3.2, aim: [-0.42, 0.34, 0.3] }, 7)) // prettier-ignore
      yield 1.7
      yield d.say('m3')
      yield 1.5

      // ---- where she has been looking
      d.music('silence')
      f.looking = true
      f.lookAt.copy(sun)
      f.express('sad')
      const beside = (a: number, b: number, t: number) => {
        let since = -1
        return (): Pose => {
          if (since < 0) since = g.time
          const k = clamp((g.time - since) / t)
          const r = L.size
          F.copy(p.position).multiplyScalar(-1).setY(0).normalize()
          X.crossVectors(Y, F).normalize()
          const out = lerp(a, b, k)
          return {
            at: p.position.clone().addScaledVector(F, -out * r).addScaledVector(X, -1.55 * r).addScaledVector(Y, 0.42 * r), // prettier-ignore
            to: p.position.clone().addScaledVector(F, 5 * r).addScaledVector(X, -0.95 * r).addScaledVector(Y, 0.12 * r), // prettier-ignore
            fov: 44,
            aperture: 0,
            focus: out * r,
          }
        }
      }
      p.hold = L.phase = 0.79
      crane.cut(beside(2.1, 3, 11))
      yield 1.1
      yield d.say('m4')
      yield 0.7

      // ---- and then somebody else
      p.hold = L.phase = 0.64
      const back = p.position.clone().setY(0).normalize()
      const wide = new T.Vector3().crossVectors(Y, back)
      const field = (out: number, side: number, up: number) =>
        p.position.clone().addScaledVector(back, out).addScaledVector(wide, side).addScaledVector(Y, up)
      // One lamp, and a great deal of nothing.
      let k5 = 0
      d.runner.run(over(12, (k) => void (k5 = k)))
      fleet.mesh.count = 2
      crane.cut(() => ({
        at: field(lerp(-1, -1.35, k5), lerp(3.4, 4.6, k5), 0.3),
        to: field(lerp(-1, -1.35, k5), 0, lerp(0.02, -0.06, k5)),
        fov: 40,
      }))
      const lights = [new Beacon(), new Beacon()]
      const send = (i: 0 | 1, wait: number, path: T.Vector3[]) =>
        (function* (): Beat {
          yield wait
          const way = new T.CatmullRomCurve3(path),
            b = lights[i]
          g.stage.scene.add(b)
          b.u.uAspect.value = g.stage.width / g.stage.height
          e?.whoosh({ from: 500, to: 240, time: 1.6, gain: 0.05, attack: 0.5 })
          e?.play('dink', { gain: 0.1, rate: 0.8 + i * 0.1, bus: 'effects', room: 0.9, at: e.now + 0.9 })
          yield over(12, (k) => {
            // Quick as anything past the window, and then it takes for ever.
            way.getPoint(1 - (1 - k) ** 2.4, b.position)
            fleet.send(i, b.position)
            b.u.uOn.value = smooth(0.03, 0.12, k)
            b.u.uBlink.value = 2.1 + 0.4 * Math.sin(g.time * 5 + i * 2)
          })
        })()
      const sent = [
        d.runner.run(send(0, 3.2, [field(1.5, 0.5, -0.8), field(0.75, 0.6, 0.2), field(-0.2, 0.55, 0.72), field(-2.6, 0, 0.95), field(-10, -7, 1.9), field(-46, -42, 7)])), // prettier-ignore
        d.runner.run(send(1, 6, [field(1.5, 0.6, -0.8), field(0.7, 0.75, -0.35), field(-0.3, 0.8, -0.5), field(-2.6, 0.4, -0.1), field(-10, -2, 0.2), field(-48, -14, 1)])), // prettier-ignore
      ]
      f.lookAt.copy(sun)
      yield 0.5
      yield d.say('m5')
      yield 1.7
      for (const t of sent) t.stop()
      for (const [i, b] of lights.entries()) {
        b.removeFromParent()
        b.dispose()
        fleet.send(i as 0 | 1, null)
      }
      fleet.mesh.count = fleet.count
      p.hold = L.phase = 0.42
      f.express('tender')
      crane.cut(around(p, { yaw: -0.32, pitch: 0.0, dist: 3.4, aim: [0, -0.32, 0], fov: 36, soft: 0.26 }, { yaw: -0.2, pitch: -0.02, dist: 2.85 }, 10)) // prettier-ignore
      f.looking = true
      f.lookAt.copy(s.position)
      yield 0.4
      yield d.say('m6')
      yield 0.8

      // ---- nothing to report
      let k7 = 0
      const lamp = g.sew().light
      d.runner.run(
        over(10.5, (k) => {
          k7 = k
          fleet.u.uLit.value = Math.max(fleet.u.uLit.value, smooth(0.2, 0.92, k))
          // Somebody goes along the front row with a torch.
          lamp.uLamp.value.set(s.position.x, s.position.y + 0.05, s.position.z, 3.2 * smooth(0, 0.05, k) * smooth(0.6, 0.4, k)) // prettier-ignore
          lamp.uLampAim.value.copy(back).addScaledVector(Y, -0.9).normalize()
          lamp.uLampReach.value = 0.3
        }),
      )
      post = {
        at: () => field(1.93 + 0.2 * smooth(0.35, 1, k7), lerp(-0.3, 0.12, smooth(0, 0.5, k7)), -0.68 + 0.3 * smooth(0.35, 1, k7)), // prettier-ignore
        see: () => field(9, 0, -0.7),
      }
      s.snap = true
      crane.cut((): Pose => {
        const k = smooth(0.22, 1, k7)
        return {
          at: field(lerp(1.62, 0.6, k), lerp(-0.42, 0.5, k) + 0.24 * Math.min(1, k7 * 4), lerp(-0.6, 1.7, k)),
          to: field(
            lerp(2.42, 6.2, k),
            lerp(-0.2, 0.05, k) + 0.24 * Math.min(1, k7 * 4),
            lerp(-0.86, -1.5, k),
          ),
          fov: lerp(33, 46, k),
        }
      })
      for (let i = 0; i < 26; i++)
        e?.play('dink', {
          gain: 0.05 + 0.03 * Math.random(),
          rate: 0.6 + Math.random() * 0.9,
          at: e.now + 2.4 + (i / 26) ** 0.7 * 6.5,
          bus: 'effects',
          room: 1,
          pan: Math.random() * 1.6 - 0.8,
        })
      yield 1.8
      yield d.say('m7')
      yield 2.6

      // ---- and then
      post = null
      s.group.visible = false
      f.snap('sad')
      f.looking = true
      f.lookAt.copy(L.ground.localToWorld(v.set(-0.3, -1.2, 2)))
      crane.cut(around(p, { yaw: 0.1, pitch: -0.01, dist: 3.1, aim: [0, -0.3, 0], fov: 34, soft: 0.3 }, { yaw: 0.05, pitch: -0.01, dist: 2.65 }, 9)) // prettier-ignore
      yield 1
      // Straight at you.
      lens = true
      yield 0.6
      d.music('mo', 0.3)
      yield d.say('m8')
      yield 1.9

      // ---- for the form
      let k11 = 0
      const slots = Math.max(1, Math.min(9, g.album.list.length))
      const from = (-Math.min(3.2, slots / 2) * TAU) / 13,
        to = (Math.min(2.6, slots / 2) * TAU) / 13
      d.runner.run(over(8.4, (k) => void (k11 = k)))
      const along = () => lerp(from, to, k11 - Math.sin(k11 * TAU) * 0.03)
      // Along the washing, having a look at each one.
      post = { at: () => pegged(p, along() + 0.2, 1.92, -0.26), see: () => pegged(p, along() + 0.1, 1.3, 0) }
      brisk = 7
      lens = false
      s.group.visible = true
      s.snap = true
      crane.cut((): Pose => ({
        at: pegged(p, along(), 2.62, -0.02),
        to: pegged(p, along(), 1.5, -0.17),
        fov: 38,
        aperture: 0.1 * L.size,
        focus: 1.1 * L.size,
      }))
      f.lookAt.copy(L.ground.localToWorld(v.set(0, 2.4, 2)))
      yield 2.4
      yield d.say('m11')
      yield 2.2

      // ---- they won't
      p.hold = L.phase = 0.79
      post = null
      at.set(-1.5, 0.1, 0.5)
      s.snap = true
      f.express('sad')
      f.lookAt.copy(sun)
      d.music('mo', 0.12)
      crane.cut(beside(2.9, 3.8, 10))
      yield 0.7
      yield d.say('m9')
      yield 0.6
      f.lookAt.copy(L.ground.localToWorld(v.set(-0.9, -0.5, 2)))
      const again = d.runner.run(working(d, p, 0.6))
      yield 1.6
      again.stop()
      flying.stop()
    },
    { saucer: true },
  )
}

// ---------------------------------------------------------------- the way home

/** Only one thing to be done about that. */
function* carried(d: Director, p: Place, row: Row): Beat {
  const g = d.game,
    rig = g.rig,
    L = p.living,
    f = L.face,
    e = d.sound?.engine
  rig.jump(p, { yaw: 0.34, pitch: 0.1, dist: 3.5, shift: [0, 0.05], fov: 42 })
  rig.free()
  g.saucer.snap = true
  p.hold = 0.42
  d.talk.rest.M = 'sad'
  f.express('sad')
  f.looking = false
  d.music('silence')
  const work = d.runner.run(working(d, p, 0.7))
  let up = false,
    seated = false
  const off = g.on('tow', ({ id, held }) => {
    if (id !== 'mo') return
    if (held) up = true
    else if (row.aim === row.front && rig.far > 0.9) seated = true
    else d.ui?.nudge()
  })
  g.hand.lift = p
  yield d.ask({
    who: 'M',
    text: 'to be left alone',
    done: () => up,
    hints: [
      ['Point at her, and hold.', 'Put a finger on her, and hold.'],
      [
        'She does not mean it. Point at her, hold on, and don’t let go.',
        'She does not mean it. Put a finger on her, and don’t let go.',
      ],
    ],
    solve: () => {
      g.hand.lift = null
      g.hand.tow = p
      g.emit('tow', { id: 'mo', held: true })
    },
  })

  // ---- up she comes
  work.stop()
  const home = p.position.clone()
  const all = five.map((id) => d.place(id))
  let speed = 0
  const goal = new T.Vector3()
  g.onHaul = (q, to, dt) => {
    if (q !== p) return
    const k = smooth(0.4, 1, rig.far)
    const near = Math.hypot(to.x - FRONT.x, to.z - FRONT.z) < 9.5
    row.aim = near && k > 0.95 ? row.front : null
    goal.copy(row.aim ? FRONT : to).setY(row.aim ? 1.1 : 3.2)
    for (const o of all) {
      const gap = Math.hypot(o.position.x - p.position.x, o.position.z - p.position.z)
      const sum = o.living.size + L.size
      goal.y = Math.max(goal.y, sum * 1.04 * smooth(sum * 1.5, sum * 0.6, gap))
    }
    const r = Math.hypot(goal.x, goal.z),
      min = 8.4 + L.size
    if (r < min) goal.multiplyScalar(min / Math.max(r, 0.01)).setY(goal.y)
    goal.lerpVectors(v.copy(home).addScaledVector(Y, 0.42 * L.size), goal, k)
    // No faster than she can bear.
    speed = lerp(speed, 17, ease(0.7, dt))
    v.copy(goal).sub(p.position)
    const far = v.length()
    if (far > 1e-4) p.position.addScaledVector(v, Math.min(far * ease(5, dt), speed * dt) / far)
  }
  const gapNow = () => Math.hypot(p.position.x - FRONT.x, p.position.z - FRONT.z)
  rig.shake(0.45)
  L.squash.kick(-9)
  L.hop.kick(7)
  f.snap('shock')
  d.sound?.pop(0.7)
  e?.whoosh({ from: 260, to: 1500, time: 0.7, gain: 0.3, attack: 0.05 })
  e?.play('dink', { gain: 0.4, bus: 'effects', room: 0.3 })
  e?.play('ratchet', { gain: 0.2, rate: 1.2, bus: 'effects' })
  // Four million forms.
  for (let i = 0; i < 9; i++)
    burst(p, v.randomDirection().multiplyScalar(1.12), { kind: 'paper', n: 14, colour: ['#fff8e6', '#ffd98a', '#cfe6ff'], size: 0.1, speed: 1.1, up: 0.8, life: 3.4, drag: 1.1, spin: 5, spread: 0.7, delay: i * 0.05 }) // prettier-ignore
  yield 0.35
  d.runner.run(
    (function* (): Beat {
      yield d.say('m10')
    })(),
  )
  yield 2.3
  // The map, and all the way across it.
  rig.stepBack()
  g.sew().far(true)
  const ring = FRONT.clone()
  const was = { c: rig.wide.centre.clone(), dist: rig.wide.dist, pitch: rig.wide.pitch }
  const start = gapNow()
  const framing = d.runner.run((dt) => {
    const k = smooth(start * 0.92, 12, gapNow())
    v.lerpVectors(ring, p.position, 0.5).setY(0)
    w.set(0, 0, -20)
    rig.wide.centre.lerp(v.lerp(w, k), ease(3, dt))
    rig.wide.dist = lerp(rig.wide.dist, lerp(104, 54, k), ease(3, dt))
    rig.wide.pitch = lerp(rig.wide.pitch, lerp(0.7, 0.84, k), ease(3, dt))
    if (rig.isWide) rig.pitch.to = Math.max(rig.wide.pitch, 0.4)
    // From here on she can be seen by everybody.
    if (p.secret && rig.far > 0.985) {
      p.secret = false
      d.ui?.known.add('mo')
      g.towable.add('mo')
      g.grand = 0
    }
    return false
  })
  d.music('space', 0.25)
  row.on = 1
  // They hear her before they see her.
  const coming = d.runner.run(
    (function* (): Beat {
      const e = d.sound?.engine
      yield () => !d.talk.now && gapNow() < start * 0.66
      yield d.say('w15')
      f.express('worried')
      for (const [i, id] of (['rose', 'honey', 'bram', 'frost', 'lagoon'] as const).entries()) {
        yield () => gapNow() < 56 - i * 8
        const q = d.place(id)
        q.living.face.express('surprise')
        q.living.hop.kick(3)
        q.living.squash.kick(-2)
        e?.play(i % 2 ? 'ooh' : 'aah', {
          note: [62, 66, 69, 57, 74][i],
          gain: 0.16,
          attack: 0.15,
          len: 2.4,
          release: 1.4,
          bus: 'things',
          room: 0.9,
          pan: (i - 2) * 0.3,
        })
        d.energy(0.3 + i * 0.1)
      }
    })(),
  )
  const looks = d.runner.run(() => {
    f.looking = true
    f.lookAt.set(0, 0, -30)
    for (const q of all) {
      q.living.face.looking = true
      q.living.face.lookAt.copy(p.position)
    }
    row.front.mark.u.uPulse.value = Math.max(
      row.front.mark.u.uPulse.value,
      0.5 * smooth(40, 10, gapNow()) * (0.6 + 0.4 * Math.sin(g.time * 5)),
    )
    return false
  })
  yield 0.9
  let there = 0,
    then = g.time
  yield d.ask({
    who: 'M',
    text: 'not to be put down',
    done: () => {
      // Close enough. She will do the rest herself.
      if (row.aim === row.front && p.position.distanceTo(FRONT) < 1.6) there += g.time - then
      then = g.time
      if (there > 0.4) seated = true
      return seated
    },
    hints: [
      'Bring her home. There is a place for her, in front.',
      'The small ring of stitches, in front of the others.',
    ],
    spot: () => FRONT.clone(),
    solve: () => {
      if (rig.far < 0.99) return
      g.hand.tow = null
      const k = 3.5 / Math.max(3.5, gapNow())
      p.position.lerp(FRONT, k)
      if (gapNow() < 0.5) seated = true
    },
  })
  off()
  g.onHaul = null
  row.aim = null
  g.hand.tow = null
  g.towable.delete('mo')
  coming.stop()
  framing.stop()
  looks.stop()
  d.music('silence')
  p.secret = false
  g.grand = 0
  yield row.sit(p, row.front)
  // Facing everybody.
  p.hold = 0
  rig.wide.centre.copy(was.c)
  rig.wide.dist = was.dist
  rig.wide.pitch = was.pitch
}

// ---------------------------------------------------------------- six

/** Everybody into the picture: where from the middle, and which way they lean. */
const huddle: Record<Singer, [number, number, number]> = {
  mo: [0, -2.6, 6.2],
  bram: [-5.4, -1.4, 1.2],
  rose: [5.2, -1.7, 1.4],
  frost: [0.2, 6.6, -4],
  lagoon: [-9.4, 5.2, -2],
  honey: [9.6, 5, -2.2],
}
const MIDDLE = new T.Vector3(0, 0, -32)

function* reunion(d: Director, c: Company, p: Place, row: Row): Beat {
  const g = d.game,
    e = d.sound?.engine
  const P = (id: Singer) => d.place(id)
  const all = five.map(P)
  names.M = 'Mo'
  d.talk.rest.M = 'tender'
  p.secret = false
  // The sun is behind her, and five bright faces in front.
  p.living.company = 1
  c.office.shine = 1.6
  yield d.film(function* (crane) {
    const f = p.living.face
    p.hold = 0.02
    f.looking = true
    f.express('worried')
    f.lookAt.copy(P('bram').position)
    for (const q of all) {
      q.hold = 0.47
      q.living.face.looking = true
      q.living.face.lookAt.copy(p.position)
      q.living.face.express('surprise')
    }
    crane.cut(pose([3, 6.4, -8.4], [0.2, -0.2, -24], 50))
    crane.go(pose([1.6, 4.6, -9.6], [0, 0.6, -26], 46), 6)
    yield 2.6
    row.on = 0
    crane.cut(close(P('bram'), { dist: 2.95, side: 0.3, up: -0.08 }))
    P('bram').living.face.express('shock', { lid: 0.62 })
    yield 1.1
    yield d.say('w1')
    yield 0.7
    crane.cut(around(p, { yaw: 0.2, pitch: -0.06, dist: 4.3, aim: [0, -0.3, 0], fov: 38 }, { yaw: 0.12, pitch: -0.06, dist: 3.7 }, 7)) // prettier-ignore
    yield 0.9
    yield d.say('w2')
    yield 0.4
    P('bram').living.face.express('tender')
    const shoulder = (): Pose => ({
      at: FRONT.clone().add(v.set(4.4, 1.7, 5.2)),
      to: P('bram')
        .position.clone()
        .add(v.set(-3, -0.8, 0)),
      fov: 34,
    })
    crane.cut(shoulder)
    yield 0.7
    d.music('space', 0.2)
    yield d.say('w3')
    yield 0.6
    f.express('shy')
    crane.cut(around(p, { yaw: -0.3, pitch: 0, dist: 3.8, aim: [0, -0.25, 0], fov: 38 }, { yaw: -0.22, pitch: 0, dist: 3.4 }, 6)) // prettier-ignore
    yield d.say('w4')
    yield 0.35
    crane.cut(close(P('honey'), { dist: 3, side: -0.35, up: -0.05 }))
    P('honey').living.face.express('happy')
    yield 0.25

    // ---- get in here
    const homes = new Map(([...five, 'mo'] as Singer[]).map((id) => [id, P(id).position.clone()]))
    const line = d.runner.run(
      (function* (): Beat {
        yield d.say('w5', { tail: 0.1 })
      })(),
    )
    yield 1.55
    crane.cut(pose([0, 0.6, -9.2], [0, 1.7, -32], 58))
    p.hold = 0.47
    f.express('surprise')
    const grab = (id: Singer, wait: number, time: number) =>
      (function* (): Beat {
        yield wait
        const q = P(id),
          a = homes.get(id)!,
          [x, y, z] = huddle[id]
        const b = MIDDLE.clone().add(v.set(x, y, z))
        yield over(time, (k) => {
          const s = k * k * (3 - 2 * k)
          q.position.lerpVectors(a, b, s)
        })
        q.living.squash.kick(3.5)
        e?.play('tom', { gain: 0.35, rate: 0.7 + 0.1 * huddle[id][0] * 0.1, bus: 'effects', room: 0.4 })
        d.sound?.pop(0.5 + Math.random() * 0.4)
        for (const o of [...all, p]) if (o !== q) o.living.squash.kick((Math.random() - 0.3) * 1.6)
      })()
    e?.whoosh({ from: 300, to: 1400, time: 0.6, gain: 0.25, attack: 0.1 })
    d.runner.run(grab('mo', 0, 0.55))
    d.runner.run(grab('bram', 0.2, 0.6))
    d.runner.run(grab('rose', 0.35, 0.6))
    d.runner.run(grab('honey', 0.55, 0.7))
    d.runner.run(grab('lagoon', 0.7, 0.7))
    d.runner.run(grab('frost', 0.95, 0.8))
    yield 1.2
    d.sound?.score.flourish('big')
    d.music('space', 0.7)
    for (const q of [...all, p]) {
      q.living.face.express(q === P('frost') ? 'happy' : 'delight')
      q.living.face.lookAt.copy(q === p ? P('bram').position : p.position)
    }
    const hearts = d.runner.run(
      (function* (): Beat {
        for (let i = 0; ; i++) {
          const q = [...all, p][i % 6]
          burst(q, v.set((Math.random() - 0.5) * 1.6, 0.8, 0.9).normalize().multiplyScalar(1.15), { kind: 'heart', n: 3, colour: ['#ff7fa6', '#ffb0c8', '#ffd76a'], size: 0.13, speed: 0.6, up: 0.9, life: 1.8, drag: 0.8 }) // prettier-ignore
          q.living.squash.kick(Math.sin(i * 2.1) * 1.3)
          yield 0.16
        }
      })(),
    )
    yield () => line.done
    f.express('bliss')
    P('bram').living.face.express('bliss')
    yield 0.9
    // Somebody has the presence of mind to take a picture. One step back, for the hat.
    crane.go(pose([0, 0.6, -9.2], [0, 4.1, -32], 64), 1.1)
    for (const q of [...all, p]) {
      if (q === P('frost')) q.living.face.express('tender', { smile: 0.25, lid: 0.12 })
      else q.living.face.express('delight', { open: 0.38, lid: 0.24 })
      q.living.face.lookAt.set(0, 0.6, -9)
    }
    yield 0.9
    d.sound?.beep('hi')
    yield 0.35
    const taken = g.album.take('w5')
    yield 0.07
    g.stage.blink = 0.95
    e?.play('snare', { gain: 0.25, rate: 2.2, bus: 'effects' })
    e?.play('ratchet', { gain: 0.16, rate: 2, bus: 'effects' })
    yield 0.9
    hearts.stop()
    void taken.then(() => c.peg())

    // ---- positions
    for (const id of [...five, 'mo'] as Singer[])
      d.runner.run(
        (function* (): Beat {
          yield 0.4 + Math.random() * 0.3
          const q = P(id),
            a = q.position.clone(),
            b = homes.get(id)!
          yield over(1.5, (k) => void q.position.lerpVectors(a, b, k * k * (3 - 2 * k)))
          q.living.squash.kick(2)
          e?.play('wood', { gain: 0.2, rate: 0.8 + Math.random() * 0.4, bus: 'effects' })
        })(),
      )
    crane.go(pose([0, 13, -3.6], [0, 0, -25], 50), 2.2)
    d.energy(0.3)
    yield 2.4
    p.hold = 0.02
    for (const q of all) q.living.face.lookAt.copy(p.position)
    f.lookAt.copy(P('bram').position)
    crane.cut(around(p, { yaw: 0.24, pitch: 0.02, dist: 3.7, aim: [0, -0.25, 0], fov: 38 }, { yaw: 0.14, pitch: 0.02, dist: 3.4 }, 5)) // prettier-ignore
    yield 0.5
    yield d.say('w6')
    yield 0.3
    row.on = 1
  })
}
