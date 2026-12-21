import { Vector3 } from 'three'
import { machines, type Item, type Kind, type Direction } from './catalog.ts'
import { craftAvailable, crafts, current, handcraft, dot, entries, type Colony, type Game } from './sim.ts'
import { reach } from './pilot.ts'
import type { Landscape } from './terrain.ts'

export const sources = {
  apiary: { name: 'golden flower', action: 'Gather nectar' },
  pump: { name: 'blue lily', action: 'Collect dew' },
  mill: { name: 'pink cocoon', action: 'Spin silk' },
  hatchery: { name: 'wisp nest', action: 'Raise a wisp' },
  spire: { name: 'star blossom', action: 'Grow a Worldseed' },
}
export type Source = keyof typeof sources
export function isSource(k: Kind): k is Source {
  return k in sources
}

export function sourceFor(item: Item) {
  const kind = crafts.find((k) => machines[k].output === item)
  if (kind && isSource(kind)) return kind
}

// Trace a missing ingredient back to the plant that can supply it. Stock
// may have changed since the last tap because factories share the vault.
export function nextPick(g: Game, kind: Source): Source {
  for (const [item, n] of entries(machines[kind].needs)) {
    if (g.bag[item] >= n) continue
    const input = sourceFor(item)
    if (input && craftAvailable(g, input)) return nextPick(g, input)
  }
  return kind
}
export function recipeHint(kind: Source) {
  return entries(machines[kind].needs)
    .map(([item, n]) => n + ' ' + item + (n > 1 && item === 'wisp' ? 's' : ''))
    .join(' + ')
}

// Slot order is part of the save format. A displaced plant keeps its timer.
export const slots = ['apiary', 'pump', 'mill', 'hatchery', 'spire', 'apiary', 'pump'] as const
export type Patch = { kind: Source; at: Direction; slot: number }
export const portRecharge = 6
export const regrowTime = { apiary: 24, pump: 24, mill: 40, hatchery: 72, spire: 150 }

export function regrow(g: Game, seconds: number) {
  for (const c of g.planets) {
    if (c.portWait) c.portWait = Math.max(0, c.portWait - seconds)
    const waits = c.regrowth
    if (waits) for (let i = 0; i < waits.length; i++) waits[i] = Math.max(0, waits[i] - seconds)
  }
}

export function inReach(c: Colony, at: Direction) {
  return !!c.pilot && dot(c.pilot, at) >= Math.cos(reach)
}

// Commit once, at the end of the beam. The vault is shared with running
// machines, so ingredients available at takeoff may have been used.
export function harvest(g: Game, patch: Patch) {
  const c = current(g)
  const { kind, at, slot } = patch
  if (slots[slot] !== kind || !inReach(c, at) || c.regrowth?.[slot] || !handcraft(g, kind)) return false
  c.regrowth ??= slots.map(() => 0)
  c.regrowth[slot] = regrowTime[kind]
  return true
}
export function collectPort(g: Game) {
  const c = current(g)
  const hub = c.sites[0]
  if (!hub || !inReach(c, hub.at) || c.portWait) return false
  c.portWait = portRecharge
  g.bag.coin += hub.level
  g.minted += hub.level
  return true
}

// A stable spiral around the player's chosen landing site. Prefer open
// clearings and put lilies on water where possible. Never reserve a lot.
export function patches(colony: Colony, land: Pick<Landscape, 'ground' | 'crowded'>): Patch[] {
  if (!colony.sites.length) return []
  const hub = new Vector3(...colony.sites[0].at).normalize()
  const axis = Math.abs(hub.x) > 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0)
  const east = axis.cross(hub).normalize()
  const north = hub.clone().cross(east)
  const points = Array.from({ length: 360 }, (_, i) => {
    const a = 2.39996323 * i
    const r = 0.26 + 1.12 * (i / 360) ** 0.78
    const at = hub
      .clone()
      .multiplyScalar(Math.cos(r))
      .addScaledVector(east, Math.sin(r) * Math.cos(a))
      .addScaledVector(north, Math.sin(r) * Math.sin(a))
      .toArray()
    const { water } = land.ground(at)
    const crowded = land.crowded(at)
    return { at, water, cost: r + (crowded ? 0.26 : 0) }
  })
  // Put the same plants back after loading a save. If someone builds over a
  // patch, move only that patch and leave the other harvests where they were.
  const result: Patch[] = []
  const occupied = (at: Direction) => colony.sites.some((b) => dot(b.at, at) > 0.99)
  function place(slot: number, avoidBuildings: boolean) {
    const kind = slots[slot]
    let best = Infinity,
      spot: Direction | undefined
    for (const { at, water, cost } of points) {
      const score = cost + (water !== (kind === 'pump') ? 0.84 : 0)
      if (score >= best || (avoidBuildings && occupied(at))) continue
      if (result.some((s) => dot(s.at, at) > 0.953)) continue
      best = score
      spot = at
    }
    if (spot) result.push({ at: spot, kind, slot })
  }
  slots.forEach((_, slot) => place(slot, false))
  const displaced = result.filter((s) => occupied(s.at))
  for (const site of displaced) result.splice(result.indexOf(site), 1)
  for (const { slot } of displaced) place(slot, true)
  return result
}
