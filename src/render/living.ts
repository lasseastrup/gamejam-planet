/** A world with somebody in it: ground, air, grass, a face, and a day that goes round. */
import * as T from 'three'
import { cast, type CastMember, type HeadId } from '../world/cast'
import type { WorldData } from '../world/generate'
import { clamp, lerp, smooth, Spring, TAU } from '../core/util'
import { PlanetView } from '../tinyplanet/render/PlanetView'
import { sampleSurface, type SurfaceHit } from '../tinyplanet/planet/props'
import { Face } from './face'
import { grassMesh, type Grass } from './grass'
import type { Tier } from './tiers'

/** Height of the noon sun over everybody's equator. */
export const DECLINATION = 0.27
const Y = new T.Vector3(0, 1, 0)

export class Living {
  readonly id: HeadId
  readonly who: CastMember
  readonly view: PlanetView
  readonly face: Face
  readonly data: WorldData
  readonly grass: Grass | null
  /** Things standing on the ground hang from here. */
  readonly ground: T.Group
  readonly home: T.Vector3
  readonly position: T.Vector3
  /** 0..1: midnight at the face is 0, dawn crosses the nose at .25, noon .5, dusk .75. */
  phase = 0.4
  /** Later than it is, by this much of a day; but only for the light. */
  lead = 0
  /** Tangent-ish squash: positive is squat. */
  readonly squash = new Spring(0, 130, 0.32)
  readonly hop = new Spring(0, 90, 0.5)
  /** Extra turn on top of the day, for spinning somebody round. */
  spin = 0
  /** Is this the world we are standing on? */
  focus = false
  light = 1
  protected tilt = new T.Quaternion()
  private sunLon = 0
  private hit: SurfaceHit = { radius: 1, height: 0, nx: 0, ny: 1, nz: 0 }
  private baseSun: number
  private baseSky = new T.Color()
  readonly sunDir = new T.Vector3()
  /** Drawn bigger than life when seen from far away. */
  mag = 1
  /** Somebody very small, drawn a little larger on the map. */
  big = 1
  private magWas = 1
  /** The lean of the axis, without the day. */
  readonly lean = this.tilt

  /** `dress` may change what the ground is made of before anybody gets a face. */
  constructor(data: WorldData, tier: Tier, dress?: (view: PlanetView) => void) {
    this.data = data
    this.id = data.id
    this.who = cast[data.id]
    this.view = new PlanetView(tier.defines)
    this.view.shadowSize = tier.shadow || 1024
    this.view.setQuality(tier.defines)
    dress?.(this.view)
    this.view.setTerrain(data.terrain, data.heightScale, false)
    this.view.applyParams(data.params)
    this.view.setScale(this.who.scale)
    this.view.setProps(data.props)
    this.baseSun = data.params.sunIntensity
    this.baseSky.copy(this.view.uniforms.uSkyLight.value)
    this.home = new T.Vector3(...this.who.home)
    this.position = this.home.clone()
    this.face = new Face(
      this.who,
      this.view,
      data.terrain.mesh,
      data.heightScale,
      data.params.seaLevel,
      data.skin,
      tier.defines,
    )
    this.ground = this.view.spin
    this.ground.add(this.face.group)
    this.grass = data.turf.count ? grassMesh(data.turf, this.view, tier.defines, data.id === 'honey') : null
    if (this.grass) this.ground.add(this.grass)
    this.view.uniforms.uSlant.value = Math.tan(DECLINATION)
    if (data.id === 'honey') {
      // Bone dry until somebody brings a cloud.
      const blank = new T.DataTexture(new Uint8Array(4), 1, 1)
      blank.needsUpdate = true
      this.view.terrainMat.uniforms.uRain.value = blank
      this.view.terrainMat.uniforms.uRainOn.value = 1
    }
  }

  /** How much the neighbours shine on somebody's dark side, instead of the night. */
  company = 0
  /** Something is in front of the sun. */
  dim = 0
  /** 0..1: somebody has brought a lamp, and is holding it there. */
  lamp = 0
  readonly lampAt = new T.Vector3()
  private lampOn = false
  /** More sky than usual, and whatever colour it is. */
  readonly sky = new T.Color(0, 0, 0)
  /** For somebody who has another sun altogether: which way it is. */
  sunny: T.Vector3 | null = null
  /** And who lies still instead of turning round. */
  pose: T.Quaternion | null = null
  /** Head back, to look at somebody up there. */
  readonly nod = new T.Quaternion()

  /** Radius of the ground under a planet-local direction. */
  radiusAt(dir: T.Vector3): number {
    const m = this.data.terrain.mesh
    return sampleSurface(m, dir.x, dir.y, dir.z, this.hit) ? this.hit.radius : 1
  }
  surface(dir: T.Vector3): SurfaceHit {
    const m = this.data.terrain.mesh
    sampleSurface(m, dir.x, dir.y, dir.z, this.hit)
    return this.hit
  }
  /** Radius of land or water, whichever is higher, including the tide. */
  topAt(dir: T.Vector3): number {
    return Math.max(this.radiusAt(dir), this.seaRadius(dir))
  }
  seaRadius(dir: T.Vector3): number {
    if (this.data.params.liquid === 'none') return 0
    const t = this.view.uniforms.uTide.value
    return (
      1 +
      (this.data.params.seaLevel + t.w * (dir.x * t.x + dir.y * t.y + dir.z * t.z)) * this.data.heightScale
    )
  }

  /** Radius in the world as drawn. */
  get size() {
    return this.who.scale * this.mag
  }
  /** How far the ground has turned round its axis. */
  get angle() {
    return this.sunLon + Math.PI - TAU * this.phase + this.spin
  }

  /** Local longitude at which the sun is rising right now. */
  get dawn() {
    return -Math.PI / 2 + TAU * this.phase
  }

  /** Work out where the ground is, before anybody asks. */
  turn() {
    const v = this.view
    if (this.lampOn && !this.lamp) {
      this.lampOn = false
      v.uniforms.uLamp.value.w = 0
    }
    if (Math.abs(this.mag - this.magWas) > 1e-3 * this.mag) {
      this.magWas = this.mag
      v.setScale(this.who.scale * this.mag)
    }
    if (this.pose && this.sunny) {
      this.sunDir.copy(this.sunny)
      v.root.position.copy(this.position)
      v.root.quaternion.copy(this.pose)
      return
    }
    // Where the sun is from here, and the lean of our axis towards it.
    this.sunDir.copy(this.position).multiplyScalar(-1).normalize()
    const flat = new T.Vector3(this.sunDir.x, 0, this.sunDir.z).normalize()
    const rise = Math.asin(clamp(this.sunDir.y, -1, 1))
    const axis = new T.Vector3().crossVectors(Y, flat)
    this.tilt.setFromAxisAngle(axis, DECLINATION - rise).premultiply(this.nod)
    const s = this.sunDir.clone().applyQuaternion(this.tilt.clone().invert())
    this.sunLon = Math.atan2(s.x, s.z)
    v.root.position.copy(this.position)
    v.root.quaternion.copy(this.tilt).multiply(new T.Quaternion().setFromAxisAngle(Y, this.angle))
    if (this.lead) this.sunDir.applyAxisAngle(tmp.copy(Y).applyQuaternion(this.tilt), TAU * this.lead)
  }

  update(time: number, dt: number) {
    this.turn()
    const v = this.view
    const q = this.squash.step(dt)
    const h = this.hop.step(dt)
    const breath = 0.0035 * Math.sin(time * (this.face.asleep ? 1.1 : 1.7))
    const k = 1 + breath + h * 0.05
    v.spin.scale.set(k * (1 + q * 0.5), k * (1 - q), k * (1 + q * 0.5))
    v.update(time, dt)
    const u = v.uniforms
    u.uSunDir.value.copy(this.sunDir)
    // Nobody has much of a morning, this far out.
    const near = this.sunny ? 1 : smooth(84, 36, this.position.length())
    u.uNight.value = lerp(0.2, 1, near)
    // By lamplight it is not as blue as all that.
    const by = Math.max(this.company, this.lamp * 0.2)
    u.uNightTint.value.set(lerp(0.105, 0.98, by), lerp(0.225, 0.72, by), lerp(0.62, 0.57, by))
    u.uSunColor.value
      .setRGB(1, lerp(0.7, 0.95, near), lerp(0.42, 0.86, near))
      .multiplyScalar(2 * this.baseSun * this.light * lerp(0.3, 1, near) * (1 - this.dim))
    const t = u.uNightTint.value
    u.uSkyLight.value.copy(this.baseSky)
    if (this.dim) u.uSkyLight.value.lerp(dusk.setRGB(t.x * 0.75, t.y * 0.75, t.z * 0.75), this.dim)
    u.uSkyLight.value.add(this.sky)
    if (this.lamp) {
      this.lampOn = true
      u.uLamp.value.set(this.lampAt.x, this.lampAt.y, this.lampAt.z, 2.6 * this.lamp)
      u.uLampTint.value.set(1, 0.74, 0.46, 3.2 * this.size)
    }
    // Dawn travels the way the music reads: left to right.
    u.uDawn.value.set(0, -1, 0, u.uDawn.value.w)
    tmp.set(0, -1, 0).applyQuaternion(v.root.quaternion)
    u.uDawn.value.x = tmp.x
    u.uDawn.value.y = tmp.y
    u.uDawn.value.z = tmp.z
    this.face.update(dt, time)
  }

  /** 1 in daylight, 0 at night, for a planet-local direction. */
  daylight(dir: T.Vector3) {
    tmp.copy(dir).transformDirection(this.ground.matrixWorld)
    return smooth(-0.07, 0.15, tmp.dot(this.sunDir))
  }

  dispose() {
    this.face.dispose()
    this.grass?.geometry.dispose()
    this.grass?.material.dispose()
    this.view.dispose()
  }
}
const tmp = new T.Vector3(),
  dusk = new T.Color()
