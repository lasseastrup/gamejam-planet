/** Mo's album: everything worth seeing twice, and how to be there again. */
import type { Save } from '../core/save'

export interface Moment {
  id: string
  /** What she wrote underneath. */
  caption: string
  /** What she put on the form. */
  form: string
  /** The line she took it after, and how long she waited. Without a wait, the scene says when. */
  snap: string
  after?: number
  /** The first thing that has not happened yet, or nothing at all. */
  from: string
  /** The last thing they came to see. Without one it goes on to the end. */
  until?: string
}
export const moments: Moment[] = [
  { id: 'day', snap: 'ow3', after: 1.3, from: '', until: 'met', caption: 'He said OW!!!', form: 'Extracted: nothing. Said ow: one.' },
  { id: 'up', snap: 'a7', after: 1.4, from: 'lid', until: 'wake', caption: 'Bram. Both eyes!', form: 'Sheep removed from eyelid: one. Overdue by some centuries.' },
  { id: 'made', snap: 'n4', after: 1.6, from: 'neighbours', until: 'neighbours', caption: 'he has made friends', form: 'Complaints about the noise: none. It was very nearly a tune.' },
  { id: 'hair', snap: 'h5', after: 2, from: 'hair', until: 'hair', caption: 'new hair!!', form: 'Trees, round the back: four. Nobody need know.' },
  { id: 'beat', snap: 's5', after: 4.3, from: 'beat', until: 'song', caption: 'he remembered his song', form: 'Things going round him: one. In time.' },
  { id: 'sea', snap: 'l5', after: 1.2, from: 'air', until: 'tongue', caption: 'Lagoon, up for air', form: 'Moons moved: one. Nobody had signed for it.' },
  { id: 'whales', snap: 'whales', from: 'whales', until: 'whales', caption: 'the bass section', form: 'Whales on the dry bit: none, now.' },
  { id: 'light', snap: 'l14', after: 1.4, from: 'light', until: 'light', caption: 'somebody left a light on', form: 'Lighthouses: one. There was no box for it, so I drew one.' },
  { id: 'rain', snap: 'd19', after: 0.6, from: 'sip', until: 'lush', caption: 'Honey, after the rain', form: 'Clouds delivered: one. Roots: done.' },
  { id: 'band', snap: 'band', from: 'jelly', until: 'hsong', caption: 'eleven trumpets', form: 'Jelly issued: all of it.' },
  { id: 'thaw', snap: 'f8', after: 0.8, from: 'frozen', until: 'warm', caption: 'lighter than he looks', form: 'Planets moved without a permit: one.' },
  { id: 'hat', snap: 'f13', after: 0.9, from: 'thanks', until: 'bighat', caption: 'nice hat', form: 'Words spoken: fourteen, if Mmf counts.' },
  { id: 'friends', snap: 'friends', from: 'friends', until: 'friends', caption: 'Frost has friends!', form: 'Penguins defrosted: three. No complaints.' },
  { id: 'note', snap: 'note', from: 'fsong', until: 'fsong', caption: 'he does one note', form: 'Notes: one. It is a good note.' },
  { id: 'post', snap: 'r16', after: 1.4, from: 'peek', until: 'gifts', caption: 'post for Rose', form: 'Parcels: four. Crossness found inside: none.' },
  { id: 'top', snap: 'top', from: 'frog', until: 'top', caption: 'she did the top one', form: 'Frogs in throat: one. Suns broken: none.' },
  { id: 'line', snap: 'z2', after: 4, from: 'inline', until: 'hole', caption: 'best side out', form: 'Planets in a row: five. There were six.' },
  { id: 'me', snap: 'w5', from: 'office', until: 'home', caption: 'EVERYBODY!!!', form: 'Staff on duty: one. Not any more.' },
  { id: 'all', snap: 'awake', from: 'fromthetop', until: 'awake', caption: 'she came up!!!', form: 'Buttons found: one. Nights over: one.' },
  { id: 'label', snap: 'w13', after: 0.4, from: 'label', caption: 'it was on the label', form: 'It had been there the whole time. It was never on the form.' },
] // prettier-ignore

/** Everything there is to remember, in the order it happens. */
export const days: [chapter: string, marks: string][] = [
  ['bram', 'lid dawn wake neighbours hair beat song'],
  ['lagoon', 'map been-lagoon air tongue whales light lsong'],
  ['honey', 'lagoon been-honey sip lush jelly hsong'],
  ['frost', 'honey been-frost frozen warm thanks bighat friends fsong'],
  ['rose', 'been-rose peek gifts frog top'],
  ['line', 'rose inline hole found'],
  ['mo', 'office carried home'],
  ['finale', 'fromthetop awake label giant outside sting'],
]
const inRow = (a: number): [number, number, number] => [Math.sin(a) * 32, 0, -Math.cos(a) * 32]

/** The evening before it, more or less: everything that had happened, and where everybody was. */
export function eve(m: Moment, now: Save): Partial<Save> {
  if (!m.from) return {}
  const all = days.flatMap(([, marks]) => marks.split(' '))
  const past = all.slice(0, all.indexOf(m.from))
  const was = (k: string) => past.includes(k)
  const { colour, found, mods, rain } = now.kept ?? now
  return {
    chapter: days.find(([, marks]) => marks.split(' ').includes(m.from))![0],
    colour,
    // No fuss about things they met long ago.
    found: [...found],
    mods: [...mods],
    flags: { ...Object.fromEntries(past.map((k) => [k, 1])), seenFound: found.length, seenMods: mods.length },
    moon: was('whales') ? [-0.1, 0, -1] : was('air') ? [1, 0.1, -0.35] : undefined,
    moved: {
      ...(was('warm') ? { frost: [-31, 1, -21] } : {}),
      ...(was('inline')
        ? { bram: inRow(0), lagoon: inRow(-0.92), honey: inRow(0.92), frost: inRow(-0.46), rose: inRow(0.46) }
        : {}),
      ...(was('carried') ? { mo: [0, 0, -17.5] } : {}),
    },
    rain: was('lush') ? rain : undefined,
  }
}
/** What they are here to see, if that is why they are here. */
export const visiting = (s: Save) =>
  s.kept ? (moments.find((m) => m.until === s.until && (m.until || s.flags.awake)) ?? null) : null
