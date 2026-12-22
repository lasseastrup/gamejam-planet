/** Everything there is to find, all at once: a merry-go-round, with the sun in the middle. */
import * as T from 'three'
import type { Sound } from '../audio/sound'
import { BAR, BEAT, STEP } from '../core/clock'
import { clamp, hash, smooth, TAU } from '../core/util'
import type { Game } from '../game'
import { belongs, items } from '../play/catalog'
import { geometryOf } from '../play/models'
import { bigMaterial, type Big } from '../render/big'
import { Kit, type XYZ } from '../render/kit'
import type { Stage } from './finale'

/** Like a cake: the lowest one is the widest. Every other one goes the other way. */
const RINGS = [
  { r: 14, y: 5.6, way: 1, share: 0.22 },
  { r: 18.6, y: 1.6, way: -1, share: 0.34 },
  { r: 23.4, y: -2.6, way: 1, share: 0.44 },
]
/** Units a second, whichever ring you are on. */
const PACE = 5.4
const colours = ['#ffd76a', '#ff8f4a', '#7fdcff', '#ff9fc6', '#b9f06a', '#fff6d8']
const bulbs = ['#ffcf5a', '#ff5f7e', '#ffcf5a', '#5fd8ff', '#ffcf5a', '#7ee08a']

interface Rider {
  id: string
  mesh: T.Mesh
  ring: (typeof RINGS)[number]
  /** Where on the ring, and how big. */
  a: number
  size: number
  /** Whose it is, and when it sets out. */
  home: T.Vector3
  go: number
  landed: boolean
}
const p = new T.Vector3(),
  q = new T.Vector3(),
  drift = new T.Vector3()

export class Parade {
  readonly group = new T.Group()
  readonly riders: Rider[] = []
  private readonly skin
  /** Fairy lights: two lots, taking turns. */
  private readonly lights: Big[] = []
  private readonly rails: { mesh: T.Mesh; ring: (typeof RINGS)[number] }[] = []
  private readonly spot = new T.Vector3(0, 1, 0)
  private readonly shine = new T.Color()
  private readonly s: Stage
  private time = 0
  private leaving = -1
  private step = -1
  /** Everybody jumps. */
  private jump = 0
  constructor(s: Stage) {
    this.s = s
    const g: Game = s.d.game
    // Everybody gets a little light from the front. They are the stars of this.
    const light = { ...g.sew().light, uKey: { value: this.spot }, uKeyTint: { value: this.shine } }
    this.skin = bigMaterial(light, { kind: 'toy' })
    for (const odd of [0, 1]) this.lights.push(bigMaterial(light, { kind: 'toy', grain: odd + 1 }))
    // Neighbours in the book are neighbours at home, so deal them out like cards.
    const all = Object.keys(items)
      .map((id, i) => ({ id, card: hash(i * 7.7 + 1) }))
      .sort((a, b) => a.card - b.card)
      .map((x) => x.id)
    let from = 0
    for (const [i, ring] of RINGS.entries()) {
      const count = Math.round((TAU * ring.r) / 1.15 / 2) * 2
      for (const odd of [0, 1]) {
        const k = new Kit(9)
        const spot = (a: number, y = 0): XYZ => [ring.r * Math.sin(a), y, ring.r * Math.cos(a)]
        for (let j = odd; j < count; j += 2)
          k.ball(
            bulbs[j % bulbs.length],
            spot((j / count) * TAU, -0.16),
            0.17,
            [1, 1.25, 1],
            { glow: 0.95 },
            0.5,
          )
        if (odd)
          k.rope(
            '#c9862e',
            Array.from({ length: 65 }, (_, j) => spot((j / 64) * TAU)),
            0.09,
            0.09,
            { gloss: 0.7 },
            200,
            6,
          )
        const mesh = new T.Mesh(k.geometry(), this.lights[odd])
        mesh.position.y = ring.y - 0.12
        mesh.frustumCulled = false
        this.group.add(mesh)
        this.rails.push({ mesh, ring })
      }
      const n = i === RINGS.length - 1 ? all.length - from : Math.round(all.length * ring.share)
      for (let k = 0; k < n; k++) {
        const id = all[from + k]
        const mesh = new T.Mesh(geometryOf(id), this.skin)
        mesh.frustumCulled = false
        mesh.scale.setScalar(0.0001)
        this.group.add(mesh)
        this.riders.push({
          id,
          mesh,
          ring,
          a: (k / n) * Math.PI * 2,
          size: 2.2 + 6.5 * items[id].size,
          home: s.P(belongs(id)).position,
          go: 1.5 * BAR * hash(from + k + 3) + 0.05 * i,
          landed: false,
        })
      }
      from += n
    }
    g.stage.scene.add(this.group)
  }
  /** One big leap, all together. */
  leap() {
    this.jump = 1
  }
  /** Home again. */
  leave() {
    this.leaving = this.time
  }
  update(dt: number) {
    const { s } = this,
      sound: Sound | null = s.d.sound,
      song = s.d.game.song
    this.time += dt
    this.jump = Math.max(0, this.jump - dt / 0.9)
    const beat = song.position / BEAT,
      up = Math.sin(this.jump * Math.PI)
    const step = Math.floor(song.position / STEP)
    this.spot.copy(s.d.game.stage.camera.position).setY(18).normalize()
    this.shine.setRGB(0.95, 0.8, 0.72).multiplyScalar(0.25 + 0.75 * smooth(0.95, 0.55, s.d.game.aurora.is))
    // On and off, on the beat.
    const blink = 0.5 + 0.5 * Math.cos(beat * Math.PI)
    for (const [i, l] of this.lights.entries())
      l.uniforms.uTint.value.setScalar(0.35 + 1.9 * (i ? blink : 1 - blink) ** 2).setW(0)
    const gone = this.leaving < 0 ? 0 : clamp((this.time - this.leaving - 0.5) / 0.8)
    const wide = smooth(0, 1, this.time / 1.3) * (1 - smooth(0, 1, gone))
    for (const { mesh, ring } of this.rails) {
      mesh.visible = wide > 0.001
      mesh.scale.setScalar(Math.max(wide, 0.001))
      mesh.rotation.y = (-ring.way * PACE * this.time) / ring.r
    }
    let singer: Rider | null = null,
      nearest = 9
    for (const r of this.riders) {
      const { mesh, ring } = r
      const k = clamp((this.time - r.go) / 1.5)
      const out = this.leaving < 0 ? 0 : clamp((this.time - this.leaving - r.go * 0.16) / 0.9)
      const u = smooth(0, 1, k) * (1 - smooth(0, 1, out))
      mesh.visible = k > 0 && out < 1
      if (!mesh.visible) continue
      const a = r.a + (ring.way * PACE * this.time) / ring.r
      // A wave goes round once a bar, and whoever it reaches hops.
      const wave = (((a / (Math.PI * 2) - (ring.way * beat) / 4) % 1) + 1.5) % 1
      const off = Math.abs(wave - 0.5)
      const hop = Math.exp(-((off / 0.055) ** 2)) * u
      p.set(ring.r * Math.sin(a), ring.y + 0.5 * Math.sin(this.time * 1.7 + r.a * 5) + 1.7 * hop + 4 * up * u, -ring.r * Math.cos(a)) // prettier-ignore
      q.copy(r.home)
      q.y += 3
      mesh.position.lerpVectors(q, p, u)
      mesh.position.y += Math.sin(u * Math.PI) * 8
      const grown = smooth(0, 0.4, k) * (1 - smooth(0.6, 1, out)) * r.size
      const squash = 0.26 * hop + 0.2 * up
      mesh.scale.set(grown * (1 - squash * 0.4), grown * (1 + squash), grown * (1 - squash * 0.4))
      // On the way they are going, and a bit towards whoever is watching from outside.
      const tx = Math.cos(a) * ring.way,
        tz = Math.sin(a) * ring.way
      const fx = tx * 0.55 + Math.sin(a) * 0.83,
        fz = tz * 0.55 - Math.cos(a) * 0.83
      mesh.rotation.set(0, Math.atan2(fx, fz) + (1 - u) * 9, 0.16 * Math.sin(beat * Math.PI + r.a * 9) * u)
      if (k < 1 && Math.random() < dt * 22)
        s.air.emit({ at: mesh.position, vel: drift.randomDirection(), kind: 'sparkle', colour: colours[(r.a * 31) & 3], size: 0.42, life: 0.8, drag: 1, weight: 0, spin: 2 }) // prettier-ignore
      if (k >= 1 && !r.landed) {
        r.landed = true
        sound?.pop(sound.engine.now, 0.05, clamp(p.x / 30, -0.8, 0.8))
      }
      if (u > 0.99 && off < nearest) {
        nearest = off
        singer = r
      }
    }
    // It plays its own instrument when it does.
    if (singer && step !== this.step && this.leaving < 0) {
      this.step = step
      sound?.note(singer.id, sound.engine.now + 0.02, 0.34, clamp(singer.mesh.position.x / 26, -0.8, 0.8))
    }
  }
  done() {
    this.group.removeFromParent()
    this.skin.dispose()
    for (const l of this.lights) l.dispose()
    for (const { mesh } of this.rails) mesh.geometry.dispose()
  }
}
