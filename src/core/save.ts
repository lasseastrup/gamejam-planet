/** What is remembered between visits. Everything here may fail (private windows do), and that is fine. */
import type { Snap } from '../play/album'
import type { Mod } from '../play/catalog'
import type { PlanetId } from '../world/cast'
import type { TierName } from '../render/tiers'

export interface Kept {
  id: string
  at: [number, number, number]
  mods?: Mod[]
  /** Going round: radius, bars, slot, and the plane. */
  ring?: [number, number, number, ...number[]]
}
export interface Options {
  tier: TierName | 'auto'
  music: number
  things: number
  voices: number
  subtitles: boolean
  big: boolean
  calm: boolean
}
export interface Save {
  v: 2
  colour: string
  chapter: string
  found: string[]
  mods: Mod[]
  flags: Record<string, number>
  things: Partial<Record<PlanetId, Kept[]>>
  taken: Partial<Record<PlanetId, string[]>>
  moved: Partial<Record<PlanetId, [number, number, number]>>
  options: Options
  /** The best picture this computer has turned out to manage. */
  rated?: TierName
  played: number
  /** Where it has rained on Honey. */
  rain?: string
  /** Pictures. They have a shelf of their own now. */
  album?: Snap[]
  /** Neighbours who have been introduced. */
  met?: string[]
  /** Where the marble is. */
  marble?: [number, number, number]
  /** Where somebody left Lagoon's moon. */
  moon?: [number, number, number]
  /** How things really are, while somebody is being shown how they were. */
  kept?: Save
  /** What they came to see. When this has happened, it is time to ask. */
  until?: string
}
const KEY = 'pocket-industries-2'
const blank = (): Save => ({
  v: 2,
  colour: '#ff5a3c',
  chapter: '',
  found: [],
  mods: [],
  flags: {},
  things: {},
  taken: {},
  moved: {},
  options: { tier: 'auto', music: 0.8, things: 0.9, voices: 1, subtitles: true, big: false, calm: false },
  played: 0,
})

export function readSave(): Save {
  const fresh = blank()
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Save | null
    if (s?.v !== 2) return fresh
    const all = { ...fresh, ...s, options: { ...fresh.options, ...s.options } }
    // They saw it through to the end, and then went to bed.
    return all.chapter === 'free' ? home(all) : all
  } catch {
    return fresh
  }
}
export function writeSave(s: Save) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s))
    return true
  } catch {
    return false
  }
}
/** Start again, but keep the volume where it was. */
export function newGame(old: Save): Save {
  return { ...blank(), options: old.options, rated: old.rated }
}
/** How it was, just before something. How it is now is looked after in the meantime. */
export function before(now: Save, was: Partial<Save>, until?: string): Save {
  return { ...newGame(now), ...was, kept: now.kept ?? now, until }
}
/** And home again. Nothing has moved, apart from the volume. */
export const home = (s: Save): Save => (s.kept ? { ...s.kept, options: s.options, rated: s.rated } : s)
