/** The script, and when every word of it is spoken. */
import script from './script.txt?raw'
import index from './voice.json'
import type { LipTrack, Mood } from '../render/face'
import type { PlanetId } from '../world/cast'

/** Maureen, Bram, Lagoon, Honey, Frost, Rose, Aurora, and Management. */
export type Who = 'M' | 'B' | 'L' | 'H' | 'F' | 'R' | 'A' | 'G'
export interface Line {
  id: string
  who: Who
  mood: Mood
  words: string[]
  /** When each word starts, seconds from the start of the line. */
  at: number[]
  time: number
  lips: LipTrack
}
type Entry = { g: string; t: number; d: number; w: number[]; v: number[] }
const voice = index as unknown as Record<string, Entry>

export const lines: Record<string, Line> = {}
for (const row of script.split('\n')) {
  if (!row.trim() || row.startsWith('#')) continue
  const [id, who, mood, text] = row.split('|')
  const words = text.split(/\s+/)
  const v = voice[id]
  const lips: [number, number, number][] = []
  for (let i = 0; v && i + 2 < v.v.length; i += 3) lips.push([v.v[i], v.v[i + 1], v.v[i + 2]])
  lines[id] = {
    id,
    who: who as Who,
    mood: mood as Mood,
    words,
    at: v?.w?.length === words.length ? v.w : words.map((_, i) => i * 0.3),
    time: v?.d ?? words.length * 0.36 + 0.4,
    lips,
  }
}
/** Which recording a line is in, so the next scene can be fetched early. */
export const group = (id: string) => voice[id]?.g

export const world: Partial<Record<Who, PlanetId>> = {
  B: 'bram',
  L: 'lagoon',
  H: 'honey',
  F: 'frost',
  R: 'rose',
  M: 'mo',
}
export const names: Record<Who, string> = {
  M: 'Maureen',
  B: 'Bram',
  L: 'Lagoon',
  H: 'Honey',
  F: 'Frost',
  R: 'Rose',
  A: 'Aurora',
  G: '',
}
export const colours: Record<Who, string> = {
  M: '#ffe0b0',
  B: '#c4f58c',
  L: '#8df5ef',
  H: '#ffcf6e',
  F: '#cdeaff',
  R: '#ffadd0',
  A: '#ffe98a',
  G: '#ffffff',
}
