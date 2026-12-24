/** Everything that can happen, in one list. Sound, story, sparks and interface all listen here. */
import type { Thing } from '../play/thing'
import type { Place } from '../play/place'
import type { Mod } from '../play/catalog'
import type { PlanetId } from '../world/cast'
import type { Trinket } from '../play/hand'

export type FacePart = 'nose' | 'eyeL' | 'eyeR' | 'mouth' | 'skin'
export interface Happenings {
  hover: { thing: Thing }
  grab: { thing: Thing; scenery: boolean }
  release: { thing: Thing }
  land: { thing: Thing; speed: number; water: boolean }
  bounce: { thing: Thing; speed: number }
  boing: { thing: Thing; on: Thing }
  orbit: { thing: Thing }
  /** It was going round, and somebody held out the beam, and in it flew. */
  catch: { thing: Thing }
  make: { thing: Thing; from: [string, string]; fresh: boolean }
  give: { thing: Thing; mod: Mod; fresh: boolean }
  refuse: { thing: Thing; on: Thing }
  poke: { place: Place; part: FacePart; thing?: Thing }
  eaten: { place: Place; thing: Thing }
  spat: { place: Place; thing: Thing }
  /** The dawn, or a lap, reached something. `when` is a song position in seconds. */
  sing: { thing: Thing; when: number; kind: 'dawn' | 'dusk' | 'lap' }
  arrive: { place: Place }
  leave: { place: Place }
  zoom: { far: boolean }
  rain: { place: Place; dir: import('three').Vector3 }
  moon: { place: Place; held: boolean }
  tow: { id: PlanetId; held: boolean }
  /** Something on the map that is not a world, and has just been picked up or put down. */
  roll: { what: Trinket; held: boolean }
  gift: { thing: Thing; to: Place; from: Place }
  sprout: { thing: Thing }
  gone: { thing: Thing }
  /** A shop has finished something. */
  made: { thing: Thing; by: Thing }
  smash: { thing: Thing }
  chew: { place: Place; thing: Thing }
  count: { thing: Thing; left: number }
  launch: { thing: Thing }
  line: { id: string }
  lineDone: { id: string }
  wish: { text: string | null }
  chapter: { name: string }
  /** Something has happened, once and for all. */
  mark: { id: string }
  halt: { on: boolean }
  /** Seen for the first time, just growing there. */
  met: { id: string }
}
type Listener<K extends keyof Happenings> = (e: Happenings[K]) => void

export class Bus {
  private map = new Map<string, Set<Listener<never>>>()
  on<K extends keyof Happenings>(k: K, f: Listener<K>) {
    if (!this.map.has(k)) this.map.set(k, new Set())
    this.map.get(k)!.add(f as Listener<never>)
    return () => void this.map.get(k)!.delete(f as Listener<never>)
  }
  emit<K extends keyof Happenings>(k: K, e: Happenings[K]) {
    for (const f of [...(this.map.get(k) ?? [])]) (f as Listener<K>)(e)
  }
}
