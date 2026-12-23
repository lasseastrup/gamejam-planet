/** The band. Plays the same sixteen bars all day, and never the same way twice. */
import { BAR, BARS, BEAT, LOOP, type Transport } from '../core/clock'
import { ease, hash, lerp, mod, smooth } from '../core/util'
import { chordAt, harmony, midi, nearest, song, type Chord, type Singer } from './theory'
import type { Engine, Play, Through } from './engine'

export type Style =
  'silence' | 'hold' | 'bram' | 'lagoon' | 'honey' | 'frost' | 'rose' | 'mo' | 'space' | 'finale'
const S16 = BEAT / 4
/** Lead-in on every sung recording. */
export const PRE = 0.6

interface Tick {
  /** Sixteenths since the start of the bar, bar of sixteen. */
  s: number
  bar: number
  chord: Chord
  next: Chord
  /** Song position in seconds. */
  at: number
  /** 0..1 how much is going on. */
  e: number
  /** Counts bars for ever, for variety. */
  n: number
  loud: number
}
export interface Part {
  gain: number
  through: Through
  key?: 'e'
}

/** How far back each section sits, so arrangements can be written with even numbers. */
const seat: Record<string, number> = {
  strings: 1.75,
  tremolo: 1.7,
  violin: 1.9,
  cello: 1.1,
  trombone: 1.6,
  horn: 1.1,
  bass: 0.62,
  tuba: 0.72,
  piano: 0.95,
  harp: 1,
  oboe: 1.15,
  spic: 1.2,
  pizz: 1.05,
  mute: 1.1,
  flute: 1.1,
  glock: 1.5,
  marimba: 1.15,
}

const stack = (c: Chord, low: number, n: number) => {
  const out: number[] = []
  for (let k = Math.ceil(low); out.length < n && k < low + 40; k++)
    if (c.tones.includes(mod(k, 12))) out.push(k)
  return out
}
const line = (text: string) =>
  text
    .trim()
    .split(/\s+/)
    .map((w) => {
      const [n, at, len] = w.split(':')
      return { note: midi(n), at: Number(at), len: Number(len) }
    })
/** Tunes the instruments answer with. note:beat:length, beats from the top of the loop. */
const clarinet = line('E5:6:.5 C#5:6.5:.5 A4:7:1  A4:14:.5 C#5:14.5:.5 E5:15:1  B4:22:.5 D5:22.5:.5 A4:23:1  E5:30:.5 D5:30.5:.5 C#5:31:1  F#4:62:.5 G4:62.5:.5 A4:63:1') // prettier-ignore
const oboe = line('B4:32:3 D5:35:1 C#5:36:3 A4:39:1 A4:40:2 E5:42:2 D5:44:3 B4:47:1')
const violin = line('F#5:0:3 E5:3:1 E5:4:2.5 C#5:6.5:1.5 D5:8:3 B4:11:1 A4:12:4 B4:16:3 D5:19:1 A5:20:3 F#5:23:1 G5:24:3 E5:27:1 D5:28:2 C#5:30:2 B5:32:3 A5:35:1 A5:36:2 E5:38:2 E5:40:2 C#5:42:2 D5:44:4 B4:48:2 G4:50:2 D5:52:4 F#5:56:4 E5:60:2 C#5:62:2') // prettier-ignore
const flute = line('A5:0:2 F#5:2:2 E5:4:3 B4:7:1 D5:8:2 E5:10:1 F#5:11:1 C#5:12:4 D5:16:2 B4:18:2 A4:20:3 E5:23:1 G5:24:2 F#5:26:1 E5:27:1 D5:28:2 E5:30:2 F#5:32:4 E5:36:4 C#5:40:3 E5:43:1 D5:44:4 E5:48:4 D5:52:4 A5:56:4 G5:60:4') // prettier-ignore
const riff = line('D5:8:.5 F#5:8.67:.33 A5:9:1 F#5:10.67:.33 E5:11:1  C#5:12.67:.33 E5:13:.67 C#5:13.67:.33 A4:14:1.5  B4:24:.5 D5:24.67:.33 G5:25:1 E5:26.67:.33 D5:27:1 E5:28.67:.33 D5:29:.67 C#5:29.67:.33 A4:30:1.5  D5:58:.67 E5:58.67:.33 F#5:59:1 E5:61:.67 C#5:61.67:.33 A4:62:1') // prettier-ignore
const tune = song.flatMap((p) =>
  p.who === 'mo'
    ? []
    : p.notes.map((n) => ({ note: n.note < 58 ? n.note + 12 : n.note, at: p.bar * 4 + n.at, len: n.len })),
)

export class Score {
  style: Style = 'silence'
  private was: Style = 'silence'
  /** How much is going on: the story and the player push this up. */
  energy = 0.2
  want = 0.2
  /** How much louder everybody sings, now that it matters. */
  lift = 1
  /** 0..1, everything. */
  level = 1
  wantLevel = 1
  /** Whole tones up, for the last time round. */
  key = 0
  /** Who sings their own bars, and from how far away. */
  readonly singers = new Map<Singer, Part>()
  /** Everybody joins in on the last line. */
  together = false
  /** Somebody absent-mindedly humming the bit that is missing. */
  hums = false
  mayVoice: (who: Singer) => boolean = () => true
  whales = false
  /** How many of the big band have turned up. */
  brass = 0
  private next = -1
  private pad: number[] = []
  private sungAt = new Map<string, number>()
  private throats = new Map<string, GainNode | null>()
  private bar = 0

  constructor(
    readonly engine: Engine,
    readonly clock: Transport,
  ) {}

  change(style: Style, energy?: number) {
    this.style = style
    if (energy !== undefined) this.want = energy
  }
  /** No fading: a needle coming off a record. */
  cut() {
    this.style = 'silence'
    const g = this.engine.duck.music.gain
    const t = this.engine.now
    g.cancelScheduledValues(t)
    g.setTargetAtTime(0, t, 0.04)
    setTimeout(() => this.engine.lean('music', 1, 0.4), 900)
  }

  update(dt: number) {
    this.energy = lerp(this.energy, this.want, ease(0.7, dt))
    this.level = lerp(this.level, this.wantLevel, ease(1.6, dt))
    const pos = this.clock.position
    const leap = this.clock.leap
    const first = Math.ceil((pos + 0.02) / S16)
    const leapt = leap && this.next * S16 >= leap.to - 0.01
    if (!leapt && (this.next < first || this.next > first + 8)) this.next = first
    const end = this.clock.ahead(0.24)
    for (let i = 0; i < 8 && this.next * S16 < end; i++) {
      if (leap && this.next * S16 >= leap.at - 0.01 && this.next * S16 < leap.to - 0.01)
        this.next = Math.round(leap.to / S16)
      if (this.next * S16 < end) this.tick(this.next++)
    }
    // Seen from the far side of a leap, if there is one coming.
    this.voices(leap && leap.at - pos < 1.6 ? leap.to - (leap.at - pos) : pos)
  }

  // ---------------------------------------------------------------- voices

  private voices(pos: number) {
    for (const p of song) {
      const start = Math.ceil((pos - p.bar * BAR - 0.05) / LOOP) * LOOP + p.bar * BAR
      if (start - PRE - 0.3 > pos) continue
      if (start - pos < PRE * 0.6) continue
      if (p.who === 'all') {
        for (const [who, part] of this.singers) if (this.together) this.voice(who, 'all', start, part)
      } else {
        const part = this.singers.get(p.who)
        if (part) this.voice(p.who, 'solo', start, part)
        else if (p.who === 'mo' && this.hums) this.humming(start)
      }
    }
  }
  private voice(who: Singer, part: 'solo' | 'all', start: number, o: Part) {
    const k = who + part
    if ((this.sungAt.get(k) ?? -1) >= start - 1) return
    this.sungAt.set(k, start)
    if (!this.mayVoice(who)) return
    this.throats.set(
      who,
      this.engine.sung(
        `${who}-${part}${this.key ? 'e' : ''}`,
        this.clock.at(start - PRE),
        o.gain * this.lift * (part === 'all' ? 0.8 : 1),
        o.through,
      ),
    )
  }
  /** Stop in the middle of a word. */
  choke(who: Singer) {
    const g = this.throats.get(who)
    if (g) g.gain.setTargetAtTime(0, this.engine.now, 0.012)
    this.throats.delete(who)
  }
  private humming(start: number) {
    if ((this.sungAt.get('hum') ?? -1) >= start - 1) return
    this.sungAt.set('hum', start)
    // Not every time. It would give the game away.
    if (hash(start) > 0.62) return
    for (const [n, at, len] of [
      [67, 0, 1.5],
      [71, 1.5, 2],
      [70, 4, 2.6],
    ])
      // prettier-ignore
      this.engine.play('hum', { note: n, at: this.clock.at(start + at * BEAT), len: len * BEAT, attack: 0.06, release: 0.12, gain: 0.32, bus: 'voices', bright: 500, dark: 2900 })
  }

  // ---------------------------------------------------------------- instruments

  private p(name: string, t: Tick, note: number | undefined, gain: number, o: Play & { late?: number } = {}) {
    const loose = (hash(t.at * 31 + (note ?? 7)) - 0.5) * 0.014
    const at = this.clock.at(t.at + (o.late ?? 0) + loose)
    this.engine.play(name, {
      room: 0.22,
      ...o,
      at,
      note: note === undefined ? undefined : note + this.key,
      gain: gain * (seat[name] ?? 1) * t.loud * (0.9 + 0.2 * hash(t.at * 13 + (note ?? 3))),
    })
  }
  private melody(
    name: string,
    tune: { note: number; at: number; len: number }[],
    t: Tick,
    gain: number,
    o: Play & { late?: number } = {},
    up = 0,
  ) {
    const beat = t.bar * 4 + t.s / 4
    for (const n of tune)
      if (n.at >= beat && n.at < beat + 0.25)
        this.p(name, t, n.note + up, gain, {
          len: n.len * BEAT * 0.94,
          attack: 0.035,
          release: 0.1,
          ...o,
          late: (n.at - beat) * BEAT + (o.late ?? 0),
        })
  }
  /** Held chords that move as little as they can. */
  private hold(t: Tick, name: string, low: number, voices: number, gain: number, o: Play = {}) {
    if (
      t.s !== 0 &&
      !(
        t.s === 8 &&
        harmony[t.bar][0] !== harmony[t.bar][1] &&
        harmony[t.bar][0].name !== harmony[t.bar][1].name
      )
    )
      return
    const beats = t.s === 0 && harmony[t.bar][0].name === harmony[t.bar][1].name ? 4 : 2
    if (this.pad.length !== voices) this.pad = stack(t.chord, low, voices)
    const used = new Set<number>()
    this.pad = this.pad.map((n, i) => {
      let m = nearest(t.chord, n)
      if (used.has(m) || m < low - 5) m = nearest(t.chord, n + 4)
      if (used.has(m)) m = stack(t.chord, low + i * 3, 1)[0]
      used.add(m)
      return m
    })
    this.pad.forEach((n, i) =>
      this.p(name, t, n, gain * (i === 0 ? 1.1 : 0.85), {
        attack: 0.35,
        release: 0.35,
        len: beats * BEAT,
        pan: (i / Math.max(1, voices - 1) - 0.5) * 0.9,
        late: -0.1,
        room: 0.4,
        ...o,
      }),
    )
  }
  private walk(t: Tick) {
    const b = t.chord.bass < 30 ? t.chord.bass + 12 : t.chord.bass
    const q = t.s / 4
    if (q === 0) return b
    if (q === 1) return nearest(t.chord, b + 4)
    if (q === 2) return nearest(t.chord, b + 7)
    const to = t.next.bass < 30 ? t.next.bass + 12 : t.next.bass
    return to + (to > b ? -1 : 1)
  }

  private tick(k: number) {
    const s = mod(k, 16)
    const n = Math.floor(k / 16)
    const bar = mod(n, BARS)
    if (s === 0) {
      this.bar = n
      this.was = this.style
    }
    // Styles change on the bar line, unless it has been silent.
    const style = this.was === 'silence' ? this.style : this.style === 'silence' ? 'silence' : this.was
    if (style === 'silence') return
    const chord = chordAt(bar * 8 + s / 2),
      next = chordAt(bar * 8 + 8)
    const t: Tick = { s, bar, chord, next, at: k * S16, e: this.energy, n, loud: this.level }
    if (style === 'hold') this.waiting(t)
    else this[style](t)
  }

  /** Bossa nova for people who are being asked to wait. The tune has a gap in it. */
  private waiting(t: Tick) {
    const tin: Play = { bright: 420, dark: 3000, room: 0.05 }
    if ([0, 6, 10].includes(t.s))
      for (const m of stack(t.chord, 57, 3)) this.p('organ', t, m, 0.11, { len: 0.22, release: 0.05, ...tin })
    if (t.s === 0 || t.s === 6 || t.s === 8 || t.s === 14)
      this.p(
        'bass',
        t,
        t.s === 6 || t.s === 14 ? nearest(t.chord, t.chord.bass + 19) : t.chord.bass + 12,
        0.4,
        { ...tin, bright: 200 },
      )
    if (t.s % 2 === 0) this.p('shaker', t, undefined, t.s % 4 ? 0.1 : 0.18, tin)
    if ([0, 3, 6, 10, 12].includes(t.s)) this.p('claves', t, undefined, 0.13, tin)
    this.melody('flute', tune, t, 0.42, { ...tin, attack: 0.05, release: 0.08, room: 0.12 }, 12)
  }
  private bram(t: Tick) {
    const { s, chord: c, e } = t
    this.hold(t, 'strings', 50, 4, 0.1 + 0.05 * e)
    // Left hand, right hand.
    const root = c.bass < 33 ? c.bass + 12 : c.bass
    const up = stack(c, 54, 4)
    const roll: Record<number, number> = { 0: root, 4: up[0], 6: up[1], 8: up[2], 12: up[1], 14: up[0] }
    if (roll[s] !== undefined) this.p('piano', t, roll[s], s === 0 ? 0.3 : 0.2, { dark: 2600, pan: -0.15 })
    if (e > 0.22) {
      if (s === 0) this.p('bass', t, root, 0.42 * smooth(0.2, 0.4, e))
      if (s === 8) this.p('bass', t, nearest(c, root + 7), 0.3 * smooth(0.2, 0.4, e))
      if (s === 14 && t.n % 2) this.p('bass', t, nearest(t.next, root + 5), 0.24)
    }
    if (e > 0.34) {
      if (t.bar % 4 === 3 && s >= 8)
        this.p('harp', t, stack(t.next, 62, 9)[s - 8], 0.15 + 0.01 * s, { pan: 0.35, room: 0.5 })
      else if (s === 10) this.p('harp', t, stack(c, 74, 2)[t.n % 2], 0.2, { pan: 0.35, room: 0.5 })
    }
    if (e > 0.46) this.melody('clarinet', clarinet, t, 0.2, { pan: 0.25, room: 0.35 })
    if (e > 0.55) {
      if (s % 4 === 2) this.p('shaker', t, undefined, 0.12)
      if (t.bar >= 8 && t.bar < 12 && s === 0)
        this.p('horn', t, nearest(c, 57), 0.17, {
          attack: 0.2,
          len: BAR * 0.9,
          release: 0.3,
          room: 0.5,
          pan: -0.3,
        })
      if (s === 0 && t.bar % 8 === 0) this.p('triangle', t, undefined, 0.22, { room: 0.5 })
    }
    if (e > 0.72) {
      if (s === 4 || s === 12) this.p('spic', t, stack(c, 62, 2)[s === 4 ? 0 : 1], 0.2, { pan: -0.4 })
      if (s === 6 || s === 14) this.p('pizz', t, stack(c, 69, 2)[s === 6 ? 1 : 0], 0.2, { pan: 0.4 })
    }
  }

  private lagoon(t: Tick) {
    const { s, chord: c, e } = t
    this.hold(t, 'strings', 57, 4, 0.09, { room: 0.6 })
    const wave = [0, 1, 2, 3, 4, 5, 6, 5, 4, 3, 5, 4, 3, 2, 3, 1]
    const notes = stack(c, 50, 8)
    if (s % 2 === 0 || e > 0.3)
      this.p('harp', t, notes[wave[s]], (0.1 + 0.07 * e) * (s % 4 ? 0.8 : 1.25), {
        pan: Math.sin(t.at * 0.9) * 0.5,
        room: 0.5,
      })
    if (s === 0)
      this.p('cello', t, c.bass < 36 ? c.bass + 12 : c.bass, 0.18, {
        attack: 0.4,
        release: 0.5,
        len: BAR,
        room: 0.4,
      })
    if (hash(t.at * 7.7) < 0.1 + 0.1 * e)
      this.p('glock', t, nearest(c, 82 + hash(t.at) * 12), 0.08, {
        room: 0.9,
        pan: hash(t.at * 3) * 1.6 - 0.8,
      })
    if (e > 0.42) this.melody('flute', flute, t, 0.15, { attack: 0.09, release: 0.2, room: 0.6, pan: -0.25 })
    if (e > 0.3 && (s === 0 || s === 10))
      this.p('bass', t, s ? nearest(c, c.bass + 19) : c.bass < 30 ? c.bass + 12 : c.bass, 0.34)
    if (this.whales && (s === 0 || (s === 8 && t.bar % 2 === 1)))
      this.p('ooh', t, nearest(c, s ? 47 : 42), 0.34, {
        attack: 0.35,
        len: BEAT * (s ? 1.7 : 3),
        release: 0.35,
        room: 0.9,
        detune: -20,
        dark: 1500,
      })
    if (e > 0.6 && s % 8 === 4) this.p('marimba', t, stack(c, 62, 3)[t.n % 3], 0.18, { pan: 0.3 })
  }

  private honey(t: Tick) {
    const { s, chord: c, e } = t
    const swing = s % 4 === 2 ? BEAT * 0.165 : 0
    if (e < 0.3) {
      // High noon. A bass, a rattle, and somebody a long way off.
      if (s === 0) this.p('bass', t, c.bass < 30 ? c.bass + 12 : c.bass, 0.42, { room: 0.4 })
      if (s === 10) this.p('bass', t, nearest(c, c.bass + 19), 0.26, { room: 0.4 })
      if (s === 6 || s === 7) this.p('shaker', t, undefined, 0.07)
      if (t.bar % 2 === 1 && s === 12) this.p('guiro', t, undefined, 0.07, { room: 0.6 })
      this.melody('mute', riff, t, 0.12, { room: 1, dark: 2600 })
      this.hold(t, 'tremolo', 57, 2, 0.05, { room: 0.7 })
      return
    }
    if (s % 4 === 0) this.p('bass', t, this.walk(t), 0.5, { room: 0.12 })
    if (s % 4 === 0 || (s % 4 === 2 && s % 8 > 4))
      this.p('brush', t, undefined, s % 8 === 4 ? 0.17 : 0.11, { late: swing, pan: 0.3 })
    if (s % 8 === 4) this.p('hat', t, undefined, 0.17, { pan: 0.2 })
    if (s === 0 && t.n % 2 === 0) this.p('kick', t, undefined, 0.25)
    const comp = t.n % 2 ? [6, 12] : [2, 10]
    if (comp.includes(s))
      for (const m of stack(c, 56, 4).slice(1))
        this.p('piano', t, m, 0.2, { late: swing, choke: true, len: 0.28, pan: -0.25 })
    this.melody('mute', riff, t, 0.17, { room: 0.35, pan: 0.3 })
    const big = Math.max(this.brass, smooth(0.6, 1, e))
    if (big > 0.2) {
      const hit = t.bar % 4 === 1 ? [6, 10] : t.bar % 4 === 3 ? [0, 6, 12] : t.bar % 4 === 2 ? [14] : []
      if (hit.includes(s)) {
        const v = stack(c, 50, 3)
        v.forEach((m, i) => this.p('trombones', t, m, 0.17 * big, { late: swing, pan: -0.4 + i * 0.12 }))
        if (big > 0.5)
          stack(c, 66, 3).forEach((m, i) =>
            this.p('trumpets', t, m, 0.13 * big, { late: swing, pan: 0.2 + i * 0.12 }),
          )
      }
      if (s === 8 && t.bar % 8 === 7) this.p('roll', t, undefined, 0.2 * big)
      if (s === 0 && t.bar % 8 === 0) this.p('crash', t, undefined, 0.16 * big, { room: 0.4 })
    }
    if (big > 0.75 && t.bar >= 8 && t.bar < 12) this.melody('trumpet', oboe, t, 0.14, { room: 0.35 })
    if (e > 0.5 && s % 4 === 0) this.p('snare', t, undefined, s % 8 === 4 ? 0.1 : 0.03, { bright: 600 })
  }

  private frost(t: Tick) {
    const { s, chord: c, e } = t
    this.hold(t, 'tremolo', 62, 3, 0.055, { room: 0.6 })
    if (e < 0.25) {
      if (s === 0 && t.bar % 2 === 0) this.p('bow', t, undefined, 0.09, { room: 0.8 })
      if (hash(t.at * 5.1) < 0.07)
        this.p('glock', t, nearest(c, 88 + hash(t.at) * 9), 0.07, {
          room: 1,
          pan: hash(t.at * 9) * 1.6 - 0.8,
        })
      if (s === 0)
        this.p('cello', t, c.bass < 36 ? c.bass + 12 : c.bass, 0.12, {
          attack: 0.8,
          len: BAR * 0.8,
          release: 0.6,
          room: 0.7,
        })
      return
    }
    const root = c.bass < 31 ? c.bass + 12 : c.bass
    if (s === 0 || s === 8) this.p('tuba', t, s ? nearest(c, root + 7) : root, 0.36, { room: 0.25 })
    if (s === 4 || s === 12)
      stack(c, 50, 2).forEach((m) => this.p('bassoon', t, m, 0.17, { len: 0.13, release: 0.05, pan: 0.25 }))
    if (e > 0.4 && s % 4 === 0) this.p('sleigh', t, undefined, s % 8 ? 0.14 : 0.2, { pan: -0.3 })
    if (e > 0.4 && s % 4 === 2) this.p('sleigh', t, undefined, 0.07, { pan: -0.3 })
    if (s === 0 && t.bar % 4 === 0)
      this.p('timpani', t, root + 12 > 52 ? root : root + 12, 0.3, { room: 0.5 })
    if (e > 0.5) this.melody('bassoon', clarinet, t, 0.2, { room: 0.3, pan: 0.2 }, -12)
    if (e > 0.62) this.melody('horn', oboe, t, 0.17, { attack: 0.08, room: 0.5, pan: -0.25 }, -12)
    if (e > 0.55 && [0, 3, 6, 10, 12].includes(s))
      this.p('glock', t, stack(c, 81, 4)[[0, 2, 1, 3, 2][[0, 3, 6, 10, 12].indexOf(s)]], 0.09, {
        room: 0.6,
        pan: 0.45,
      })
  }

  private rose(t: Tick) {
    const { s, chord: c, e } = t
    const swell = t.bar >= 8 && t.bar < 12 ? 1.5 : 1
    this.hold(t, e > 0.5 ? 'strings' : 'tremolo', 55, 4, 0.065 * swell, { room: 0.6 })
    const root = c.bass < 33 ? c.bass + 12 : c.bass
    const wide = [
      root,
      nearest(c, root + 7),
      nearest(c, root + 16),
      nearest(c, root + 19),
      nearest(c, root + 24),
      nearest(c, root + 19),
      nearest(c, root + 16),
      nearest(c, root + 7),
    ]
    if (s % 2 === 0)
      this.p('piano', t, wide[s / 2], (s === 0 ? 0.26 : 0.15) * (0.8 + 0.2 * swell), {
        dark: 2200,
        room: 0.45,
      })
    if (e > 0.25)
      this.melody('violin', violin, t, 0.17 * swell * smooth(0.25, 0.5, e), {
        attack: 0.12,
        release: 0.22,
        room: 0.65,
        pan: 0.2,
      })
    if (e > 0.55) this.melody('oboe', oboe, t, 0.13, { attack: 0.08, room: 0.5, pan: -0.3 })
    if (t.bar % 4 === 3 && s >= 8)
      this.p('harp', t, stack(t.next, 66, 9)[s - 8], 0.12, { pan: 0.3, room: 0.7 })
    if (e > 0.6 && s === 0)
      this.p('cello', t, root, 0.2 * swell, { attack: 0.2, len: BAR, release: 0.4, room: 0.4 })
    if (e > 0.75 && s === 0 && t.bar % 8 === 0) this.p('bells', t, undefined, 0.14, { room: 0.8 })
  }

  /** Office sounds. */
  private mo(t: Tick) {
    const { s, chord: c, e } = t
    const type = [1, 0, 0.6, 0.5, 1, 0, 0.5, 0, 1, 0.5, 0.6, 0.5, 1, 0, 0, 0]
    if (type[s] && !(t.n % 4 === 3 && s > 8))
      this.p('claves', t, undefined, 0.1 * type[s] * (0.4 + e), {
        rate: 1.5 + hash(t.at) * 0.3,
        room: 0.1,
        pan: 0.2,
      })
    if (s === 12 && t.n % 2) this.p('dink', t, undefined, 0.16, { room: 0.2, pan: 0.35 })
    if (s === 14 && t.n % 2) this.p('ratchet', t, undefined, 0.05, { pan: 0.1, rate: 1.4 })
    this.hold(t, 'strings', 57, 3, 0.06, { room: 0.5 })
    const up = stack(c, 66, 5)
    if (s % 4 === 0) this.p('piano', t, up[[0, 2, 4, 3][s / 4]], 0.15, { dark: 1900, room: 0.5 })
    if (s === 0) this.p('piano', t, c.bass < 33 ? c.bass + 24 : c.bass + 12, 0.14, { dark: 1500, room: 0.4 })
    if (e > 0.4) this.melody('mute', clarinet, t, 0.11, { room: 0.5, pan: -0.3 })
  }

  /** Looking at everybody from a long way off. */
  private space(t: Tick) {
    const { s, chord: c, e } = t
    this.hold(t, 'strings', 50, 5, 0.1, { room: 0.8, attack: 0.6 })
    if (s % 4 === 0)
      this.p('harp', t, stack(c, 62, 6)[[0, 2, 4, 3][s / 4] + (t.n % 2)], 0.13, {
        room: 0.8,
        pan: Math.sin(t.at) * 0.6,
      })
    if (hash(t.at * 3.3) < 0.12)
      this.p('glock', t, nearest(c, 84 + hash(t.at) * 12), 0.07, { room: 1, pan: hash(t.at * 9) * 1.8 - 0.9 })
    if (s === 0)
      this.p('cello', t, c.bass < 36 ? c.bass + 12 : c.bass, 0.18, {
        attack: 0.5,
        len: BAR,
        release: 0.5,
        room: 0.6,
      })
    if (e > 0.5 && s === 0)
      this.p('ooh', t, nearest(c, 62), 0.1, { attack: 0.5, len: BAR * 0.9, release: 0.5, room: 1 })
  }

  /** All of it. */
  private finale(t: Tick) {
    const { s, chord: c, e } = t
    const big = smooth(0.35, 0.95, e)
    const root = c.bass < 31 ? c.bass + 12 : c.bass
    this.hold(t, 'strings', 50, 5, 0.15 + 0.08 * big, { room: 0.5, attack: 0.2 })
    if (s % 2 === 0)
      this.p('harp', t, stack(c, 55, 8)[[0, 2, 4, 6, 7, 5, 3, 1][s / 2]], 0.17, { room: 0.5, pan: 0.4 })
    if (s % 4 === 0) this.p('piano', t, s === 0 ? root : stack(c, 57, 4)[s / 4], 0.26, { pan: -0.3 })
    if (s === 0 || s === 8) {
      this.p('bass', t, s ? nearest(c, root + 7) : root, 0.45)
      this.p('tuba', t, s ? nearest(c, root + 7) : root, 0.22 * big, { room: 0.3 })
    }
    if (s === 0)
      for (const m of [nearest(c, 52), nearest(c, 57)])
        this.p('horn', t, m, 0.17 * (0.5 + big), {
          attack: 0.1,
          len: BAR * 0.92,
          release: 0.25,
          room: 0.5,
          pan: -0.25,
        })
    if (big > 0.35) {
      if (s === 4 || s === 12) this.p('snare', t, undefined, 0.13 * big, { room: 0.3 })
      if (s === 0 || s === 10) this.p('kick', t, undefined, 0.36 * big)
      if (s % 4 === 2) this.p('hat', t, undefined, 0.12, { pan: 0.3 })
      if (s === 0 && t.bar % 4 === 0) this.p('crash', t, undefined, 0.2 * big, { room: 0.5 })
      if (s === 0 || (t.bar % 4 === 3 && s % 4 === 0))
        this.p('timpani', t, root + 12 > 52 ? root : root + 12, 0.32 * big, { room: 0.5 })
      if (s === 0)
        for (const m of [nearest(c, 60), nearest(c, 64), nearest(c, 69)])
          this.p('aah', t, m, 0.1 * big, { attack: 0.15, len: BAR * 0.9, release: 0.3, room: 0.8 })
    }
    if (big > 0.6) {
      if ([0, 6, 12].includes(s) && t.bar % 2 === 1)
        stack(c, 62, 3).forEach((m, i) =>
          this.p('trumpets', t, m, 0.15 * big, { pan: 0.15 + i * 0.15, room: 0.35 }),
        )
      this.melody('trumpet', oboe, t, 0.18 * big, { room: 0.5 })
      if (s % 2 === 0)
        this.p('glock', t, stack(c, 81, 5)[[0, 2, 4, 3, 1, 3, 4, 2][s / 2]], 0.07, { room: 0.6, pan: 0.5 })
    }
    this.melody('violin', violin, t, 0.17, { attack: 0.08, room: 0.6, pan: 0.2 })
    this.melody('flute', flute, t, 0.12, { attack: 0.06, room: 0.6, pan: -0.4 })
  }

  /** A chord out of nowhere, right now: something good happened. */
  flourish(kind: 'small' | 'big' | 'discover') {
    const now = this.engine.now + 0.02
    const c = chordAt((this.clock.position / BEAT) * 2)
    const up = stack(c, kind === 'small' ? 72 : 60, kind === 'small' ? 4 : 8)
    const gap = kind === 'big' ? 0.07 : 0.055
    up.forEach((n, i) => {
      this.engine.play(kind === 'small' ? 'glock' : 'harp', {
        note: n + this.key,
        at: now + i * gap,
        gain: (kind === 'small' ? 0.17 : 0.3) * (0.7 + 0.3 * (i / up.length)),
        bus: 'things',
        room: 0.6,
        pan: (i / up.length - 0.5) * 0.8,
      })
      if (kind === 'discover' && i > 2)
        this.engine.play('glock', {
          note: n + 12 + this.key,
          at: now + i * gap,
          gain: 0.14,
          bus: 'things',
          room: 0.8,
        })
    })
    if (kind === 'big') {
      this.engine.play('swell', { at: now, gain: 0.18, bus: 'things', room: 0.5, from: 1.4 })
      for (const m of stack(c, 55, 4))
        this.engine.play('strings', {
          note: m + this.key,
          at: now + 0.35,
          len: 1.2,
          attack: 0.1,
          release: 0.5,
          gain: 0.18,
          bus: 'things',
          room: 0.6,
        })
      this.engine.play('bells', { at: now + 0.4, gain: 0.2, bus: 'things', room: 0.7 })
    }
  }
  /** Bars since the beginning of time. */
  get bars() {
    return this.bar
  }
  static readonly tune = tune
}
