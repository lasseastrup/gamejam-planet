/** Who sings which bars, with what mouth, and from how far away. Works just as well with the sound off. */
import * as T from 'three'
import type { Sound } from '../audio/sound'
import { song, type Phrase, type Singer } from '../audio/theory'
import { BAR, BEAT, LOOP } from '../core/clock'
import { clamp, mod } from '../core/util'
import type { Game, Part } from '../game'
import type { Face, LipTrack, Mood } from '../render/face'
import { fromLonLat } from '../world/sculpt'
import type { Who } from './lines'
import type { Talk } from './talk'

/** How a syllable looks: how far open, and how wide. */
const shapes: Record<string, [number, number]> = {
  Good: [0.38, -0.5], morn: [0.8, -0.35], ing: [0.34, 0.45], lit: [0.38, 0.4], tle: [0.34, -0.1], world: [0.55, -0.45],
  slee: [0.34, 0.65], py: [0.34, 0.6], sea: [0.4, 0.65], gor: [0.75, -0.35], geous: [0.42, 0], me: [0.42, 0.7],
  Mor: [0.95, -0.3], ning: [0.46, 0.35], And: [0.6, 0.3], and: [0.55, 0.3], if: [0.36, 0.4], the: [0.32, 0],
  night: [0.85, 0.3], was: [0.55, -0.2], long: [0.85, -0.2], you: [0.38, -0.65], were: [0.42, -0.35], all: [1.1, -0.1],
  a: [0.5, 0], lone: [0.7, -0.6], so: [0.62, -0.6], I: [0.85, 0.3], "we're": [0.42, 0.3], home: [0.75, -0.6],
} // prettier-ignore

/** Seconds from the first beat of the phrase. */
export const lipsFor = (p: Phrase): LipTrack => {
  const out: [number, number, number][] = [[-0.3, 0, 0]]
  for (const n of p.notes) {
    const [open, wide] = shapes[n.syllable] ?? [0.5, 0]
    const at = n.at * BEAT,
      len = n.len * BEAT
    out.push(
      [at - 0.06, 0.1, wide],
      [at + 0.06, open, wide],
      [at + len * 0.72, open * 0.86, wide],
      [at + len * 0.94, 0.12, wide * 0.5],
    )
  }
  out.push([out[out.length - 1][0] + 0.15, 0, 0])
  return out
}
const tracks = new Map(song.map((p) => [p, lipsFor(p)]))
const letter: Record<Singer, Who> = { bram: 'B', lagoon: 'L', honey: 'H', frost: 'F', rose: 'R', mo: 'M' }
const v = new T.Vector3(),
  w = new T.Vector3()

export class Choir implements Part {
  /** Who has remembered their part, and how loudly. */
  readonly seats = new Map<Singer, number>()
  /** Everybody comes in on the last line. */
  together = false
  /** The camera is on them, wherever they are. */
  front: Singer | 'all' | null = null
  /** Somebody would rather not just now. */
  readonly resting = new Set<Singer>()
  private busy = new Map<Singer, { phrase: Phrase; start: number; note: number }>()

  constructor(
    readonly game: Game,
    readonly sound: Sound | null,
    readonly talk: Talk,
  ) {
    game.parts.push(this)
    if (sound) sound.score.mayVoice = (who) => this.may(who)
    game.on('line', () => {
      const l = talk.now?.line
      for (const who of [...this.busy.keys()]) if (l && letter[who] === l.who) this.stop(who)
    })
  }
  private may(who: Singer) {
    const g = this.game
    if (this.resting.has(who) || !this.seats.has(who)) return false
    // Nobody sings over anybody, least of all themselves.
    if (this.talk.now && !this.together) return false
    return who === 'mo' ? true : g.places.has(who)
  }
  /** In the middle of a word. */
  stop(who: Singer) {
    if (!this.busy.delete(who)) return
    this.sound?.score.choke(who)
    this.face(who)?.speak(null)
  }
  private face(who: Singer): Face | null {
    return this.game.places.get(who)?.living.face ?? null
  }

  update() {
    const g = this.game,
      score = this.sound?.score
    const map = g.rig.far
    for (const [who, gain] of this.seats) {
      const p = g.places.get(who)
      const near = this.front ? this.front === who || this.front === 'all' : p === g.place
      const loud = gain * (this.front ? (near ? 1 : 0.55) : near ? 1 - 0.3 * map : 0.3 + 0.4 * map)
      if (score) {
        const part = score.singers.get(who)
        if (part) {
          part.gain = loud
          part.through = near || map > 0.5 ? 'plain' : 'far'
        } else score.singers.set(who, { gain: loud, through: 'plain' })
      }
      this.follow(who)
    }
    if (score) {
      score.together = this.together
      for (const who of [...score.singers.keys()]) if (!this.seats.has(who)) score.singers.delete(who)
    }
  }

  private follow(who: Singer) {
    const g = this.game,
      pos = g.song.position
    const F = this.face(who)
    if (!F) return
    const now = this.busy.get(who)
    if (!now) {
      for (const p of song) {
        if (p.who !== who && !(p.who === 'all' && this.together)) continue
        const at = mod(pos - p.bar * BAR + 0.4, LOOP)
        if (at > 0.5 || !this.may(who)) continue
        const start = pos - at + 0.4
        this.busy.set(who, { phrase: p, start, note: 0 })
        const mood: Mood = 'sing'
        F.express(mood)
        F.speak(tracks.get(p)!, () => g.song.position - start)
        return
      }
      return
    }
    const t = pos - now.start
    const note = now.phrase.notes[now.note]
    if (note && t >= note.at * BEAT) {
      now.note++
      this.ring(who, note.note, note.len)
    }
    if (t > now.phrase.bars * BAR - 0.35) {
      this.busy.delete(who)
      if (F.speaking) F.speak(null)
      if (!this.talk.now) F.express(this.talk.rest[letter[who]] ?? 'happy')
    }
  }
  /** Something to look at for every note. */
  private ring(who: Singer, note: number, len: number) {
    const p = this.game.places.get(who)!
    const L = p.living
    L.hop.kick(0.7 + 0.5 * Math.min(2, len))
    L.squash.kick(-0.35)
    const m = L.who.face.mouth
    v.set(...fromLonLat((Math.random() - 0.5) * 0.12, m.y + 0.02)).multiplyScalar(L.radiusAt(v) + 0.05)
    const far = this.front ? 0 : this.game.rig.far
    const n = far > 0.5 ? 1 : Math.round(2 + len)
    for (let i = 0; i < n; i++) {
      w.set((Math.random() - 0.5) * 1.1, 0.35 + Math.random() * 0.5, 0.75)
        .normalize()
        .multiplyScalar(0.55 + Math.random() * 0.35)
      p.sparks.emit({
        at: v,
        vel: w,
        kind: i % 2 ? 'notes' : 'note',
        colour: tint.setHSL(mod(note * 5, 12) / 12, 0.85, 0.7),
        size: far > 0.5 ? 0.16 : 0.045 + 0.012 * clamp(len, 0, 3),
        life: 1.5 + 0.3 * len,
        drag: 0.9,
        weight: -0.1,
      })
    }
  }
}
const tint = new T.Color()
