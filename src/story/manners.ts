/** What everybody does when nothing in particular is going on: ticklish noses, strong opinions, good manners. */
import * as T from 'three'
import { wrap } from '../core/util'
import type { FacePart } from '../core/events'
import { burst } from '../play/effects'
import type { Part } from '../game'
import type { Place } from '../play/place'
import type { Thing } from '../play/thing'
import type { Mood } from '../render/face'
import type { PlanetId } from '../world/cast'
import { fromLonLat } from '../world/sculpt'
import type { Director } from './director'
import type { Who } from './lines'

const whose: Record<PlanetId, Who> = { bram: 'B', lagoon: 'L', honey: 'H', frost: 'F', rose: 'R', mo: 'M' }
type Say = [line: string, chance: number]
/** What gets said about it, and how likely. */
const remarks: Partial<Record<PlanetId, Partial<Record<FacePart, Say[]>>>> = {
  bram: { nose: [['b10', 0.7]], eyeL: [['b9', 0.8]], eyeR: [['b9', 0.8]] },
  lagoon: { nose: [['l18', 0.6]], eyeL: [['l18', 0.4]], eyeR: [['l18', 0.4]] },
  honey: { nose: [['d17', 0.8]], eyeL: [['d17', 0.6]], eyeR: [['d17', 0.6]] },
  frost: { nose: [['f21', 0.9]], eyeL: [['f21', 0.9]], eyeR: [['f21', 0.9]], mouth: [['f21', 0.6]] },
  rose: { nose: [['r22', 0.8]], eyeL: [['r22', 0.7]], eyeR: [['r22', 0.7]] },
}
const homes = [
  'cottage',
  'village',
  'tower',
  'tearoom',
  'damphouse',
  'knitwear',
  'dairy',
  'windmill',
  'town',
  'castle',
  'saloon',
  'bakery',
  'igloo',
  'theatre',
]
/** What Maureen says when nobody else is saying anything: once something has happened, after this long a silence. */
const radio: [line: string, since: string, silence: number][] = [
  ['x4', 'beat', 24],
  ['x8', 'air', 20],
  ['x5', 'wake', 40],
  ['x7', 'lsong', 26],
  ['x6', 'hsong', 26],
]
const v = new T.Vector3(),
  w = new T.Vector3()

export class Manners implements Part {
  /** Who is up and about, and can have opinions. */
  readonly up = new Set<PlanetId>()
  private moods = new Map<Place, number>()
  private itch = new Map<Place, number>()
  private counting = 0
  /** Worth saying, once nobody else is. */
  private mentions: { id: string; again: number; left: number }[] = []
  /** Seconds since the last word from Head Office that nobody asked for. */
  private apart = 0
  /** Seconds without anybody touching anything. */
  private still = 0
  private aside = 0
  private dry = 0
  private moon = new T.Vector3()

  constructor(readonly d: Director) {
    const g = d.game
    g.parts.push(this)
    g.on('poke', ({ place, part, thing }) => this.poke(place, part, thing))
    g.on('eaten', ({ place, thing }) => {
      if (!this.up.has(place.id)) return
      this.feel(place, homes.includes(thing.id) ? 'surprise' : 'curious', 2.4)
    })
    g.on('spat', ({ place, thing }) => {
      if (!this.up.has(place.id)) return
      this.feel(place, 'wince', 1.6)
      if (place.id === 'bram' && homes.includes(thing.id)) d.talk.chat('b8', 40)
      if (place.id === 'honey') d.talk.chat('d18', 60)
    })
    g.on('make', ({ thing, fresh }) => {
      if (fresh) d.ui?.discovered(thing.id)
      const p = thing.place
      if (!this.up.has(p.id)) return
      this.watch(p, thing, 2.6)
      if (!fresh) return
      if (p.id === 'bram')
        d.talk.chat(thing.item?.animal ? 'b4' : 'b3', 70) || (Math.random() < 0.4 && d.talk.chat('b7', 200))
      if (p.id === 'honey') d.talk.chat('d18', 70)
    })
    g.on('give', ({ thing, mod, fresh }) => {
      if (fresh) d.ui?.given(mod)
      if (this.up.has(thing.place.id)) this.watch(thing.place, thing, 2.6)
    })
    g.on('grab', ({ thing, scenery }) => {
      if (scenery && thing.place.id === 'bram' && thing.id === 'rock' && d.flag('wake'))
        d.talk.chat('b2', 400)
      if (scenery && thing.place.id === 'rose' && d.flag('rose')) d.talk.chat('r23', 300)
    })
    g.on('sing', ({ thing, kind }) => {
      if (
        kind === 'dawn' &&
        thing.place.id === 'bram' &&
        ['bush', 'tree', 'pine'].includes(thing.id) &&
        d.flag('wake') &&
        Math.random() < 0.12
      )
        d.talk.chat('b6', 600)
    })
    g.on('arrive', ({ place }) => {
      if (place.id === 'bram' && d.flag('song')) d.talk.chat('b1', 240)
      if (place.id === 'honey' && d.flag('honey')) d.talk.chat('d19', 240)
      if (place.id === 'lagoon' && d.flag('lagoon')) d.talk.chat('l18', 200)
    })
    g.on('orbit', ({ thing }) => this.rings(thing))
    g.on('moon', ({ place, held }) => {
      const m = place.things.find((t) => t.id === 'moon')
      if (!m || !d.flag('lagoon')) return
      if (held) this.moon.copy(m.dir)
      else if (this.moon.angleTo(m.dir) > 0.9) this.mention('l20', 400, 6)
    })
  }

  /** Say this in the next lull, if there is one soon. */
  mention(id: string, again = 9e9, within = 14) {
    if (!this.mentions.some((m) => m.id === id)) this.mentions.push({ id, again, left: within })
  }

  /** Look like this for a while. */
  feel(p: Place, mood: Mood, seconds = 1.8) {
    p.living.face.express(mood)
    this.moods.set(p, seconds)
  }
  /** Look at that. */
  watch(p: Place, t: Thing, seconds: number) {
    if (this.d.talk.scene) return
    this.feel(p, 'curious', seconds)
    p.living.face.lookAt.copy(p.living.ground.localToWorld(v.copy(t.pos)))
  }

  private poke(p: Place, part: FacePart, thing?: Thing) {
    const F = p.living.face
    p.living.squash.kick(part === 'nose' ? 1.1 : 0.7)
    p.living.hop.kick(0.8)
    if (part === 'nose') F.jolt('nose', 10)
    if (part === 'eyeL') F.jolt('lidL', -9)
    if (part === 'eyeR') F.jolt('lidR', -9)
    if (part === 'mouth') F.jolt('open', 6)
    if (!this.up.has(p.id) || this.d.talk.scene) return
    this.feel(p, part === 'mouth' ? 'curious' : 'wince', 1.3)
    for (const [line, chance] of remarks[p.id]?.[part] ?? [])
      if (Math.random() < chance) this.d.talk.chat(line, 45)
    void thing
  }

  /** Things to be counted. */
  private rings(t: Thing) {
    const p = t.place,
      d = this.d
    if (
      p.id === 'bram' &&
      d.flag('song') &&
      !this.counting &&
      p.orbiting.filter((o) => o.id === 'sheep' || o.id === 'lamb').length >= 7 &&
      !d.talk.scene
    ) {
      this.counting = 1
      d.runner.run(this.sheep(p))
    }
    // There is a moon to go over, too.
    if (t.id === 'cow' && p.id === 'lagoon') this.mention('x2')
    const cows = p.orbiting.filter((o) => o.id === 'cow')
    if (cows.length === 8 && d.talk.chat('x3', 9e9)) {
      for (let i = 0; i < 60; i++)
        p.sparks.emit({
          at: v.copy(cows[i % 8].pos),
          vel: w.randomDirection().multiplyScalar(0.5),
          kind: 'star',
          colour: '#fff6d8',
          size: 0.03,
          life: 1.6,
          spin: 3,
        })
      d.sound?.score.flourish('big')
    }
  }
  private *sheep(p: Place) {
    const d = this.d,
      F = p.living.face
    const rest = d.talk.rest.B
    d.talk.rest.B = 'asleep'
    yield d.say('b11')
    F.express('asleep')
    yield 5
    yield d.say('b12')
    d.talk.rest.B = rest
    yield 60
    this.counting = 0
  }

  /** Flowers up the nose. */
  private sniff(p: Place, dt: number) {
    const f = p.living.who.face.nose
    v.set(...fromLonLat(0, f.y))
    const near = p.count(
      (t) =>
        t.state === 'ground' &&
        t.awake &&
        ['flower', 'buttercup', 'bloom', 'hippie'].includes(t.id) &&
        t.dir.distanceTo(v) < f.r * 2.9,
    )
    const was = this.itch.get(p) ?? 0
    const now = near ? was + dt * (0.6 + 0.4 * near) : Math.max(0, was - dt)
    this.itch.set(p, now)
    if (near && Math.floor(now / 0.8) !== Math.floor(was / 0.8)) p.living.face.jolt('nose', 4)
    if (now > 5 && !this.d.talk.scene && !this.d.talk.now) {
      this.itch.set(p, -30)
      this.d.runner.run(this.sneeze(p))
    }
  }
  /** Bless you. */
  *sneeze(p: Place) {
    const F = p.living.face,
      g = this.d.game
    this.d.talk.scene++
    F.express('sneeze')
    this.d.sound?.engine.whoosh({ from: 300, to: 1500, time: 1.1, gain: 0.35, attack: 0.9 })
    yield 1.25
    F.express('choo')
    this.d.sound?.choo()
    p.living.squash.kick(-4)
    g.rig.shake(0.7)
    const [x, y, z] = fromLonLat(0, p.living.who.face.nose.y - 0.1)
    v.set(x, y, z)
    burst(p, v.multiplyScalar(1.12), {
      kind: ['puff', 'petal', 'drop'],
      n: 40,
      colour: ['#ffffff', '#ffd7ea', '#dff3ff'],
      size: 0.05,
      speed: 2.4,
      up: 1.6,
      life: 1.1,
      drag: 2.6,
      spread: 0.1,
    })
    v.normalize()
    for (const t of p.things) {
      if (t.state !== 'ground' || !t.awake || t.fixed) continue
      const d = t.dir.distanceTo(v)
      if (d > 0.75) continue
      p.fillIn(t)
      t.state = 'air'
      t.bounces = 0
      t.vel
        .copy(t.dir)
        .multiplyScalar(1.6 - d)
        .addScaledVector(w.copy(t.dir).sub(v).normalize(), 1.7 - d)
    }
    yield 1.1
    this.d.talk.scene--
    this.feel(p, 'shy', 2)
  }

  update(dt: number) {
    const d = this.d
    for (const [p, left] of this.moods) {
      if (left - dt > 0) this.moods.set(p, left - dt)
      else {
        this.moods.delete(p)
        if (!d.talk.now && !d.talk.scene) p.living.face.express(d.talk.rest[whose[p.id]] ?? 'happy')
      }
    }
    const p = d.game.place
    this.mentions = this.mentions.filter((m) => (m.left -= dt) > 0 && !d.talk.chat(m.id, m.again))
    if (this.up.has(p.id) && !d.game.rig.travelling) {
      this.sniff(p, dt)
      this.vanity(p, dt)
    }
    this.keepCompany(p, dt)
  }

  /** What somebody minds you noticing. */
  private vanity(p: Place, dt: number) {
    const d = this.d,
      g = d.game
    const near = g.rig.far < 0.1 && !d.talk.scene
    if (p.id === 'bram') {
      // He has been asked not to mention the back.
      const side =
        near && !d.asking?.text.includes('round the back') && Math.abs(wrap(g.rig.yaw.x) - 1.7) < 0.6
      this.aside = side ? this.aside + dt : 0
      if (this.aside > 1.4) d.talk.chat('b5', 600)
    }
    if (p.id === 'lagoon') {
      const m = p.things.find((t) => t.id === 'moon')
      this.dry = near && d.flag('lagoon') && m && m.dir.z < -0.5 ? this.dry + dt : 0
      if (this.dry > 12) d.talk.chat('l22', 900)
      if (
        near &&
        d.flag('whales') &&
        !g.save.mods.includes('bubble') &&
        p.things.some((t) => t.id === 'bubble')
      )
        d.talk.chat('l19', 240)
    }
  }

  /** It is a long shift. */
  private keepCompany(p: Place, dt: number) {
    const d = this.d,
      g = d.game
    const touched = g.input.down || g.input.turnX || g.input.turnY || g.input.speed.lengthSq() > 1e-6
    this.still = touched ? 0 : this.still + dt
    this.apart += dt
    if (!d.talk.radio || !d.talk.onAir || d.talk.scene || d.flag('hole') || this.apart < 100) return
    for (const [id, since, silence] of radio) {
      if (!d.flag(since) || d.flag('heard-' + id) || d.talk.quiet < silence) continue
      if (id === 'x5' && this.still < 25) continue
      // Only if they do.
      if (id === 'x8' && (g.rig.far > 0.1 || !this.up.has(p.id) || Math.abs(wrap(g.rig.yaw.x)) > 0.5))
        continue
      if (!d.talk.chat(id)) return
      d.mark('heard-' + id)
      this.apart = 0
      return
    }
  }
}
