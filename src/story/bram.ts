/** Act one: a kind old planet, and the first half of a song. */
import * as T from 'three'
import { BAR, LOOP } from '../core/clock'
import { clamp, lerp } from '../core/util'
import { burst, party } from '../play/effects'
import { bald, type Place } from '../play/place'
import type { Thing } from '../play/thing'
import type { Mod } from '../play/catalog'
import type { Singer } from '../audio/theory'
import { fromLonLat, lonLat } from '../world/sculpt'
import type { Director } from './director'
import { over, race, type Beat } from './runner'
import { perch } from './opening'

const v = new T.Vector3()
export const treeish = (id: string) => ['tree', 'pine', 'oak', 'apple', 'treehouse', 'woolly', 'willow', 'cowtree', 'palm', 'cactus', 'bloom', 'pricklamb'].includes(id)
/** Things that have been put down and are awake, not counting the neighbours. */
export const standing = (p: Place, f: (t: Thing) => boolean = () => true) => p.count((t) => t.awake && !t.mute && t.state === 'ground' && f(t))
/** World position a little above something. */
export const over_ = (t: Thing) => t.place.living.ground.localToWorld(new T.Vector3().copy(t.dir).multiplyScalar(t.pos.length() + t.size * 0.6))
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
/** For robots: put something somewhere as if it had been carried there. */
export function put(p: Place, id: string, dir: T.Vector3, mods: Mod[] = []) {
  const t = p.spawn(id, dir, { awake: true, mods, drop: 0.12 })
  return t
}

/** One of the six takes their part, and keeps it. */
export function joins(d: Director, who: Singer, gain = 0.9) {
  d.sound?.score.singers.set(who, { gain, through: 'plain' })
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
          hints: ['There is somebody standing on it.', 'Point at the sheep, and hold.', 'Hold the button down on the sheep, and drag it away.'],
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
    sheep.solo = sheep.mute = false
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
    const sheep = p.things.find((t) => t.id === 'sheep' && t.awake) ?? put(p, 'sheep', p.dry(-0.75, 0.25))
    yield 0.6
    yield () => sheep.state === 'ground'
    const [lon] = lonLat(sheep.dir.x, sheep.dir.y, sheep.dir.z)
    yield d.scene(
      p,
      { yaw: Math.abs(lon) < 1.5 ? lon * 0.55 : lon, pitch: 0.2, dist: 3.1, pace: 0.8 },
      (function* () {
        yield d.dawnOn(sheep, 0.2)
        f.looking = true
        f.lookAt.copy(over_(sheep))
        d.sound?.voice(sheep, d.sound.engine.now + 0.05, 1.2)
        sheep.hum(1.1, 1)
        g.sparkle(sheep, 'dawn')
        yield 1.5
        f.express('surprise')
        yield d.say('a9')
        yield d.say('a10')
        yield d.say('a11')
      })(),
      { hands: true },
    )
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
      hints: ['Trees, rocks, bushes: anything you can point at comes up.', 'Hold on a tree to pull it up. Let go to put it down.', 'Drag the sky or the ground to look round the other side.'],
      spot: () => nearestWild(p, ['conifer', 'broadleaf'], 0.7, 0.35),
      solve: () => put(p, ['tree', 'rock', 'flower', 'mushroom', 'pine'][Math.floor(Math.random() * 5)], p.dry(Math.random() * 1.6 - 0.8, 0.2 + Math.random() * 0.5)),
    })
    d.energy(0.42)
    yield 1
    yield morning(d, p)
    yield d.say('a13')
  })

  // ---- neighbours
  yield d.once('neighbours', function* () {
    yield 2.5
    yield d.say('n1')
    yield d.say('n2')
    const house = () => p.things.find((t) => t.item && t.state === 'ground' && ['cottage', 'village', 'tower', 'tearoom', 'damphouse', 'knitwear', 'dairy', 'windmill', 'town'].includes(t.id))
    yield d.ask({
      who: 'B',
      text: 'a tree and a rock, on top of each other',
      done: () => !!house(),
      hints: ['Drop one thing on another and see what happens.', 'Pick up a rock, and let go of it on a tree.'],
      spot: () => nearestWild(p, ['rock'], 0.3, 0.3),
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
    yield d.say('n3')
    yield d.say('n4')
    f.looking = false
  })

  // ---- the back of his head
  yield d.once('hair', function* () {
    yield 3
    f.express('shy')
    yield d.say('h1')
    yield d.say('h2')
    yield 0.7
    d.sound?.beep('ask')
    yield 0.9
    yield d.say('h3')
    yield d.say('h4')
    const hair = () => p.things.filter((t) => t.awake && t.state === 'ground' && treeish(t.id) && bald(t.dir) < 1.05)
    yield d.ask({
      who: 'B',
      text: 'four trees, round the back. Nobody need know',
      of: 4,
      have: () => Math.min(4, hair().length),
      done: () => hair().length >= 4,
      hints: ['It is round the other side. Drag to turn him.', 'Carry a tree towards the edge, and he will turn with you.', 'Four trees, in the sandy patch at the back of his head.'],
      spot: () => spotOn(p, Math.PI, 0.3),
      solve: () => put(p, 'tree', v.set(...fromLonLat(Math.PI + (Math.random() - 0.5) * 0.6, 0.3 + (Math.random() - 0.5) * 0.4)).clone()),
    })
    // It takes.
    for (let i = 0; i < 22; i++) {
      const a = i * 2.4,
        r = 0.045 + 0.075 * Math.sqrt(i)
      const dir = new T.Vector3(...fromLonLat(Math.PI + (Math.cos(a) * r) / 0.95, 0.3 + Math.sin(a) * r))
      if (p.nearest(dir, 0.07) || p.wet(dir)) continue
      const t = p.spawn(i % 3 ? 'tree' : 'pine', dir)
      t.mute = true
      t.grow.x = 0.01
      t.grow.to = 0.62 + 0.3 * Math.random()
      t.grow.kick(3)
      burst(p, t.pos, { kind: ['leaf', 'sparkle'], n: 5, colour: ['#9be15d', '#e6ff9a'], size: 0.022, speed: 0.4, up: 0.4, weight: 0.8, spin: 5 })
      d.sound?.engine.play('marimba', { note: 62 + [0, 4, 7, 12, 14, 16, 19, 21, 24][i % 9], gain: 0.3, bus: 'things', room: 0.4 })
      yield 0.075
    }
    d.mark('mane')
    f.express('bliss')
    yield d.say('h5')
    d.energy(0.58)
  })

  // ---- a thumpy bit
  yield d.once('beat', function* () {
    yield 3
    yield d.say('t1')
    yield d.say('t2')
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
        hints: ['Carry something off the side of the world, into the dark.', 'Let go when the dotted ring lights up.', 'Three things going round make a beat.'],
        spot: () => spotOn(p, 1.1, 0.5, 0.5),
        solve: () => {
          const t = p.spawn(['rock', 'sheep', 'mushroom', 'flower'][up() % 4], new T.Vector3(1, 0.2, 0.2).normalize(), { awake: true })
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
    yield BAR
    yield d.say('t4')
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
        yield d.cue(0, 0.5)
        g.rig.frame({ dist: 2.7, fov: 34, pace: 0.28 })
        // Two bars of him, and two of nobody.
        yield BAR * 2 + 0.5
        f.express('curious')
        yield 1.1
        yield d.say('s3')
        yield 0.8
        f.express('sad')
        yield d.say('s4')
        yield 0.5
        yield d.say('s5')
        // Look up.
        g.rig.frame({ yaw: 0.9, pitch: -0.22, dist: 3.4, fov: 44, shift: [-0.42, -0.16], pace: 0.5 })
        p.hold = 0.33
        yield 2.4
        yield d.say('s6', { mood: 'worried' })
        yield 0.6
        g.rig.frame({ yaw: 0, pitch: 0.06, dist: 3.1, fov: 38, shift: [0, 0], pace: 0.8 })
        p.hold = 0.4
        yield 0.7
        yield d.say('s7')
        yield d.say('s8')
      })(),
    )
    d.energy(0.6)
    yield 0.8
    yield d.say('s9')
  })
}

/** The sun comes over and everything standing in the way of it sings. */
export function* morning(d: Director, p: Place, seconds = 11): Beat {
  const g = d.game,
    L = p.living
  const from = 0.1,
    to = 0.68
  yield d.scene(
    p,
    { yaw: -0.75, pitch: 0.24, dist: 3.7, pace: 1.1, fov: 40 },
    (function* () {
      // Skip to just before dawn.
      yield d.dawnAt(p, from)
      const start = L.phase
      yield over(seconds, (k) => {
        const e = lerp(k, k * k * (3 - 2 * k), 0.5)
        L.phase = start + (to - from) * e
        p.hold = L.phase % 1
        const lon = L.dawn - Math.PI * 2 * Math.floor((L.dawn + Math.PI) / (Math.PI * 2))
        g.rig.frame({ yaw: clamp(lon * 0.72, -1.05, 1.05), pace: 1.2 })
      })
      burst(p, v.set(0, 0.8, 0.8).normalize().multiplyScalar(1.3), { kind: ['star', 'sparkle', 'notes'], n: 24, colour: party, size: 0.03, speed: 0.8, up: 0.4, weight: 0.4, spin: 3, life: 1.6 })
      g.rig.frame({ yaw: 0, pitch: 0.08, dist: 3.2, pace: 0.9 })
    })(),
  )
  void LOOP
}
