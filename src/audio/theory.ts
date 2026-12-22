/** The Good Morning Song, as plain facts. No sound in here, so it can be tested. */
import { BARS, STEPS } from '../core/clock.ts'

const letter: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
export const midi = (name: string) => {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name)
  if (!m) throw new Error('Not a note: ' + name)
  return letter[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12 * (Number(m[3]) + 1)
}
export const hz = (n: number) => 440 * 2 ** ((n - 69) / 12)

export interface Chord {
  name: string
  bass: number
  /** Pitch classes that belong. */
  tones: number[]
  /** Pitch classes that are pretty on top. */
  colour: number[]
}
const pc = (names: string) => names.split(' ').map((n) => midi(n + '4') % 12)
const chord = (name: string, bass: string, tones: string, colour = ''): Chord => ({
  name,
  bass: midi(bass),
  tones: pc(tones),
  colour: colour ? pc(colour) : [],
})

/** Two chords a bar. Bars 13 and 14 are where somebody is missing. */
export const harmony: readonly [Chord, Chord][] = [
  [chord('D', 'D2', 'D F# A', 'E'), chord('D', 'D2', 'D F# A', 'E')],
  [chord('A/C#', 'C#2', 'A C# E', 'B'), chord('A/C#', 'C#2', 'A C# E', 'B')],
  [chord('Bm7', 'B1', 'B D F# A', 'E'), chord('Bm7', 'B1', 'B D F# A', 'E')],
  [chord('F#m/A', 'A1', 'F# A C#', 'E'), chord('F#m/A', 'A1', 'F# A C#', 'E')],
  [chord('G', 'G1', 'G B D', 'A'), chord('G', 'G1', 'G B D', 'A')],
  [chord('D/F#', 'F#1', 'D F# A', 'E'), chord('D/F#', 'F#1', 'D F# A', 'E')],
  [chord('Em7', 'E2', 'E G B D', 'F#'), chord('Em7', 'E2', 'E G B D', 'F#')],
  [chord('A7sus4', 'A1', 'A D E G', 'B'), chord('A7', 'A1', 'A C# E G', 'B')],
  [chord('Gmaj7', 'G1', 'G B D F#', 'A'), chord('Gmaj7', 'G1', 'G B D F#', 'A')],
  [chord('A/G', 'G1', 'A C# E', 'G'), chord('A/G', 'G1', 'A C# E', 'G')],
  [chord('F#m7', 'F#1', 'F# A C# E', 'B'), chord('F#m7', 'F#1', 'F# A C# E', 'B')],
  [chord('Bm7', 'B1', 'B D F# A', 'C#'), chord('Bm7', 'B1', 'B D F# A', 'C#')],
  [chord('Em7', 'E2', 'E G B D', 'F#'), chord('Em7', 'E2', 'E G B D', 'F#')],
  [chord('Gm6', 'G1', 'G Bb D E', 'A'), chord('Gm6', 'G1', 'G Bb D E', 'A')],
  [chord('D/A', 'A1', 'D F# A', 'E'), chord('D/A', 'A1', 'D F# A', 'E')],
  [chord('A7sus4', 'A1', 'A D E G', 'B'), chord('A7', 'A1', 'A C# E G', 'B')],
]

/** Harmony under a given eighth note of the day. */
export const chordAt = (step: number): Chord => {
  const s = ((Math.floor(step) % STEPS) + STEPS) % STEPS
  return harmony[Math.floor(s / 8) % BARS][s % 8 < 4 ? 0 : 1]
}

/** Nearest note of a chord to a wished-for pitch. */
export function nearest(c: Chord, want: number, colour = false): number {
  let best = Math.round(want),
    gap = 99
  for (let n = Math.floor(want) - 6; n <= want + 6; n++) {
    const p = ((n % 12) + 12) % 12
    if (!c.tones.includes(p) && !(colour && c.colour.includes(p))) continue
    const d = Math.abs(n - want)
    if (d < gap) {
      gap = d
      best = n
    }
  }
  return best
}

const LOW = 52,
  HIGH = 86
/** Latitude is pitch: the south pole is a cello, the north pole is a piccolo. */
export const noteAt = (lat: number, step: number) =>
  nearest(chordAt(step), LOW + ((lat + 1.25) / 2.5) * (HIGH - LOW))

const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
export const noteName = (n: number) =>
  names[((n % 12) + 12) % 12].replace('#', '♯') + (Math.floor(n / 12) - 1)

export type Singer = 'bram' | 'lagoon' | 'honey' | 'frost' | 'rose' | 'mo'
export interface SungNote {
  /** Beats from the start of the phrase's first bar. */
  at: number
  /** Beats. */
  len: number
  note: number
  syllable: string
}
export interface Phrase {
  who: Singer | 'all'
  /** First bar, counting from 0. */
  bar: number
  bars: number
  notes: SungNote[]
}
const sing = (who: Phrase['who'], bar: number, bars: number, line: string): Phrase => ({
  who,
  bar,
  bars,
  notes: line.split(' ').map((w) => {
    const [syllable, n, at, len] = w.split(':')
    return { syllable: syllable.replace('_', ' '), note: midi(n), at: Number(at), len: Number(len) }
  }),
})

/** Who sings what, and when. "syllable:note:beat:length" */
export const song: readonly Phrase[] = [
  sing('bram', 0, 2, 'Good:D3:0:1 morn:A3:1:1.5 ing:A3:2.5:1 lit:G3:4:0.75 tle:F#3:4.75:0.75 world:E3:5.5:2'),
  sing(
    'lagoon',
    2,
    2,
    'Good:B3:0:1 morn:F#4:1:1.5 ing:F#4:2.5:1 slee:E4:4:0.75 py:D4:4.75:0.75 sea:C#4:5.5:2',
  ),
  sing(
    'honey',
    4,
    2,
    'Good:G3:0:1 morn:D4:1:1.5 ing:D4:2.5:1 gor:C#4:4:0.75 geous:D4:4.75:0.75 me:F#4:5.5:2',
  ),
  sing('frost', 6, 2, 'Mor:D3:0:2 ning:D3:2:3'),
  sing(
    'rose',
    8,
    4,
    'And:B4:0:0.5 if:B4:0.5:0.5 the:A4:1:0.5 night:D5:1.5:1 was:D5:2.5:0.5 long:E5:3:2.5 and:E5:6:0.5 you:E5:6.5:0.75 were:D5:7.25:0.75 all:A5:8:2.5 a:F#5:10.5:0.5 lone:D5:11:3',
  ),
  sing('mo', 12, 2, 'so:G4:0:1.5 was:B4:1.5:2 I:Bb4:4:3'),
  sing('all', 14, 2, "Good:D4:0:1 morn:A4:1:1.5 ing:A4:2.5:1 we're:G4:4:1 home:F#4:5:3"),
]
