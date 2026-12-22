/** Lagoon: under her own sea, and none too sure how she got there. */
import * as T from 'three'
import { BAR } from '../core/clock'
import { clamp } from '../core/util'
import { fromLonLat } from '../world/sculpt'
import { joins, nearestWild, over_, put, spotOn } from './bram'
import type { Company } from './company'
import { portrait, type Director } from './director'
import { race, type Beat } from './runner'

const v = new T.Vector3()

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
        'Hold on to the moon, and drag it away from her face.',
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
        'Drag to look round the other side of her.',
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
        if (d.sound) {
          d.sound.score.whales = true
          d.sound.score.flourish('discover')
        }
        for (const [i, w] of tide.whales.entries()) {
          w.lift.kick(9)
          w.squash.kick(-6)
          d.sound?.engine.play('bow', {
            note: [38, 45, 50][i],
            gain: 0.6,
            len: 2.6,
            attack: 0.25,
            release: 1,
            room: 0.9,
            bus: 'effects',
          })
          yield 0.45
        }
        yield 1.5
        g.rig.frame({ ...portrait, yaw: Math.PI * 2, dist: 3, pace: 0.8 })
        yield 1.4
        yield d.say('l12')
      })(),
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
        yield d.cue(0, 0.5)
        // Bram, a long way off.
        f.express('curious')
        yield BAR * 1.35
        f.express('surprise')
        yield BAR * 0.65
        joins(d, 'lagoon', 1)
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
