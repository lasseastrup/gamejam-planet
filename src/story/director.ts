/** Everything a scene needs: somebody to talk, somewhere to look, something to ask for. */
import * as T from 'three'
import { BAR, LOOP } from '../core/clock'
import { clamp, mod, wrap } from '../core/util'
import type { Game, Part } from '../game'
import type { Sound } from '../audio/sound'
import type { Style } from '../audio/score'
import { near, nice, rest, skip } from '../play/day'
import type { Place } from '../play/place'
import { film, type Shot } from '../play/rig'
import { Crane } from '../play/track'
import type { UI } from '../ui/ui'
import type { PlanetId } from '../world/cast'
import type { Advice } from './advice'
import { Choir } from './choir'
import { Lamp } from './lamp'
import { lines, names, world, type Who } from './lines'
import { over, Runner, seconds, type Beat, type Wait } from './runner'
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
  /** What it takes, there. Some of it comes over if there is none to be seen, whatever has become of the rest. */
  needs?: (at: PlanetId) => readonly string[]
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
/** Thirty degrees. Any less is a step to one side; any more had better be another picture. */
const ASIDE = Math.PI / 6
/** Nobody minds the sun going by this fast, if it is what they are looking at. Days a second. */
const STROLL = 0.055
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
    new Lamp(this)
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
  /**
   * Take the camera, and let nobody interrupt. The sun stands still, wherever it is: if that is somewhere else, there is
   * a lamp. `light` is for pictures that need a time of day of their own, or any, as long as it is day. Without a shot,
   * whoever comes on brings a picture along.
   */
  *scene(
    p: Place,
    shot: Shot | null,
    b: Beat,
    o: { light?: number | 'day'; free?: boolean; hands?: boolean; post?: [number, number] } = {},
  ): Beat {
    const g = this.game
    this.talk.scene++
    g.rig.locked = true
    if (!o.hands) {
      g.hand.enabled = false
      if (g.hand.held) g.hand.drop()
      g.hand.post = o.post ?? [-0.6, -0.34]
    }
    p.living.face.looking = false
    if (shot) this.look(p, shot, o.light)
    else {
      this.settle(p, o.light)
      g.stage.melt()
    }
    try {
      // Time to breathe in.
      if (shot) yield 0.35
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
  /**
   * Look at somebody, from wherever we are, if that is anywhere near. From round the back, or another world, or another
   * time of day, it is another picture: nobody has to watch the camera go there, or the sun.
   */
  look(p: Place, shot: Shot, light?: number | 'day') {
    const { rig, saucer, stage } = this.game
    const away = rig.place !== p || rig.travelling || rig.far > 0.1
    const late = this.settle(p, light)
    const from = wrap(rig.yaw.x),
      yaw = shot.yaw ?? clamp(from, -ASIDE, ASIDE),
      pitch = shot.pitch ?? portrait.pitch!
    const turn = Math.hypot(wrap(yaw - from) * Math.cos(rig.pitch.x), pitch - rig.pitch.x)
    if (!away && !late && turn < (this.game.save.options.calm ? 0.1 : ASIDE))
      return rig.frame({ ...portrait, ...shot, yaw, pace: Math.min(shot.pace ?? 1, 0.5 / turn) })
    stage.melt()
    if (away) rig.jump(p, { ...portrait, ...shot })
    else rig.cut({ ...portrait, ...shot })
    rig.locked = true
    saucer.snap = true
  }
  /** Stop the sun: here, or wherever they would like it. True if that is somewhere else altogether. */
  private settle(p: Place, light?: number | 'day') {
    if (light === 'day') light = nice(p.living.phase) ? undefined : DAY
    const there = light === undefined || Math.abs(near(p.living.phase - light)) < 0.04
    if (there) rest(p)
    else skip(p, light!)
    p.chosen = light !== undefined
    return !there
  }
  /** A nice day, and it stays like this. If it was not one, it is now. */
  daylight(p: Place) {
    if (this.settle(p, 'day')) this.game.stage.melt()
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
    skip(p, light)
    g.saucer.group.visible = saucer
    g.saucer.snap = true
  }
  /** Somebody from the side at sunrise, and the sun they are looking at, in one picture. */
  sunward(p: Place, s: Shot = {}) {
    this.cut(p, { yaw: 1.2, pitch: 0.03, dist: 3.5, fov: 46, shift: [0.42, -0.03], ...s }, 0.235)
    p.living.face.looking = true
    p.living.face.lookAt.copy(this.game.sun.position)
  }
  /** A few words in passing: the player keeps their hands, and the day goes on. */
  *aside(...ids: string[]): Beat {
    this.talk.scene++
    try {
      for (const id of ids) yield this.say(id)
      yield 0.25
    } finally {
      this.talk.scene--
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

  /** It gets later while everybody watches: in this many seconds, or in a few more if that would be a rush. */
  *later(p: Place, to: number, seconds = 0): Beat {
    const L = p.living,
      from = L.phase,
      by = mod(to - from, 1)
    yield over(Math.max(seconds, by / STROLL, 0.01), (k) => {
      L.phase = from + by * k * k * (3 - 2 * k)
      skip(p, L.phase)
    })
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

  update(dt: number) {
    this.time += dt
    this.runner.update(dt)
  }
  static wait = seconds
}
const dir = new T.Vector3()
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
