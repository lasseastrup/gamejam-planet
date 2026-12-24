/** Honey: bone dry, and appalled about it. */
import * as T from 'three'
import { BAR, BEAT } from '../core/clock'
import { clamp, drip } from '../core/util'
import { burst, party } from '../play/effects'
import { rains } from '../play/rain'
import type { Thing } from '../play/thing'
import type { PlanetId } from '../world/cast'
import { fromLonLat } from '../world/sculpt'
import { meanwhile } from './beep'
import { joins, lying, over_, put, spotOn } from './bram'
import type { Company } from './company'
import { DAY, type Director } from './director'
import { over, race, type Beat } from './runner'
import { noonish, star, sunny } from './shots'

const v = new T.Vector3(),
  w = new T.Vector3()

export function* honey(d: Director, c: Company): Beat {
  const g = d.game,
    p = d.place('honey'),
    f = p.living.face,
    rain = c.rain
  const mouth = new T.Vector3(...fromLonLat(0, p.living.who.face.mouth.y))
  d.talk.rest.H = d.flag('sip') ? 'smug' : 'sad'
  p.hungry = false

  // ---- a drink
  yield d.once('sip', function* () {
    d.music('honey', 0.15)
    yield d.here('honey')
    d.daylight(p)
    d.ui?.arrive('Honeyvale', 'No refreshments', p.living.who.colour)
    f.express('sleepy')
    yield 1.5
    yield d.say('d1')
    yield 0.3
    yield d.say('d2')
    yield 0.4
    const b = g.saucer.pilot
    yield meanwhile(
      d,
      p,
      function* () {
        // Quite pleased with this.
        b.do('present', { seconds: 9 })
        yield 1.15
        f.express('cross')
        yield d.say('d3', { tail: 0.25 })
        b.stop()
        b.temper = 'worried'
        yield 0.55
        b.do('tug')
        yield 1.1
      },
      { side: -0.16, yaw: -0.16, low: 0.24 },
    )
    yield d.say('d4')
    // And it stays exactly this hot until somebody does something about it.
    const off = g.on('grab', ({ thing }) => {
      if (thing.id === 'cloud' && thing.place.id === 'bram') d.talk.chat('b13', 200)
    })
    let had = 0,
      then = g.time
    yield d.ask({
      who: 'H',
      text: 'water. Now',
      done: () => had > 2.4,
      hints: [
        'There are clouds round at Bram’s.',
        [
          'Pick up a cloud, scroll out with it, and let go over Honey.',
          'Tap a cloud, pinch to see the map, and tap Honey.',
          'Pick up a cloud, press B for the map, and let go over Honey.',
        ],
        ['Hold the cloud over her mouth, and leave it there.', 'Tap her mouth, and leave the cloud there.'],
      ],
      spot: () => (g.place === p ? spotOn(p, 0, mouth.y, 0.02) : null),
      needs: (at) => (at === 'bram' ? ['cloud'] : []),
      solve: () => {
        if (!p.things.some((t) => t.id === 'cloud')) put(p, 'cloud', mouth)
      },
      ...{
        have: () => {
          const dt = g.time - then
          then = g.time
          // Gulp.
          if (rain.drinking) {
            had += dt
            f.burden({ open: 0.9 + 0.35 * Math.sin(had * 14), wide: 0.1 })
            if (Math.floor(had * 2.6) !== Math.floor((had - dt) * 2.6)) {
              d.sound?.engine.tone({ from: 190, to: 320, time: 0.09, gain: 0.32 })
              p.living.squash.kick(0.5)
              burst(p, v.copy(mouth).multiplyScalar(p.living.radiusAt(mouth) + 0.02), {
                kind: 'drop',
                n: 5,
                colour: '#bfeaff',
                size: 0.014,
                speed: 0.4,
                up: 0.4,
                weight: 2,
              })
            }
          } else f.burden({ open: 0.42, wide: 0.05 })
          return 0
        },
      },
    })
    off()
    f.burden({})
    c.manners.up.add('honey')
    yield d.scene(
      p,
      { dist: 3, pitch: 0.05 },
      (function* () {
        d.sound?.score.flourish('discover')
        // Everything that had wilted stands up.
        p.living.hop.kick(6)
        p.living.squash.kick(-3)
        yield d.say('d5')
        yield 0.35
        f.express('shock')
        d.runner.run(tumbleweed(d, c))
        yield d.say('d6')
      })(),
    )
    d.talk.rest.H = 'smug'
    d.energy(0.35)
  })
  c.manners.up.add('honey')

  // ---- roots
  yield d.once('lush', function* () {
    yield 0.8
    yield d.aside('d7')
    const goal = 0.46
    let nagged = false,
      flowers = false
    yield race(
      d.ask({
        who: 'H',
        text: 'to be lush again. All over',
        of: 6,
        have: () => Math.floor(clamp(rain.cover / goal) * 6),
        done: () => rain.cover >= goal,
        hints: [
          [
            'Carry the cloud about. It rains wherever you hold it.',
            'Carry the cloud about with your finger. It rains wherever you hold it.',
          ],
          'Round the back as well.',
          'Two clouds make a thundercloud. That is a lot of rain.',
        ],
        spot: () => {
          const dry = rain.driest()
          return dry && p.living.ground.localToWorld(new T.Vector3().copy(dry).multiplyScalar(1.05))
        },
        // They can take a cloud round the back themselves, and leave it there. But not if it has gone for good.
        needs: (at) => {
          if (at === 'bram') return ['cloud']
          return at === 'honey' && !p.things.some((t) => rains(t) && t.state !== 'orbit') ? ['cloud'] : []
        },
        solve: () => {
          for (let i = 0; i < 6; i++) rain.pour(v.randomDirection(), 0.5, 1)
        },
      }),
      (function* (): Beat {
        for (;;) {
          yield 0.3
          d.energy(0.25 + 0.4 * clamp(rain.cover / goal))
          if (!nagged && rain.cover > goal * 0.4 && !d.talk.now) {
            nagged = true
            yield d.say('d8')
          }
          if (
            !flowers &&
            rain.cover > goal * 0.6 &&
            p.count((t) => t.id === 'flower' || t.id === 'bloom') > 2 &&
            !d.talk.now
          ) {
            flowers = true
            f.express('delight')
            yield d.say('d9')
          }
        }
      })(),
    )
    // The rest comes up by itself.
    yield d.scene(
      p,
      { dist: 3.6, pitch: 0.14 },
      (function* () {
        f.express('bliss')
        d.sound?.score.flourish('big')
        g.rig.frame({ dist: 3.3, pace: 0.3 })
        const shower = drip()
        yield over(2.6, (k, dt) => {
          const y = 1 - 2 * k
          for (let i = shower(540, dt); i > 0; i--) {
            const a = Math.random() * Math.PI * 2,
              r = Math.sqrt(Math.max(0, 1 - y * y))
            v.set(Math.cos(a) * r, y, Math.sin(a) * r)
            if (Math.sin(v.x * 5 + 1) + Math.sin(v.y * 6 + v.z * 3) > -0.9) rain.pour(v, 0.2, 0.7)
            if (Math.random() < 2 / 9)
              burst(p, w.copy(v).multiplyScalar(1.06), {
                kind: ['petal', 'leaf', 'sparkle'],
                n: 2,
                colour: ['#ffd84a', '#9be15d', '#ff9fc6'],
                size: 0.028,
                speed: 0.4,
                up: 0.6,
                weight: 0.5,
                spin: 5,
              })
          }
        })
        for (let i = 0; i < 9; i++) c.life.bloom(p)
        g.rig.frame({ dist: 2.95, pitch: 0.05, pace: 0.7 })
        yield 0.7
        yield d.say('d19')
      })(),
    )
    g.save.rain = rain.save()
    g.keep()
  })

  // ---- not big enough
  yield d.once('jelly', function* () {
    yield 1.2
    const hive = p.things.find((t) => t.id === 'royalhive') ?? put(p, 'royalhive', p.dry(0.98, -0.32))
    hive.awake = true
    p.tune(hive)
    yield d.scene(
      p,
      { yaw: 0.35, dist: 3, pitch: 0 },
      (function* () {
        f.lookAt.copy(over_(hive))
        f.looking = true
        yield d.say('d10')
        f.looking = false
      })(),
    )
    const big = (t: Thing) => t.mods.has('big') && t.state === 'ground'
    const jelly = () => p.things.find((t) => t.id === 'big' && t.state !== 'orbit')
    const needs = (at: PlanetId) => (at === 'honey' && !jelly() ? ['royalhive'] : [])
    const feed = () => {
      const t = p.spawn(
        ['flower', 'cactus', 'rock', 'mushroom'][p.count(big) % 4],
        p.dry(Math.random() * 2.4 - 1.2, 0.5 + Math.random() * 0.3),
        { awake: true },
      )
      t.give('big')
    }
    yield d.ask({
      who: 'H',
      text: 'something bigger. Anything',
      done: () => p.count(big) >= 1,
      hints: ['The royal hive by her chin makes jelly.', 'Drop the jelly on something small.'],
      spot: () => lying(p, 'big') ?? lying(p, 'royalhive'),
      needs,
      solve: feed,
    })
    yield 0.5
    f.express('smug')
    yield d.say('d11')
    yield 0.3
    yield d.aside('d12')
    yield d.ask({
      who: 'H',
      text: 'a big band',
      of: 4,
      have: () => Math.min(4, p.count(big)),
      done: () => p.count(big) >= 4,
      hints: ['Four of anything, so long as it is big.', 'Keep feeding things jelly.'],
      spot: () => lying(p, 'big') ?? lying(p, 'royalhive'),
      needs,
      solve: feed,
    })
    yield 0.5
    yield d.scene(
      p,
      { dist: 3.2, pitch: 0.06 },
      (function* () {
        const band = p.things.filter(big)
        f.express('curious')
        for (const [i, t] of band.slice(0, 4).entries()) {
          t.hum(0.5)
          d.sound?.engine.play(['trombones', 'trumpets', 'tuba', 'trumpets'][i], {
            note: [50, 69, 38, 74][i],
            gain: 0.5,
            bus: 'things',
            room: 0.3,
          })
          yield 0.3125
        }
        yield 0.7
        yield d.say('d13')
        if (d.sound) d.sound.score.brass = 1
      })(),
    )
    d.energy(0.72)
  })
  if (d.sound) d.sound.score.brass = 1

  // ---- hit it
  yield d.once('hsong', function* () {
    yield 1.4
    yield d.scene(
      p,
      { dist: 3.1, pitch: 0.03, pace: 0.8 },
      (function* () {
        yield d.say('d14')
        d.energy(0.5)
        yield band(d)
        noonish(p, DAY)
        g.rig.cut({ yaw: 0.06, pitch: 0.03, dist: 2.9, fov: 34 })
        g.rig.frame({ yaw: 0, dist: 2.6, fov: 34, pace: 0.5 })
        f.express('delight', { open: 0.3, wide: 0.1 })
        yield d.bar(3.8)
        joins(d, 'honey', 1)
        d.swell(1.6, 6)
        d.energy(0.95)
        for (let i = 0; i < 24; i++)
          burst(p, v.set(Math.sin(i), 0.75, 0.7).normalize().multiplyScalar(1.15), {
            kind: ['star', 'paper', 'notes'],
            n: 2,
            colour: party,
            size: 0.03,
            speed: 1,
            up: 0.8,
            weight: 0.8,
            spin: 6,
            life: 1.8,
          })
        yield BAR * 2 + 0.3
        d.energy(0.6)
        yield d.say('d15')
      })(),
    )
    yield 0.6
    yield d.say('d16')
  })
}

/** Four big things, filmed like a band: whoever conducts, then everybody in turn, cut on the beat. */
function* band(d: Director): Beat {
  const g = d.game,
    p = d.place('honey'),
    f = p.living.face,
    who = p.things.filter((t) => t.mods.has('big') && t.state === 'ground').slice(0, 4)
  f.express('happy')
  yield meanwhile(
    d,
    p,
    function* () {
      g.saucer.pilot.do('conduct', { seconds: 12 })
      yield d.cue(0, 1.5, 2)
      yield d.bar(0)
    },
    { side: 0.24, yaw: 0.34, pitch: -0.05, dist: 2.9, low: 0.3 },
  )
  if (!who.length) return yield d.bar(3.4)
  // Swinging: a nod on every beat, and leaning the other way on the next.
  let last = -1,
    now = who[0]
  for (const t of who) t.keen = 90
  const swing = d.runner.run(() => {
    const b = Math.floor(d.sofar / BEAT)
    if (b === last) return false
    last = b
    for (const t of who) {
      t.leanZ.kick(b % 2 ? 2.6 : -2.6)
      if (t !== now) t.squash.kick(1.6)
    }
    now.hum(0.42, 1)
    const at = w.copy(now.dir).multiplyScalar(p.living.radiusAt(now.dir) + now.size * 0.95)
    burst(p, at, { kind: ['note', 'notes'], n: 3, colour: party, size: 0.03, speed: 0.5, up: 0.7, life: 1.3 })
    return false
  })
  try {
    yield d.crane(function* (crane) {
      crane.loose = 0.3
      const cuts = [0, 1, 2, 2.5, 3, 3.4]
      const shots = [
        { turn: 0.75, dist: 2.7, low: 0.16, look: 0.56, creep: 0.09 },
        { turn: -0.8, dist: 2.5, low: 0.2, look: 0.56, creep: -0.08 },
        { turn: 0.55, dist: 2.1, low: 0.6, look: 0.56, creep: 0.14 },
        { turn: -0.6, dist: 2.7, low: 0.34, look: 0.5, creep: 0.14 },
        { turn: 0.9, dist: 3.9, low: 0.5, look: 0.5, creep: 0.06, fov: 40 },
      ]
      for (const [i, shot] of shots.entries()) {
        now = who[i % who.length]
        noonish(p, sunny(p, now.dir, 0.55))
        crane.cut(star(p, now, shot))
        if (i === 1) void g.album.take('band', 0.5)
        yield d.bar(cuts[i + 1])
      }
    })
  } finally {
    swing.stop()
    for (const t of who) t.keen = 3
  }
}

/** It has seen better days too. */
function* tumbleweed(d: Director, c: Company): Beat {
  const p = d.place('honey')
  const t = p.spawn('tumbleweed', v.set(...fromLonLat(-0.9, -0.06)), { own: 0.13, awake: true })
  t.solo = t.mute = t.fixed = true
  t.grow.set(1)
  let lon = -0.95
  t.behave = (dt, time) => {
    if (t.state === 'gone') return
    lon += dt * 0.42
    t.dir.set(...fromLonLat(lon, -0.06 + Math.sin(lon * 2) * 0.03))
    t.pos.copy(t.dir).multiplyScalar(p.living.radiusAt(t.dir) + 0.02 + 0.05 * Math.abs(Math.sin(time * 5)))
    t.leanZ.set(-lon * 9)
  }
  p.living.face.looking = true
  yield over(4.6, () => void p.living.face.lookAt.copy(p.living.ground.localToWorld(v.copy(t.pos))))
  p.living.face.looking = false
  p.remove(t)
  void c
}
