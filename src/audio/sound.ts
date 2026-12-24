/** Listens to everything that happens and makes the right noise. */
import * as T from 'three'
import { BAR, BEAT, STEP } from '../core/clock'
import { clamp, lerp, mod, smooth } from '../core/util'
import { items, type Drum, type Voice } from '../play/catalog'
import type { Thing } from '../play/thing'
import type { Game, Part } from '../game'
import { Engine, type Play } from './engine'
import { Score } from './score'
import { chordAt, nearest } from './theory'

interface Way {
  play: string
  gain: number
  len?: number
  attack?: number
  up?: number
  room?: number
  release?: number
}
/** What a thing sounds like when the light reaches it. */
const ways: Record<Voice, Way> = {
  marimba: { play: 'marimba', gain: 0.75 },
  xylo: { play: 'xylo', gain: 0.5 },
  glock: { play: 'glock', gain: 0.36, up: 12 },
  harp: { play: 'harp', gain: 0.62 },
  pizz: { play: 'pizz', gain: 0.7 },
  bass: { play: 'bass', gain: 0.9, up: -24 },
  flute: { play: 'flute', gain: 0.4, len: 0.5, attack: 0.03, up: 12 },
  clarinet: { play: 'clarinet', gain: 0.42, len: 0.45, attack: 0.02 },
  oboe: { play: 'oboe', gain: 0.38, len: 0.5, attack: 0.03 },
  bassoon: { play: 'bassoon', gain: 0.5, len: 0.35, attack: 0.02, up: -12 },
  horn: { play: 'horn', gain: 0.5, len: 0.7, attack: 0.04, up: -12, room: 0.6 },
  trumpet: { play: 'trumpets', gain: 0.4 },
  mute: { play: 'mute', gain: 0.42, len: 0.4, attack: 0.02 },
  trombone: { play: 'trombones', gain: 0.5, up: -12 },
  tuba: { play: 'tuba', gain: 0.7, up: -24 },
  piano: { play: 'piano', gain: 0.55 },
  organ: { play: 'organ', gain: 0.3, len: 0.4 },
  violin: { play: 'violin', gain: 0.42, len: 0.65, attack: 0.05, room: 0.6 },
  cello: { play: 'cello', gain: 0.5, len: 0.7, attack: 0.04, up: -12 },
  bell: { play: 'tubular', gain: 0.32, room: 0.7 },
  baa: { play: 'baa', gain: 0.62 },
  moo: { play: 'moo', gain: 0.7, up: -12 },
  ribbit: { play: 'ribbit', gain: 0.7, up: -7 },
  hum: { play: 'hum', gain: 0.6, len: 0.6, attack: 0.04, up: -7 },
  synth: { play: '', gain: 0.2 },
}
const drums: Record<Drum, Way & { note?: number }> = {
  kick: { play: 'kick', gain: 0.95 },
  snare: { play: 'snare', gain: 0.5 },
  hat: { play: 'hat', gain: 0.5 },
  wood: { play: 'wood', gain: 0.7 },
  tom: { play: 'tom', gain: 0.75 },
  shaker: { play: 'shaker', gain: 0.6 },
  triangle: { play: 'dink', gain: 0.5 },
  bell: { play: 'triangle', gain: 0.42 },
  clap: { play: 'clap', gain: 0.6 },
  cowbell: { play: 'cowbell', gain: 0.5 },
  baa: { play: 'baa', gain: 0.55, note: 69 },
  moo: { play: 'moo', gain: 0.6, note: 47 },
  thunder: { play: 'boom', gain: 0.9 },
  sparkle: { play: 'bells', gain: 0.32 },
  crash: { play: 'splash', gain: 0.45 },
  bongo: { play: 'bongo', gain: 0.7 },
}

const v = new T.Vector3()

export class Sound implements Part {
  readonly engine: Engine
  readonly score: Score
  ready = false
  private hum: { osc: OscillatorNode[]; gain: GainNode; filter: BiquadFilterNode } | null = null
  private pullTone: {
    osc: OscillatorNode[]
    gain: GainNode
    filter: BiquadFilterNode
    lfo: OscillatorNode
  } | null = null
  private wind: { gain: GainNode; filter: BiquadFilterNode } | null = null
  private chirpAt = 4
  /** Underwater, or inside a coat. */
  muffle = 0
  /** Somebody has opened a book in front of the band. */
  door = 0
  private muffler: BiquadFilterNode
  private tape: DelayNode
  private talking = 0
  /** What the pull of the beam is dragging along. */
  strain = 0

  constructor(readonly game: Game) {
    const e = (this.engine = new Engine())
    this.score = new Score(e, game.song)
    // Music and things go through a door that can be closed.
    this.muffler = e.ctx.createBiquadFilter()
    this.muffler.type = 'lowpass'
    this.muffler.frequency.value = 20000
    this.tape = e.ctx.createDelay(2)
    this.tape.delayTime.value = 0
    for (const b of ['music', 'things'] as const) {
      e.duck[b].disconnect()
      e.duck[b].connect(b === 'music' ? this.tape : this.muffler)
    }
    this.tape.connect(this.muffler)
    this.muffler.connect(e.out)
    this.volumes()
    game.parts.add(this)
    this.listen()
  }

  volumes() {
    const o = this.game.save.options
    this.engine.volume('music', o.music * 1.25)
    this.engine.volume('things', o.things * 0.9)
    this.engine.volume('effects', o.things * 0.8)
    this.engine.volume('voices', o.voices * 1.35)
  }

  /** Must be called from a click. */
  async start() {
    await this.engine.resume()
    this.game.song.follow(() => this.engine.ctx.currentTime)
    this.drones()
    this.ready = true
  }
  async stock() {
    const e = this.engine
    await e.load('keys', 'mallets', 'drums', 'choir')
    await e.load('strings', 'winds')
    void e.load('brass', 'sung')
  }

  /** This is the bit they have all been waiting for: the band plays up, for so many seconds. */
  swell(by: number, seconds: number) {
    this.swelling = by
    this.swollen = seconds
    this.score.lift = Math.sqrt(by)
    if (this.talking <= 0) this.engine.lean('music', by, 0.25)
  }
  private swelling = 1
  private swollen = 0

  /** A quieter band while anybody is speaking. */
  hush(on: boolean) {
    this.talking += on ? 1 : -1
    const t = this.talking > 0
    this.engine.lean('music', t ? 0.5 : this.swelling, t ? 0.12 : 0.5)
    this.engine.lean('things', t ? 0.42 : 1, t ? 0.1 : 0.5)
    this.engine.lean('effects', t ? 0.55 : 1, t ? 0.1 : 0.4)
  }

  // ---------------------------------------------------------------- things

  private where(t: Thing) {
    // Left and right as you see it.
    v.copy(t.pos)
    t.place.living.ground.localToWorld(v)
    const s = this.game.stage.project(v)
    return clamp((s.x * 2 - 1) * 0.8, -0.85, 0.85)
  }
  private nearness(t: Thing) {
    const g = this.game
    if (t.place === g.place) return 1 - 0.35 * g.rig.far
    const d = t.place.position.distanceTo(g.stage.camera.position) / t.place.living.size
    return clamp(3.4 / d, 0, 1) * 0.8 + g.rig.far * 0.35
  }

  voice(t: Thing, at: number, loud: number, o: { chordStep?: number; short?: boolean } = {}) {
    const e = this.engine
    const m = t.mods
    const w = ways[t.item?.voice ?? 'glock']
    let note = t.note + (w.up ?? 0) + this.score.key
    if (o.chordStep !== undefined) note = nearest(chordAt(o.chordStep), note)
    if (m.has('big')) note -= 12
    const late = m.has('bubble') ? STEP / 2 : 0
    const base: Play = {
      at: at + late,
      pan: this.where(t),
      room: w.room ?? 0.35,
      bus: 'things',
      gain: w.gain * loud * (m.has('big') ? 1.35 : 1) * (0.92 + Math.random() * 0.16),
      len: w.len ? w.len * (o.short ? 0.5 : 1) * (m.has('big') ? 1.4 : 1) : undefined,
      attack: w.attack,
      release: w.release ?? 0.12,
    }
    if (m.has('hat')) base.dark = 1500
    if (m.has('ice')) base.bright = 900
    const one = (n: number, k = 1, more: Play = {}) => {
      if (m.has('electric') || !w.play)
        this.synth(n, base.at!, (base.gain ?? 0.4) * k, base.pan ?? 0, m.has('big'))
      else e.play(w.play, { ...base, ...more, note: n, gain: base.gain! * k })
    }
    one(note)
    // In love: never alone again.
    if (m.has('rose'))
      one(nearest(chordAt(o.chordStep ?? this.game.song.position / STEP), note + 4), 0.7, {
        at: base.at! + 0.03,
        pan: clamp((base.pan ?? 0) + 0.25, -1, 1),
      })
    if (m.has('ice'))
      e.play('glock', {
        at: base.at,
        note: note + (note < 72 ? 24 : 12),
        gain: 0.16 * loud,
        bus: 'things',
        room: 0.9,
        pan: base.pan,
      })
    if (m.has('bubble')) this.pop(base.at! + 0.02, 0.16 * loud, base.pan)
  }
  private synth(note: number, at: number, gain: number, pan: number, big: boolean) {
    const f = 440 * 2 ** ((note - 69) / 12)
    const e = this.engine
    for (const d of [-7, 6])
      e.tone({
        from: f * 2 ** (d / 1200),
        time: big ? 0.7 : 0.42,
        type: 'sawtooth',
        gain: gain * 0.3,
        at,
        bus: 'things',
        room: 0.4,
        pan,
        dark: 2600,
        attack: 0.004,
      })
    e.tone({ from: f / 2, time: 0.3, type: 'square', gain: gain * 0.16, at, bus: 'things', pan, dark: 900 })
  }
  private beat(t: Thing, at: number, loud: number) {
    const w = drums[t.item?.drum ?? 'wood']
    const m = t.mods
    const late = m.has('bubble') ? STEP / 2 : 0
    this.engine.play(w.play, {
      at: at + late,
      gain: w.gain * loud * (m.has('big') ? 1.3 : 1),
      note: w.note,
      pan: this.where(t),
      room: 0.16,
      bus: 'things',
      rate: (m.has('big') ? 0.62 : 1) * (m.has('ice') ? 1.35 : 1),
      dark: m.has('hat') ? 1400 : undefined,
      len: w.note ? 0.2 : undefined,
      choke: !!w.note,
    })
    if (m.has('electric')) this.engine.play('zap', { at, gain: 0.1 * loud, bus: 'things', rate: 1.4 })
    if (m.has('rose')) this.engine.play('dink', { at: at + STEP / 2, gain: 0.12 * loud, bus: 'things' })
  }

  // ---------------------------------------------------------------- effects

  pop(at = 0, gain = 0.2, pan = 0) {
    this.engine.tone({ from: 320 + Math.random() * 160, to: 1250, time: 0.07, gain, at, pan })
  }
  /** The only thing the pilot can say. */
  beep(mood: 'hi' | 'ask' | 'yes' | 'ow' | 'ooh' = 'hi', huge = false) {
    const e = this.engine
    const t = e.now + 0.02
    const say = (from: number, to: number, time: number, at: number) => {
      if (huge) {
        // Exactly the same thing, from somebody a good deal larger.
        const k = 1 / 7
        from *= k
        to *= k
        time *= 2.3
        at *= 2.3
        e.tone({ from, to, time, at: t + at, type: 'square', gain: 0.2, room: 0.9, dark: 620 })
        e.tone({ from: from * 2, to: to * 2, time, at: t + at, type: 'triangle', gain: 0.34, room: 0.9 })
        e.tone({
          from: from / 2,
          to: to / 2,
          time: time * 1.4,
          at: t + at,
          type: 'sine',
          gain: 0.5,
          room: 0.3,
        })
        return
      }
      e.tone({ from, to, time, at: t + at, type: 'square', gain: 0.075, room: 0.12, dark: 2700 })
      e.tone({ from: from * 2, to: to * 2, time, at: t + at, type: 'triangle', gain: 0.08, room: 0.12 })
    }
    if (mood === 'hi') (say(620, 640, 0.09, 0), say(830, 930, 0.16, 0.11)) // prettier-ignore
    if (mood === 'ask') (say(560, 590, 0.08, 0), say(640, 1180, 0.2, 0.1)) // prettier-ignore
    if (mood === 'yes') (say(880, 900, 0.07, 0), say(880, 900, 0.07, 0.09), say(1180, 1200, 0.14, 0.18)) // prettier-ignore
    if (mood === 'ow') say(1100, 380, 0.24, 0)
    if (mood === 'ooh') say(420, 900, 0.34, 0)
    if (!huge) this.game.saucer.singing = 0.3
  }
  /** Somebody has pulled the plug out of the record player. */
  windDown(seconds = 1.15) {
    const n = 64,
      now = this.engine.now
    const curve = new Float32Array(n).map((_, i) => ((i / (n - 1)) ** 2 * seconds) / 2)
    const d = this.tape.delayTime
    d.cancelScheduledValues(now)
    d.setValueCurveAtTime(curve, now, seconds)
    this.score.style = 'silence'
    const g = this.engine.duck.music.gain
    g.setTargetAtTime(0, now + seconds * 0.62, seconds * 0.13)
    setTimeout(
      () => {
        const t = this.engine.now
        d.cancelScheduledValues(t)
        d.setValueAtTime(0, t)
        this.engine.lean('music', 1, 0.05)
      },
      seconds * 1000 + 700,
    )
  }
  /** Company property. */
  drill(on: boolean) {
    const c = this.engine.ctx,
      t = this.engine.now
    if (!on) {
      const m = this.motor
      if (!m) return
      this.motor = null
      m.osc.frequency.cancelScheduledValues(t)
      m.osc.frequency.setTargetAtTime(24, t, 0.16)
      m.gain.gain.setTargetAtTime(0, t + 0.12, 0.09)
      setTimeout(() => (m.osc.stop(), m.lfo.stop(), m.noise.stop()), 1200)
      return
    }
    if (this.motor || !this.ready) return
    const osc = c.createOscillator(),
      lfo = c.createOscillator(),
      depth = c.createGain(),
      gain = c.createGain(),
      f = c.createBiquadFilter()
    osc.type = 'sawtooth'
    osc.frequency.setValueAtTime(28, t)
    osc.frequency.exponentialRampToValueAtTime(92, t + 0.7)
    lfo.frequency.value = 23
    depth.gain.value = 0.35
    f.type = 'lowpass'
    f.frequency.value = 1300
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(0.2, t + 0.1)
    lfo.connect(depth).connect(gain.gain)
    const noise = c.createBufferSource()
    noise.buffer = this.engine.noise
    noise.loop = true
    const nf = c.createBiquadFilter(),
      ng = c.createGain()
    nf.type = 'bandpass'
    nf.frequency.value = 1900
    ng.gain.value = 0.5
    noise.connect(nf).connect(ng).connect(gain)
    osc.connect(f).connect(gain).connect(this.engine.bus.effects)
    osc.start()
    lfo.start()
    noise.start()
    this.motor = { osc, lfo, noise, gain }
  }
  private motor: {
    osc: OscillatorNode
    lfo: OscillatorNode
    noise: AudioBufferSourceNode
    gain: GainNode
  } | null = null
  /** The loudest thing that happens in this game. */
  choo() {
    const e = this.engine
    e.play('boom', { gain: 1.5, bus: 'effects', room: 0.7 })
    e.play('thunder', { gain: 0.9, bus: 'effects', room: 0.6 })
    e.whoosh({ from: 2600, to: 130, time: 1.9, gain: 1.1, attack: 0.012, q: 0.5, room: 0.8 })
    e.tone({ from: 120, to: 30, time: 1, gain: 0.8 })
    for (let i = 0; i < 9; i++)
      e.play(['smash', 'bells', 'cowbell', 'dink', 'wood', 'spoons', 'triangle'][i % 7], {
        at: e.now + 0.12 + i * 0.13 + Math.random() * 0.1,
        gain: 0.3 * (1 - i * 0.07),
        rate: 0.8 + Math.random() * 0.9,
        pan: Math.random() * 1.8 - 0.9,
        bus: 'effects',
        room: 0.6,
      })
  }
  /** What one of these would sound like, if there were one here. */
  sample(id: string) {
    const it = items[id]
    if (!it || !this.ready) return
    const e = this.engine
    const w = ways[it.voice]
    const at = e.now + 0.02
    ;[74, 78, 81].forEach((n, i) => {
      if (it.voice === 'synth') e.tone({ from: 220 * (1 + i * 0.25), to: 180, time: 0.2, type: 'sawtooth', gain: 0.1, dark: 1800, at: at + i * 0.14, room: 0.4 })
      else e.play(w.play, { note: n + (w.up ?? 0), at: at + i * 0.14, gain: w.gain * 0.8, len: w.len, attack: w.attack, room: 0.4, bus: 'effects' })
    }) // prettier-ignore
  }
  /** One note of it, in tune with whatever is being played. */
  note(id: string, at: number, loud: number, pan = 0) {
    const it = items[id]
    if (!it || !this.ready) return
    const e = this.engine,
      w = ways[it.voice]
    const want = 62 + Math.floor(Math.random() * 13) + (w.up ?? 0) + this.score.key
    const note = nearest(chordAt(this.game.song.position / STEP), want)
    if (it.voice === 'synth') this.synth(note, at, loud * 0.4, pan, false)
    else e.play(w.play, { note, at, gain: w.gain * loud, len: w.len ? w.len * 0.5 : undefined, attack: w.attack, release: w.release ?? 0.12, room: 0.4, bus: 'things', pan }) // prettier-ignore
  }
  /** A light tick for buttons. */
  tick(kind: 'over' | 'press' | 'open' | 'close' = 'press') {
    const e = this.engine
    if (!this.ready) return
    if (kind === 'over') e.play('dink', { gain: 0.05, bus: 'effects', rate: 1.6 })
    if (kind === 'press') e.play('wood', { gain: 0.32, bus: 'effects', rate: 1.5 })
    if (kind === 'open')
      [0, 4, 7].forEach((k, i) =>
        e.play('marimba', { note: 74 + k, at: e.now + i * 0.045, gain: 0.3, bus: 'effects' }),
      )
    if (kind === 'close')
      [7, 0].forEach((k, i) =>
        e.play('marimba', { note: 69 + k, at: e.now + i * 0.05, gain: 0.26, bus: 'effects' }),
      )
  }

  private listen() {
    const g = this.game,
      e = this.engine
    const here = () => g.song.position / STEP
    g.on('sing', ({ thing, when, kind }) => {
      if (!this.ready) return
      const near = this.nearness(thing)
      if (near < 0.03) return
      const at = g.song.at(when)
      const crowd = thing.place.things.length
      const room = 1 / (1 + Math.max(0, crowd - 14) * 0.022)
      if (kind === 'lap') this.beat(thing, at, 0.8 * near * room)
      else
        this.voice(
          thing,
          at,
          (kind === 'dawn' ? 1 : 0.34) * near * room,
          kind === 'dusk' ? { chordStep: when / STEP } : { chordStep: when / STEP },
        )
    })
    g.on('grab', ({ thing, scenery }) => {
      const pan = this.where(thing)
      e.tone({ from: 260, to: 900, time: 0.14, type: 'triangle', gain: 0.16, pan })
      this.pop(e.now + 0.05, 0.12, pan)
      if (scenery) {
        e.whoosh({ from: 900, to: 2600, time: 0.2, gain: 0.16, pan })
        e.play('wood', { gain: 0.35, rate: 0.7, bus: 'effects', pan })
      }
      this.voice(thing, e.now + 0.03, 0.55, { chordStep: here(), short: true })
    })
    g.on('release', ({ thing }) =>
      e.tone({ from: 760, to: 240, time: 0.16, type: 'triangle', gain: 0.12, pan: this.where(thing) }),
    )
    g.on('land', ({ thing, speed, water }) => {
      const pan = this.where(thing)
      const k = clamp(0.35 + speed * 0.4, 0.3, 1)
      if (water) {
        e.whoosh({ from: 2600, to: 500, time: 0.45, gain: 0.3 * k, attack: 0.01, pan, room: 0.2 })
        e.tone({ from: 300, to: 90, time: 0.22, gain: 0.3 * k, pan })
        ;[0.08, 0.17, 0.29].forEach((d) => this.pop(e.now + d, 0.1, pan))
      } else {
        const big = clamp(thing.size * 5, 0.4, 1.6)
        e.tone({ from: 170 / big, to: 48, time: 0.16 * big + 0.05, gain: 0.5 * k, pan })
        e.whoosh({ from: 700, to: 200, time: 0.12, gain: 0.18 * k, attack: 0.004, type: 'lowpass', pan })
        e.play('tom', { gain: 0.22 * k, rate: 1.2 / Math.sqrt(big), bus: 'effects', pan })
      }
      this.voice(thing, e.now + 0.05, 0.4, { chordStep: here(), short: true })
    })
    g.on('bounce', ({ thing, speed }) => {
      e.tone({ from: 190, to: 330, time: 0.1, gain: 0.26 * clamp(speed), pan: this.where(thing) })
      e.play('bongo', { gain: 0.25 * clamp(speed), bus: 'effects', pan: this.where(thing) })
    })
    g.on('boing', ({ thing }) => {
      const pan = this.where(thing)
      e.tone({ from: 150, to: 520, time: 0.42, type: 'triangle', gain: 0.4, wobble: [22, 60], pan })
      e.play('pizz', { note: 45, gain: 0.5, bus: 'effects', pan })
    })
    g.on('refuse', ({ thing }) => {
      const pan = this.where(thing)
      e.play('wood', { gain: 0.35, rate: 0.8, bus: 'effects', pan, take: 2 })
      e.play('wood', { gain: 0.35, rate: 0.68, bus: 'effects', pan, take: 2, at: e.now + 0.11 })
    })
    g.on('make', ({ thing, fresh }) => {
      e.whoosh({ from: 500, to: 3800, time: 0.35, gain: 0.24, attack: 0.02, pan: this.where(thing) })
      this.pop(e.now, 0.3)
      this.score.flourish(fresh ? 'discover' : 'small')
      this.voice(thing, e.now + 0.42, 0.8, { chordStep: here() })
    })
    g.on('give', ({ thing, mod }) => {
      this.score.flourish('discover')
      if (mod === 'ice') e.play('smash', { gain: 0.14, rate: 1.7, bus: 'effects' })
      if (mod === 'electric') e.play('zap', { gain: 0.4, bus: 'effects' })
      if (mod === 'bubble') e.play('bubbles', { gain: 0.5, bus: 'effects' })
      if (mod === 'big')
        e.tone({ from: 90, to: 380, time: 0.6, type: 'triangle', gain: 0.35, wobble: [9, 24] })
      if (mod === 'hat') e.play('sleigh', { gain: 0.3, bus: 'effects' })
      this.voice(thing, e.now + 0.45, 0.9, { chordStep: here() })
    })
    g.on('orbit', ({ thing }) => {
      e.whoosh({ from: 400, to: 1800, time: 0.5, gain: 0.2, room: 0.5, pan: this.where(thing) })
      this.beat(thing, e.now + 0.02, 0.7)
    })
    g.on('catch', ({ thing }) => {
      const pan = this.where(thing)
      e.play('tom', { gain: 0.3, rate: 1.25, bus: 'effects', pan })
      e.play('clap', { gain: 0.22, bus: 'effects', pan, at: e.now + 0.03 })
    })
    g.on('poke', ({ part }) => {
      if (part === 'nose') {
        e.tone({ from: 190, to: 270, time: 0.3, type: 'sawtooth', gain: 0.17, wobble: [28, 18], dark: 900 })
        e.play('tuba', { note: 46, gain: 0.35, bus: 'effects' })
        e.play('tuba', { note: 53, gain: 0.3, bus: 'effects', at: e.now + 0.13 })
      } else if (part === 'mouth') e.play('pizz', { note: 50, gain: 0.5, bus: 'effects' })
      else e.tone({ from: 700, to: 180, time: 0.2, gain: 0.25, wobble: [35, 70] })
    })
    g.on('eaten', () => {
      e.tone({ from: 420, to: 90, time: 0.28, gain: 0.4, type: 'triangle' })
      e.play('tom', { gain: 0.5, rate: 0.8, bus: 'effects', at: e.now + 0.16 })
    })
    g.on('spat', () => {
      this.pop(0, 0.45)
      e.whoosh({ from: 700, to: 2600, time: 0.3, gain: 0.3, attack: 0.01 })
    })
    g.on('made', ({ thing, by }) => {
      const pan = this.where(by)
      this.pop(0, 0.3, pan)
      e.play('dink', { gain: 0.4, bus: 'effects', pan, rate: 1.1, at: e.now + 0.04 })
      e.play('dink', { gain: 0.3, bus: 'effects', pan, rate: 1.47, at: e.now + 0.13 })
      e.tone({ from: 240, to: 620, time: 0.18, type: 'triangle', gain: 0.2, pan: this.where(thing) })
    })
    g.on('sprout', ({ thing }) => {
      const pan = this.where(thing)
      if (thing.id === 'bubble') return e.play('bubbles', { gain: 0.3, bus: 'effects', pan })
      if (thing.id === 'ice')
        return e.play('glock', {
          note: nearest(chordAt(here()), 91),
          gain: 0.16,
          bus: 'effects',
          pan,
          room: 0.6,
        })
      e.play('harp', {
        note: nearest(chordAt(here()), 74 + Math.random() * 14),
        gain: 0.22,
        bus: 'effects',
        pan,
        room: 0.5,
      })
    })
    g.on('smash', ({ thing }) => {
      const pan = this.where(thing)
      e.play('smash', { gain: 0.6, bus: 'effects', pan, rate: 1.15 })
      ;[96, 91, 88, 84, 79].forEach((n, i) =>
        e.play('glock', {
          note: nearest(chordAt(here()), n),
          at: e.now + 0.05 + i * 0.05,
          gain: 0.2,
          bus: 'effects',
          pan,
          room: 0.7,
        }),
      )
    })
    g.on('chew', ({ place, thing }) => {
      const pan = this.where(thing) * 0.5
      const low = place.id === 'frost' ? 0.7 : 1
      e.play('spoons', { gain: 0.4, bus: 'effects', pan, rate: 0.62 * low + Math.random() * 0.12 })
      e.tone({ from: 210 * low, to: 120 * low, time: 0.12, type: 'triangle', gain: 0.25, pan })
    })
    g.on('count', ({ thing, left }) =>
      e.tone({
        from: 440,
        to: 440,
        time: 0.14,
        type: 'square',
        gain: 0.06 + 0.02 * (3 - left),
        pan: this.where(thing),
        dark: 1800,
      }),
    )
    g.on('launch', ({ thing }) => {
      const pan = this.where(thing)
      e.play('thunder', { gain: 0.35, bus: 'effects', pan, rate: 1.4 })
      e.whoosh({ from: 300, to: 3200, time: 1.6, gain: 0.5, attack: 0.05, pan, room: 0.5 })
    })
    g.on('zoom', ({ far }) => far && e.whoosh({ from: 300, to: 1500, time: 1.3, gain: 0.22, room: 0.6 }))
    g.on('leave', () => {
      e.whoosh({ from: 260, to: 2100, time: 2, gain: 0.32, attack: 0.9, room: 0.7 })
      e.play('swell', { gain: 0.16, bus: 'effects', room: 0.5 })
    })
    g.on('arrive', () => this.score.flourish('small'))
  }

  /** Engines, beams and weather. */
  private drones() {
    const c = this.engine.ctx
    const make = (type: OscillatorType, freqs: number[], cut: number) => {
      const gain = c.createGain()
      gain.gain.value = 0
      const filter = c.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = cut
      const osc = freqs.map((f) => {
        const o = c.createOscillator()
        o.type = type
        o.frequency.value = f
        o.connect(filter)
        o.start()
        return o
      })
      filter.connect(gain).connect(this.engine.bus.effects)
      return { osc, gain, filter }
    }
    this.hum = make('triangle', [146.8, 147.9, 220.4], 620)
    const pull = make('sawtooth', [293.7, 295.2, 440.6], 900)
    const lfo = c.createOscillator(),
      depth = c.createGain()
    lfo.frequency.value = 6
    depth.gain.value = 360
    lfo.connect(depth).connect(pull.filter.frequency)
    lfo.start()
    this.pullTone = { ...pull, lfo }
    const n = c.createBufferSource()
    n.buffer = this.engine.noise
    n.loop = true
    const filter = c.createBiquadFilter()
    filter.type = 'bandpass'
    filter.Q.value = 0.7
    const gain = c.createGain()
    gain.gain.value = 0
    n.connect(filter).connect(gain).connect(this.engine.bus.effects)
    n.start()
    this.wind = { gain, filter }
  }

  update(dt: number, time: number) {
    if (!this.ready) return
    const g = this.game,
      s = g.saucer,
      t = this.engine.now
    if (this.swollen > 0 && (this.swollen -= dt) <= 0) {
      this.swelling = this.score.lift = 1
      if (this.talking <= 0) this.engine.lean('music', 1, 1.2)
    }
    this.score.update(dt)
    const cut = lerp(20000, 420, Math.sqrt(clamp(Math.max(this.muffle, this.door * 0.55))))
    this.muffler.frequency.setTargetAtTime(cut, t, 0.12)
    if (this.hum) {
      const v = clamp(s.velocity.length() / Math.max(0.001, s.radius * 30), 0, 1.6)
      this.hum.gain.gain.setTargetAtTime(s.group.visible ? 0.012 + 0.03 * v : 0, t, 0.08)
      this.hum.osc.forEach((o, i) =>
        o.frequency.setTargetAtTime([146.8, 147.9, 220.4][i] * (1 + v * 0.35), t, 0.07),
      )
      this.hum.filter.frequency.setTargetAtTime(420 + v * 900, t, 0.08)
    }
    if (this.pullTone) {
      const c = chordAt(g.song.position / STEP)
      const root = nearest(c, 62)
      this.pullTone.gain.gain.setTargetAtTime(s.pull * (0.017 + 0.03 * this.strain), t, 0.05)
      ;[root, root + 0.09, nearest(c, root + 7)].forEach((n, i) =>
        this.pullTone!.osc[i].frequency.setTargetAtTime(
          440 * 2 ** ((n - 69 - 12 * this.strain) / 12),
          t,
          0.06,
        ),
      )
    }
    this.weather(dt, time)
  }

  private weather(dt: number, time: number) {
    const g = this.game
    if (!this.wind) return
    const near = clamp(1.25 - g.rig.reach / (g.place.living.size * 6)) * (g.rig.travelling ? 0.4 : 1)
    const gust = 0.6 + 0.4 * Math.sin(time * 0.37) * Math.sin(time * 0.23 + 1)
    const id = g.place.id
    const [f, a] =
      id === 'lagoon'
        ? [520 + 260 * Math.sin(time * 0.7), 0.05 * (0.55 + 0.45 * Math.sin(time * 0.7))]
        : id === 'honey'
          ? [420, 0.026]
          : id === 'frost'
            ? [760 + 260 * gust, 0.045]
            : id === 'mo'
              ? [200, 0.01]
              : [620, 0.018]
    this.wind.gain.gain.setTargetAtTime(a * near * gust, this.engine.now, 0.3)
    this.wind.filter.frequency.setTargetAtTime(Math.max(80, f), this.engine.now, 0.3)
    // Birds in the hedge by day, crickets by night.
    this.chirpAt -= dt
    if (this.chirpAt < 0) {
      this.chirpAt = 1.2 + Math.random() * 5
      if (near < 0.3 || (id !== 'bram' && id !== 'rose')) return
      const day =
        smooth(0.24, 0.3, mod(g.place.living.phase, 1)) *
        (1 - smooth(0.7, 0.76, mod(g.place.living.phase, 1)))
      const pan = Math.random() * 1.6 - 0.8
      const at = this.engine.now
      if (day > 0.5) {
        const f0 = 2300 + Math.random() * 1700
        const n = 2 + Math.floor(Math.random() * 4)
        for (let i = 0; i < n; i++)
          this.engine.tone({
            from: f0 * (1 + 0.1 * i * (Math.random() - 0.3)),
            to: f0 * (0.8 + Math.random() * 0.5),
            time: 0.07 + Math.random() * 0.05,
            at: at + i * 0.1,
            gain: 0.02 * near,
            pan,
            room: 0.5,
          })
      } else
        for (let i = 0; i < 5; i++)
          this.engine.tone({
            from: 4300,
            to: 4250,
            time: 0.03,
            at: at + i * 0.052,
            gain: 0.012 * near,
            pan,
            room: 0.4,
          })
    }
  }
  /** One bar in seconds, for anyone who wants to wait for the beat. */
  static readonly bar = BAR
  static readonly beat = BEAT
}
