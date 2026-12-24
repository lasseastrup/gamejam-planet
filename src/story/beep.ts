/** What the pilot makes of it all: who to look at, when to wave, and when to look at you instead. */
import * as T from 'three'
import { BEAT } from '../core/clock'
import type { Part } from '../game'
import type { ActName, Temper } from '../play/pilot'
import type { Place } from '../play/place'
import type { Mood } from '../render/face'
import type { Living } from '../render/living'
import type { Director } from './director'
import { world } from './lines'
import { facing, type Sitter } from './shots'
import type { Beat } from './runner'

/**
 * `gesture@1.2` is that many seconds into the line; `gesture+0.3` is that long after it.
 * `you` is a look over the shoulder, at whoever is supposed to be in charge.
 */
const cues: Record<string, string> = {
  // The first thing anybody has ever said to it.
  ow1: 'stare@0.3 you+0.35',
  ow2: 'shake@1.3',
  ow3: 'gasp@0.9',
  ow5: 'shrug@1.6',
  ow6: 'duck@2.4',
  a1: 'dizzy@0',
  a2: 'wave+0.05',
  a3: 'nod@1.3',
  a4: 'you+0.05',
  a5: 'shade@1.4',
  a7: 'clap@0.3',
  a8: 'shrug+0.1',
  a9: 'you+0.1 shrug+1.5',
  a10: 'nod@2',
  a13: 'sway@0.4',
  b2: 'present@0.3',
  b10: 'tiny@0.2',
  b9: 'gasp@0.1',
  n1: 'heart@1',
  n2: 'think@0.6',
  n3: 'cheer@0.2',
  n4: 'wave@0.1',
  h1: 'nod@0.8',
  h2: 'stare@1.1',
  h4: 'hush@1.4',
  h5: 'sway@0.8',
  t1: 'think@0.8',
  t3: 'shade@0.6',
  t4: 'dance@0.4',
  s1: 'sway@1.2',
  s4: 'heart@0.8',
  s6: 'shade@0.9',
  s7: 'salute+0',
  s8: 'nod+0',
  l2: 'shade@0.6',
  l3: 'cheer@0.8',
  l4: 'gasp@0.3',
  l5: 'shake+0 wave+1.1',
  l6: 'you+0.05',
  l7: 'shrug@0.9',
  l8: 'shade@0.9',
  l9: 'nod@0.8',
  l10: 'you+0.05',
  l11: 'hush@0.2',
  l12: 'wave@0.4',
  l14: 'heart@0.6',
  l15: 'nods+0',
  l16: 'shrug+0.1',
  l18: 'you+0.05',
  l20: 'duck@0.5',
  l21: 'nods+0 you+1.4',
  l22: 'think@0.8',
  d1: 'tiny@1.8',
  d2: 'gasp@0.6',
  d3: 'tug@0.9',
  d6: 'shake@1.4',
  d8: 'nods+0',
  d10: 'salute+0',
  d11: 'you+0.05',
  d13: 'shrug@0.6',
  d14: 'conduct+0.1',
  d17: 'gasp@0.2',
  d19: 'stare@0.9',
  f1: 'tiny@0.6',
  f2: 'you+0.1',
  f3: 'think@2',
  f5: 'cheer@0.2',
  f6: 'wipe@0.3',
  f7: 'shiver@0.2',
  f8: 'clap@0.3',
  f10: 'heart@0.2',
  f12: 'think@0.2',
  f13: 'present@0.3',
  f15: 'wave@0.2',
  f17: 'nods@0.7',
  f19: 'heart@0.6',
  f21: 'gasp@0',
  f22: 'shrug+0',
  r1: 'you+0.15',
  r2: 'shake@0.5',
  r3: 'you+0.05',
  r4: 'shade@0.5',
  r5: 'gasp@0.1',
  r8: 'heart@1',
  r10: 'shake@0.6',
  r13: 'present@0.1',
  r14: 'clap@1.2',
  r18: 'nod@0.4',
  r19: 'salute+0',
  r20: 'cheer@0.1',
  r22: 'duck@0.5',
  r30: 'ears@0',
  r33: 'gasp@0.9',
  r34: 'nods+0.1',
  z1: 'salute+0',
  z4: 'shade@0.8',
  z8: 'heart@0.4',
  z10: 'you+0.2',
  z14: 'salute@0.4',
  m1: 'tiny+0.2',
  m2: 'tiny+0.1',
  m3: 'shake@1',
  m5: 'heart@2',
  m6: 'heart@2.5',
  m8: 'nod@0.6',
  m9: 'shake@1.6',
  m11: 'gasp@0.6',
  w2: 'clap@0.6',
  w6: 'conduct@0.8',
  w7: 'wave@1',
  // One of them has been missing since before anybody can remember.
  w9: 'missing@1.1',
  w10: 'you+0.1',
  w12: 'up@0.7',
  w16: 'cheer@0',
  g1: 'up@0.2',
  g2: 'tiny+0.1',
  g3: 'you+0.2',
  g4: 'heart@0.5',
  x1: 'cheer@0.6',
  x3: 'wave@0.6',
  q1: 'cheer@0.4',
  q2: 'salute@0.4',
  c1: 'conduct@0.8',
  p4: 'wave@0.8',
  j2: 'you+0.1',
}
const tempers: Partial<Record<Mood, Temper>> = {
  delight: 'happy',
  bliss: 'happy',
  worried: 'worried',
  shock: 'worried',
  wince: 'worried',
  sneeze: 'worried',
  sad: 'sad',
}
interface Cue {
  what: string
  line: string
  /** Seconds into the line, or after it. */
  at: number
  after: boolean
}
const parse = (id: string) =>
  (cues[id] ?? '').split(' ').flatMap((s): Cue[] => {
    const m = /^(\w+)([@+])([\d.]+)$/.exec(s)
    return m ? [{ what: m[1], line: id, at: Number(m[3]), after: m[2] === '+' }] : []
  })
const v = new T.Vector3(),
  from = new T.Vector3(),
  turn = new T.Quaternion()

const poses: ActName[] = ['wave', 'cheer', 'salute', 'heart', 'clap']

export class Beep implements Part {
  private waiting: Cue[] = []
  private soon: { what: string; wait: number }[] = []
  /** Seconds left of whatever mood that was. */
  private feeling = 0
  private bored = 0
  private asleep = false
  private z = 0
  /** Something has just happened over there. */
  private readonly over = new T.Vector3()
  private minding = 0
  /** The story is telling it what to do. */
  busy = false
  private pose = 0

  constructor(readonly d: Director) {
    const g = d.game
    g.parts.add(this)
    g.on('line', ({ id }) => {
      this.waiting = parse(id)
      const l = d.talk.now?.line
      if (!l) return
      const t = tempers[l.mood]
      this.pilot.temper = t ?? 'calm'
      this.feeling = t ? 60 : 0
      this.wake()
      // On the telephone.
      if (l.who === 'M' && d.talk.radio && !this.waiting.length && l.time > 1.6 && this.calm)
        this.pilot.do('phone', { seconds: l.time + 0.3 })
    })
    g.on('lineDone', ({ id }) => {
      const left = this.waiting.filter((c) => c.after && c.line === id)
      for (const c of left) this.soon.push({ what: c.what, wait: c.at })
      this.waiting = []
      this.feeling = Math.min(this.feeling, 1.1)
      // Mm-hm.
      const l = d.talk.now?.line
      if (!left.length && !l && d.talk.scene && Math.random() < 0.3 && this.calm)
        this.pilot.do('nod', { wait: 0.1 })
    })
    g.on('make', ({ thing, fresh }) => {
      this.see(thing.place.living.ground.localToWorld(v.copy(thing.pos)), 1.6)
      if (fresh) this.soon.push({ what: 'cheer', wait: 0.35 })
    })
    g.on('land', ({ thing, speed }) => {
      if (speed > 0.35) this.see(thing.place.living.ground.localToWorld(v.copy(thing.pos)), 0.9)
    })
    g.on('orbit', () => this.soon.push({ what: 'clap', wait: 0.5 }))
    g.on('catch', () => this.soon.push({ what: 'cheer', wait: 0.12 }))
    g.on('smash', () => this.soon.push({ what: 'gasp', wait: 0.05 }))
    g.on('eaten', () => this.soon.push({ what: 'gasp', wait: 0.15 }))
    g.on('spat', () => this.soon.push({ what: 'duck', wait: 0 }))
    g.on('poke', ({ part }) => {
      if (part === 'nose' && !d.talk.scene) this.soon.push({ what: 'tiny', wait: 0.4 })
    })
    g.on('wish', ({ text }) => {
      if (text) this.soon.push({ what: 'salute', wait: 0.3 })
    })
    g.on('arrive', ({ place }) => {
      if (!place.living.face.asleep) this.soon.push({ what: 'wave', wait: 0.25 })
    })
    g.on('launch', () => this.soon.push({ what: 'salute', wait: 0.1 }))
  }
  get pilot() {
    return this.d.game.saucer.pilot
  }
  /** Not in the middle of anything. */
  private get calm() {
    return !this.pilot.doing && !this.busy && !aside && !this.pilot.whee && this.pilot.strain < 0.2
  }
  /** Look over there for a moment. */
  private see(at: T.Vector3, seconds: number) {
    this.over.copy(at)
    this.minding = seconds
  }
  private perform(what: string) {
    // The story has other plans for it.
    if (this.busy || aside) return
    const p = this.pilot
    if (what === 'you') return you(this.d, 1.5)
    // With both hands full, looking is all anybody can do.
    if (p.strain > 0.3 && !['nod', 'nods', 'shake', 'stare'].includes(what)) return
    p.do(what as ActName)
  }
  private wake() {
    this.bored = 0
    if (!this.asleep) return
    this.asleep = false
    this.pilot.temper = 'calm'
    this.pilot.do('gasp', { seconds: 0.8 })
  }

  /** As in the theatre: talk to each other by all means, but the people in the seats would like to see your face. */
  private cheat(at: T.Vector3) {
    const c = this.d.game.stage.camera
    this.pilot.face(from)
    v.copy(at).sub(from).applyQuaternion(turn.copy(c.quaternion).invert())
    const flat = Math.hypot(v.x, v.z)
    const side = Math.min(Math.abs(Math.atan2(v.x, v.z)), 1.02) * (v.x < 0 ? -1 : 1)
    v.set(Math.sin(side) * flat, Math.min(v.y, 0.34 * flat), Math.cos(side) * flat)
    at.copy(from).add(v.applyQuaternion(c.quaternion))
  }

  update(dt: number) {
    const { d } = this,
      g = d.game,
      p = this.pilot
    p.beat = g.song.position / BEAT
    const now = d.talk.now?.line,
      clock = d.talk.clock
    for (let i = this.waiting.length; i--;) {
      const c = this.waiting[i]
      if (c.after || c.line !== now?.id || clock < c.at) continue
      this.waiting.splice(i, 1)
      this.perform(c.what)
    }
    for (let i = this.soon.length; i--;) {
      if ((this.soon[i].wait -= dt) > 0) continue
      const [s] = this.soon.splice(i, 1)
      this.perform(s.what)
    }
    if (this.feeling > 0 && (this.feeling -= dt) <= 0) p.temper = 'calm'

    p.whee = g.rig.travelling && !g.hand.tow && !g.hand.held && (g.rig.trip?.time ?? 0) > 2.1

    // Here it comes.
    const due = g.hand.net?.what
    if (due) this.see(due.place.living.ground.localToWorld(v.copy(due.pos)), 0.2)

    // Whose turn is it to be looked at?
    this.minding -= dt
    p.gazing = true
    const id = now && !(now.who === 'M' && d.talk.radio) ? world[now.who] : null
    const who = id && g.places.get(id)
    if (p.turned) p.gazing = false
    else if (g.hand.held) g.hand.held.root.getWorldPosition(p.gaze)
    else if (now?.who === 'A') p.gaze.copy(g.sun.position)
    else if (who) eyes(who, p.gaze)
    else if (this.minding > 0) p.gaze.copy(this.over)
    else if (d.talk.scene || g.rig.locked) eyes(g.place, p.gaze)
    else p.gazing = false
    if (g.hand.front > 0.4 && p.gazing && !aside) this.cheat(p.gaze)
    // There is a camera out.
    const lens = g.hand.posing && !!g.hand.post
    if (lens) {
      p.gazing = true
      p.gaze.copy(g.stage.camera.position)
      if (!p.doing) p.do(poses[this.pose++ % poses.length], { seconds: 3.4 })
    }

    // Nobody has touched anything for a while.
    const inp = g.input
    const still =
      !inp.down && inp.speed.lengthSq() < 1e-6 && !d.talk.now && !d.talk.scene && !g.rig.travelling && !lens
    this.bored = still ? this.bored + dt : 0
    if (!still && this.asleep) this.wake()
    if (this.bored > 16 && this.bored - dt <= 16) this.perform('yawn')
    if (this.bored > 24 && this.bored - dt <= 24) this.perform('shade')
    if (this.bored > 34 && !this.asleep) {
      this.asleep = true
      p.temper = 'asleep'
    }
    if (this.asleep && (this.z -= dt) < 0 && g.saucer.group.visible) {
      this.z = 1.5
      const pl = g.place
      pl.sparks.emit({
        at: pl.living.ground.worldToLocal(p.face(v)),
        vel: v.set(0.05, 0.16, 0.05).clone(),
        kind: 'z',
        colour: '#ffffff',
        size: 0.02,
        life: 1.8,
        drag: 0.4,
      })
    }
  }
}
export interface Meanwhile {
  /** Where the saucer is, sideways and up, in radii of whoever is behind it. Just under the eyes, unless you say so. */
  side?: number
  up?: number
  /** How far off their face. */
  off?: number
  /** Which way we look: 0 is straight past the pilot at them. */
  yaw?: number
  pitch?: number
  /** In saucers. */
  dist?: number
  fov?: number
  /** How far up the saucer the middle of the picture is. */
  low?: number
  /** Move the pilot sideways in the picture, in saucers. */
  aside?: number
  /** Drift this much closer, per second. */
  creep?: number
  soft?: number
  /** How big a saucer is, next to whoever that is. */
  size?: number
  /** Out here in the dark: this much light on its face. */
  fill?: number
}
/** The other half of a conversation: the pilot, very close, with its back to somebody who takes up the whole sky. */
export function* meanwhile(d: Director, who: Sitter, b: () => Beat, o: Meanwhile = {}): Beat {
  const g = d.game,
    s = g.saucer,
    size = who.living.size,
    r = (o.size ?? 0.085) * size
  const out = new T.Vector3(),
    x = new T.Vector3(),
    at = new T.Vector3()
  // Low enough for whoever it is to look over its shoulder.
  const face = 'who' in who.living ? (who.living as Living).who.face : null
  const stand = () => {
    facing(who, out).setY(0).normalize()
    x.crossVectors(Y, out).normalize()
    at.copy(who.position)
      .addScaledVector(out, (o.off ?? 1.5) * size)
      .addScaledVector(x, (o.side ?? 0.2) * size)
      .addScaledVector(Y, (o.up ?? (face?.eye.y ?? 0.13) - 0.2) * size)
  }
  // Everything is put back where it was afterwards.
  const was = {
    away: s.away,
    shown: s.group.visible,
    film: g.rig.film,
    alone: s.alone,
    locked: g.rig.locked,
    hands: g.hand.enabled,
  }
  if (g.hand.held) g.hand.drop()
  d.talk.scene++
  g.hand.enabled = false
  g.rig.locked = true
  s.away = s.snap = s.group.visible = true
  s.pullTo = s.load = 0
  if (o.fill) {
    s.alone = true
    s.fill = o.fill
  }
  s.pilot.stop()
  s.pilot.turned = true
  aside = true
  if (d.ui) d.ui.cutaway = true
  let t = 0
  const cam = new T.Vector3(),
    to = new T.Vector3(),
    see = new T.Vector3()
  const shoot = () => {
    stand()
    const yaw = o.yaw ?? 0.2,
      pitch = o.pitch ?? 0.06,
      dist = (o.dist ?? 3.15) * r * Math.exp(-(o.creep ?? 0.02) * t)
    to.copy(at).addScaledVector(Y, (o.low ?? 0.18) * r)
    cam
      .copy(to)
      .addScaledVector(out, Math.cos(yaw) * Math.cos(pitch) * dist)
      .addScaledVector(x, Math.sin(yaw) * Math.cos(pitch) * dist)
      .addScaledVector(Y, Math.sin(pitch) * dist)
    see.copy(cam).sub(at).setY(0).normalize()
    to.addScaledVector(x, (o.aside ?? 0) * r)
    g.rig.film = { at: cam, to, up: Y, fov: o.fov ?? 34, aperture: (o.soft ?? 0.24) * r, focus: cam.distanceTo(at) - 0.2 * r } // prettier-ignore
  }
  const running = d.runner.run((dt) => {
    t += dt
    shoot()
    s.radius = r
    s.update(dt, g.time, at, Y, see, null, 1, 12)
    return false
  })
  shoot()
  s.radius = r
  s.update(0, g.time, at, Y, see, null, 1, 12)
  try {
    yield b()
  } finally {
    running.stop()
    d.talk.scene--
    if (d.ui) d.ui.cutaway = false
    g.rig.film = was.film
    g.rig.locked = was.locked
    g.hand.enabled = was.hands
    s.pilot.stop()
    s.pilot.turned = aside = false
    s.away = was.away
    s.alone = was.alone
    s.fill = 0
    s.group.visible = was.shown
    s.snap = true
  }
}
let aside = false
/** Is the camera on the pilot just now? Whoever else is flying the saucer had better let go. */
export const elsewhere = () => aside
/** A spot beside the camera, for looking anywhere but at whoever it is. */
export const past = (d: Director, side: number, up = 0.02) =>
  d.game.stage.camera.localToWorld(new T.Vector3(side * 0.6, up, 0.1))
/** What it says with its eyes, when it looks at you. */
export const you = (d: Director, seconds = 1.2) => {
  const b = d.game.saucer.pilot
  b.peek(d.game.stage.camera.position, seconds)
  b.blink()
}
const Y = new T.Vector3(0, 1, 0)
/** Where to look when looking somebody in the eye, if the eyes are the size of lakes. */
export const eyes = (p: Place, o: T.Vector3) => p.living.ground.localToWorld(o.set(0, 0.16, 0.98))
