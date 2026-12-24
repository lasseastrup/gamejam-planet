/** The camera. It rides with the ground, so the world holds still and the sun goes round. */
import * as T from 'three'
import { clamp, ease, io, lerp, smooth, Spring, steady, wander, wrap } from '../core/util'
import type { Game } from '../game'
import type { Place } from './place'

export interface Shot {
  /** Which side we look from: 0 is face to face. Radians. */
  yaw?: number
  pitch?: number
  /** Distance in planet radii. */
  dist?: number
  /** What is in the middle of the picture, in planet radii, in the planet's own frame. */
  aim?: [number, number, number]
  fov?: number
  roll?: number
  /** Move the picture sideways or up, in half screens. */
  shift?: [number, number]
  /** How briskly to get there. 1 is a person turning their head. */
  pace?: number
  aperture?: number
}

const NEAR = 2,
  EDGE = 0.6,
  REACH = 4.2
/** Zoom 0..EDGE is a distance in radii; EDGE..1 is backing away to see everybody. */
export const zoomFor = (dist: number) => (Math.log(dist / NEAR) / Math.log(REACH)) * EDGE
const distFor = (zoom: number) => NEAR * REACH ** (Math.min(zoom, EDGE) / EDGE)

/** Pictures are composed for screens at least this wide, compared to their height. */
export const NARROW = 1.15
/** With somebody's hands on it, a world may fill the whole width: whatever is on it has to be big enough to be picked up. */
const HANDY = 0.84
/** Unless there is something on the beam that goes round it a long way out, like a moon. That has to fit in as well. */
const OUTER = 1.7
/** On anything narrower, see more above and below rather than cutting people's ears off. */
const roomy = (fov: number, aspect: number, least = NARROW) =>
  aspect >= least ? fov : (Math.atan(Math.tan((fov * Math.PI) / 360) * (least / aspect)) * 360) / Math.PI

const X = new T.Vector3(1, 0, 0),
  Y = new T.Vector3(0, 1, 0),
  Z = new T.Vector3(0, 0, 1)
const qa = new T.Quaternion(),
  qb = new T.Quaternion(),
  va = new T.Vector3(),
  vb = new T.Vector3(),
  vc = new T.Vector3()

interface Pose {
  centre: T.Vector3
  dist: number
  heading: number
  pitch: number
  tilt: T.Quaternion
}
/** A camera on a rail, for when nobody in particular is being circled. */
export interface Film {
  at: T.Vector3
  to: T.Vector3
  up: T.Vector3
  fov: number
  /** Sharp at this distance; the thing looked at, if not said. */
  focus?: number
  aperture?: number
  /** Nearest and furthest, for pictures of very large things. */
  clip?: [number, number]
}
export const film = (): Film => ({
  at: new T.Vector3(),
  to: new T.Vector3(),
  up: new T.Vector3(0, 1, 0),
  fov: 42,
})
const pose = (): Pose => ({
  centre: new T.Vector3(),
  dist: 4,
  heading: 0,
  pitch: 0,
  tilt: new T.Quaternion(),
})

export class Rig {
  place: Place
  /** Relative to the face. */
  readonly yaw = new Spring(0, 46, 1)
  readonly pitch = new Spring(0.08, 46, 1)
  readonly zoom = new Spring(zoomFor(3.6), 30, 1)
  readonly aimX = new Spring(0, 14, 1)
  readonly aimY = new Spring(0, 14, 1)
  readonly aimZ = new Spring(0, 14, 1)
  readonly fov = new Spring(42, 20, 1)
  readonly roll = new Spring(0, 20, 0.8)
  readonly shiftX = new Spring(0, 10, 1)
  readonly shiftY = new Spring(0, 10, 1)
  readonly aperture = new Spring(0.22, 10, 1)
  /** Which way we look at the map from. */
  readonly round = new Spring(0, 40, 1)
  /** The story has the camera; hands off. */
  locked = false
  /** You may look round a little, but not wander off. */
  tether: { yaw: number; pitch: number; reach: number } | null = null
  /** 0 beside somebody, 1 looking at the whole neighbourhood. */
  far = 0
  wide = { centre: new T.Vector3(-3, 0, -9), dist: 92, pitch: 0.62 }
  /** The furthest you may zoom before the overview; before there is an overview, just a wall. */
  overview = false
  /** How far down the camera may go on the map, which is how far up it can look. */
  deep = 0.12
  /** What there is to see by tipping your head right back, once there is anything. */
  above: { at: T.Vector3; q: T.Quaternion; fov: number } | null = null
  /** And how far back it is, 0..1. */
  up = 0
  /** Everybody up there turns round to look at whoever opens the map. That is another picture, wherever we were. */
  formal = false
  /** The map is round the other side of them; and now we are, too. */
  private about = false
  private behind = false
  /** 0..1 on the way somewhere. */
  trip: { from: Pose; t: number; time: number; delta: number; arc: number; done?: () => void } | null = null
  /** Takes over completely while it is there. */
  film: Film | null = null
  private lastA = NaN
  private trauma = 0
  private spinX = 0
  private spinY = 0
  private glideX = 0
  private glideY = 0
  private here = pose()
  /** Distance from the camera to whatever it is circling. */
  reach = 4
  time = 0

  constructor(
    readonly game: Game,
    place: Place,
  ) {
    this.place = place
  }

  shake(amount: number) {
    if (this.game.save.options.calm) amount *= 0.12
    this.trauma = Math.min(1.4, Math.max(this.trauma, amount))
  }

  /** Move to a composed picture. */
  frame(s: Shot) {
    const p = s.pace ?? 1
    const set = (q: Spring, to: number | undefined, k: number) => {
      if (to === undefined) return
      q.to = to
      q.k = k * p * p
      q.c = 2 * Math.sqrt(q.k)
    }
    if (s.yaw !== undefined) set(this.yaw, this.yaw.x + wrap(s.yaw - this.yaw.x), 7)
    set(this.pitch, s.pitch, 7)
    set(this.zoom, s.dist === undefined ? undefined : zoomFor(s.dist), 7)
    const a = s.aim
    set(this.aimX, a?.[0], 7)
    set(this.aimY, a?.[1], 7)
    set(this.aimZ, a?.[2], 7)
    set(this.fov, s.fov, 8)
    set(this.roll, s.roll, 8)
    set(this.shiftX, s.shift?.[0], 6)
    set(this.shiftY, s.shift?.[1], 6)
    set(this.aperture, s.aperture, 8)
  }
  /** Be there already. */
  cut(s: Shot) {
    this.fresh = true
    this.about = false
    this.frame(s)
    for (const q of [
      this.yaw,
      this.pitch,
      this.zoom,
      this.aimX,
      this.aimY,
      this.aimZ,
      this.fov,
      this.roll,
      this.shiftX,
      this.shiftY,
      this.aperture,
    ])
      q.set(q.to)
  }
  /** Give it back to the player, from wherever it is now. */
  free() {
    this.locked = false
    this.tether = null
    this.frame({ aim: [0, 0, 0], fov: 42, roll: 0, shift: [0, 0.05], aperture: 0.22 })
    for (const q of [this.yaw, this.pitch]) {
      q.k = 46
      q.c = 2 * Math.sqrt(46)
      q.to = q.x + q.v * 0.1
    }
    this.zoom.k = 30
    this.zoom.c = 2 * Math.sqrt(30)
    const d = this.dist
    // On a phone there is one good place to stand: as close as it gets with all of it in the picture.
    if (this.game.stage.camera.aspect < HANDY) this.zoom.to = zoomFor(3.5)
    else if (d < 2.6 || d > 5.4) this.zoom.to = zoomFor(clamp(d, 3.4, 4.2))
    this.pitch.to = clamp(this.pitch.to, -1.2, 1.3)
  }

  /** Player input, radians per second-ish. */
  turn(dx: number, dy: number) {
    if (this.locked) return
    if ((dx || dy) && !this.trip) this.grasped(this.game.input.touch ? 170 : 70)
    const k = lerp(1, 0.6, this.far)
    // Up is wherever the picture says it is.
    const c = Math.cos(this.roll.x),
      s = Math.sin(this.roll.x)
    this.spinX = lerp(this.spinX, (dx * c - dy * s) * k, 0.6)
    this.spinY = lerp(this.spinY, (dx * s + dy * c) * k, 0.6)
  }
  /** Something is being held out to the edge, and round it comes. Radians. */
  lean(x: number, y: number) {
    if (this.locked || this.trip) return
    this.grasped(this.game.input.touch ? 170 : 70)
    const c = Math.cos(this.roll.x),
      s = Math.sin(this.roll.x)
    this.yaw.to += (x * c - y * s) * (1 - this.far)
    this.pitch.to += x * s + y * c
  }
  /** By hand, it goes where the hand goes. In a film it takes its time. */
  private grasped(k: number) {
    for (const q of [this.yaw, this.pitch, this.round]) {
      q.k = k
      q.c = 2 * Math.sqrt(k)
    }
  }
  /** Give the globe a spin. Radians a second. */
  fling(x: number, y: number) {
    if (this.locked || this.trip) return
    const k = Math.min(1, 7 / Math.max(Math.hypot(x, y), 1e-3))
    this.glideX = x * k
    this.glideY = y * k
  }
  /** A finger on the globe: it stops. True if it was spinning. */
  still() {
    if (this.locked || this.trip) return false
    const busy = Math.hypot(this.yaw.v, this.pitch.v) > 0.8
    this.spinX = this.spinY = this.glideX = this.glideY = 0
    for (const q of [this.yaw, this.pitch, this.round]) q.to = q.x + q.v * 0.03
    return busy
  }
  /** How far a pixel goes round, in radians: about as far as the ground under it. `quick`: a bit further. */
  grain(quick: number) {
    const { clientWidth: w, clientHeight: h } = this.game.input.el
    const near =
      (2 * Math.tan((this.game.stage.camera.fov * Math.PI) / 360) * Math.max(0.6, this.dist - 1)) / (h || 600)
    return lerp(near * quick, 3.4 / Math.min(w || 800, h || 600), this.far)
  }
  pinch(amount: number) {
    if (this.locked || this.trip) return
    const z = this.zoom
    if (this.isWide) {
      if (amount < -0.02) this.game.enterNearest()
      return
    }
    z.to = clamp(z.to + amount * 0.5, 0.04, this.overview ? 0.7 : zoomFor(6))
    if (z.to > EDGE + 0.04 && this.overview) this.stepBack()
  }
  get isWide() {
    return this.zoom.to > 0.95
  }
  get dist() {
    return distFor(this.zoom.x)
  }
  /** On a narrow screen: further off, and a wider lens. */
  private get back() {
    return clamp(1.45 / this.game.stage.camera.aspect, 1, 1.3)
  }
  /** Where whoever looks at the map is standing; or is going to be, on the way there. */
  lookout(v: T.Vector3) {
    return v
      .set(0, 0, this.wide.dist * this.back)
      .applyAxisAngle(X, -lerp(this.wide.pitch, this.pitch.x, this.far))
      .applyAxisAngle(Y, this.round.x)
      .add(this.wide.centre)
  }
  stepBack() {
    // The map is always the same way up, whichever side of somebody you left from. If that was the wrong side, nobody has to
    // be swung round: the picture melts into the right one on the way. Until then nothing turns.
    const w = this.wide.pitch,
      p = this.pitch
    const round = Math.abs(wrap(this.place.living.angle + this.yaw.x))
    this.about = this.formal || round > 0.44 || Math.abs(w - p.x) > 0.9
    this.round.set(0)
    this.zoom.k = 7
    this.zoom.c = 2 * Math.sqrt(7)
    this.zoom.to = 1
    p.k = 7
    p.c = 2 * Math.sqrt(7)
    p.to = this.about ? p.x : w
    if (this.game.save.options.calm) this.melt()
    this.game.emit('zoom', { far: true })
  }

  /** Be with somebody else, between one frame and the next. */
  jump(to: Place, s: Shot) {
    this.trip = null
    this.place = to
    this.lastA = NaN
    this.cut({ yaw: 0, pitch: 0.05, dist: 3.3, aim: [0, 0, 0], shift: [0, 0.16], fov: 38, roll: 0, ...s })
  }
  /** Fly to somebody. */
  go(to: Place, s: Shot = {}, done?: () => void) {
    const from = pose()
    from.centre.copy(this.here.centre)
    from.dist = this.here.dist
    from.heading = this.here.heading
    from.pitch = this.here.pitch
    from.tilt.copy(this.here.tilt)
    if (to !== this.place) this.game.emit('leave', { place: this.place })
    this.place = to
    this.lastA = to.living.angle
    this.cut({ yaw: 0, pitch: 0.08, dist: 3.6, aim: [0, 0, 0], shift: [0, 0.05], fov: 42, roll: 0, ...s })
    const gap = from.centre.distanceTo(to.position)
    // A little to the side we come from, unless they said.
    if (s.yaw === undefined) this.yaw.set(clamp(wrap(from.heading - to.living.angle), -0.5, 0.5))
    this.trip = {
      from,
      t: 0,
      time: s.pace ? 2.6 / s.pace : 1.9 + Math.min(1.6, gap * 0.022),
      delta: NaN,
      arc: Math.min(9, gap * 0.16),
      done,
    }
    if (this.game.save.options.calm) this.melt()
  }
  /** For anybody who would rather not be flown about: one moment here, the next moment there. */
  private melt() {
    this.game.stage.melt()
    this.zoom.set(this.zoom.to)
    if (this.trip) this.trip.t = 1
  }
  get travelling() {
    return !!this.trip
  }

  update(dt: number) {
    this.time += dt
    const L = this.place.living
    const a = L.angle
    const da = Number.isNaN(this.lastA) ? 0 : wrap(a - this.lastA)
    this.lastA = a
    this.far = smooth(EDGE, 1, this.zoom.x)
    void da

    this.spinX *= Math.exp(-dt * 7)
    this.spinY *= Math.exp(-dt * 7)
    this.glideX *= Math.exp(-dt * 4.5)
    this.glideY *= Math.exp(-dt * 4.5)
    if (this.locked || this.trip) this.glideX = this.glideY = 0
    if (!this.locked) {
      const x = (this.spinX + this.glideX) * dt,
        y = (this.spinY + this.glideY) * dt
      this.yaw.to += x * (1 - this.far)
      this.round.to = clamp(this.round.to + x * this.far, -1.1, 1.1)
      this.pitch.to = clamp(this.pitch.to + y, lerp(-1.35, this.deep, this.far), 1.4)
      const l = this.tether
      if (l) {
        this.yaw.to = l.yaw + clamp(this.yaw.to - l.yaw, -l.reach, l.reach)
        this.pitch.to = l.pitch + clamp(this.pitch.to - l.pitch, -l.reach, l.reach)
      }
    }
    for (const q of [
      this.yaw,
      this.pitch,
      this.zoom,
      this.aimX,
      this.aimY,
      this.aimZ,
      this.roll,
      this.shiftX,
      this.shiftY,
      this.aperture,
      this.round,
    ])
      q.step(dt)
    const fov = this.fov.step(dt)

    const h = this.here
    const size = L.size
    const cam = this.game.stage.camera
    const back = this.back
    h.tilt.copy(L.lean).slerp(qa.identity(), this.far)
    if (this.about && this.far > 0.02) {
      this.about = false
      this.behind = true
      this.pitch.set(this.wide.pitch)
      this.game.stage.melt()
    }
    if (this.far === 0) this.behind = false
    h.heading = a + this.yaw.x
    h.heading += wrap(this.round.x - h.heading) * (this.behind ? 1 : this.far)
    h.pitch = this.pitch.x
    va.set(this.aimX.x, this.aimY.x, this.aimZ.x)
      .multiplyScalar(size)
      .applyQuaternion(L.view.root.quaternion)
      .add(L.position)
    h.centre.copy(va).lerp(this.wide.centre, this.far)
    h.dist = Math.exp(lerp(Math.log(this.dist * size), Math.log(this.wide.dist * back), this.far))

    let kick = 0
    const trip = this.trip
    if (trip) {
      trip.t += dt / trip.time
      const s = io(clamp(trip.t)),
        f = trip.from
      const d = h.heading - f.heading
      if (Number.isNaN(trip.delta)) {
        trip.delta = wrap(d)
        // The further round, the longer it takes. Nobody likes to be swung about.
        trip.time = Math.max(trip.time, Math.abs(trip.delta) / 0.9)
      } else trip.delta += wrap(d - trip.delta)
      const hump = Math.sin(Math.PI * clamp(trip.t)) ** 2
      h.heading = f.heading + trip.delta * steady(clamp(trip.t))
      h.pitch = lerp(f.pitch, h.pitch, s) + hump * 0.12
      h.tilt.copy(qb.copy(f.tilt).slerp(h.tilt, s))
      h.centre.lerpVectors(f.centre, vb.copy(h.centre), s)
      h.dist = Math.exp(lerp(Math.log(f.dist), Math.log(h.dist), s)) + hump * trip.arc
      kick = hump * 15
      if (trip.t >= 1) {
        this.trip = null
        this.game.emit('arrive', { place: this.place })
        trip.done?.()
      }
    }

    this.trauma = Math.max(0, this.trauma - dt * 1.3)
    const s = this.trauma ** 2,
      t = this.time * 22
    qa.copy(h.tilt).multiply(qb.setFromAxisAngle(Y, h.heading)).multiply(qb.setFromAxisAngle(X, -h.pitch))
    cam.quaternion
      .copy(qa)
      .multiply(qb.setFromAxisAngle(Z, this.roll.x + wander(t, 1) * s * 0.05 + kick * 0.002))
    cam.quaternion
      .multiply(qb.setFromAxisAngle(X, wander(t, 2) * s * 0.035))
      .multiply(qb.setFromAxisAngle(Y, wander(t, 3) * s * 0.035))
    cam.position.copy(Z).multiplyScalar(h.dist).applyQuaternion(qa).add(h.centre)
    this.least.to = this.locked || this.film || trip ? NARROW : this.game.hand?.held?.leash ? OUTER : HANDY
    if (this.fresh) this.least.set(this.least.to)
    cam.fov = roomy(fov + kick, cam.aspect, lerp(this.least.step(dt), 1.45 / back, this.far))
    this.compose(cam.fov)
    cam.fov = (Math.atan(Math.tan((cam.fov * Math.PI) / 360) * this.wider.step(dt)) * 360) / Math.PI
    const k = Math.tan((cam.fov * Math.PI) / 360) * h.dist
    const up = this.shiftY.x + this.lift.step(dt)
    cam.position.add(va.set(-this.shiftX.x * k * cam.aspect, -up * k, 0).applyQuaternion(qa))
    const sky = this.above
    this.up = sky ? smooth(0.12, -0.85, this.pitch.x) * this.far : 0
    if (sky && this.up > 0) {
      cam.position.lerp(sky.at, this.up)
      cam.quaternion.slerp(sky.q, this.up)
      cam.fov = lerp(cam.fov, roomy(sky.fov, cam.aspect), this.up)
    }
    cam.near = clamp(h.dist * 0.008, 0.012, 0.6)
    cam.far = 1600
    this.reach = h.dist
    if (this.film) return this.expose()
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    const st = this.game.stage
    st.aperture = this.aperture.x * (1 - this.far)
    st.focus = lerp(st.focus, Math.max(0.2, h.dist - size * 0.92), ease(8, dt))
  }
  /** Words go at the bottom. Mouths stay above the words, and eyes stay in the picture. */
  private lift = new Spring(0, 9, 1)
  private wider = new Spring(1, 9, 1)
  /** How wide a screen would have to be to show no more than was meant. */
  private least = new Spring(NARROW, 12, 1)
  private compose(fov: number) {
    this.lift.to = 0
    this.wider.to = 1
    const plain = Math.max(Math.abs(this.aimX.to), Math.abs(this.aimY.to), Math.abs(this.aimZ.to)) < 0.07
    if (this.locked && plain && !this.film && !this.trip && this.far < 0.1) {
      const half = Math.tan((fov * Math.PI) / 360)
      const at = (y: number) => {
        va.set(0, y, Math.sqrt(1 - y * y)).applyMatrix4(this.place.living.ground.matrixWorld)
        va.sub(this.here.centre).applyQuaternion(qb.copy(qa).invert())
        return va.y / ((this.here.dist - va.z) * half)
      }
      // Only if we are face to face.
      vb.set(0, 0, 1).transformDirection(this.place.living.ground.matrixWorld)
      if (vb.dot(vc.copy(Z).applyQuaternion(qa)) > 0.55) {
        const chin = at(-0.5),
          lash = at(0.36)
        const k = Math.max(1, (lash - chin) / 1.42)
        this.wider.to = k
        this.lift.to = clamp(-0.54 - chin / k - this.shiftY.to, 0, 0.4)
      }
    }
    if (!this.fresh) return
    this.fresh = false
    this.lift.set(this.lift.to)
    this.wider.set(this.wider.to)
  }
  /** Between one picture and the next there is nothing to be smooth about. */
  private fresh = false
  /** Point the camera where the film says. Also at the very end of a frame, or cuts would come one picture late. */
  expose() {
    const m = this.film
    if (!m) return
    const st = this.game.stage,
      cam = st.camera,
      s = this.trauma ** 2,
      t = this.time * 22
    cam.position.copy(m.at)
    cam.up.copy(m.up)
    cam.lookAt(m.to)
    cam.up.set(0, 1, 0)
    cam.quaternion.multiply(qb.setFromAxisAngle(Z, wander(t, 1) * s * 0.05))
    cam.quaternion
      .multiply(qb.setFromAxisAngle(X, wander(t, 2) * s * 0.035))
      .multiply(qb.setFromAxisAngle(Y, wander(t, 3) * s * 0.035))
    cam.fov = roomy(m.fov, cam.aspect)
    cam.far = 9000
    cam.near = clamp(m.at.distanceTo(m.to) * 0.008, 0.015, 1.2)
    if (m.clip) [cam.near, cam.far] = m.clip
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    st.aperture = m.aperture ?? 0
    st.focus = m.focus ?? m.at.distanceTo(m.to)
  }

  get centre() {
    return this.here.centre
  }
}
