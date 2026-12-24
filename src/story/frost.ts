/** Frost: frozen to the core, and not much of a talker before that. */
import * as T from 'three'
import { BAR } from '../core/clock'
import { clamp, ease, lerp, out, smooth, TAU, wrap } from '../core/util'
import { skip } from '../play/day'
import { burst } from '../play/effects'
import type { Place } from '../play/place'
import type { Thing } from '../play/thing'
import type { Pose } from '../play/track'
import type { PlanetId } from '../world/cast'
import { Cosy, Ice } from '../render/ice'
import { fromLonLat } from '../world/sculpt'
import { joins, over_ } from './bram'
import type { Company } from './company'
import type { Director } from './director'
import { over, race, type Beat } from './runner'
import { around } from './shots'

const v = new T.Vector3(),
  w = new T.Vector3()
/** How far from the sun is just right. */
const RIGHT: [number, number] = [32, 43]

/** The size of hat that suits him. */
export const PROPER = 1.75
/** Where his friends stand about. */
export const FRIENDS: [number, number][] = [
  [-0.72, -0.02],
  [0.98, -0.12],
  [0.86, 0.36],
]

/** Put a hat on a planet. */
export function wear(p: Place, size: number, quick = false) {
  const t = p.spawn('hat', v.set(0, 1, 0.16).normalize(), { own: size, awake: true })
  t.solo = t.mute = t.fixed = true
  t.state = 'hung'
  t.behave = () => {
    if (t.state !== 'hung') return
    const f = p.living.face
    t.up.copy(t.dir)
    t.pos.copy(t.dir).multiplyScalar(p.living.radiusAt(t.dir) - t.size * 0.17 + 0.02 * Math.max(0, f.open))
  }
  if (quick) t.grow.set(1)
  return t
}

export function* frost(d: Director, c: Company): Beat {
  const g = d.game,
    p = d.place('frost'),
    L = p.living,
    f = L.face
  d.talk.rest.F = d.flag('warm') ? 'calm' : 'cross'

  // ---- too cold, too hot
  if (!d.flag('warm')) {
    const ice = new Ice(L.view, g.tier.defines)
    L.ground.add(ice)
    d.talk.special.F = 'water'
    f.asleep = false
    f.snap('cross')
    yield d.once('frozen', function* () {
      d.music('frost', 0.12)
      yield d.here('frost')
      d.daylight(p)
      d.ui?.arrive('Frostholm', 'Closed for the winter. It has been a long winter', L.who.colour)
      yield 1.6
      yield d.say('f1')
      yield 0.5
      f.jolt('browL', 3)
      f.jolt('browR', 3)
      L.squash.kick(0.5)
      yield d.say('f2')
      yield 0.4
      yield d.say('f3')
      yield d.say('f4')
      p.hold = null
    })
    g.power = Math.max(g.power, 3)
    g.towable.add('frost')
    d.sound?.score.flourish('small')
    yield thaw(d, ice)
    g.towable.delete('frost')
    d.mark('warm')
  }
  delete d.talk.special.F
  d.talk.rest.F = 'calm'
  c.manners.up.add('frost')

  // ---- thank you
  yield d.once('thanks', function* () {
    if (g.place !== p) g.visit(p)
    yield d.here('frost')
    yield d.scene(
      p,
      { dist: 3.1, pitch: 0.05 },
      (function* () {
        yield 0.6
        yield d.say('f9')
        // He is still going.
        yield 2.1
        g.saucer.jolt?.kick(3)
        yield 0.9
        yield d.say('f10')
        yield 0.7
        f.express('sad')
        yield d.say('f11')
        yield 0.3
        yield d.say('f12')
      })(),
    )
  })

  // ---- hat
  yield d.once('bighat', function* () {
    const off = [
      g.on('arrive', ({ place }) => {
        if (place.id === 'bram' && !p.things.some((t) => t.id === 'hat')) d.talk.chat('b14', 100)
        if (place.id === 'honey') d.talk.chat('d20', 100)
      }),
    ]
    let small: Thing | null = null
    let big = false
    // Nobody lets go of a hat over somebody's head and means for it to go round and round.
    const falls = (on: boolean) => {
      for (const t of p.things) if (t.id === 'hat') t.homing = on
    }
    const has = (id: PlanetId, what: string) =>
      !!g.places.get(id)?.things.some((t) => t.id === what && !t.fixed && t.state !== 'orbit')
    yield race(
      d.ask({
        who: 'F',
        text: 'hat',
        done: () => big,
        hints: [
          'Sheep and cottage make a knitwear shop. Bram has both.',
          'It has to be a hat for a planet. Honey’s jelly makes things bigger.',
          'Make a hat, take it to Honey, put royal jelly on it, and bring it back to Frost.',
        ],
        spot: () =>
          g.place === p && p.things.some((t) => t.id === 'hat')
            ? over_(p.things.find((t) => t.id === 'hat')!)
            : null,
        needs: (at) => {
          if (at === 'honey') return has(at, 'big') ? [] : ['royalhive']
          if (at !== 'bram' || has(at, 'hat') || has(at, 'knitwear')) return []
          return has(at, 'cottage') ? ['sheep'] : ['sheep', 'rock']
        },
        solve: () => {
          const worn = p.things.some((t) => t.fixed && t.id === 'hat')
          const t = p.spawn('hat', p.dry(0.4, 0.85), { awake: true, drop: 0.2 })
          if (worn) t.give('big')
        },
      }),
      (function* (): Beat {
        for (;;) {
          let hat: Thing | undefined
          yield () => {
            falls(true)
            hat = p.things.find((t) => t.id === 'hat' && t.state === 'ground' && !t.fixed)
            return !!hat
          }
          const giant = hat!.mods.has('big')
          const from = hat!.pos.clone()
          p.remove(hat!)
          if (!giant) {
            small ??= wear(p, 0.13)
            small.grow.x = 0.1
            burst(p, v.copy(small.dir).multiplyScalar(1.25), {
              kind: ['star', 'sparkle'],
              n: 10,
              colour: '#ffe27a',
              size: 0.03,
              speed: 0.4,
              up: 0.5,
            })
            f.express('happy')
            d.sound?.engine.play('sleigh', { gain: 0.3, bus: 'effects' })
            yield 0.9
            f.lookAt.copy(L.ground.localToWorld(v.set(0, 1.5, 0.3)))
            f.looking = true
            yield 1.1
            f.express('cross')
            yield d.say('f23')
            f.looking = false
            continue
          }
          if (small) p.remove(small)
          yield d.scene(
            p,
            { dist: 5.5, pitch: 0.1, aim: [0, 0.5, 0], shift: [0, 0.02] },
            (function* () {
              const t = wear(p, PROPER)
              t.grow.x = 0.12
              t.grow.to = 1
              const there = v.copy(t.dir).multiplyScalar(1.3).clone()
              const own = t.behave
              t.behave = null
              d.sound?.engine.tone({
                from: 90,
                to: 420,
                time: 1.1,
                type: 'triangle',
                gain: 0.4,
                wobble: [7, 20],
              })
              yield over(1.15, (k) => {
                const e = out(k)
                t.pos.lerpVectors(from, there, e).addScaledVector(t.dir, Math.sin(k * Math.PI) * 0.75)
                t.up.copy(t.dir)
                t.leanZ.x = Math.sin(k * 9) * 0.4 * (1 - k)
              })
              t.behave = own
              t.squash.kick(7)
              L.squash.kick(2.4)
              g.rig.shake(0.35)
              d.sound?.engine.play('boom', { gain: 0.6, bus: 'effects' })
              burst(p, there, {
                kind: ['puff', 'flake', 'star'],
                n: 40,
                colour: ['#ffffff', '#dff3ff', '#ffe27a'],
                size: 0.06,
                speed: 1,
                up: 0.2,
                drag: 2,
                life: 1.3,
                spread: 0.5,
              })
              f.express('surprise')
              d.ui?.granted()
              yield 1.1
              g.rig.frame({ dist: 5.1, pace: 0.5 })
              f.express('smug')
              yield 0.5
              d.sound?.score.flourish('big')
              yield d.say('f13')
              big = true
            })(),
            // Good light for trying things on.
            { light: 'day' },
          )
          return
        }
      })(),
    )
    for (const o of off) o()
    falls(false)
    d.energy(0.32)
  })

  // ---- friends
  yield d.once('friends', function* () {
    yield 1.2
    const three = FRIENDS.map(([lon, lat]) => {
      const t = p.spawn('penguin', p.dry(lon, lat), { mods: ['ice'] })
      t.grow.set(1)
      t.solo = true
      t.own = 0.12
      return t
    })
    yield d.scene(
      p,
      null,
      (function* () {
        f.lookAt.copy(over_(three[0]))
        f.looking = true
        f.express('worried')
        yield d.crane(function* (crane) {
          crane.cut(cheek(p, 5, [-0.02, -0.1, 1.56, -0.47, 0.03, 40], [-0.13, -0.13, 1.42, -0.55, 0.02, 38]))
          yield 1.2
          f.blink()
          yield 0.5
          yield d.say('f14')
          f.blink()
          yield 0.7
        })
        g.rig.cut({ yaw: -0.3, dist: 3.2, pitch: 0.06 })
        f.looking = false
      })(),
      { light: 0.31 },
    )
    const free = () => three.filter((t) => !t.mods.has('ice')).length
    yield d.ask({
      who: 'F',
      text: 'his friends out of the ice',
      of: 3,
      have: free,
      done: () => free() >= 3,
      hints: [
        'Ice breaks if you drop it.',
        'Lift one up high, and let go.',
        'Take it out to the edge of the sky, but not past it.',
      ],
      spot: () => {
        const t = three.find((t) => t.mods.has('ice') && t.state === 'ground')
        return t ? over_(t) : null
      },
      solve: () => {
        const t = three.find((t) => t.mods.has('ice'))
        if (t) c.life.smash(t)
      },
    })
    yield d.scene(
      p,
      null,
      (function* () {
        for (const t of three) {
          t.solo = false
          t.lift.kick(6)
          p.tune(t)
        }
        f.express('delight')
        d.sound?.score.flourish('discover')
        const hops = d.runner.run(
          (function* (): Beat {
            for (let i = 0; ; i++) {
              for (const [k, t] of three.entries()) {
                t.lift.kick(3.4)
                t.yaw = Math.sin(i * 1.6 + k) * 0.5
                yield 0.11
              }
              yield 0.625 - 0.33
            }
          })(),
        )
        // They come straight over to where he can see them.
        const near: [number, number][] = [
          [-0.7, -0.03],
          [-0.8, 0.13],
          [-0.88, -0.16],
        ]
        for (const [i, t] of three.entries()) {
          t.dir.copy(p.dry(...near[i]))
          t.pos.copy(t.dir).multiplyScalar(p.floor(t.dir) + t.floats)
          t.up.copy(t.dir)
          p.tune(t)
        }
        f.looking = true
        f.lookAt.copy(over_(three[0]))
        yield d.crane(function* (crane) {
          // Up it comes behind them, like a moon.
          crane.cut(cheek(p, 3.4, [-0.66, -0.6, 1.27, -0.6, 0.05, 43], [-0.54, -0.5, 1.42, -0.57, 0.05, 42]))
          yield 1.2
          yield d.say('f15')
          yield 0.5
          crane.cut(cheek(p, 4, [-0.14, -0.13, 1.4, -0.54, 0.03, 40], [-0.05, -0.1, 1.48, -0.49, 0.03, 40]))
          void g.album.take('friends', 1.6)
          yield 1.9
        })
        f.looking = false
        g.rig.cut({ yaw: 0, dist: 5.3, pitch: 0.06, aim: [0, 0.5, 0], shift: [0, 0.02] })
        f.express('bliss')
        yield 2
        hops.stop()
      })(),
      { light: 0.31 },
    )
    d.energy(0.5)
  })
  c.life.stocked.add('frost')
  p.locals.set('penguin', FRIENDS)

  // ---- one note
  yield d.once('fsong', function* () {
    yield 1.2
    yield d.scene(
      p,
      { dist: 3.05, pitch: 0.03 },
      (function* () {
        yield d.say('f16')
        yield d.say('f17')
        d.energy(0.3)
        yield d.crane(function* (crane) {
          // He takes his time.
          crane.cut(around(p, { yaw: 0.16, pitch: -0.2, dist: 2.5, aim: [0, -0.1, 0], fov: 40 }, { yaw: 0.1, pitch: -0.24, dist: 2.2 }, 7)) // prettier-ignore
          yield d.cue(4, 0.6)
          yield BAR * 0.9
          f.express('sneeze', { open: 0.2, brow: 0.5 })
          L.squash.to = 0.05
          void g.album.take('note', 1.5)
          yield BAR * 1.1
          L.squash.to = 0
          L.squash.kick(-2.4)
          joins(d, 'frost', 1.05)
          d.swell(1.5, 6)
          // It is a very good note. It goes right through everybody.
          g.rig.shake(0.75)
          crane.cut(around(p, { yaw: 0, pitch: -0.02, dist: 2.15, aim: [0, -0.3, 0], fov: 44 }, { yaw: 0, pitch: 0, dist: 2.75 }, 5)) // prettier-ignore
          const st = g.stage
          st.project(f.point(0, L.who.face.mouth.y, 0.02), v)
          st.shockAt.set(v.x, v.y)
          d.runner.run(
            over(1.5, (k) => {
              st.shock = k * 1.8
              st.shockPower = k < 1 ? 0.9 * (1 - k) : 0
            }),
          )
          for (let i = 0; i < 9; i++) {
            const at = new T.Vector3(...fromLonLat((i - 4) * 0.23, 0.95)).multiplyScalar(1.05)
            burst(p, at, { kind: ['puff', 'flake'], n: 7, colour: ['#ffffff', '#dff3ff'], size: 0.035, speed: 0.35, up: 0.25, drag: 1.4, life: 1.5 }) // prettier-ignore
          }
          yield over(BAR * 1.95, (k) => {
            g.rig.shake(0.34 * (1 - k * k))
          })
        })
        g.rig.cut({ dist: 2.8 })
        yield 0.3
        f.express('sad')
        yield d.say('f18')
        yield 1.1
        yield d.say('f19')
      })(),
    )
    d.energy(0.5)
    yield 0.7
    yield d.say('f20')
  })
}

/** The camera's longitude, latitude and height; what it looks at; and how wide. */
type Seen = [number, number, number, number, number, number]
/** On his cheek with somebody small, and the enormous eye next to them. */
const cheek = (p: Place, seconds: number, a: Seen, b: Seen) => {
  const G = p.living.ground,
    from = p.game.time
  const on = (lon: number, lat: number, r: number) =>
    G.localToWorld(new T.Vector3(...fromLonLat(lon, lat)).multiplyScalar(r))
  return (): Pose => {
    const k = 1 - (1 - clamp((p.game.time - from) / seconds)) ** 1.6
    const [x, y, z, u, w_, fov] = a.map((q, i) => lerp(q, b[i], k))
    const at = on(x, y, z)
    return {
      at,
      to: on(u, w_, 1.05),
      up: on(-0.7, 0.55, 1).sub(p.position).normalize(),
      fov,
      aperture: 0.015,
      focus: at.distanceTo(on(-0.74, 0, 1.05)),
    }
  }
}

/** The whole business of the towing. */
function* thaw(d: Director, ice: Ice): Beat {
  const g = d.game,
    p = d.place('frost'),
    L = p.living,
    f = L.face
  const ring = new Cosy(...RIGHT)
  g.stage.scene.add(ring)
  let pulling = false,
    warm = 0,
    melted = 0,
    hot = 0
  let pulled = 0
  const goal = new T.Vector3().copy(p.position)
  const wide = { centre: g.rig.wide.centre.clone(), dist: g.rig.wide.dist, pitch: g.rig.wide.pitch }
  g.onHaul = (_, to) => {
    goal.set(to.x, L.home.y * 0.4, to.z)
    const r = Math.hypot(goal.x, goal.z) || 1
    const k = clamp(r, 21, 72) / r
    goal.x *= k
    goal.z *= k
    // There is only so much room.
    for (const o of g.places.values()) {
      if (o === p || o.secret) continue
      v.copy(goal).sub(o.position).setY(0)
      const gap = 11.5
      if (v.length() < gap)
        goal
          .copy(o.position)
          .add(v.setLength(gap))
          .setY(L.home.y * 0.4)
    }
  }
  const off = g.on('tow', ({ held }) => {
    pulling = held
    if (held) {
      f.express('shock')
      if (!d.talk.said('f5')) d.talk.chat('f5')
      d.sound?.engine.play('gong', { gain: 0.4, bus: 'effects', rate: 0.8 })
    } else {
      const r = p.position.length()
      if (r > RIGHT[1]) d.talk.chat('f7', 6)
    }
    if (d.sound) d.sound.strain = held ? 1 : 0
  })
  g.rig.overview = true
  const asked = d.ask({
    who: 'F',
    text: 'mmf',
    done: () => melted >= 1,
    hints: [
      [
        'The new beam can pull a planet. Zoom out, or press M.',
        'The new beam can pull a planet. Pinch, or press the map button.',
        'The new beam can pull a planet. Press B.',
      ],
      [
        'Take hold of Frost, and drag him towards the sun.',
        'Put a finger on Frost, and drag him towards the sun.',
      ],
      'Inside the gold stitches is just right.',
    ],
    spot: () => (g.rig.far > 0.5 ? p.position.clone() : null),
    solve: () => {
      if (!g.rig.isWide) return g.rig.stepBack()
      goal.set(-31, 1, -21)
    },
  })
  const watch = (function* (): Beat {
    yield (dt) => {
      const speed = v.copy(goal).sub(p.position).length()
      p.position.lerp(goal, ease(pulling ? 2.6 : 1.6, dt))
      if (pulling && (pulled += dt) > 2) d.talk.chat('f22', 9e9)
      const r = p.position.length()
      const cosy = r > RIGHT[0] && r < RIGHT[1] ? 1 : 0
      ring.on.value = lerp(ring.on.value, g.rig.far > 0.4 && (pulling || r < 60) ? 1 : 0, ease(3, dt))
      ring.right.value = lerp(ring.right.value, cosy, ease(6, dt))
      ring.time.value = g.time
      const heat = smooth(66, 24, r)
      warm = lerp(warm, heat, ease(2, dt))
      ice.u.uMelt.value = warm * 0.75
      // He looks at whoever is pulling, as long as the sun is on his face.
      if (g.rig.far > 0.3) {
        const sun = Math.atan2(-p.position.x, -p.position.z)
        const want = sun + clamp(wrap(-sun), -1, 1)
        L.spin += wrap(want - L.angle) * ease(2.4, dt)
      }
      f.lookAt.set(0, 0, 0)
      f.looking = g.rig.far > 0.4
      if (r < RIGHT[0] - 1) {
        hot += dt
        f.burden({ blush: 1.4 })
        if (Math.random() < dt * 14)
          burst(p, w.randomDirection().multiplyScalar(1.12), {
            kind: ['drop', 'puff'],
            n: 2,
            colour: ['#ffffff', '#cfefff'],
            size: 0.06,
            speed: 0.4,
            up: 0.6,
            drag: 1.4,
          })
        if (hot > 0.7) d.talk.chat('f6', 7)
      } else {
        hot = 0
        f.burden({})
      }
      // A closer look at the job in hand.
      const k = ease(1.6, dt)
      const busy = pulling || cosy
      // On a narrow screen that would leave no room for where he is to go.
      const room = smooth(0.6, 1.4, g.stage.camera.aspect)
      g.rig.wide.dist = lerp(g.rig.wide.dist, busy ? lerp(80, 66, room) : wide.dist, k)
      g.rig.wide.centre.lerp(busy ? v.copy(p.position).multiplyScalar(lerp(0.3, 0.62, room)) : wide.centre, k)
      ice.u.uCrack.value = lerp(ice.u.uCrack.value, cosy ? 1 : r < 52 ? 0.35 : 0, ease(cosy ? 1.2 : 2, dt))
      // Held there for a moment, or left there.
      melted += cosy && speed < 6 ? dt / (pulling ? 1.6 : 0.9) : -melted
      return melted >= 1
    }
  })()
  yield race(asked, watch)
  off()
  d.ui?.granted()
  g.onHaul = null
  if (g.hand.tow) g.hand.tow = null
  if (d.sound) d.sound.strain = 0
  d.asking = null
  // Off it comes.
  ring.on.value = 0
  g.stage.scene.remove(ring)
  d.talk.scene++
  g.rig.locked = true
  g.save.moved.frost = goal.toArray().map((n) => Math.round(n * 100) / 100) as [number, number, number]
  f.burden({})
  delete d.talk.special.F
  // The way he is facing now is what time it is.
  skip(p, L.phase - L.spin / TAU)
  L.spin = 0
  g.rig.locked = false
  g.rig.go(p, { dist: 3.7, pitch: 0.06 })
  yield () => !g.rig.travelling
  g.rig.locked = true
  g.hand.enabled = false
  g.hand.post = [-0.6, -0.34]
  f.looking = false
  f.express('surprise')
  d.sound?.engine.play('ratchet', { gain: 0.3, bus: 'effects', rate: 0.6 })
  yield over(1.1, (k, dt) => {
    ice.u.uCrack.value = 1 + k
    g.rig.shake(0.18 + 0.3 * k)
    if (Math.random() < 18 * dt)
      d.sound?.engine.play('smash', {
        gain: 0.1 + 0.2 * k,
        rate: 1.5 + Math.random(),
        bus: 'effects',
        pan: Math.random() - 0.5,
      })
  })
  d.sound?.engine.play('smash', { gain: 1, rate: 0.7, bus: 'effects', room: 0.6 })
  d.sound?.engine.play('boom', { gain: 0.9, bus: 'effects', room: 0.5 })
  d.sound?.score.flourish('big')
  g.stage.blink = 0.3
  L.hop.kick(8)
  g.rig.shake(0.8)
  burst(p, v.set(0, 0, 1.15), {
    kind: ['flake', 'sparkle', 'drop'],
    n: 70,
    colour: ['#ffffff', '#cfefff', '#a9dcff'],
    size: 0.05,
    speed: 2.2,
    up: 1,
    life: 1.8,
    drag: 0.7,
    weight: 0.5,
    spin: 6,
    spread: 0.9,
  })
  d.runner.run(
    (function* (): Beat {
      yield over(3.2, (k) => void (ice.u.uBreak.value = k * 3.2))
      ice.dispose()
    })(),
  )
  yield 1.5
  d.talk.rest.F = 'calm'
  yield d.say('f8')
  Object.assign(g.rig.wide, wide)
  d.talk.scene--
  g.hand.enabled = true
  g.hand.post = null
  p.hold = null
  g.rig.free()
}
