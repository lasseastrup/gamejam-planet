/** A small moon with a big opinion about where the sea should be. */
import * as T from 'three'
import type { Game, Part } from '../game'
import { clamp, ease, lerp, smooth, Spring } from '../core/util'
import { fromLonLat } from '../world/sculpt'
import { burst } from './effects'
import type { Place } from './place'
import type { Thing } from './thing'

const v = new T.Vector3(),
  w = new T.Vector3(),
  side = new T.Vector3(),
  q = new T.Quaternion()
export const LEASH = 1.78
/** How much water it takes to lift a whale. */
const DEEP = 0.055

export class Tide implements Part {
  readonly moon: Thing
  readonly whales: Thing[] = []
  /** How far each of them has come up to sing, 0..1. */
  readonly rise = [0, 0, 0]
  /** Where they were before anybody asked. */
  private readonly beach: T.Vector3[] = []
  /** They stay where they are for a bit. */
  posing = false
  /** How high the moon hangs. It leans in when there is something to listen to. */
  hang = LEASH
  private pull = [new Spring(0, 9, 0.34), new Spring(0, 9, 0.34), new Spring(0, 9, 0.34)]
  private brow = new T.Vector3()
  private home = new T.Vector3()
  /** How far under water the bridge of the nose is, in planet radii. Less than nothing is dry. */
  depth = 1
  /** 0 dry .. 1 properly submerged. */
  under = 1
  private wasUnder = true
  private spout = new Map<Thing, number>()
  onSurface: ((up: boolean) => void) | null = null

  constructor(
    readonly game: Game,
    readonly place: Place,
  ) {
    const F = place.living.who.face
    this.brow.set(...fromLonLat(0, F.eye.y * 0.7))
    const at = game.save.moon
    this.wise = !!game.save.flags.whales
    this.moon = place.spawn('moon', at ? v.set(...at) : v.set(0.12, 0.2, 1), { own: 0.4, awake: !!at })
    const m = this.moon
    m.leash = LEASH
    m.heavy = 2
    m.solo = m.mute = true
    m.grow.set(1)
    m.state = 'hung'
    m.pos.copy(m.dir).multiplyScalar(LEASH)
    m.up.set(0, 1, 0)
    place.fillIn(m)
    place.restless = true
    // Three of them, a long way from anywhere wet.
    for (const [lon, lat, s] of [
      [Math.PI - 0.34, -0.16, 0.2],
      [Math.PI + 0.12, 0.14, 0.25],
      [Math.PI + 0.54, 0.12, 0.17],
    ] as const) {
      const t = place.spawn('whale', v.set(...fromLonLat(lon, lat)), { own: s, awake: true })
      t.solo = t.mute = true
      t.fixed = true
      t.grow.set(1)
      t.yaw = (lon * 7) % 1.4
      this.whales.push(t)
      this.beach.push(new T.Vector3(...fromLonLat(lon, lat)))
      t.behave = (dt, time) => this.swim(t, dt, time)
    }
    this.target(this.pull.map((s) => s))
    this.pull.forEach((s) => s.set(s.to))
    game.parts.add(this)
    game.on('grab', ({ thing }) => {
      if (thing !== m) return
      m.awake = true
      game.emit('moon', { place, held: true })
    })
    game.on('release', ({ thing }) => {
      if (thing !== m) return
      game.save.moon = m.dir.toArray().map((n) => Math.round(n * 1e4) / 1e4) as [number, number, number]
      game.emit('moon', { place, held: false })
    })
    this.apply()
  }

  private target(s: Spring[]) {
    // Straight overhead it can hold up most of an ocean; elsewhere it only leans on it.
    const k = smooth(0.25, 0.97, this.moon.dir.dot(this.brow))
    const lift = lerp(0.062, 0.165, k)
    const d = this.moon.dir
    s[0].to = d.x * lift
    s[1].to = d.y * lift
    s[2].to = d.z * lift
  }
  private apply() {
    const L = this.place.living
    const t = L.view.uniforms.uTide.value
    v.set(this.pull[0].x, this.pull[1].x, this.pull[2].x)
    const n = v.length()
    v.divideScalar(Math.max(1e-6, n))
    t.set(v.x, v.y, v.z, n / L.data.heightScale)
    this.depth = L.seaRadius(this.brow) - L.radiusAt(this.brow)
    this.under = smooth(0.0, 0.085, this.depth)
  }

  /** How many of them have got off the beach. */
  get afloat() {
    return this.whales.filter((t) => this.water(t.dir) > DEEP).length
  }
  private water(dir: T.Vector3) {
    const L = this.place.living
    return L.seaRadius(dir) - L.radiusAt(dir)
  }
  /** Whether they follow the sea about. Not until all three are in: until then, they wait for each other. */
  wise = false

  /** They have been told where to be. Then they are there before anybody takes a picture. */
  line() {
    for (const t of this.whales) t.pos.copy(t.dir).multiplyScalar(t.pos.length())
  }
  private swim(t: Thing, dt: number, time: number) {
    const L = this.place.living
    const deep = this.water(t.dir)
    const i = this.whales.indexOf(t)
    if (deep > DEEP) {
      if (!t.awake) t.awake = true
      // Round and round, wherever it is deepest.
      const u = L.view.uniforms.uTide.value
      if (this.wise) this.home.set(u.x, u.y, u.z)
      else this.home.copy(this.beach[i])
      const spread = this.wise ? 0.42 + i * 0.12 : 0.07
      side.crossVectors(this.home, t.dir).normalize()
      w.copy(t.dir).applyQuaternion(q.setFromAxisAngle(this.home, dt * (this.wise ? 0.1 : 0.4) * (i % 2 ? -1 : 1))) // prettier-ignore
      const off = w.angleTo(this.home)
      w.applyQuaternion(q.setFromAxisAngle(side, (off - spread) * -0.12 * dt))
      if (!this.posing && this.water(w) > DEEP + 0.004 && !this.place.facePart(w, 1.4))
        t.dir.copy(w).normalize()
      t.pos
        .copy(t.dir)
        .multiplyScalar(
          L.seaRadius(t.dir) - t.size * (0.34 - 0.2 * this.rise[i]) + Math.sin(time * 1.3 + i * 2) * 0.008,
        )
      t.leanX.to = Math.sin(time * 1.3 + i * 2 + 1) * 0.12
      t.leanZ.to = 0
      const left = (this.spout.get(t) ?? 1 + i) - dt
      this.spout.set(t, left)
      if (left < 0) {
        this.spout.set(t, 3.5 + Math.random() * 3)
        burst(this.place, v.copy(t.pos).addScaledVector(t.dir, t.size * 0.75), {
          kind: 'drop',
          n: 12,
          colour: ['#ffffff', '#c9f6ff'],
          size: 0.016,
          speed: 0.14,
          up: 0.9,
          weight: 2.4,
          life: 0.9,
        })
        t.squash.kick(-3)
      }
    } else {
      t.pos.copy(t.dir).multiplyScalar(L.radiusAt(t.dir) - t.size * 0.06)
      t.leanZ.to = 0.34 * (i % 2 ? -1 : 1)
      t.leanX.to = 0
      if (Math.random() < dt * 0.28) {
        t.lift.kick(1.6)
        t.squash.kick(3)
      }
    }
  }

  update(dt: number, time: number) {
    const m = this.moon
    if (m.state === 'hung') {
      m.pos.lerp(v.copy(m.dir).multiplyScalar(this.hang + Math.sin(time * 0.8) * 0.012), ease(5, dt))
      m.up.lerp(this.place.above, ease(3, dt)).normalize()
    }
    this.target(this.pull)
    for (const s of this.pull) s.step(dt)
    this.apply()
    const here = this.game.place === this.place && this.game.rig.far < 0.5
    const now = this.under > 0.5
    if (now !== this.wasUnder) {
      this.wasUnder = now
      this.onSurface?.(!now)
      if (here) this.shed(!now)
    }
    // Somebody is breathing down there.
    if (here && this.under > 0.35 && Math.random() < dt * 7) {
      const L = this.place.living
      v.set(...fromLonLat((Math.random() - 0.5) * 0.2, L.who.face.mouth.y + 0.08 + Math.random() * 0.3))
      const r = L.seaRadius(v)
      this.place.sparks.emit({
        at: v.multiplyScalar(r),
        vel: w.copy(v).normalize().multiplyScalar(0.06),
        kind: 'ring',
        colour: '#e8ffff',
        size: 0.012 + Math.random() * 0.026,
        life: 0.7 + Math.random() * 0.5,
        drag: 1,
      })
    }
  }
  /** Water pouring off, or closing over. */
  private shed(up: boolean) {
    const L = this.place.living
    for (let i = 0; i < 26; i++) {
      v.set(...fromLonLat((Math.random() - 0.5) * 1.1, (Math.random() - 0.4) * 0.8))
      const r = Math.max(L.radiusAt(v), L.seaRadius(v)) + 0.02
      w.copy(v).multiplyScalar(0.3 + Math.random() * (up ? 0.7 : 0.4))
      w.y += up ? -0.2 : 0.3
      this.place.sparks.emit({
        at: v.multiplyScalar(r),
        vel: w,
        kind: i % 4 ? 'drop' : 'puff',
        colour: i % 2 ? '#dffcff' : '#8feaff',
        size: i % 4 ? 0.022 : 0.06,
        life: 0.7 + Math.random() * 0.5,
        weight: i % 4 ? 2 : 0.2,
        drag: i % 4 ? 0.1 : 3,
      })
    }
    this.game.emit('land', { thing: this.moon, speed: 0.8, water: true })
  }
  static clamp = clamp
}
