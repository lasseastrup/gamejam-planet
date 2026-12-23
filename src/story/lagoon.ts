/** Lagoon: under her own sea, and none too sure how she got there. */
import * as T from 'three'
import { BAR } from '../core/clock'
import { clamp, lerp, smooth } from '../core/util'
import { burst } from '../play/effects'
import { fromLonLat } from '../world/sculpt'
import { joins, nearestWild, over_, put, spotOn } from './bram'
import type { Company } from './company'
import type { Place } from '../play/place'
import { LEASH, type Tide } from '../play/tide'
import type { Pose } from '../play/track'
import { DAY, type Director } from './director'
import { over, race, type Beat } from './runner'
import { clear, ground, lit, noonish, star, sunny, turnedTo } from './shots'

const v = new T.Vector3(),
  UP = new T.Vector3(0, 1, 0)

export function* lagoon(d: Director, c: Company): Beat {
  const g = d.game,
    p = d.place('lagoon'),
    f = p.living.face,
    tide = c.tide,
    moon = tide.moon
  d.talk.rest.L = 'happy'
  // Speech carries, but not very far, under water.
  let wet = 0
  tide.onSurface = (up) => {
    d.talk.special.L = up ? 'plain' : 'water'
    if (!d.flag('air')) return
    if (!up) {
      wet++
      f.snap('sleepy')
      d.talk.chat('l21', 14)
    } else {
      c.manners.feel(p, 'surprise', 1.6)
      d.talk.chat(wet % 2 ? 'l5' : 'l18', 10)
    }
  }
  if (tide.under > 0.5) d.talk.special.L = 'water'

  // ---- the tide
  yield d.once('air', function* () {
    d.music('lagoon', 0.2)
    yield d.here('lagoon')
    p.hold = 0.36
    d.ui?.arrive('Lagoon', 'Mostly sea', p.living.who.colour)
    yield 1.6
    yield d.say('l1')
    yield 0.5
    yield d.say('l21')
    yield 0.4
    yield d.say('l2')
    yield d.say('l3')
    g.power = Math.max(g.power, 2)
    d.sound?.score.flourish('small')
    g.saucer.jolt?.kick(6)
    yield d.ask({
      who: 'L',
      text: 'blbl bl blblbl. Blbl!',
      done: () => tide.under < 0.12,
      hints: [
        'The sea goes wherever the moon goes.',
        [
          'Hold on to the moon, and drag it away from her face.',
          'Put a finger on the moon, and drag it away from her face.',
        ],
        'Drag the moon right round to one side.',
      ],
      spot: () => p.living.ground.localToWorld(v.copy(moon.pos)).clone(),
      solve: () => {
        moon.awake = true
        moon.dir.set(1, 0.1, -0.35).normalize()
      },
    })
    p.hold = null
    f.asleep = false
    c.manners.up.add('lagoon')
    const drop = g.hand.held === moon
    yield d.scene(
      p,
      { dist: 3.15, pitch: 0.06, pace: 0.8 },
      (function* () {
        f.express('surprise')
        d.sound?.score.flourish('discover')
        yield 0.35
        yield d.say('l4')
        yield 0.3
        yield d.say('l5')
        yield d.say('l6')
        yield 0.3
        f.lookAt.copy(p.living.ground.localToWorld(v.copy(moon.pos)))
        f.looking = true
        yield d.say('l7')
        f.looking = false
      })(),
      { hands: drop, light: 0.38 },
    )
    d.energy(0.4)
  })
  c.life.stocked.add('lagoon')

  // ---- a word on the tip of her tongue
  yield d.once('tongue', function* () {
    yield 1.2
    const [x, y, z] = fromLonLat(0.015, p.living.who.face.mouth.y - 0.012)
    const fish = p.spawn('fish', v.set(x, y, z), { awake: true })
    fish.solo = fish.mute = true
    fish.grow.to = 1.9
    fish.state = 'hung'
    fish.behave = (dt, time) => {
      if (fish.state !== 'hung') return
      fish.up.copy(p.above)
      // Half in, half out, and not enjoying either.
      fish.pos.copy(fish.dir).multiplyScalar(p.living.radiusAt(fish.dir) + 0.012 + Math.sin(time * 3) * 0.006)
      fish.leanZ.to = Math.sin(time * 5) * 0.2
      void dt
    }
    const took = () => fish.state !== 'hung'
    yield d.scene(
      p,
      { dist: 2.7, pitch: -0.02, aim: [0, -0.06, 0], fov: 38, pace: 0.8 },
      (function* () {
        f.burden({ open: 0.5 })
        yield race(d.say('l8'), took)
        yield race(0.5, took)
        if (!took()) yield race(d.say('l9'), took)
        f.burden({ open: 0.95, wide: 0.1 })
        yield d.ask({
          who: 'L',
          text: 'what is it called? It is on the tip of her tongue',
          done: took,
          hints: ['It is a fish.', 'It is on her tongue. Pick it up.'],
          spot: () => p.living.ground.localToWorld(v.copy(fish.pos)).clone(),
          solve: () => g.hand.take(fish, false),
        })
        f.burden({})
        fish.solo = fish.mute = false
        fish.grow.to = 1
        f.jolt('open', -6)
        yield 0.3
        yield d.say('l10')
      })(),
      { hands: true },
    )
    let t = 0
    yield (dt) => {
      if (g.hand.held === fish && (t += dt) > 20) {
        // For robots.
        g.hand.lose()
        fish.dir.copy(p.dry(0.8, 0.2))
        fish.stand(fish.dir)
        p.tune(fish)
      }
      return g.hand.held !== fish
    }
  })

  // ---- the bass section
  yield d.once('whales', function* () {
    yield 2
    yield d.scene(
      p,
      { dist: 3, pitch: 0.05 },
      (function* () {
        f.express('worried')
        d.sound?.engine.play('bow', {
          note: 40,
          gain: 0.5,
          len: 2.4,
          attack: 0.5,
          release: 0.9,
          room: 0.8,
          bus: 'effects',
          dark: 500,
        })
        yield 1.4
        yield d.say('l11')
      })(),
    )
    yield d.ask({
      who: 'L',
      text: 'some sea for the whales. They are round the back',
      of: 3,
      have: () => tide.afloat,
      done: () => tide.afloat >= 3,
      hints: [
        [
          'Drag to look round the other side of her.',
          'Swipe to look round the other side of her.',
          'The right stick looks round the other side of her.',
        ],
        'Bring the moon round to the whales. The sea will come too.',
        'Hold the moon above the three whales.',
      ],
      spot: () => spotOn(p, Math.PI + 0.08, -0.08, 0.1),
      solve: () => moon.dir.set(-0.1, 0, -1).normalize(),
    })
    tide.wise = true
    yield d.scene(
      p,
      { yaw: Math.PI + 0.1, pitch: 0.16, dist: 2.9, pace: 0.9, shift: [0, 0] },
      (function* (): Beat {
        yield bass(d, tide)
        noonish(p, DAY)
        g.rig.cut({ yaw: 0.12, pitch: 0.04, dist: 3.05, fov: 38 })
        f.express('bliss')
        yield 0.35
        yield d.say('l12')
      })(),
      { light: p.living.phase % 1 },
    )
    d.energy(0.52)
  })
  if (d.sound) d.sound.score.whales = true

  // ---- a light left on
  yield d.once('light', function* () {
    yield 2.5
    const lit = () => p.things.find((t) => t.id === 'lighthouse' && t.state === 'ground')
    yield d.scene(
      p,
      { yaw: 0.25, dist: 3, pitch: 0.02, pace: 0.7 },
      (function* () {
        f.express('tender')
        yield d.say('l13')
      })(),
      { light: 0.66 },
    )
    yield d.ask({
      who: 'L',
      text: 'a light left on',
      done: () => !!lit(),
      hints: [
        'That fish was very bright.',
        'What if the fish had something to stand on?',
        'Drop a lamp fish on a rock.',
      ],
      spot: () => {
        const fish = p.things.find((t) => t.id === 'fish' && t.state === 'ground')
        return fish ? over_(fish) : nearestWild(p, ['rock'], 0.6, 0.3)
      },
      solve: () => {
        const dir = p.dry(0.62, 0.36)
        put(p, 'rock', dir)
        const t = p.spawn('fish', dir, { awake: true, drop: 0.35 })
        t.age = 1
      },
    })
    const house = lit()!
    house.solo = true
    yield d.scene(
      p,
      { yaw: 0.2, dist: 2.95, pitch: 0.1, pace: 0.6 },
      (function* () {
        d.energy(0.25)
        // Evening comes on, and there it is.
        yield race(d.dawnAt(p, 0.86), 4)
        f.looking = true
        f.lookAt.copy(over_(house))
        f.express('tender')
        f.star.to = 0.85
        yield 1.2
        yield d.say('l14')
        yield 1.4
        f.star.to = 0
        f.looking = false
      })(),
      { light: clamp(p.living.phase % 1) },
    )
    house.solo = false
  })

  // ---- her bit
  yield d.once('lsong', function* () {
    yield 1
    yield d.scene(
      p,
      { dist: 3.05, pitch: 0.04, pace: 0.7 },
      (function* () {
        d.energy(0.3)
        yield faraway(d, tide)
        noonish(p, DAY)
        g.rig.cut({ yaw: -0.1, pitch: 0.04, dist: 3, fov: 38 })
        f.express('surprise')
        yield d.bar(1.75)
        joins(d, 'lagoon', 1)
        d.swell(1.5, 6)
        g.rig.frame({ dist: 2.65, fov: 34, pace: 0.3 })
        yield BAR * 2 + 0.4
        yield d.say('l15', { mood: 'delight' })
        yield 0.5
        yield d.say('l16')
      })(),
      { light: 0.36 },
    )
    d.energy(0.6)
    yield 0.6
    yield d.say('l17')
  })
}

/** The nearest bit of open sea, if the moon were over it: deep enough, and without treetops sticking out. */
const open = (p: Place, near: T.Vector3) => {
  const L = p.living
  const tops: [T.Vector3, number][] = []
  for (const wild of L.data.props.sets)
    for (let i = 0; i < wild.count; i++) {
      const at = new T.Vector3().fromArray(wild.positions, i * 3)
      if (at.dot(near) > 0.45) tops.push([at.clone().normalize(), at.length() + wild.scales[i]])
    }
  for (const t of p.things)
    if (t.state === 'ground' && t.id !== 'whale') tops.push([t.dir.clone(), t.pos.length() + t.size])
  const high = L.seaRadius(near)
  const one = new T.Vector3(near.z, 0, -near.x).normalize(),
    two = new T.Vector3().crossVectors(near, one)
  let best = near.clone(),
    least = 99
  for (let i = 0; i < 37; i++) {
    const r = Math.ceil(i / 12) * 0.17,
      a = i * (Math.PI / 6)
    const at = near.clone().addScaledVector(one, Math.cos(a) * r).addScaledVector(two, Math.sin(a) * r).normalize() // prettier-ignore
    let bad = r * 0.8 + 20 * Math.max(0, 0.1 - (high - L.radiusAt(at)))
    for (const [dir, top] of tops) {
      const k = dir.dot(at)
      if (k > 0.82 && top > high - 0.06 * (1 - k)) bad += (k - 0.82) * 2
    }
    if (bad > least - 1e-6) continue
    least = bad
    best = at
  }
  return best
}
/** All of them in the deep end at last, one note each, and a moon very pleased with itself. */
function* bass(d: Director, tide: Tide): Beat {
  const g = d.game,
    p = d.place('lagoon'),
    e = d.sound?.engine,
    moon = tide.moon,
    all = [...tide.whales, moon]
  const [one, two, three] = tide.whales
  const yaws = all.map((t) => t.yaw),
    where = moon.dir.clone()
  const pop = (i: number) => {
    const w = tide.whales[i]
    w.lift.kick(9)
    w.squash.kick(-6)
    w.hum(3.6, 1)
    d.runner.run(over(0.4, (k) => void (tide.rise[i] = k)))
    burst(p, v.copy(w.pos).addScaledVector(w.dir, w.size * 0.5), { kind: ['drop', 'drop', 'puff'], n: 40, colour: ['#ffffff', '#c9f6ff'], size: 0.012, speed: 0.3, up: 1, weight: 2, life: 1.1 }) // prettier-ignore
    e?.play('bow', { note: [38, 45, 50][i], gain: 0.6, len: 3.4, attack: 0.2, release: 1.2, room: 0.9, bus: 'effects' }) // prettier-ignore
  }
  if (d.sound) {
    d.sound.score.whales = true
    d.sound.score.flourish('discover')
  }
  yield 0.6
  try {
    yield d.crane(function* (crane) {
      crane.loose = 0.25
      for (const t of all) t.keen = 90
      tide.posing = true
      two.dir.copy(moon.dir.copy(open(p, moon.dir)))
      noonish(p, sunny(p, two.dir, 0.5))
      let { front, right } = lit(p, two.dir, 0.75)
      const beside = (x: number, z: number) => two.dir.clone().addScaledVector(right, x).addScaledVector(front, z).normalize() // prettier-ignore
      const sea = p.living.seaRadius(two.dir)
      /** Where the light is like this, or as near as one gets without a palm tree in the picture. */
      const go = (want: number, spots: [number, number][]) => {
        const turn = clear(p, want, all, (turn) => {
          ;({ front, right } = lit(p, two.dir, turn))
          return spots.map(([x, z]) => [
            beside(x, z).multiplyScalar(sea + 0.06),
            beside(x * 0.5, 0).multiplyScalar(sea + 0.08),
          ])
        })
        ;({ front, right } = lit(p, two.dir, turn))
      }
      go(0.75, [[-0.42, 0.66], [-0.1, 0.66], [0.2, 0.66]]) // prettier-ignore
      const row = () => {
        one.dir.copy(beside(-0.24, 0.05))
        three.dir.copy(beside(0.21, 0.1))
      }
      row()
      one.yaw = 0.35
      two.yaw = 0
      three.yaw = -0.35
      const world = (at: T.Vector3, r: number) => ground(p).localToWorld(at.multiplyScalar(r))
      const up = () => two.dir.clone().transformDirection(ground(p).matrixWorld)
      // Along the top of the water, past everybody.
      let from = g.time
      const past = (): Pose => {
        const k = smooth(0, 2.5, g.time - from)
        const at = world(beside(lerp(-0.42, 0.2, k), 0.66), sea + 0.075),
          to = world(beside(lerp(-0.23, 0.12, k), 0), sea + 0.085)
        return { at, to, up: up(), fov: 38, aperture: 0.02 * p.living.size, focus: at.distanceTo(to) }
      }
      crane.cut(past)
      yield 0.2
      for (const i of [0, 1, 2]) {
        pop(i)
        yield 0.62
      }
      yield 0.3
      // Round, with the sun behind them, and up, to see who did it.
      go(2.3, [[0.1, 0.62]])
      row()
      tide.hang = 1.37
      moon.peers = true
      moon.pos.copy(moon.dir).multiplyScalar(1.56)
      from = g.time
      crane.cut(() => {
        const at = world(beside(0.1, 0.62 - 0.02 * (g.time - from)), sea + 0.045),
          to = world(two.dir.clone(), 1.35)
        return { at, to, up: up(), fov: 64 }
      })
      for (const t of all) t.limelight = t === moon ? 0.6 : 0.35
      moon.hum(2.4, 0.5)
      yield 0.25
      for (const w of tide.whales) w.hum(2.6, 1)
      burst(p, v.copy(two.dir).multiplyScalar(sea + 0.1), { kind: ['note', 'notes'], n: 14, colour: ['#ffd84a', '#ffffff', '#8feaff'], size: 0.04, speed: 0.3, up: 0.7, weight: -0.1, life: 2.2 }) // prettier-ignore
      e?.play('ooh', { note: 62, gain: 0.2, len: 2.6, attack: 0.3, release: 1, room: 1, bus: 'effects' })
      void g.album.take('whales', 0.8)
      yield 2.3
    })
  } finally {
    tide.posing = false
    tide.hang = LEASH
    moon.peers = false
    moon.dir.copy(where)
    for (const [i, t] of all.entries()) {
      t.keen = 3
      t.limelight = 0
      t.yaw = yaws[i]
    }
    tide.rise.fill(0)
  }
}

/** Three whales are the first to hear it. Then Bram, a long way off, over the top of her head. */
function* faraway(d: Director, tide: Tide): Beat {
  const p = d.place('lagoon'),
    bram = d.place('bram'),
    e = d.sound?.engine,
    was = { hold: bram.hold, phase: bram.living.phase }
  p.living.face.express('curious')
  const [one, two, three] = tide.whales
  const yaws = tide.whales.map((w) => w.yaw)
  for (const w of tide.whales) w.keen = 90
  try {
    yield d.crane(function* (crane) {
      crane.loose = 0.4
      // All in a row, where the water is deepest.
      tide.posing = true
      const u = p.living.view.uniforms.uTide.value
      two.dir.set(u.x, u.y, u.z).normalize()
      noonish(p, sunny(p, two.dir, 0.42))
      const { front, right } = lit(p, two.dir, 0.8)
      one.dir.copy(two.dir).addScaledVector(right, -0.17).addScaledVector(front, 0.07).normalize()
      three.dir.copy(two.dir).addScaledVector(right, 0.165).addScaledVector(front, 0.1).normalize()
      one.yaw = 0.35
      two.yaw = -0.1
      three.yaw = -0.4
      crane.cut(
        star(p, two, { turn: 0.8, dist: 2.7, low: 0.46, look: 0.4, fov: 36, soft: 0.04, creep: -0.025 }),
      )
      d.runner.run(
        (function* () {
          yield 0.35
          for (const [i, note, wait] of [
            [1, 43, 0.62],
            [0, 50, 0.62],
            [2, 55, 0],
          ] as const) {
            const w = tide.whales[i]
            w.lift.kick(5)
            w.squash.kick(-6)
            w.hum(3.4, 1)
            d.runner.run(over(0.45, (k) => void (tide.rise[i] = k)))
            burst(p, v.copy(w.pos).addScaledVector(w.dir, w.size * 0.8), { kind: ['drop', 'note'], n: 16, colour: ['#ffffff', '#c9f6ff', '#ffd84a'], size: 0.022, speed: 0.3, up: 1, weight: 1.6, life: 1.2 }) // prettier-ignore
            e?.play('bow', { note, gain: 0.42, len: 3.2, attack: 0.2, release: 1.2, room: 1, bus: 'effects' })
            e?.play('ooh', {
              note: note + 12,
              gain: 0.2,
              len: 3,
              attack: 0.2,
              release: 1,
              room: 1,
              bus: 'effects',
            })
            yield wait
          }
        })(),
      )
      yield d.cue(0, 1.7, 2)
      yield d.bar(0)
      noonish(bram, turnedTo(bram, p.position))
      bram.living.face.looking = true
      bram.living.face.lookAt.copy(p.position)
      crane.cut(() => {
        const s = p.living.size
        const to = bram.position.clone()
        const out = to.clone().sub(p.position).setY(0).normalize()
        const at = p.position.clone().addScaledVector(out, -1.75 * s).addScaledVector(UP, 1.44 * s) // prettier-ignore
        const k = Math.max(0, d.sofar)
        return { at, to: to.addScaledVector(UP, -0.1), fov: 8.6 - 0.3 * k, aperture: 0.02, focus: at.distanceTo(to) } // prettier-ignore
      })
      yield d.bar(1.2)
    })
  } finally {
    tide.posing = false
    for (const [i, w] of tide.whales.entries()) {
      w.keen = 3
      w.yaw = yaws[i]
      tide.rise[i] = 0
    }
    bram.living.face.looking = false
    bram.living.phase = was.phase
    bram.hold = was.hold
  }
}
