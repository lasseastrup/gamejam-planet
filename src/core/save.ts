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
  /** How often the browser has thrown somebody out for bringing this much. */
  fell?: Partial<Record<TierName, number>>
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
/** Pictures are heavy, so each has a place of its own, next to everything else. */
export const SHELF = KEY + '-album-'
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

/** Some browsers keep nothing at all. What is written on the tab at least survives the page being turned. */
const tab = globalThis as { name?: string }
const onTab = () => (tab.name?.startsWith(KEY + '{') ? tab.name.slice(KEY.length) : null)

export function readSave(): Save {
  const fresh = blank()
  try {
    const s = JSON.parse(onTab() ?? localStorage.getItem(KEY) ?? 'null') as Save | null
    if (s?.v !== 2) return fresh
    const all = { ...fresh, ...s, options: { ...fresh.options, ...s.options } }
    // They saw it through to the end, and then went to bed.
    return all.chapter === 'free' ? home(all) : all
  } catch {
    return fresh
  }
}
export function writeSave(s: Save) {
  const all = JSON.stringify(s)
  try {
    for (;;)
      try {
        localStorage.setItem(KEY, all)
        if (onTab()) tab.name = ''
        return true
      } catch (full) {
        if (!makeRoom()) throw full
      }
  } catch {
    tab.name = KEY + all
    return false
  }
}
/** Knowing how everybody is doing is worth more than a picture of it. The player's own go last. */
function makeRoom() {
  const all = Object.keys(localStorage).filter((k) => k.startsWith(SHELF))
  const least = all.find((k) => !k.startsWith(SHELF + 'mine')) ?? all[0]
  if (least) localStorage.removeItem(least)
  return !!least
}
/** What has to do with where all this is running, and not with who is playing. */
const here = (s: Save) => ({ options: s.options, rated: s.rated, fell: s.fell })
/** Start again, but keep the volume where it was. */
export function newGame(old: Save): Save {
  return { ...blank(), ...here(old) }
}
/** How it was, just before something. How it is now is looked after in the meantime. */
export function before(now: Save, was: Partial<Save>, until?: string): Save {
  return { ...newGame(now), ...was, kept: now.kept ?? now, until }
}
/** And home again. Nothing has moved, apart from the volume. */
export const home = (s: Save): Save => (s.kept ? { ...s.kept, ...here(s) } : s)
