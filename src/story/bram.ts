/** Act one: a kind old planet, and the first half of a song. */
import * as T from 'three'
import { BAR, STEPS } from '../core/clock'
import { clamp, lerp, mod } from '../core/util'
import { burst, party } from '../play/effects'
import { skip } from '../play/day'
import { bald, type Place } from '../play/place'
import type { Thing } from '../play/thing'
import type { Pose } from '../play/track'
import type { Mod } from '../play/catalog'
import type { Singer } from '../audio/theory'
import { fromLonLat, lonLat } from '../world/sculpt'
import { DAY, portrait, type Director } from './director'
import { over, race, type Beat } from './runner'
import { perch } from './opening'
import { meanwhile, past } from './beep'
import { around, daylit, ground } from './shots'

const v = new T.Vector3()
export const treeish = (id: string) =>
  [
    'tree',
    'pine',
    'oak',
    'apple',
    'treehouse',
    'woolly',
    'willow',
    'cowtree',
    'palm',
    'cactus',
    'bloom',
    'pricklamb',
  ].includes(id)
/** Things that have been put down and are awake, not counting the neighbours. */
export const standing = (p: Place, f: (t: Thing) => boolean = () => true) =>
  p.count((t) => t.awake && !t.mute && t.state === 'ground' && f(t))
/** World position a little above something. */
export const over_ = (t: Thing) =>
  t.place.living.ground.localToWorld(
    new T.Vector3().copy(t.dir).multiplyScalar(t.pos.length() + t.size * 0.6),
  )
export const spotOn = (p: Place, lon: number, lat: number, lift = 0.03) => {
  v.set(...fromLonLat(lon, lat))
  return p.living.ground.localToWorld(new T.Vector3().copy(v).multiplyScalar(p.living.topAt(v) + lift))
}
/** Nearest bit of scenery of a kind to a place, for hints. */
export const nearestWild = (p: Place, kinds: string[], lon: number, lat: number) => {
  const d = new T.Vector3(...fromLonLat(lon, lat))
  let best: T.Vector3 | null = null,
    gap = 9
  for (const set of p.living.data.props.sets) {
    if (!kinds.includes(set.kind)) continue
    for (let i = 0; i < set.count; i++) {
      v.set(set.positions[i * 3], set.positions[i * 3 + 1], set.positions[i * 3 + 2])
      const g = v.normalize().distanceTo(d)
      if (g < gap) {
        gap = g
        best = v.clone()
      }
    }
  }
  return best && p.living.ground.localToWorld(best.multiplyScalar(p.living.topAt(best) + 0.05))
}
/** One of those that is lying about, as near to the middle of the picture as they come. For hints. */
export const lying = (p: Place, id: string) => {
  const [t] = p.things
    .filter((t) => t.id === id && t.state === 'ground' && !t.fixed)
    .sort((a, b) => b.dir.dot(p.gaze) - a.dir.dot(p.gaze))
  return t ? over_(t) : null
}
/** For robots: put something somewhere as if it had been carried there. */
export function put(p: Place, id: string, dir: T.Vector3, mods: Mod[] = []) {
  const t = p.spawn(id, dir, { awake: true, mods, drop: 0.12 })
  return t
}

/** One of the six takes their part, and keeps it. */
export function joins(d: Director, who: Singer, gain = 0.9) {
  d.choir.seats.set(who, gain)
}

export function* bram(d: Director): Beat {
  const g = d.game,
    p = d.place('bram'),
    f = p.living.face
  d.talk.rest.B = 'happy'

  // ---- the sheep
  yield d.once('lid', function* () {
    const sheep = p.things.find((t) => t.id === 'sheep' && t.state === 'hung') ?? perch(d)
    sheep.fixed = false
    yield d.scene(
      p,
      { yaw: -0.1, pitch: 0.12, dist: 2.75, aim: [-0.1, 0.06, 0.2], pace: 0.9 },
      (function* () {
        f.jolt('lidL', 3)
        const line = d.say('a5')
        let t = 0
        yield (dt) => {
          if (Math.floor((t += dt) / 0.7) !== Math.floor((t - dt) / 0.7)) f.jolt('lidL', 2.4)
          return line(dt) || sheep.state === 'held'
        }
        yield d.ask({
          who: 'B',
          text: 'whatever that is off his eyelid',
          done: () => sheep.state === 'held',
          hints: [
            'There is somebody standing on it.',
            ['Point at the sheep, and hold.', 'Tap the sheep.', 'Point at the sheep, and hold A.'],
            [
              'Hold the button down on the sheep, and drag it away.',
              'Keep your finger on the sheep, and drag it away.',
              'Hold A on the sheep, and carry it away.',
            ],
          ],
          spot: () => over_(sheep),
          solve: () => g.hand.take(sheep, false),
        })
        d.sound?.score.flourish('small')
        f.express('surprise')
      })(),
      { hands: true },
    )
    yield d.say('a6')
    let t = 0
    yield (dt) => {
      if (g.hand.held !== sheep) return sheep.state === 'ground'
      // The robot has no idea it is holding anything.
      if ((t += dt) > 30) {
        g.hand.lose()
        sheep.pos.copy(p.dry(-0.75, 0.25)).multiplyScalar(1.2)
        p.release(sheep, null)
      }
      return false
    }
    // It stays a sheep, and stays down here, until it has sung.
    sheep.mute = false
    p.tune(sheep)
    p.hungry = true
    f.star.set(0.7)
    f.star.to = 0
    yield d.say('a7')
    yield 0.4
    yield d.say('a8')
  })

  // ---- he sings
  yield d.once('dawn', function* () {
    const sheep =
      p.things.find((t) => t.id === 'sheep' && t.awake && t.state !== 'orbit') ??
      put(p, 'sheep', p.dry(-0.75, 0.25))
    sheep.solo = true
    yield 0.6
    yield () => sheep.state === 'ground'
    const s = sheep.dir
    const [lon, lat] = lonLat(s.x, s.y, s.z)
    // Low down behind him, looking out at where the sun is going to be. In a moment.
    const out: [number, number, number] = [s.x * 0.98, s.y * 0.98 + 0.05, s.z * 0.98]
    const dawn = sheep.step / STEPS
    sheep.mute = true
    yield d.scene(
      p,
      {
        yaw: lon + 0.5,
        pitch: lat * 0.5 + 0.02,
        dist: 1.02,
        aim: out,
        fov: 36,
        shift: [0, 0.02],
        aperture: 0.4,
      },
      (function* () {
        yield d.later(p, dawn + 0.012, 2.2)
        sheep.mute = false
        d.sound?.voice(sheep, d.sound.engine.now + 0.05, 1.3)
        sheep.hum(1.3, 1)
        sheep.squash.kick(-4)
        g.sparkle(sheep, 'dawn')
        g.sparkle(sheep, 'dawn')
        yield 1.7
        // Who was that?
        d.cut(p, { yaw: clamp(lon * 0.42, -0.6, 0.6), pitch: 0.12, dist: 3 }, 0.34)
        f.looking = true
        f.lookAt.copy(over_(sheep))
        f.express('surprise')
        yield 0.4
        yield d.say('a9')
        yield d.say('a10')
        yield d.say('a11')
      })(),
      { light: mod(dawn - 0.05, 1) },
    )
    sheep.solo = false
  })

  // ---- a few things about
  yield d.once('wake', function* () {
    yield d.say('a12')
    const before = 1
    yield d.ask({
      who: 'B',
      text: 'a few things put about',
      of: 4,
      have: () => clamp(standing(p) - before, 0, 4),
      done: () => standing(p) - before >= 4,
      hints: [
        [
          'Trees, rocks, bushes: anything you can point at comes up.',
          'Trees, rocks, bushes: anything you tap comes up.',
        ],
        [
          'Hold on a tree to pull it up. Let go to put it down.',
          'Tap a tree to pull it up. Tap somewhere else to put it down.',
        ],
        [
          'Drag the sky or the ground to look round the other side.',
          'Swipe to look round the other side.',
          'The right stick looks round the other side.',
        ],
      ],
      spot: () => nearestWild(p, ['conifer', 'broadleaf'], 0.7, 0.35),
      solve: () =>
        put(
          p,
          ['tree', 'rock', 'flower', 'mushroom', 'pine'][Math.floor(Math.random() * 5)],
          p.dry(Math.random() * 1.6 - 0.8, 0.2 + Math.random() * 0.5),
        ),
    })
    d.energy(0.42)
    yield 1
    yield morning(d, p, 11, 'a13')
  })

  // ---- neighbours
  yield d.once('neighbours', function* () {
    yield 2.5
    yield d.aside('n1', 'n2')
    const house = () =>
      p.things.find(
        (t) =>
          t.item &&
          t.state === 'ground' &&
          [
            'cottage',
            // Some trees are palms. He is not fussy.
            'island',
            'village',
            'tower',
            'tearoom',
            'damphouse',
            'knitwear',
            'dairy',
            'windmill',
            'town',
          ].includes(t.id),
      )
    yield d.ask({
      who: 'B',
      text: 'a tree and a rock, on top of each other',
      done: () => !!house(),
      hints: [
        'Drop one thing on another and see what happens.',
        ['Pick up a rock, and let go of it on a tree.', 'Tap a rock, and then tap a tree.'],
      ],
      spot: () => lying(p, 'rock') ?? nearestWild(p, ['rock'], 0.3, 0.3),
      needs: (at) => (at === 'bram' ? ['rock'] : []),
      solve: () => {
        const dir = p.dry(0.8, 0.1)
        put(p, 'tree', dir)
        const r = p.spawn('rock', dir, { awake: true, drop: 0.35 })
        r.age = 1
      },
    })
    d.energy(0.5)
    yield 0.9
    const h = house()
    if (h) {
      f.looking = true
      f.lookAt.copy(over_(h))
    }
    yield d.aside('n3', 'n4')
    f.looking = false
  })

  // ---- the back of his head
  yield d.once('hair', function* () {
    yield 3
    f.express('shy')
    yield d.scene(
      p,
      { dist: 2.9, pitch: 0.02, pace: 0.8 },
      (function* () {
        yield d.say('h1')
        yield d.say('h2')
        yield 0.25
        // It has seen the back of his head.
        const b = g.saucer.pilot
        yield meanwhile(d, p, function* () {
          b.do('stare', { seconds: 4.4 })
          yield 0.8
          b.peek(past(d, -1), 0.7)
          yield 0.85
          b.peek(past(d, 1), 0.7)
          yield 0.6
          f.express('worried')
          yield d.say('h3', { tail: 0.1 })
          b.blink()
          yield 0.45
          b.do('nods')
          d.sound?.beep('yes')
          yield 1.15
        })
        yield d.say('h4')
      })(),
    )
    const hair = () =>
      p.things.filter((t) => t.awake && t.state === 'ground' && treeish(t.id) && bald(t.dir) < 1.05)
    yield d.ask({
      who: 'B',
      text: 'four trees, round the back. Nobody need know',
      of: 4,
      have: () => Math.min(4, hair().length),
      done: () => hair().length >= 4,
      hints: [
        [
          'It is round the other side. Drag to turn him.',
          'It is round the other side. Swipe to turn him.',
          'It is round the other side. The right stick turns him.',
        ],
        [
          'Carry a tree towards the edge, and he will turn with you.',
          'You can swipe with a tree on the beam, too. It comes along.',
        ],
        'Four trees, in the sandy patch at the back of his head.',
      ],
      spot: () => spotOn(p, Math.PI, 0.3),
      solve: () =>
        put(
          p,
          'tree',
          v
            .set(...fromLonLat(Math.PI + (Math.random() - 0.5) * 0.6, 0.3 + (Math.random() - 0.5) * 0.4))
            .clone(),
        ),
    })
    // It takes.
    yield d.scene(
      p,
      { yaw: Math.PI, pitch: 0.36, dist: 2.7, shift: [0, 0], pace: 1.15 },
      (function* () {
        yield 0.9
        for (let i = 0; i < 26; i++) {
          const a = i * 2.4,
            r = 0.045 + 0.075 * Math.sqrt(i)
          const dir = new T.Vector3(...fromLonLat(Math.PI + (Math.cos(a) * r) / 0.95, 0.3 + Math.sin(a) * r))
          if (p.nearest(dir, 0.07) || p.wet(dir)) continue
          const t = p.spawn(i % 3 ? 'tree' : 'pine', dir)
          t.mute = true
          t.grow.x = 0.01
          t.grow.to = 0.62 + 0.3 * Math.random()
          t.grow.kick(3)
          burst(p, t.pos, {
            kind: ['leaf', 'sparkle'],
            n: 5,
            colour: ['#9be15d', '#e6ff9a'],
            size: 0.022,
            speed: 0.4,
            up: 0.4,
            weight: 0.8,
            spin: 5,
          })
          d.sound?.engine.play('marimba', {
            note: 62 + [0, 4, 7, 12, 14, 16, 19, 21, 24][i % 9],
            gain: 0.3,
            bus: 'things',
            room: 0.4,
          })
          yield 0.085
        }
        d.mark('mane')
        yield 0.7
        f.express('bliss')
        // As seen on television: golden light, a wind machine, and somebody with a harp.
        const e = d.sound?.engine
        const on = (lon: number, lat: number, r: number) =>
          ground(p).localToWorld(new T.Vector3(...fromLonLat(lon, lat)).multiplyScalar(r))
        d.runner.run(breeze(p.living.view.uniforms.uGust.value, 8, 0.55))
        yield d.crane(function* (crane) {
          crane.loose = 0.2
          let k = 0
          const light = d.runner.run((dt) => {
            k += dt / 4.2
            // The sun goes down behind it, for as long as this takes.
            skip(p, 0.8 + 0.055 * Math.min(1, k))
            return false
          })
          crane.cut((): Pose => {
            const q = Math.min(1, k)
            const at = on(lerp(3.74, 3.6, q), lerp(0.47, 0.17, q), lerp(1.37, 1.215, q))
            const to = on(lerp(3.04, 3.12, q), 0.3, lerp(1.1, 1.13, q))
            return {
              at,
              to,
              up: on(Math.PI, 0.3, 1).sub(p.position).normalize(),
              fov: lerp(44, 50, q),
              aperture: 0.022,
              focus: at.distanceTo(to) * 0.8,
            }
          })
          for (let i = 0; i < 22; i++)
            e?.play('harp', { note: [50, 55, 59, 62, 64, 67, 71, 74, 76, 79, 83][i % 11] + (i > 10 ? 12 : 0), at: e.now + i * 0.085 + (i > 10 ? 1.1 : 0), gain: 0.2, bus: 'things', room: 0.7, pan: -0.4 + i / 27 }) // prettier-ignore
          yield 1.2
          const said = d.runner.run(d.talk.say('h5'))
          yield d.upto('h5', 7, 0.12)
          light.stop()
          // And the face that goes with it.
          skip(p, DAY)
          crane.cut(
            around(
              p,
              { yaw: -1.02, pitch: 0.12, dist: 2.75, aim: [0, -0.12, 0], fov: 40 },
              { yaw: -0.34, pitch: 0.05, dist: 2.7, aim: [0, -0.2, 0] },
              2.6,
            ),
          )
          yield () => said.done
          // Ting.
          f.express('happy', { lidL: -1.2, smile: 0.4, open: 0.12 })
          yield 0.3
          const at = new T.Vector3(...fromLonLat(-0.07, p.living.who.face.mouth.y + 0.05)).multiplyScalar(
            1.13,
          )
          for (const [size, spin] of [[0.075, 0.5], [0.04, -1.2]]) p.sparks.emit({ at, kind: 'star', colour: '#ffffff', size, spin, life: 0.7, power: 2.2 }) // prettier-ignore
          e?.play('triangle', { gain: 0.4, bus: 'effects', room: 0.6 })
          yield 1.05
          // He has more to say, and not with the back of his head.
          g.rig.cut({ ...portrait, yaw: -0.2, dist: 2.9 })
          g.rig.frame({ dist: 3.2, pace: 0.6 })
        })
      })(),
      { light: daylit(p, new T.Vector3(...fromLonLat(Math.PI, 0.3)), 0.7) },
    )
    d.energy(0.58)
  })

  // ---- a thumpy bit
  yield d.once('beat', function* () {
    yield 3
    yield d.aside('t1', 't2')
    const up = () => p.orbiting.length
    const one = (function* (): Beat {
      yield () => up() > 0
      yield 1.8
      yield d.say('t3')
    })()
    yield race(
      d.ask({
        who: 'B',
        text: 'a beat. Let go of things out past the edge',
        of: 3,
        have: () => Math.min(3, up()),
        done: () => up() >= 3,
        hints: [
          [
            'Carry something off the side of the world, into the dark.',
            'Tap something, and then tap the dark, just off the side of the world.',
          ],
          [
            'Let go when the dotted ring lights up.',
            'Or carry it there with your finger, and let go when the dotted ring lights up.',
          ],
          'Three things going round make a beat.',
        ],
        spot: () => spotOn(p, 1.1, 0.5, 0.5),
        solve: () => {
          const t = p.spawn(
            ['rock', 'sheep', 'mushroom', 'flower'][up() % 4],
            new T.Vector3(1, 0.2, 0.2).normalize(),
            { awake: true },
          )
          t.pos.set(1.45, 0.2 + up() * 0.12, 0.3)
          p.release(t, null)
        },
      }),
      (function* (): Beat {
        yield one
        yield () => false
      })(),
    )
    d.energy(0.75)
    yield d.beat(BAR, 1.5)
    yield ride(d, p)
  })

  // ---- the song
  yield d.once('song', function* () {
    yield 1.5
    yield d.say('s1')
    yield d.scene(
      p,
      { dist: 3.05, pitch: 0.04, pace: 0.7 },
      (function* () {
        yield d.say('s2')
        d.energy(0.34)
        joins(d, 'bram', 1)
        d.swell(1.5, 8)
        yield d.cue(0, 0.5)
        // Two bars of him, and two of nobody.
        yield d.crane(function* (crane) {
          crane.cut(around(p, { yaw: -0.72, pitch: -0.08, dist: 2.9, aim: [-0.06, -0.12, 0], fov: 36 }, { yaw: -0.36, pitch: 0, dist: 2.5 }, 6)) // prettier-ignore
          yield BAR * 2 + 0.1
          // There is a good deal of room next to him.
          const gap = p.living.ground.localToWorld(new T.Vector3(4.4, 0.1, 2.2))
          crane.cut(around(p, { yaw: -0.12, pitch: 0.05, dist: 7.6, aim: [2.05, -0.1, 0], fov: 38, soft: 0 }, { yaw: -0.2, pitch: 0.04, dist: 7.1 }, 14)) // prettier-ignore
          yield 0.7
          f.looking = true
          f.lookAt.copy(gap)
          f.express('curious')
          yield 1
          yield d.say('s3')
          yield 1
          f.express('sad')
          yield d.say('s4')
          yield 0.9
          f.looking = false
        })
        g.rig.cut({ dist: 2.75, fov: 34 })
        g.rig.frame({ dist: 2.6, fov: 34, pace: 0.24 })
        f.express('tender')
        yield 0.35
        yield d.say('s5')
        // Look up.
        d.sunward(p)
        g.rig.frame({ dist: 3.9, pace: 0.25 })
        yield 1.7
        yield d.say('s6', { mood: 'worried' })
        yield 1
        f.looking = false
        d.cut(p, { dist: 3.1 })
        yield 0.4
        yield d.say('s7')
        yield d.say('s8')
      })(),
    )
    d.energy(0.6)
    yield 0.8
    yield d.say('s9')
  })
}

/** Once round the world with whatever is going round it, and then somewhere he can see it go by. */
function* ride(d: Director, p: Place): Beat {
  const g = d.game,
    f = p.living.face,
    G = p.living.ground
  const big = () => [...p.orbiting].sort((a, b) => b.size - a.size)[0]
  if (!big()) return yield d.aside('t4')
  /** The nearest to the end of his nose. */
  const next = () => [...p.orbiting].sort((a, b) => b.pos.z - a.pos.z)[0]
  const fast = new T.Vector3()
  yield d.scene(
    p,
    {},
    (function* () {
      d.cut(p, {}, 0.4, false)
      f.looking = true
      const eyes = d.runner.run(() => {
        const t = next()
        if (t) G.localToWorld(f.lookAt.copy(t.pos))
        return false
      })
      yield d.crane(function* (crane) {
        crane.loose = 0
        if (!g.save.options.calm) {
          const t = big()
          crane.cut((): Pose => {
            // Outside it, looking in, so that he goes past behind.
            const r = t.pos.length()
            fast.set(t.pos.z, 0, -t.pos.x).normalize()
            const at = t.pos.clone().multiplyScalar(1 + 0.62 / r).addScaledVector(fast, 0.16) // prettier-ignore
            at.y += 0.2
            const to = t.pos.clone().multiplyScalar(0.72).addScaledVector(fast, -0.06)
            G.localToWorld(at)
            G.localToWorld(to)
            return { at, to, fov: 58, aperture: 0.02, focus: 0.66 * p.living.size }
          })
          yield d.beat(BAR, 1.2)
        }
        f.express('delight')
        // Right beside the road.
        const { u, v: w, radius } = big().ring!
        const towards = new T.Vector3(Math.sin(0.16), 0, Math.cos(0.16))
        const angle = Math.atan2(w.dot(towards), u.dot(towards))
        const kerb = new T.Vector3().addScaledVector(u, Math.cos(angle)).addScaledVector(w, Math.sin(angle)).multiplyScalar(radius) // prettier-ignore
        const since = g.time
        crane.cut((): Pose => {
          const k = Math.min(1, (g.time - since) / 5)
          const at = kerb.clone().multiplyScalar(1 + (0.62 - 0.1 * k) / radius)
          at.y += 0.13
          const to = new T.Vector3(0.1, -0.13, 0.55)
          G.localToWorld(at)
          G.localToWorld(to)
          return { at, to, fov: 60, aperture: 0.03, focus: at.distanceTo(p.position) - 0.96 * p.living.size }
        })
        yield 0.35
        yield d.say('t4')
        yield d.beat(BAR, 0.6)
      })
      eyes.stop()
      f.looking = false
    })(),
    { light: 0.4 },
  )
}

/** The sun comes over and everything standing in the way of it sings. */
export function* morning(d: Director, p: Place, seconds = 11, after?: string): Beat {
  const g = d.game
  // From wherever most of it can be seen. We stay where we are; it is the light that goes round.
  const about = p.things.filter((t) => t.awake && !t.mute && t.state === 'ground' && t.dir.z > 0)
  const lon = about.reduce((sum, t) => sum + lonLat(t.dir.x, t.dir.y, t.dir.z)[0], 0) / (about.length || 1)
  yield d.scene(
    p,
    { yaw: clamp(lon, -0.6, 0.6), pitch: 0.22, dist: 3.75, fov: 40 },
    (function* () {
      g.rig.frame({ dist: 3.4, pace: 0.12 })
      yield d.later(p, 0.56, seconds)
      burst(p, v.set(0, 0.8, 0.8).normalize().multiplyScalar(1.3), {
        kind: ['star', 'sparkle', 'notes'],
        n: 24,
        colour: party,
        size: 0.03,
        speed: 0.8,
        up: 0.4,
        weight: 0.4,
        spin: 3,
        life: 1.6,
      })
      g.rig.frame({ yaw: 0, pitch: 0.08, dist: 3.2, pace: 0.7 })
      if (!after) return
      yield 0.5
      yield d.say(after)
    })(),
    // Just before dawn.
    { light: 0.02 },
  )
}

/** Wind in the hair. */
export function* breeze(u: T.Vector4, seconds = 3.6, strength = 0.35): Beat {
  yield over(
    seconds,
    (k) => void u.set(0, 0.9, -1.1, -strength * Math.sin(k * Math.PI) * (0.8 + 0.2 * Math.sin(k * 40))),
  )
  u.w = 0
}
