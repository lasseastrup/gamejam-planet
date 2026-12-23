/** Everything a scene needs: somebody to talk, somewhere to look, something to ask for. */
import * as T from 'three'
import { BAR, FIRST_LIGHT, LOOP, STEPS } from '../core/clock'
import { clamp, mod } from '../core/util'
import type { Game, Part } from '../game'
import type { Sound } from '../audio/sound'
import type { Style } from '../audio/score'
import type { Place } from '../play/place'
import { film, type Shot } from '../play/rig'
import { Crane } from '../play/track'
import type { Thing } from '../play/thing'
import type { UI } from '../ui/ui'
import type { PlanetId } from '../world/cast'
import type { Advice } from './advice'
import { Choir } from './choir'
import { lines, names, world, type Who } from './lines'
import { Runner, seconds, type Beat, type Wait } from './runner'
import { Talk, type How } from './talk'

/** Something somebody would like. */
export interface Ask {
  who: Who
  text: string
  done: () => boolean
  /** How many there have to be, and how many there are. */
  of?: number
  have?: () => number
  /** Said more plainly each time. */
  hints?: readonly Advice[]
  /** Where to look, in the world. */
  spot?: () => T.Vector3 | null
  /** What a helpful robot would do. Used to play the whole game in a test. */
  solve?: () => void
  /** Leave the label up afterwards, because the next beat replaces it. */
  keep?: boolean
  /** An instruction, not a wish. */
  order?: boolean
}

const v = new T.Vector3()
/** The time of day at which people look their best: light from one side, and a nose with a shadow. */
export const DAY = 0.36
/** Face to face, with room underneath for the words. */
export const portrait: Shot = {
  yaw: 0,
  pitch: 0.05,
  dist: 3.3,
  aim: [0, 0, 0],
  fov: 38,
  roll: 0,
  shift: [0, 0.16],
}

export class Director implements Part {
  readonly runner = new Runner()
  readonly talk: Talk
  readonly choir: Choir
  asking: Ask | null = null
  /** How long the current wish has gone without progress. */
  stuck = 0
  /** Who will have visitors. Everybody else is out. */
  readonly open = new Set<PlanetId>(['bram'])
  private had = 0
  private hinted = 0
  private pulse = 0
  time = 0

  constructor(
    readonly game: Game,
    readonly sound: Sound | null,
    readonly ui: UI | null,
  ) {
    this.talk = new Talk(game, sound, ui)
    this.choir = new Choir(game, sound, this.talk)
    game.parts.add(this)
    game.mayVisit = (p) => {
      if (this.open.has(p.id)) return true
      p.living.squash.kick(0.6)
      sound?.engine.play('wood', { gain: 0.4, rate: 0.7, bus: 'effects' })
      this.talk.chat('z12', 8)
      return false
    }
  }

  place(id: PlanetId): Place {
    const p = this.game.places.get(id)
    if (!p) throw new Error('Nobody here called ' + id)
    return p
  }
  who(w: Who) {
    return this.place(world[w]!)
  }

  // ---------------------------------------------------------------- memory

  flag(k: string) {
    return this.game.save.flags[k] ?? 0
  }
  mark(k: string, n = 1) {
    this.game.save.flags[k] = n
    this.game.keep()
    this.game.emit('mark', { id: k })
  }
  chapter(name: string) {
    this.game.save.chapter = name
    this.game.emit('chapter', { name })
    this.game.keep()
  }
  /** Play this once, ever. */
  *once(k: string, b: () => Beat): Beat {
    if (this.flag(k)) return
    yield b()
    this.mark(k)
  }

  // ---------------------------------------------------------------- scenes

  say(id: string, how?: How) {
    return this.talk.say(id, how)
  }
  *lines(...ids: string[]): Beat {
    for (const id of ids) yield this.say(id)
  }
  /** Wait until the player is standing by somebody, with nothing else going on. */
  here(id: PlanetId): Wait {
    const g = this.game
    return () => g.place.id === id && !g.rig.travelling && g.rig.far < 0.25
  }
  /** Take the camera, hold the sun still, and let nobody interrupt. */
  *scene(
    p: Place,
    shot: Shot,
    b: Beat,
    o: { light?: number; free?: boolean; hands?: boolean; post?: [number, number] } = {},
  ): Beat {
    const g = this.game
    this.talk.scene++
    g.rig.locked = true
    if (!o.hands) {
      g.hand.enabled = false
      if (g.hand.held) g.hand.drop()
      g.hand.post = o.post ?? [-0.6, -0.34]
    }
    p.hold = o.light ?? DAY
    g.rig.frame({ ...portrait, ...shot })
    p.living.face.looking = false
    try {
      // Nobody says anything until the lights have come up.
      const light = p.hold
      let waited = 0
      yield (dt) => (waited += dt) > 1.8 || p.hold !== light || gap(p.living.phase, light) < 0.075
      yield b
    } finally {
      this.talk.scene--
      g.hand.enabled = true
      g.hand.post = null
      if (o.free !== false) {
        p.hold = null
        g.rig.free()
      }
    }
  }
  /** No hands at all: a crane, and everybody as big as they are on the map. */
  *film(b: (crane: Crane) => Beat, o: { saucer?: boolean } = {}): Beat {
    const g = this.game
    this.talk.scene++
    g.rig.locked = true
    g.hand.enabled = false
    if (g.hand.held) g.hand.drop()
    const f = film()
    f.at.copy(g.stage.camera.position)
    f.to.copy(g.rig.centre)
    f.fov = g.stage.camera.fov
    g.rig.film = f
    g.grand = 1
    g.saucer.away = true
    g.saucer.group.visible = !!o.saucer
    g.saucer.beam.visible = false
    const crane = new Crane(f)
    crane.cut({ at: f.at.clone(), to: f.to.clone(), fov: f.fov })
    const running = this.runner.run((dt) => (crane.update(dt), false))
    try {
      yield b(crane)
    } finally {
      running.stop()
      if (g.rig.film === f) g.rig.film = null
      this.choir.front = null
      this.talk.scene--
      g.rig.locked = false
      g.hand.enabled = true
      g.saucer.away = false
      g.saucer.group.visible = true
      g.saucer.snap = true
    }
  }
  /** A camera of our own for a moment. Nothing else changes, and nobody else moves. */
  *crane(b: (crane: Crane) => Beat, o: { saucer?: boolean } = {}): Beat {
    const g = this.game,
      s = g.saucer,
      was = g.rig.film,
      shown = s.group.visible,
      f = film()
    f.at.copy(g.stage.camera.position)
    f.to.copy(g.rig.centre)
    f.fov = g.stage.camera.fov
    const crane = new Crane(f)
    crane.loose = 0.5
    crane.cut({ at: f.at.clone(), to: f.to.clone(), fov: f.fov })
    g.rig.film = f
    if (this.ui) this.ui.cutaway = true
    s.group.visible = !!o.saucer
    const running = this.runner.run((dt) => (crane.update(dt), false))
    try {
      yield b(crane)
    } finally {
      running.stop()
      if (g.rig.film === f) g.rig.film = was
      if (this.ui) this.ui.cutaway = false
      s.group.visible = shown
      s.snap = true
    }
  }
  /** Somebody else entirely, between one frame and the next. */
  cut(p: Place, shot: Shot, light = DAY, saucer = true) {
    const g = this.game
    g.rig.jump(p, { ...portrait, ...shot })
    g.rig.locked = true
    p.living.phase = Math.floor(p.living.phase) + light
    p.hold = light
    g.saucer.group.visible = saucer
    g.saucer.snap = true
  }
  /** Somebody from the side at sunrise, and the sun they are looking at, in one picture. */
  sunward(p: Place, s: Shot = {}) {
    this.cut(p, { yaw: 1.2, pitch: 0.03, dist: 3.5, fov: 46, shift: [0.42, -0.03], ...s }, 0.235)
    p.living.face.looking = true
    p.living.face.lookAt.copy(this.game.sun.position)
  }
  /** A few words in passing: the player keeps their hands, but the light stays on. */
  *aside(p: Place, ...ids: string[]): Beat {
    const day = mod(p.living.phase, 1)
    p.hold = day > 0.29 && day < 0.66 ? day : DAY
    this.talk.scene++
    try {
      for (const id of ids) yield this.say(id)
      yield 0.25
    } finally {
      this.talk.scene--
      p.hold = null
    }
  }
  /** Look somewhere else, without letting go of the camera. */
  shot(s: Shot) {
    this.game.rig.frame(s)
  }

  // ---------------------------------------------------------------- wishes

  *ask(a: Ask): Beat {
    const g = this.game
    this.asking = a
    this.stuck = 0
    this.hinted = 0
    this.had = a.have?.() ?? 0
    this.ui?.wish(a.text, {
      who: `${names[a.who]}${a.order ? '' : ' would like'}`,
      colour: thread[a.who],
      of: a.of,
    })
    this.ui?.progress(this.had)
    yield (dt) => {
      const n = a.have?.() ?? 0
      if (n !== this.had) {
        if (n > this.had) this.stuck = 0
        this.had = n
        this.ui?.progress(n)
      }
      // Time spent talking is not time spent stuck.
      if (!this.talk.now && !g.rig.travelling) this.stuck += dt
      this.help(a, dt)
      return a.done()
    }
    this.asking = null
    this.ui?.hint(null)
    if (a.keep) this.ui?.progress(a.of ?? 0)
    else this.ui?.granted()
  }
  /** Louder and louder hints, as time goes by. */
  help(a: Ask, dt: number, now = false) {
    const at = [24, 48, 80, 120]
    if (now) this.stuck = Math.max(this.stuck, at[Math.min(this.hinted, 3)])
    if (this.hinted < 4 && this.stuck > at[this.hinted]) {
      const text = a.hints?.[Math.min(this.hinted, a.hints.length - 1)]
      if (text) this.ui?.hint(text)
      if (!this.hinted) this.ui?.nudge()
      this.hinted++
    }
    // Something glints over there.
    if (this.hinted < 1 || !a.spot || (this.pulse -= dt) > 0) return
    const s = a.spot()
    if (!s) return
    this.pulse = 1.1
    const p = this.game.place
    p.living.ground.worldToLocal(v.copy(s))
    p.sparks.emit({ at: v, kind: 'ring', colour: '#fff1a8', size: 0.13, life: 0.9, power: 1 })
    for (let i = 0; i < 5; i++)
      p.sparks.emit({
        at: v,
        vel: dir.randomDirection().multiplyScalar(0.12).addScaledVector(v, 0.12),
        kind: 'sparkle',
        colour: '#fff1a8',
        size: 0.02,
        life: 0.9,
      })
  }
  /** Asked for help. */
  hint() {
    if (this.asking) this.help(this.asking, 0, true)
  }

  // ---------------------------------------------------------------- light and music

  /** Hurry the day along until dawn has just reached a thing. */
  *dawnOn(t: Thing, after = 1.4): Beat {
    const p = t.place
    if (t.step < 0) p.tune(t)
    p.hold = null
    const target = mod(t.step / STEPS + 0.012, 1)
    p.hold = target
    let waited = 0
    yield (dt) => (waited += dt) > 9 || gap(p.living.phase, target) < 0.01
    yield after
  }
  /** Hurry on to a time of day. */
  *dawnAt(p: Place, phase: number): Beat {
    p.hold = mod(phase, 1)
    let waited = 0
    yield (dt) => (waited += dt) > 9 || gap(p.living.phase, phase) < 0.012
  }
  /** Send the sun once round, fast, so everything sings. */
  *wholeDay(p: Place, seconds_ = 9): Beat {
    const from = p.living.phase
    let t = 0
    p.hold = mod(from, 1)
    yield (dt) => {
      t += dt / seconds_
      const k = clamp(t)
      p.living.phase = from + k * k * (3 - 2 * k)
      p.hold = mod(p.living.phase, 1)
      return t >= 1
    }
  }
  music(style: Style, energy?: number) {
    this.sound?.score.change(style, energy)
  }
  energy(e: number) {
    if (this.sound) this.sound.score.want = e
  }
  /** The band plays up, for so many seconds. */
  swell(by: number, seconds: number) {
    this.sound?.swell(by, seconds)
  }
  /** Skip the tune to a bar at the end of this phrase, and wait until `early` seconds before it. */
  *cue(bar: number, early = 0, every = 4): Beat {
    const song = this.game.song
    this.cued = song.position + song.skipTo(bar, every, 0.8 + early)
    if (song.leap) this.cued = song.leap.to
    yield () => this.sofar >= -early
  }
  /** Until somebody has got this far, in seconds, into a line that has been started. */
  reached(id: string, t: number): Wait {
    return () => this.talk.said(id) && (this.talk.now?.line.id !== id || this.talk.clock >= t)
  }
  /** Until a word of it, or a little before. */
  upto(id: string, word: number, lead = 0): Wait {
    return this.reached(id, (lines[id].at[word] ?? 0) - lead)
  }
  /** Nothing is playing, so there is no need to wait for a good moment: that bar, in that many seconds. */
  strike(bar: number, after = 0.95) {
    const song = this.game.song
    const at = song.position + after
    let to = Math.floor(at / LOOP) * LOOP + bar * BAR
    while (to <= at) to += LOOP
    song.leap = { at, to }
    this.cued = to
  }
  private cued = 0
  /** Seconds since the bar that was last asked for; less than nothing if it is still to come. */
  get sofar() {
    const s = this.game.song
    return (s.leap ? s.leap.to - s.leap.at : 0) + s.position - this.cued
  }
  /** Wait for a bar, counting from the one that was last asked for. */
  bar(n: number): Wait {
    return () => this.sofar >= n * BAR
  }
  /** Wait for a bar line, or a beat. */
  beat(every: number, margin = 0): Wait {
    let left = -1
    return (dt) => {
      if (left < 0) left = this.game.song.until(every, margin)
      return (left -= dt) <= 0
    }
  }
  /** Time of day the music thinks it is. */
  get musicDay() {
    return mod(FIRST_LIGHT + this.game.song.position / LOOP, 1)
  }

  update(dt: number) {
    this.time += dt
    this.runner.update(dt)
  }
  static wait = seconds
}
const dir = new T.Vector3()
const gap = (a: number, b: number) => {
  const d = mod(a - b, 1)
  return Math.min(d, 1 - d)
}
const thread: Record<Who, string> = {
  M: '#c9743a',
  B: '#4f9e34',
  L: '#1b9aa3',
  H: '#d98a12',
  F: '#4a86bd',
  R: '#d8467f',
  A: '#e0a010',
  G: '#8a7050',
}
