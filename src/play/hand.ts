/** The only verb: grab. Works out what somebody is pointing at, carries it, and puts it down again. */
import * as T from 'three'
import { BAR } from '../core/clock'
import { clamp, ease, lerp, smooth, Spring } from '../core/util'
import type { FacePart } from '../core/events'
import { reticle, lane } from '../render/fx'
import type { Game } from '../game'
import { Aim, finger, mouse, type Outline, type Pointer } from './aim'
import { STILL, THROWN } from './fingers'
import { giver, type Place, type Scenery } from './place'
import type { Thing } from './thing'

/** Something on the map that is not a world. It may or may not mind being moved. */
export interface Trinket {
  readonly id: string
  readonly title: string
  /** Written underneath when somebody points at it. */
  readonly note?: string
  readonly position: T.Vector3
  readonly living: { readonly size: number }
  readonly fixed?: boolean
  readonly hidden?: boolean
  tap?: () => void
}
const isPlace = (p: Place | Trinket): p is Place => 'things' in p
const furthest = (a: number, b: number) => (Math.abs(a) > Math.abs(b) ? a : b)

export type Target =
  | { kind: 'thing'; thing: Thing }
  | { kind: 'scenery'; scenery: Scenery }
  | { kind: 'face'; part: FacePart }
  | { kind: 'world'; place: Place }
  | { kind: 'trinket'; what: Trinket }
  | { kind: 'ground' }
  | { kind: 'space' }

/** How long a finger has to stay on something before it comes along, in seconds, and how much longer if it is only nearly on it. */
const GRIP = 0.2,
  NEARLY = 0.12,
  /** There is always a tree in the way. */
  ROOTS = 0.4,
  /** For something that is on the beam already to come over. */
  COME = 0.28,
  /** And how long somebody has to stay on nothing at all before they are waiting for something. */
  LINGER = 0.32

/**
 * Nobody hits what is flying past at the very moment they meant to. So it counts where it was, from this long ago, and
 * where it is about to be: people are usually so much late, give or take so much. Seconds.
 */
interface Timing {
  from: number
  to: number
  late: number
  sd: number
}
/** With other things about that it could have been: a tree, or somebody's nose. */
const NEARBY: Timing = { from: -0.24, to: 0.1, late: 0.06, sd: 0.11 },
  /** With nothing else there at all. */
  KIND: Timing = { from: -0.5, to: 0.3, late: 0.08, sd: 0.2 },
  /** For whatever stays where it is. */
  NOW: Timing = { from: 0, to: 0, late: 0, sd: 1 },
  /** And that far to one side, in the pointer's own reach. */
  SIDE = 2.2

/** Where a finger landed. */
interface Landing {
  target: Target
  /** Planet space, and how far from the middle that is. */
  point: T.Vector3
  miss: number
  /** 0 is right on it, 1 is only just. */
  off: number
  /** On the saucer, or on what is hanging from it. */
  beam: boolean
  /** It only stopped the world from turning. */
  caught: boolean
  /** Something lying on top of the picture was in between, and this is what it does. */
  top: (() => void) | null
}

const va = new T.Vector3(),
  vb = new T.Vector3(),
  vc = new T.Vector3(),
  was = new T.Vector2(),
  footOf = new T.Vector3(),
  headOf = new T.Vector3(),
  leanOf = new T.Vector3(),
  seen = new T.Vector3(),
  camUp = new T.Vector3(),
  toCam = new T.Vector3(),
  ahead = new T.Vector3(),
  across = new T.Vector3(),
  qa = new T.Quaternion(),
  Z = new T.Vector3(0, 0, 1)

export class Hand {
  held: Thing | null = null
  /** A whole world on the hook. */
  tow: Place | Trinket | null = null
  /** Other things on the map. */
  readonly trinkets: Trinket[] = []
  hover: Target = { kind: 'space' }
  /** Closest the pointer's line comes to the middle of the world, in radii. */
  miss = 9
  /** Where the pointer lands: planet space. */
  readonly point = new T.Vector3(0, 0, 1)
  readonly dir = new T.Vector3(0, 0, 1)
  /** The same, in the world. */
  readonly spot = new T.Vector3()
  /** What the held thing would join, or what is growing there that it would join. */
  partner: Thing | null = null
  private wild: Scenery | null = null
  /** Nothing can be picked up, or only certain things. */
  allow: ((t: Target) => boolean) | null = null
  /** Which kinds of heavy lifting the beam can do. */
  enabled = true
  /** Where to wait during a conversation, in screen units from the middle, instead of following the pointer. */
  post: [number, number] | null = null
  /** Even on the map, where it is otherwise too small to be seen. */
  posing = false
  /** Somebody who has asked to be held on to. */
  grip: Place | null = null
  /** Somebody small enough to be picked up from right here. */
  lift: Place | null = null
  /** Told about every tap, whatever it was on. */
  onTap: (() => void) | null = null
  /** What lies on top of the picture there, if it does anything when it is tapped. */
  onTop: ((x: number, y: number) => (() => void) | null) | null = null
  /** What a finger is on, until it has made up its mind. */
  chosen: Target | null = null
  /** Where that is on the page, how big, and how sure we are by now that it is being held. */
  readonly ring = { on: false, x: 0, y: 0, r: 0, sure: 0 }
  /** A finger was on something, and went off without it. */
  brushed = false
  /** On the page, just under whatever this is about. */
  readonly beside = { x: 0, y: 0 }
  /** Held out for something that goes round, and will be by in a moment. */
  net: { what: Thing; wait: number; left: number; from: T.Vector3; at: T.Vector2 } | null = null
  /** Whoever is pressing has been told whether there is anything to wait for. */
  private asked = false
  /** Where the pointer was when something flew into the beam. */
  private readonly caughtAt = new T.Vector2(9, 9)
  /** By finger: on the beam, with nobody touching anything. */
  get hanging() {
    return this.byTouch && !!(this.held || this.tow) && !this.sent && this.game.input.fingers.mode !== 'hold'
  }
  /** Just picked up, and not taken anywhere yet. */
  private fresh = false
  private wasDown = false
  private vel = new T.Vector3()
  private last = new T.Vector3()
  private ray = new T.Raycaster()
  private at = new T.Vector2(0, -0.2)
  /** The same line, in planet space. */
  private from = new T.Vector3()
  private along = new T.Vector3()
  private aim = new Aim()
  /** How far they were from whatever was meant, last time anybody looked, and how far-fetched that was. */
  private off = 0
  private doubt = Infinity
  private landing: Landing | null = null
  /** Where it has been told to go, planet space. The beam takes it there and lets go, whatever anybody does next. */
  private sent: T.Vector3 | null = null
  private since = 0
  /** Out of the way of a finger, and how high something hangs that is waiting to be told. */
  private clear = 0
  private high = 0
  /** Whichever tree it might be, standing up a bit straighter. */
  private perk: { place: Place; s: Scenery; x: Spring } | null = null
  readonly mark = reticle()
  readonly path = lane()
  private wishedAt = 0

  constructor(readonly game: Game) {
    const i = game.input
    i.wants = () => this.wants()
    i.onPress = () => this.press()
    i.onRelease = (tap) => this.release(tap)
    i.told = {
      land: () => this.land(),
      grab: () => this.seize(),
      lead: () => {},
      drop: (carried, quick) => this.leave(carried, quick),
      tap: () => this.tapped(),
      pass: () => {
        this.brushed ||= this.chosen?.kind === 'thing'
        this.chosen = null
      },
      // Nobody meant to. It can stay on the beam, but nobody is being held on to.
      lose: () => this.tow && this.cast(),
    }
    game.stage.scene.add(this.path)
  }
  private get byTouch() {
    return this.game.input.touch
  }

  // ---------------------------------------------------------------- with a mouse, or a gamepad

  /** Exactly where the pointer is now, and not where it was a moment ago. */
  private refresh() {
    this.at.copy(this.game.input.pointer)
    this.sight()
    this.notice()
  }

  private wants() {
    if (!this.enabled) return false
    if (this.held || this.tow) return true
    this.refresh()
    if ((this.grip || this.lift) && this.miss < 1.25) return true
    return this.liftable(this.hover)
  }
  /** Is there anything to be picked up there? */
  private liftable(h: Target) {
    if (h.kind === 'thing' || h.kind === 'scenery') return true
    if (h.kind === 'trinket') return !h.what.fixed
    return h.kind === 'world' && this.game.canTow(h.place)
  }

  private press() {
    this.net = null
    if (!this.enabled || this.game.rig.travelling) return
    this.arrive()
    this.wasDown = true
    this.fresh = false
    if (this.held || this.tow) return
    this.refresh()
    if (!this.embrace(this.miss)) this.reachFor(this.hover, mouse)
  }
  private release(tap: boolean) {
    if (tap) this.onTap?.()
    if (!this.wasDown) return
    this.wasDown = false
    const g = this.game
    if (this.tow && !isPlace(this.tow)) {
      const what = this.tow
      this.cast()
      if (tap) what.tap?.()
      return
    }
    if (tap && this.hover.kind === 'trinket' && !this.tow) return this.hover.what.tap?.()
    if (this.tow) {
      const p = this.tow
      if (tap && this.fresh && g.rig.far < 0.5) {
        // One click is as good as holding on.
        this.fresh = false
        return
      }
      this.cast()
      if (tap && this.fresh) g.visit(p)
      return
    }
    if (tap && this.hover.kind === 'world' && g.rig.far > 0.5) {
      g.visit(this.hover.place)
      return
    }
    if (!this.held) return
    // It flew in, and it has not been taken anywhere since.
    const flown = this.caughtAt.distanceTo(g.input.pointer) * this.tall < 16
    if ((tap || flown) && this.fresh) {
      this.fresh = false
      return
    }
    // Nothing falls out of the sky while you are looking at the map. Let go over somebody to deliver it.
    if (g.rig.far > 0.3 || g.rig.travelling) {
      if (this.hover.kind === 'world' && g.rig.far > 0.5) g.visit(this.hover.place)
      return
    }
    if (this.vel.length() > 1.5) return this.drop(true)
    this.refresh()
    this.send(this.under(this.aimed()))
  }

  // ---------------------------------------------------------------- with a finger

  /** Something has landed. How long until it has hold of whatever that is? */
  private land(): number {
    const g = this.game,
      { input, rig } = g
    this.arrive()
    this.net = null
    this.asked = false
    const caught = rig.still()
    input.over = 0
    input.aside.set(0, 0)
    this.chosen = null
    const on = (this.landing = this.peek(input.fingers.x, input.fingers.y))
    on.caught = caught
    const busy = !!(this.held || this.tow)
    input.pinned = busy
    // Nobody means what they cannot see.
    if (!this.grip && !this.lift && !rig.locked)
      on.top = this.onTop?.(input.fingers.x, input.fingers.y) ?? null
    if (!this.enabled || rig.travelling || (on.top && !busy)) return Infinity
    if (busy) return rig.locked || on.beam ? 0 : COME
    if (this.grip) return on.miss < 1.25 ? 0 : Infinity
    if (this.lift && on.miss < 1.25) {
      this.chosen = { kind: 'world', place: this.lift }
      return GRIP
    }
    if (!this.liftable(on.target)) return Infinity
    this.chosen = on.target
    // Nowhere to look but here, so there is nothing else this could mean.
    if (rig.locked) return 0
    return on.target.kind === 'scenery' ? ROOTS : GRIP + NEARLY * on.off
  }
  /** It has stayed. */
  private seize() {
    const { input } = this.game
    input.pinned = false
    const c = this.chosen
    this.chosen = null
    this.wasDown = true
    this.moored = false
    if (this.held || this.tow) {
      this.fresh = false
      if (this.landing?.beam) this.level()
      return
    }
    if (!this.embrace(this.landing?.miss ?? 9) && c) this.grasp(c)
    if (this.held) {
      this.pointUnder(this.held)
      this.level()
    }
    this.moored = !!this.tow && this.game.rig.far > 0.95
    if ((this.held || this.tow) && !this.game.save.options.calm) navigator.vibrate?.(8)
  }
  /** It has gone again. */
  private leave(carried: boolean, quick: boolean) {
    const g = this.game,
      on = this.landing
    this.wasDown = false
    if (quick) this.onTap?.()
    // As good as a tap.
    if (quick && !this.fresh && on && (this.held || this.tow)) {
      if (!on.top) return this.put(on)
      this.stay()
      return on.top()
    }
    if (this.tow) {
      const what = this.tow
      if (quick && what !== this.grip && g.rig.far > 0.5) {
        this.cast()
        return isPlace(what) ? g.visit(what) : what.tap?.()
      }
      if (!carried && this.fresh && what !== this.grip) return this.stay()
      return this.cast()
    }
    if (!this.held) return
    if (!carried && this.fresh) return this.stay()
    if (g.rig.far > 0.3 || g.rig.travelling) {
      this.refresh()
      if (this.hover.kind === 'world' && g.rig.far > 0.5) g.visit(this.hover.place)
      return this.stay()
    }
    if (g.input.fingers.speed > THROWN) return this.drop(true)
    // It has not quite caught up yet.
    this.refresh()
    this.send(this.under(this.aimed()))
  }
  /** It came, and it went. */
  private tapped() {
    const g = this.game,
      { input } = g,
      on = this.landing
    const c = this.chosen
    this.chosen = null
    if (on?.top) return on.top()
    if (!on || on.caught) return
    this.hover = on.target
    this.onTap?.()
    if (!this.enabled || g.rig.travelling) return
    if (this.held || this.tow) return this.put(on)
    if (this.grip) return
    if (this.lift && this.embrace(on.miss)) return this.stay()
    const t = on.target
    if (t.kind === 'trinket') return t.what.tap?.()
    if (t.kind === 'world') {
      if (g.rig.far < 0.5) return
      // Not at home to visitors, but they would not mind being moved.
      if (c && (g.rig.locked || !g.mayVisit(t.place))) {
        this.grasp(t)
        return this.stay()
      }
      return g.visit(t.place)
    }
    input.at(input.fingers.x, input.fingers.y, input.pointer)
    this.at.copy(input.pointer)
    this.sight()
    this.reachFor(t, finger)
    const got = this.held as Thing | null
    if (!got) return
    this.stay()
    // Straight up, and not over to wherever exactly the finger was.
    this.pointUnder(got)
  }
  /** Have the pointer right below something. What goes round stays where it is, too. */
  private pointUnder(t: Thing) {
    if (t.leash || t.pos.length() < 1.3) this.pointAt(t.dir.clone())
  }
  /** What hangs a long way up stays put under a finger, and goes along from there. */
  private level() {
    const { input } = this.game,
      f = input.fingers
    if (!this.held?.leash) return
    input.aside.set(
      ((input.pointer.x + 1) / 2) * this.wide - f.x,
      ((1 - input.pointer.y) / 2) * this.tall - f.y,
    )
  }
  /** It stays on the beam, and waits to be told where to go. */
  private stay() {
    this.fresh = false
    this.game.input.pinned = true
  }
  /** That is where it should go. */
  private put(on: Landing) {
    const g = this.game,
      { rig, input } = g
    this.fresh = false
    if (this.tow) {
      if (this.tow === this.grip) return this.cast()
      // Over there, and then let go.
      input.at(input.fingers.x, input.fingers.y, input.pointer)
      input.pinned = true
      this.sent = this.last.clone()
      this.since = 0
      return
    }
    if (rig.far > 0.3 || rig.travelling) {
      input.pinned = true
      if (on.target.kind === 'world' && rig.far > 0.5) g.visit(on.target.place)
      return
    }
    // Not just somewhere there, but right on top of that.
    const { target, off } = on,
      onto = target.kind === 'thing' && off < 0.4 && target.thing.state === 'ground' && !this.held!.leash
    this.send(this.under(on.beam ? null : onto ? target.thing.dir : this.goesWith(target), on.point))
  }
  /** The ground there, or else wherever somebody is pointing. */
  private under(dir: T.Vector3 | null, or = this.point) {
    return dir ? va.copy(dir).multiplyScalar(this.game.rig.place.floor(dir)) : or
  }
  /** Where that is, if it goes with what is on the beam. */
  private goesWith(h: Target) {
    const t = this.held!
    if (t.leash) return null
    if (h.kind === 'thing')
      return h.thing.state === 'ground' && t.place.wouldMix(t, h.thing) ? h.thing.dir : null
    return h.kind === 'scenery' ? h.scenery.dir : null
  }
  private rocky(h: Target) {
    return h.kind === 'scenery' && h.scenery.set.kind === 'rock'
  }
  /** People point at the top of a tree, and not at the bottom. */
  private aimed() {
    if (!this.held || this.sent || this.miss > 1.1) return null
    return this.goesWith(this.byTouch ? this.look(this.game.rig.place, finger) : this.hover)
  }
  /** What is there, without going there. */
  private peek(x: number, y: number): Landing {
    const g = this.game,
      { stage } = g
    was.copy(this.at)
    g.input.at(x, y, this.at)
    this.sight()
    this.off = 0
    const target = this.permit(this.look(g.rig.place, finger))
    const on: Landing = {
      target,
      point: this.point.clone(),
      miss: this.miss,
      off: this.off,
      beam: false,
      caught: false,
      top: null,
    }
    const t = this.held
    if (t) {
      const [foot, head, wide] = this.shape(t)
      const p = stage.project(g.saucer.position, vc),
        r = g.saucer.radius / (g.saucer.position.distanceTo(stage.camera.position) * this.pixel)
      // There may be somebody right behind all that, and it was for them. Or a tree, but there always is.
      const behind = this.goesWith(target) && (target.kind === 'thing' || this.rocky(target)),
        other = behind ? this.doubt : Infinity
      on.beam =
        this.aim.doubt(foot, head, wide) < other ||
        (!behind && Math.hypot(p.x * this.wide - x, (1 - p.y) * this.tall - y) < r + 14)
    } else if (this.tow) on.beam = 'place' in target ? target.place === this.tow : 'what' in target && target.what === this.tow // prettier-ignore
    this.at.copy(was)
    this.sight()
    // On the thing itself: right there, then.
    if (on.beam) on.point.copy(this.point)
    return on
  }
  /** Have the pointer somewhere on the ground. */
  private pointAt(dir: T.Vector3) {
    const g = this.game,
      place = g.rig.place
    const p = place.living.ground.localToWorld(va.copy(dir).multiplyScalar(place.floor(dir)))
    g.stage.project(p, p)
    g.input.pointer.set(p.x * 2 - 1, p.y * 2 - 1)
    this.at.copy(g.input.pointer)
  }

  // ---------------------------------------------------------------- picking up, and putting down

  /** Somebody who has asked to be held, or who is small enough. */
  private embrace(miss: number) {
    const p = this.grip ?? this.lift
    if (!p || miss > 1.25) return !!this.grip
    this.tow = p
    if (p !== this.grip) {
      this.lift = null
      this.fresh = true
      this.last.copy(this.spot)
    }
    this.game.emit('tow', { id: p.id, held: true })
    return true
  }
  private grasp(h: Target) {
    const g = this.game,
      place = g.rig.place
    if (h.kind === 'thing') {
      if (h.thing.state !== 'gone') this.take(h.thing, false)
    } else if (h.kind === 'scenery') {
      if (place.standing(h.scenery)) this.take(place.uproot(h.scenery), true)
    } else if (h.kind === 'face') g.emit('poke', { place, part: h.part })
    else if (this.liftable(h) && (h.kind === 'trinket' || h.kind === 'world')) {
      this.tow = h.kind === 'trinket' ? h.what : h.place
      this.fresh = true
      this.last.copy(this.spot)
      if (h.kind === 'trinket') g.emit('roll', { what: h.what, held: true })
      else g.emit('tow', { id: h.place.id, held: true })
    }
  }
  /** Off the hook. */
  private cast() {
    const what = this.tow
    this.tow = this.sent = null
    if (!what) return
    if (isPlace(what)) this.game.emit('tow', { id: what.id, held: false })
    else this.game.emit('roll', { what, held: false })
  }

  // ---------------------------------------------------------------- what goes round

  /** It is there, or it is not. If it is not, it may have been a moment ago, or it may be on its way. */
  private reachFor(h: Target, by: Pointer) {
    if (h.kind === 'space' || h.kind === 'ground' || h.kind === 'face') {
      const t = this.missed(by, h.kind === 'face' ? NEARBY : KIND)
      if (t) return this.grasp({ kind: 'thing', thing: t })
      if (h.kind !== 'face') this.lurk(by)
    }
    this.grasp(h)
  }
  /** Everything that goes round here, and could be caught. */
  private rounders() {
    const { rig, power } = this.game
    if (rig.far > 0.3 || rig.travelling) return []
    return rig.place.things.filter(
      (t) =>
        t.state === 'orbit' &&
        t.ring &&
        !t.fixed &&
        t.heavy <= power &&
        (!this.allow || this.allow({ kind: 'thing', thing: t })),
    )
  }
  /** Something was here, or is just about to be: close enough. */
  private missed(by: Pointer, when: Timing) {
    this.aim.look(this.from, this.along, this.game.rig.place.above, this.pixel, by)
    let best: Thing | null = null,
      least = Infinity
    for (const t of this.rounders()) {
      const { doubt } = this.sweep(t, by.reach * SIDE, when)
      if (doubt < least) {
        least = doubt
        best = t
      }
    }
    return best
  }
  /** Nobody there yet. If something is going to come past in a moment, the beam stays on until it does. */
  private lurk(by: Pointer) {
    this.net = null
    this.aim.look(this.from, this.along, this.game.rig.place.above, this.pixel, by)
    let what: Thing | null = null,
      wait = Infinity
    for (const t of this.rounders()) {
      const lap = Math.min(wait, t.ring!.bars * BAR)
      for (let s = 0; s < lap; s += 1 / 60) {
        if (this.likely(t, by.reach * SIDE, s) === Infinity) continue
        what = t
        wait = s
        break
      }
    }
    if (!what) return
    const { place } = this.game.rig
    this.net = { what, wait, left: wait, from: place.eye.clone(), at: this.game.input.pointer.clone() }
  }
  /** Is it here yet? */
  private tend(dt: number) {
    const { input, rig } = this.game,
      by = this.byTouch ? finger : mouse
    if (!input.resting) this.asked = false
    if (this.held || this.tow || !this.enabled || this.post || this.grip || rig.far > 0.3 || rig.travelling)
      return void (this.net = null)
    if (!this.net && !this.asked && input.resting > LINGER && !(this.byTouch && this.landing?.top)) {
      // Whoever stays on nothing at all is waiting for something.
      this.asked = true
      this.lurk(by)
    }
    const n = this.net
    if (!n) return
    n.left -= dt
    // It was going to be here. Somebody has looked round, or gone off somewhere else, or taken it.
    if (
      input.going ||
      n.left < -0.6 ||
      n.what.place !== rig.place ||
      rig.place.eye.distanceTo(n.from) > 0.12 * n.from.length() ||
      (n.at.distanceTo(input.pointer) * this.tall) / 2 > 60
    )
      return void (this.net = null)
    this.aim.look(this.from, this.along, rig.place.above, this.pixel, by)
    const since: Timing = { from: -dt, to: 0, late: 0, sd: 9 }
    for (const t of this.rounders()) {
      if (this.sweep(t, by.reach * SIDE, since).doubt === Infinity) continue
      this.take(t, false)
      this.caughtAt.copy(input.pointer)
      if (input.catch()) this.wasDown = true
      else this.stay()
      this.game.emit('catch', { thing: t })
      return
    }
  }

  take(t: Thing, scenery: boolean) {
    const g = this.game
    this.held = t
    this.net = this.sent = null
    this.caughtAt.set(9, 9)
    this.fresh = true
    this.high = this.lean = 0
    // It was on its way up already.
    t.pos.addScaledVector(t.dir, t.raise)
    t.raise = t.rise = 0
    t.state = 'held'
    t.ring = null
    t.place.fillIn(t)
    t.awake = true
    t.vel.set(0, 0, 0)
    t.squash.kick(-6)
    this.vel.set(0, 0, 0)
    this.last.copy(this.point)
    g.emit('grab', { thing: t, scenery })
  }

  /** Let go, or let fly. */
  drop(flying = false) {
    const t = this.held
    if (!t) return
    this.held = this.partner = this.sent = null
    this.parted = t
    this.partedAt = this.game.time
    const speed = this.vel.length()
    const flick =
      flying && speed > 1.5 && !t.solo ? va.copy(this.vel).multiplyScalar(Math.min(0.55, 1.5 / speed)) : null
    if (t.leash) {
      t.state = 'hung'
      t.dir.copy(t.pos).normalize()
    } else t.place.release(t, flick)
    this.game.emit('release', { thing: t })
  }
  /** The last thing that was let go of, and when. */
  private parted: Thing | null = null
  private partedAt = 0
  /** Take it out of the player's hands without letting it fall. */
  lose() {
    const t = this.held
    this.held = this.partner = this.sent = null
    return t
  }
  /** Take it there, and let go of it. Planet space. */
  private send(to: T.Vector3) {
    this.sent = to.clone()
    this.since = 0
    const { input } = this.game
    if (!this.byTouch) return
    input.pinned = true
    if (to.length() < 1.2) this.pointAt(va.copy(to).normalize().clone())
  }
  /** Whatever was on its way somewhere is there now. */
  private arrive() {
    if (!this.sent) return
    if (this.tow) return this.cast()
    const t = this.held
    if (!t) return void (this.sent = null)
    this.point.copy(this.sent)
    this.dir.copy(this.point).normalize()
    t.pos.copy(this.hang(t, this.point.length() < 1.12))
    this.drop()
  }

  /** The size of the page, and how big a pixel of it is, one step away. */
  private get wide() {
    return this.game.input.el.clientWidth || innerWidth
  }
  private get tall() {
    return this.game.input.el.clientHeight || innerHeight
  }
  private get pixel() {
    return (2 * Math.tan((this.game.stage.camera.fov * Math.PI) / 360)) / this.tall
  }
  /** Where something starts, where it stops, and how wide it is, the way it is standing there now. Planet space. */
  private shape(t: Thing): [T.Vector3, T.Vector3, number] {
    const geo = t.body.geometry
    if (!geo.boundingBox) geo.computeBoundingBox()
    const b = geo.boundingBox!,
      s = t.size * clamp(t.grow.x, 0.5, 3)
    leanOf.set(0, 1, 0).applyQuaternion(t.root.quaternion)
    return [
      footOf.copy(t.root.position).addScaledVector(leanOf, b.min.y * s),
      headOf.copy(t.root.position).addScaledVector(leanOf, b.max.y * s),
      ((b.max.x - b.min.x + b.max.z - b.min.z) / 2) * s,
    ]
  }

  /** Is that round the other side? Planet space. */
  private behind(place: Place, at: T.Vector3) {
    vb.copy(at).sub(place.eye)
    const far = vb.length(),
      k = -place.eye.dot(vb) / far
    return k > 0 && k < far && Math.sqrt(Math.max(0, place.eye.lengthSq() - k * k)) < 0.985
  }
  /** How far-fetched it is that they meant that, the way it is now, or was, or is going to be in so many seconds. */
  private likely(t: Thing, reach: number, when = 0) {
    const [foot, head, wide] = this.shape(t)
    if (t.ring) {
      t.place.swing(t, when, qa)
      foot.applyQuaternion(qa)
      head.applyQuaternion(qa)
      va.addVectors(foot, head).multiplyScalar(0.5)
    } else va.copy(t.pos).addScaledVector(t.dir, t.size * 0.5)
    return this.behind(t.place, va) ? Infinity : this.aim.doubt(foot, head, wide, reach)
  }
  /** The most likely moment for something that goes round to have been what they meant, and what it looked like then. */
  private sweep(t: Thing, reach: number, { from, to, late, sd }: Timing, unlikely = 0) {
    const best = { doubt: Infinity, off: 0, extra: 0, outline: this.aim.outline }
    const n = Math.max(1, Math.ceil((to - from) * 60))
    for (let i = 0; i <= n; i++) {
      const when = from + ((to - from) * i) / n,
        extra = unlikely + ((when + late) / sd) ** 2 / 2,
        doubt = this.likely(t, reach, when) + extra
      if (doubt >= best.doubt) continue
      const { x, y, size, outline } = this.aim
      Object.assign(best, {
        doubt,
        extra,
        outline,
        off: clamp((Math.hypot(x, y) - size) / this.aim.by.reach),
      })
    }
    return best
  }

  /** Follow the pointer's line to wherever it ends. */
  private sight() {
    const g = this.game,
      place = g.rig.place,
      ground = place.living.ground
    this.ray.setFromCamera(this.at, g.stage.camera)
    const { origin, direction } = this.ray.ray
    // Two points, and not a point and a direction: worlds come in all sizes, and get squashed.
    const o = ground.worldToLocal(this.from.copy(origin))
    const d = ground.worldToLocal(this.along.copy(origin).add(direction)).sub(o).normalize()
    const along = -o.dot(d)
    const nearest = vc.copy(o).addScaledVector(d, along)
    this.miss = along > 0 ? nearest.length() : 9
    let r = 1.03
    this.point.copy(nearest)
    let hit = false
    for (let i = 0; i < 4; i++) {
      const b = r * r - this.miss * this.miss
      if (b <= 0 || along < 0) break
      this.point.copy(o).addScaledVector(d, along - Math.sqrt(b))
      hit = true
      r = lerp(r, place.floor(this.dir.copy(this.point).normalize()), 0.85)
    }
    if (!hit && this.miss < 1.12) {
      // Just off the edge: hang on to the horizon.
      const floor = place.floor(this.dir.copy(nearest).normalize())
      this.point.setLength(Math.max(floor, this.miss))
    }
    this.dir.copy(this.point).normalize()
  }

  /** What is at the end of it. */
  private notice() {
    const g = this.game
    if (!g.input.moved || g.rig.travelling) this.hover = { kind: 'space' }
    // A finger is on something, or it is not there at all.
    else if (this.byTouch && g.rig.far <= 0.5)
      this.hover = this.chosen ?? { kind: this.miss > 1.04 ? 'space' : 'ground' }
    else this.hover = this.permit(this.look(g.rig.place, this.byTouch ? finger : mouse))
  }
  private permit(h: Target): Target {
    return h.kind !== 'space' && this.allow && !this.allow(h) ? { kind: 'ground' } : h
  }

  private look(place: Place, by: Pointer): Target {
    const g = this.game,
      cam = g.stage.camera,
      pixel = this.pixel
    if (g.rig.far > 0.5) {
      let best: Target = { kind: 'space' },
        gap = 1
      for (const p of [...g.places.values(), ...this.trinkets]) {
        if (isPlace(p) ? !p.living.view.root.visible || p.secret : p.hidden) continue
        const s = g.stage.project(p.position, va)
        if (s.z < 0) continue
        const r = p.living.size / (p.position.distanceTo(cam.position) * pixel)
        const d =
          Math.hypot((s.x - (this.at.x + 1) / 2) * this.wide, (s.y - (this.at.y + 1) / 2) * this.tall) /
          (r * 1.25 + by.reach)
        if (d < gap) {
          gap = d
          best = isPlace(p) ? { kind: 'world', place: p } : { kind: 'trinket', what: p }
        }
      }
      return best
    }
    // If there is only one thing it could be, nobody has to be very precise.
    const reach = by.reach * (this.allow ? 1.8 : 1)
    this.aim.look(this.from, this.along, place.above, pixel, by)
    const near: { it: Target; doubt: number; extra: number; outline: Outline; off: number }[] = []
    // One of them going by just then is no accident. With eight of them, there is always one going by.
    const busy = Math.log(Math.max(1, place.things.filter((t) => t.ring).length)),
      { held } = this
    for (const t of place.things) {
      if (t === held || t.fixed || t.state === 'gone') continue
      // Anything can be caught on its way down, but a second tap does not take back the first.
      if (t.state === 'air' && t === this.parted && g.time - this.partedAt < 0.6) continue
      if (t.heavy > g.power) continue
      const seen = t.ring ? this.sweep(t, reach * 1.5, NEARBY, busy) : this.sweep(t, reach, NOW)
      if (seen.doubt === Infinity) continue
      const it: Target = { kind: 'thing', thing: t }
      if (this.allow && !this.allow(it)) continue
      // Whoever happens to be standing there is not who it was for.
      const extra = held && !place.wouldMix(held, t) ? 2 : 0
      near.push({ it, ...seen, doubt: seen.doubt + extra, extra: seen.extra + extra })
    }
    if (near.length > 1) {
      const crowd = near.map((n) => n.outline)
      for (const n of near) n.doubt = this.aim.among(n.outline, crowd) + n.extra
      near.sort((a, b) => a.doubt - b.doubt)
    }
    const [best] = near,
      least = (this.doubt = best?.doubt ?? Infinity)
    if (best) this.off = best.off
    if (this.miss < 1.1) {
      // Trees are everywhere. Anything else is more likely, unless it has to be a tree.
      const s = place.growing(this.aim, held)
      if (s && s.doubt + (held ? 0 : 2) < least) {
        this.doubt = s.doubt
        return { kind: 'scenery', scenery: s.scenery }
      }
    }
    if (best) return best.it
    if (this.miss > 1.04) return { kind: 'space' }
    const part = place.facePart(this.dir)
    if (part && part !== 'skin') return { kind: 'face', part }
    return { kind: 'ground' }
  }

  update(dt: number, time: number) {
    const g = this.game,
      rig = g.rig,
      place = rig.place,
      L = place.living,
      cam = g.stage.camera
    const input = g.input,
      touch = this.byTouch,
      sure = this.chosen ? input.fingers.sure : 0
    this.offset(dt)
    this.at.lerp(input.pointer, ease(34, dt))
    this.sight()
    this.notice()
    this.tend(dt)
    if (this.sent && this.held) {
      // It knows the way.
      this.point.copy(this.sent)
      this.dir.copy(this.point).normalize()
      this.miss = this.point.length() < 1.2 ? 0.8 : this.point.length()
    }
    const { origin, direction } = this.ray.ray,
      ground = L.ground

    // Where that is in the world; on the map, a table top.
    ground.localToWorld(this.spot.copy(this.point))
    if (rig.far > 0.001) {
      const y = 1.5
      const t =
        direction.y < -0.03
          ? Math.min(210, (y - origin.y) / direction.y)
          : lerp(210, 74, smooth(-0.03, 0.4, direction.y))
      vc.copy(origin).addScaledVector(direction, Math.max(5, t))
      this.spot.lerp(vc, rig.far)
    }
    if (rig.travelling) {
      vc.copy(origin).addScaledVector(direction, rig.reach * 0.72)
      const k = Math.sin(Math.PI * clamp(rig.trip!.t))
      this.spot.lerp(vc, smooth(0, 0.35, k))
    }

    const c = this.enabled && !this.held && !this.tow ? this.hover : null
    for (const t of place.things) t.highlight = t.rise = 0
    if (c?.kind === 'thing') {
      c.thing.highlight = touch ? 0.5 : 0.28
      // Already on its way up, for anybody who can see it for fingers.
      if (touch) c.thing.rise = 0.02 + 0.09 * sure * sure
    }
    this.stir(
      c?.kind === 'scenery' ? c.scenery : this.wild,
      this.wild ? 0.3 : touch ? 0.1 + 0.32 * sure * sure : 0.12,
      this.wild ? 0.6 : sure,
      dt,
      time,
    )
    this.surround()
    // Right above whatever it is, and not above the finger.
    if (this.chosen && c && rig.far < 0.5) this.middle(c, this.spot)

    camUp.set(0, 1, 0).applyQuaternion(cam.quaternion)
    toCam.copy(cam.position).sub(this.spot).normalize()
    const outward = va.copy(this.spot).sub(L.position).normalize()
    const near = (1 - rig.far) * (rig.travelling ? 0 : 1)
    outward.lerp(camUp, 1 - near * smooth(1.6, 1.05, this.miss)).normalize()

    if (this.tow) this.haul(this.tow, dt)
    const t = this.held
    const scale = lerp(
      L.size,
      rig.reach / 3.6,
      Math.max(rig.far, rig.travelling ? Math.sin(Math.PI * clamp(rig.trip!.t)) : 0),
    )
    if (t) this.carry(t, dt, time, outward)
    this.guides(t, place, dt, time)

    // The saucer keeps out of the way, a little above and a little nearer.
    const s = g.saucer
    const zoomed = rig.reach / (3.6 * L.size)
    const waiting = !!this.post && !t && !this.tow && !rig.travelling && (rig.far < 0.02 || this.posing)
    let wide = lerp(
      0.082 * L.size * clamp(zoomed, 0.35, 3) ** 0.7,
      0.026 * rig.reach,
      Math.max(rig.far, rig.travelling ? 1 : 0),
    )
    if (rig.travelling) wide = lerp(0.082 * L.size, 0.026 * rig.reach, Math.sin(Math.PI * clamp(rig.trip!.t)))
    // In the front row, everybody looks bigger.
    const row = rig.reach * 0.5,
      high = 2 * row * Math.tan((cam.fov * Math.PI) / 360)
    if (waiting) wide = 0.14 * high * clamp(cam.aspect / 1.6, 0.5, 1)
    this.front = s.snap ? +waiting : lerp(this.front, +waiting, ease(5, dt))
    s.radius = s.snap || this.front < 0.01 ? wide : lerp(s.radius, wide, ease(6, dt))
    s.load = this.tow ? 2 : t ? clamp(0.3 + t.size * 1.6, 0.3, 1) : 0
    const tall = t ? t.size * (t.leash ? 0.5 : 0.95) * scale : this.tow ? this.tow.living.size * 1.75 : 0
    const gap = tall + s.radius * (t || this.tow ? 1.25 : 1.9)
    // A finger is in the way, or something has only just been put down there.
    this.clear = lerp(this.clear, touch && !t && !this.tow && near ? 34 : 0, ease(12, dt))
    vb.copy(this.tow ? this.tow.position : this.spot)
      .addScaledVector(
        camUp,
        gap * (this.tow ? 1 : 0.86) + this.clear * this.pixel * this.spot.distanceTo(cam.position),
      )
      .addScaledVector(outward, this.tow ? 0 : gap * 0.34)
      .addScaledVector(
        toCam,
        this.tow ? this.tow.living.size * 0.2 : t ? tall * 0.25 + s.radius * 0.6 : s.radius * 0.9,
      )
    const upright = vc.copy(camUp).lerp(outward, 0.35).normalize()
    if (waiting) {
      // Off to one side, listening, with half an eye on whoever is watching.
      vb.set(this.post![0], this.post![1], 0.5).unproject(cam).sub(cam.position)
      vb.multiplyScalar(row / Math.max(1e-3, vb.dot(ahead.set(0, 0, -1).applyQuaternion(cam.quaternion))))
      vb.add(cam.position)
      upright.copy(camUp)
      across.set(this.post![0] < 0 ? 1 : -1, 0, 0).applyQuaternion(cam.quaternion)
      toCam
        .copy(cam.position)
        .sub(vb)
        .normalize()
        .multiplyScalar(this.posing ? 4 : 0.62)
        .add(across)
        .normalize()
    }
    const facing = va.copy(toCam).addScaledVector(upright, -toCam.dot(upright)).normalize()
    s.pullTo =
      t || this.tow
        ? 1
        : !this.enabled
          ? 0
          : this.net
            ? 0.8
            : touch
              ? sure && 0.3 + 0.7 * sure
              : input.down
                ? 0.5
                : 0
    let to: T.Vector3 | null = null
    let width = s.radius * 0.6
    if (t) {
      t.root.updateWorldMatrix(true, false)
      to = this.beamEnd.setFromMatrixPosition(t.root.matrixWorld)
      width = Math.max(s.radius * 0.55, t.size * scale * 0.55)
    } else if (this.tow) {
      // All the way round, like a cloche.
      to = this.beamEnd.copy(this.tow.position).addScaledVector(camUp, -0.55 * this.tow.living.size)
      width = this.tow.living.size * 1.75
    } else if (s.pull > 0.01) to = this.beamEnd.lerp(this.spot, s.pull < 0.1 ? 1 : ease(21, dt))
    if (!s.away)
      s.update(
        dt,
        time,
        vb,
        upright,
        facing,
        to,
        width,
        this.post ? 5.5 : rig.travelling || rig.far > 0.02 ? 24 : 17,
      )
  }
  private beamEnd = new T.Vector3()
  /** 0..1 how much it is in the front row. */
  front = 0

  /** How far the pointer is above the finger that is carrying something: far enough to see what it is. */
  private offset(dt: number) {
    const g = this.game,
      input = g.input,
      f = input.fingers,
      lens = Math.tan((g.stage.camera.fov * Math.PI) / 360)
    const world = this.tow === this.grip ? null : this.tow
    if (this.held?.leash && this.byTouch) {
      // The picture makes room for it, and it is not to go anywhere because of that.
      const k = this.lens / lens - 1
      this.shift(input.pointer.x * k, input.pointer.y * k)
    }
    this.lens = lens
    if (input.all) return void (input.over = 46)
    const what = this.held ?? world
    if (f.mode !== 'hold' || !what) return void (input.over = 0)
    if (this.held?.leash) return void (input.over = 0)
    if (world && this.moored) {
      // The camera comes in for a better look, and that is no reason for anybody to go anywhere either.
      // Somebody moving a finger is.
      if (f.far <= STILL) {
        vb.copy(this.spot).project(g.stage.camera)
        this.shift(vb.x - this.at.x, vb.y - this.at.y)
        this.slack.copy(input.aside)
      } else input.aside.copy(this.slack).multiplyScalar(1 - smooth(STILL, 110, f.far))
    }
    const size = this.held ? (this.held.size * g.rig.place.living.size) / 2 : this.tow!.living.size
    const r = size / (this.spot.distanceTo(g.stage.camera.position) * this.pixel)
    // Whatever is right at the bottom has to be within reach as well.
    const want = Math.min(clamp(30 + r, 46, 84), Math.max(0, this.tall - f.y - 8))
    // A thumb's width on the map is a very long way. Not before anybody has gone anywhere.
    const k = world ? smooth(STILL, 70, f.far) : 1
    input.over = lerp(input.over, want * k, ease(15, dt))
  }
  /** Point somewhere else, without anybody having moved a finger. */
  private shift(x: number, y: number) {
    const { pointer, aside } = this.game.input
    aside.x += (x * this.wide) / 2
    aside.y -= (y * this.tall) / 2
    pointer.x += x
    pointer.y += y
    this.at.x += x
    this.at.y += y
  }
  private lens = 1
  /** Taken hold of on the map, and how far that was from the finger by the time it went anywhere. */
  private moored = false
  private slack = new T.Vector2()
  /** Where something hangs when it is being held over `point`. */
  private hang(t: Thing, low: boolean) {
    const goal = this.goal
    // Out in front of wherever the pointer is, not on top of it.
    if (t.leash && low) return goal.copy(this.dir).multiplyScalar(t.leash)
    goal.copy(this.point)
    if (low) {
      const lift = 0.055 + Math.min(0.05, t.size * 0.2) + 0.05 * this.high
      goal.setLength(Math.max(goal.length(), t.place.floor(this.dir)) + lift)
    }
    if (t.leash) goal.setLength(t.leash)
    return goal
  }
  private carry(t: Thing, dt: number, time: number, outward: T.Vector3) {
    const g = this.game,
      place = t.place,
      ground = place.living.ground
    const near = g.rig.far < 0.3 && !g.rig.travelling,
      low = this.miss < 1.12 && near
    this.high = lerp(this.high, this.hanging ? 1 : 0, ease(9, dt))
    // Out on the map there is no ground to speak of.
    if (g.rig.far > 0.001 || g.rig.travelling || place !== g.rig.place)
      ground.worldToLocal(this.point.copy(this.spot))
    const goal = this.hang(t, low)
    const before = vc.copy(t.pos)
    t.pos.lerp(goal, ease(t.leash ? 7 : 20, dt))
    // From the other side it comes round, and not through the middle.
    const deep = t.place.floor(va.copy(t.pos).normalize()) + 0.03
    if (near && t.pos.length() < deep) t.pos.setLength(deep)
    this.vel.lerp(before.sub(t.pos).multiplyScalar(-1 / Math.max(dt, 1e-3)), ease(14, dt))
    t.dir.copy(t.pos).normalize()
    // Hangs from the beam and swings.
    const inv = ground.getWorldQuaternion(qa).invert()
    vb.copy(outward).applyQuaternion(inv).normalize()
    t.up.lerp(vb, ease(10, dt)).normalize()
    const right = va.crossVectors(t.up, place.eye).normalize()
    t.leanZ.to = clamp(-this.vel.dot(right) * 0.28, -0.8, 0.8) + Math.sin(time * 2.3) * 0.05
    t.leanX.to = clamp(this.vel.dot(va.copy(place.eye).normalize()) * 0.2, -0.5, 0.5)
    outward.copy(this.spot).sub(place.living.position).normalize()
    if (g.rig.far > 0 || g.rig.travelling) outward.copy(camUp)

    if (this.sent && ((this.since += dt) > (t.leash ? 1.4 : 0.7) || t.pos.distanceTo(goal) < 0.02)) {
      t.pos.copy(goal)
      return this.drop()
    }
    // Edges of the world come round to meet you, if you are holding it out to them.
    const { fingers: f } = g.input
    if (!near || g.rig.locked || this.sent || this.hanging || (this.byTouch && f.far <= STILL))
      return void (this.lean = 0)
    va.set(this.at.x * g.stage.camera.aspect, this.at.y, 0).normalize()
    va.multiplyScalar(low ? smooth(0.88, 1, this.miss) * (1 - smooth(1.04, 1.1, this.miss)) : 0)
    if (t.leash && this.byTouch) {
      // What hangs that far out can be at the edge of the page long before it is at the edge of the world.
      const rim = (x: number, of: number) => smooth(52, 14, of - x) - smooth(52, 14, x)
      va.x = furthest(va.x, rim(f.x, this.wide))
      va.y = furthest(va.y, -rim(f.y, this.tall))
    }
    // Somebody who is only putting something down over there does not want the ground to move.
    this.lean = va.x || va.y ? Math.min(1, this.lean + dt / 0.7) : 0
    const k = this.lean * this.lean * dt
    if (k) g.rig.lean(va.x * 0.9 * k, va.y * 0.72 * k)
  }
  /** 0..1 how long it has been held out to the edge. */
  private lean = 0
  private goal = new T.Vector3()

  private haul(p: Place | Trinket, dt: number) {
    if (this.grip) return
    this.last.lerp(this.spot, ease(5, dt))
    if (this.fresh && this.game.input.down === false && this.game.rig.far > 0.5) return
    const from = vc.copy(p.position)
    this.game.haul(p, this.last, dt)
    if (!this.sent) return
    // As far as it is going to go.
    this.since += dt
    if (this.since > 2.2 || (this.since > 0.7 && from.distanceTo(p.position) < 0.8 * dt)) this.cast()
  }

  /** Where something is, as somebody looking at it would say. In the world. */
  private middle(h: Target, out: T.Vector3) {
    const ground = this.game.rig.place.living.ground
    if (h.kind === 'thing') {
      const [foot, head] = this.shape(h.thing)
      return ground.localToWorld(out.addVectors(foot, head).multiplyScalar(0.5))
    }
    if (h.kind === 'scenery') {
      const { set, index } = h.scenery
      out.fromArray(set.positions, index * 3).addScaledVector(h.scenery.dir, set.scales[index] * 0.5)
      return ground.localToWorld(out)
    }
    if (h.kind === 'world') return out.copy(h.place.position)
    if (h.kind === 'trinket') return out.copy(h.what.position)
    return out
  }
  /** For whoever draws the stitches round it. */
  private surround() {
    const g = this.game,
      r = this.ring,
      c = this.chosen
    r.on = !!c && this.byTouch && this.enabled && !this.held && !this.tow
    r.sure = g.input.fingers.sure
    const n = this.net
    if (n) {
      // The last stitch goes in as it arrives.
      r.on = true
      r.sure = clamp(1 - n.left / Math.max(n.wait, 0.3), 0.2, 1)
      r.x = ((this.at.x + 1) / 2) * this.wide
      r.y = ((1 - this.at.y) / 2) * this.tall
      r.r = (n.what.size * n.what.place.living.size) / 2 / (this.spot.distanceTo(g.stage.camera.position) * this.pixel) // prettier-ignore
      return
    }
    const up = this.held ?? this.tow
    if (this.hanging && up) {
      const at = this.held
        ? this.middle({ kind: 'thing', thing: this.held }, seen)
        : seen.copy(this.tow!.position)
      const size = this.held ? (this.held.size * this.held.place.living.size) / 2 : this.tow!.living.size
      const r = size / (at.distanceTo(g.stage.camera.position) * this.pixel)
      g.stage.project(at, at)
      this.beside.x = at.x * this.wide
      this.beside.y = (1 - at.y) * this.tall + r + 24
    }
    if (!c || !r.on) return
    const at = this.middle(c, seen)
    let size = 0
    if (c.kind === 'thing') size = c.thing.size * c.thing.place.living.size
    else if (c.kind === 'world') size = 2 * c.place.living.size
    else if (c.kind === 'trinket') size = 2 * c.what.living.size
    r.r = size / 2 / (at.distanceTo(g.stage.camera.position) * this.pixel)
    g.stage.project(at, at)
    this.beside.x = r.x = at.x * this.wide
    r.y = (1 - at.y) * this.tall
    this.beside.y = r.y + r.r + 24
  }
  /** Trees have no eyes to look surprised with. */
  private stir(s: Scenery | null, by: number, sure: number, dt: number, time: number) {
    const was = this.perk
    if (s && (!was || was.s.set !== s.set || was.s.index !== s.index)) {
      if (was) was.place.stir(was.s, 0)
      this.perk = { place: this.game.rig.place, s, x: new Spring(0, 420, 0.3) }
    }
    const p = this.perk
    if (!p) return
    p.x.to = s ? by : 0
    p.x.step(dt)
    if (!s && Math.abs(p.x.x) < 0.004 && Math.abs(p.x.v) < 0.05) this.perk = null
    p.place.stir(p.s, this.perk ? p.x.x + Math.sin(time * 44) * 0.05 * sure : 0)
  }

  /** The circle where it will land, the lane it would fly. */
  private guides(t: Thing | null, place: Place, dt: number, time: number) {
    const g = this.game
    if (this.mark.parent !== place.living.ground) place.living.ground.add(this.mark)
    const u = this.mark.material.uniforms
    const low = this.miss < 1.12 && g.rig.far < 0.2 && !g.rig.travelling && this.enabled && !g.saucer.away
    this.partner = this.wild = null
    /** Where that is, and how big. */
    let wish: { dir: T.Vector3; size: number; high: number; gift: boolean } | null = null
    let on = 0
    if (t && low && !t.leash) {
      const at = (this.hanging ? null : this.aimed()) ?? this.dir,
        other = place.partnerFor(t, at)
      this.wild = place.growingAt(t, at, other)
      if (other && !this.wild) other.highlight = 0.4
      if (this.wild) {
        const { dir, set, index } = this.wild,
          size = set.scales[index]
        wish = { dir, size, high: place.floor(dir) + size * 1.9, gift: !!giver(t.id) }
      } else if (other && place.wouldMix(t, other)) {
        this.partner = other
        other.leanZ.to = Math.sin(time * 26) * 0.1
        const { dir, size, pos } = other
        wish = { dir, size, high: pos.length() + size * 1.1, gift: !!(giver(t.id) || giver(other.id)) }
      }
      if (wish && (this.wishedAt -= dt) <= 0) {
        this.wishedAt = 0.55
        place.sparks.emit({
          at: vb.copy(wish.dir).multiplyScalar(wish.high),
          vel: vc.copy(wish.dir).multiplyScalar(0.14),
          life: 0.9,
          size: 0.034,
          kind: wish.gift ? 'star' : 'ask',
          colour: '#ffe27a',
        })
      }
      on = this.hanging ? 0.5 : 1
    } else if (!t && low && !this.allow && !this.byTouch && this.hover.kind === 'ground' && this.miss < 1)
      on = 0.32
    for (const o of place.things) if (o !== this.partner && o.state === 'ground' && o.leanZ.to) o.leanZ.to = 0
    u.uOn.value = lerp(u.uOn.value, on, ease(14, dt))
    u.uWish.value = lerp(u.uWish.value, wish ? 1 : 0, ease(14, dt))
    ;(u.uTint.value as T.Color).set(wish ? '#ffd84a' : '#fff6d8')
    u.uTime.value = time
    this.mark.visible = u.uOn.value > 0.01
    if (this.mark.visible) {
      const n = wish?.dir ?? this.dir
      const s = t ? 0.05 + (wish ? wish.size * 0.62 : t.size * 0.4) : 0.034
      this.mark.position.copy(n).multiplyScalar(place.floor(n) + 0.012)
      this.mark.quaternion.setFromUnitVectors(Z, n)
      this.mark.scale.setScalar(lerp(this.mark.scale.x, s, ease(18, dt)))
    }

    // Out past the edge: a lane, lit up. And the one that something is about to come along.
    const out =
      !!t && !t.solo && !t.homing && !t.leash && g.rig.far < 0.2 && !g.rig.travelling && t.pos.length() > 1.3
    const p = this.path,
      pu = p.material.uniforms
    pu.uOn.value = lerp(pu.uOn.value, out ? 1 : this.net ? 0.6 : 0, ease(12, dt))
    p.visible = pu.uOn.value > 0.01
    const ring = out ? place.laneFor(t.pos) : this.net?.what.ring
    if (ring) {
      if (p.parent !== place.living.ground) place.living.ground.add(p)
      vb.crossVectors(ring.u, ring.v).normalize()
      p.quaternion.setFromRotationMatrix(m4.makeBasis(ring.u, ring.v, vb))
      pu.uR.value = ring.radius
      pu.uBeads.value = ring.bars * 8
      pu.uAt.value = g.song.position / (ring.bars * 2.5)
      pu.uFull.value = 1
    }
    pu.uTime.value = time
  }
}
const m4 = new T.Matrix4()
