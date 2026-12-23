/** Clouds over a dry world, and what grows under them. */
import * as T from 'three'
import type { Game, Part } from '../game'
import { clamp, smooth } from '../core/util'
import { fromLonLat } from '../world/sculpt'
import type { Place } from './place'
import type { Thing } from './thing'

const W = 192,
  H = 96
const v = new T.Vector3(),
  w = new T.Vector3()
export const rains = (t: Thing) => t.id === 'cloud' || t.id === 'thunder' || t.id === 'cloudsheep'

export class Rain implements Part {
  readonly wet = new Float32Array(W * H)
  private data = new Uint8Array(W * H)
  private map: T.DataTexture
  private dirs: T.Vector3[] = []
  private weigh: number[] = []
  /** 1 where things may grow, 0 on the face: she would rather keep her complexion. */
  private grows: number[] = []
  private total = 0
  private drawn = 0
  private dirty = true
  /** 0..1 of the whole world that is green. */
  cover = 0
  /** Clouds at work right now. */
  falling = 0
  /** Something is being poured straight into the mouth. */
  drinking = 0
  private flowers = 0

  constructor(
    readonly game: Game,
    readonly place: Place,
  ) {
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const lat = ((y + 0.5) / H - 0.5) * Math.PI,
          lon = ((x + 0.5) / W - 0.5) * Math.PI * 2
        this.dirs.push(new T.Vector3(...fromLonLat(lon, lat)))
        const f = place.living.who.face.plate
        const wobble =
          0.05 * Math.sin(lon * 9 + 2) * Math.sin(lat * 11) + 0.03 * Math.sin(lon * 23 + lat * 17)
        const k = smooth(0.94, 1.1, Math.hypot(lon / f.w, (lat - f.y) / f.h) + wobble)
        this.grows.push(k)
        this.weigh.push(Math.cos(lat) * k)
        this.total += Math.cos(lat) * k
      }
    this.map = new T.DataTexture(this.data, W, H, T.RedFormat)
    this.map.wrapS = T.RepeatWrapping
    this.map.minFilter = this.map.magFilter = T.LinearFilter
    const u = place.living.view.terrainMat.uniforms
    u.uRain.value = this.map
    u.uRainOn.value = 1
    if (place.living.grass) place.living.grass.material.uniforms.uRain.value = this.map
    this.load(game.save.rain)
    game.parts.add(this)
  }

  pour(dir: T.Vector3, radius: number, amount: number) {
    const edge = Math.cos(radius)
    for (let i = 0; i < this.dirs.length; i++) {
      const d = this.dirs[i].dot(dir)
      if (d < edge || this.wet[i] >= 1) continue
      const k = Math.min(1, ((d - edge) / (1 - edge)) * 2.4)
      this.wet[i] = Math.min(1, this.wet[i] + amount * k)
      this.dirty = true
    }
  }
  /** Lush all over, more or less. */
  soak(much = 0.62) {
    for (let i = 0; i < this.dirs.length; i++) {
      const d = this.dirs[i]
      const n = Math.sin(d.x * 5.1 + 1) + Math.sin(d.y * 6.3 + d.z * 3) + Math.sin(d.z * 4.7 - d.x * 2.2 + 2)
      if (n / 6 + 0.5 < much + 0.12) this.wet[i] = 1
    }
    this.dirty = true
  }
  at(dir: T.Vector3) {
    const x = Math.floor((Math.atan2(dir.x, dir.z) / (Math.PI * 2) + 0.5) * W) % W,
      y = clamp(Math.floor((Math.asin(clamp(dir.y, -1, 1)) / Math.PI + 0.5) * H), 0, H - 1)
    return this.wet[y * W + x]
  }

  update(dt: number) {
    const p = this.place,
      g = this.game
    this.falling = 0
    let drink = 0
    for (const t of p.things) {
      if (!rains(t) || !t.awake || t.state === 'gone' || t.state === 'orbit') continue
      const big = t.mods.has('big') ? 1.9 : t.id === 'thunder' ? 1.35 : 1
      const r = 0.23 * big
      // Fast enough for a cloud that is being waved about, which is what everybody does with one.
      this.pour(t.dir, r, dt * 2.4)
      this.falling++
      const [fx, fy, fz] = fromLonLat(0, p.living.who.face.mouth.y)
      if (v.set(fx, fy, fz).distanceTo(t.dir) < r * 1.25) drink = 1
      if (g.place !== p || g.rig.far > 0.5) continue
      // Drops.
      for (let i = dt * 180 * big + Math.random(); i >= 1; i--) {
        w.randomDirection()
        w.addScaledVector(t.dir, -w.dot(t.dir)).multiplyScalar(r * 0.62 * Math.sqrt(Math.random()) + 0.001)
        v.copy(t.pos)
          .add(w)
          .addScaledVector(t.dir, t.size * 0.1)
        p.sparks.emit({
          at: v,
          vel: w.copy(t.dir).multiplyScalar(-0.5),
          kind: 'drop',
          colour: '#bfeaff',
          size: 0.012,
          life: 0.42,
          weight: 1.6,
          drag: 0,
        })
      }
      if (Math.random() < dt * 5 * big && this.at(t.dir) > 0.6) this.bloom(t.dir, r)
    }
    this.drinking = drink
    this.drawn -= dt
    if (this.dirty && this.drawn < 0) {
      this.drawn = 0.06
      this.dirty = false
      let sum = 0
      for (let i = 0; i < this.wet.length; i++) {
        this.data[i] = this.wet[i] * this.grows[i] * 255
        if (this.wet[i] > 0.45) sum += this.weigh[i]
      }
      this.cover = sum / this.total
      this.map.needsUpdate = true
    }
  }
  /** Somewhere in view that has not had any yet. */
  driest() {
    let best = -1,
      most = 0
    for (let i = 0; i < this.dirs.length; i += 7) {
      const k = this.grows[i] * (1 - this.wet[i]) * (0.35 + Math.max(0, this.dirs[i].dot(this.place.gaze)))
      if (k > most) {
        most = k
        best = i
      }
    }
    return best < 0 ? null : this.dirs[best]
  }
  /** Something comes up. */
  private bloom(dir: T.Vector3, r: number) {
    if (this.flowers > 34) return
    const p = this.place
    v.copy(dir)
      .add(w.randomDirection().multiplyScalar(r * 0.8))
      .normalize()
    if (this.at(v) < 0.7 || p.facePart(v, 1.1) || p.nearest(v, 0.075) || p.wet(v)) return
    const t = p.spawn(Math.random() < 0.7 ? 'flower' : 'bloom', v)
    t.grow.x = 0.01
    t.grow.to = 0.8 + Math.random() * 0.4
    this.flowers++
    this.game.emit('sprout', { thing: t })
  }

  save() {
    // One bit per block of sixteen: it only has to look the same from here.
    let out = ''
    for (let y = 0; y < H; y += 4)
      for (let x = 0; x < W; x += 24) {
        let n = 0
        for (let k = 0; k < 6; k++) if (this.wet[(y + 2) * W + x + k * 4 + 2] > 0.45) n |= 1 << k
        out += alphabet[n]
      }
    return out
  }
  private load(s?: string) {
    if (!s) return
    let i = 0
    for (let y = 0; y < H; y += 4)
      for (let x = 0; x < W; x += 24) {
        const n = alphabet.indexOf(s[i++] ?? 'A')
        for (let k = 0; k < 6; k++)
          if (n & (1 << k))
            for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) this.wet[(y + a) * W + x + k * 4 + b] = 1
      }
    this.dirty = true
  }
}
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
