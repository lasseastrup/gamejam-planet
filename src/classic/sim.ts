import { destinations, dispatch, distance, prune, type Junction, type Segment } from './network.ts'
import { maxBends } from './belts.ts'
import {
  machines,
  realms,
  kinds,
  orders,
  stock,
  studies,
  value,
  type Item,
  type Kind,
  type Direction,
  type Cost,
  type Stock,
} from './catalog.ts'

export interface Building {
  id: number
  kind: Kind
  at: Direction
  bonus: boolean
  level: number
  inputs: Stock
  progress: number
  target: number | null // null is unconnected. The Starport has id 0.
  paid: number
  starter: boolean
  pole?: Direction // Local construction grid orientation in planet coordinates.
  importStock?: boolean
  longArc?: boolean
  bends?: Direction[]
}
export interface Parcel {
  path?: Segment[]
  from: number
  to: number
  item: Item
  t: number
  duration: number
  longArc?: boolean
  bends?: Direction[]
}
export interface Colony {
  pilot?: Direction
  regrowth?: number[]
  portWait?: number
  id: number
  sites: Building[]
  junctions: Junction[]
  cargo: Parcel[]
  nextId: number
  seed: number
  climate: number
}
export interface Game {
  version: 1
  learned: Item[]
  planets: Colony[]
  here: number
  bag: Stock
  delivered: Stock
  research: number[]
  order: number
  clock: number
  stamp: number
  minted: number
  landingNoticeSeen?: boolean
  sound: boolean
  quality: 'auto' | 'high' | 'low'
}
export function fresh(): Game {
  return {
    version: 1,
    learned: [],
    planets: [],
    here: 0,
    bag: { ...stock(), coin: 240 },
    delivered: stock(),
    research: studies.map(() => 0),
    order: 0,
    clock: 0,
    stamp: Date.now(),
    minted: 0,
    sound: true,
    quality: 'auto',
  }
}
export function colony(id: number, seed = 0, climate = id): Colony {
  return { id, sites: [], junctions: [], cargo: [], nextId: 0, seed, climate }
}
export const current = (g: Game) => g.planets[g.here]
export const find = (c: Colony, id: number) => c.sites.find((s) => s.id === id)
export function dot(a: Direction, b: Direction) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
export function canRoute(source: Building, dest: Building) {
  const item = machines[source.kind].output
  return !!item && (dest.kind === 'hub' || !!machines[dest.kind].needs[item])
}

export function build(c: Colony, kind: Kind, at: Direction, bonus = false) {
  // Site zero is the sole Starport and the destination for vault deliveries.
  if ((kind === 'hub') !== (c.sites.length === 0)) throw new Error('Place exactly one Starport first')
  const spec = machines[kind]
  const site: Building = {
    id: c.nextId++,
    kind,
    at,
    bonus,
    level: 1,
    inputs: stock(),
    progress: 0,
    target: null,
    paid: spec.gold,
    starter: false,
  }
  c.sites.push(site)
  return site
}

// Only the Belt tool changes an output. Cargo already on a belt owns its
// route until delivery, even when the player removes or replaces the belt.
export function route(c: Colony, source: Building, dest: Building | null, bends?: Direction[]) {
  if (!c.sites.includes(source) || !machines[source.kind].output) return false
  if (dest && (!c.sites.includes(dest) || !canRoute(source, dest))) return false
  if (bends && (!dest || !bends.length || bends.length > maxBends)) return false
  source.target = dest?.id ?? null
  if (bends) source.bends = bends.map((p) => [...p])
  else delete source.bends
  source.longArc = false
  if (c.junctions.length) prune(c)
  return true
}

export function recycle(g: Game, b: Building) {
  const c = current(g)
  if (b.id === 0 || !c.sites.includes(b)) return
  c.sites = c.sites.filter((s) => s !== b)
  prune(c)
  // Dismantling a line sends its remaining freight to storage.
  c.cargo = c.cargo.filter((p) => {
    if (p.from !== b.id && p.to !== b.id) return true
    g.bag[p.item] += p.longArc ? 2 : 1
    return false
  })
  for (const [k, v] of entries(b.inputs)) if (v) g.bag[k] += v
  g.bag.coin += b.paid
}
export const entries = (c: Cost) => Object.entries(c) as [Item, number][]
export const afford = (s: Stock, c: Cost) => entries(c).every(([k, n]) => s[k] >= n)
export function spend(s: Stock, c: Cost) {
  if (!afford(s, c)) return false
  for (const [k, n] of entries(c)) s[k] -= n
  return true
}
// Older saves had a pre-built Starport and suppliers. Preserve their
// existing production options without granting free sites on any new world.
export const legacyStart = (g: Game) => !!g.planets[0]?.sites[0]?.starter
export const crafts = kinds.filter((k) => machines[k].output)
export function craftAvailable(g: Game, kind: Kind) {
  if (!current(g)?.sites.length || !machines[kind].output) return false
  if (kind === 'spire') return g.planets.length >= 3
  if (kind === 'hatchery') return g.delivered.silk >= 3 || g.planets.length >= 2
  if (kind === 'pump') return g.learned.includes('nectar')
  if (kind === 'mill') return g.learned.includes('dew')
  return true
}
export function handcraft(g: Game, kind: Kind) {
  const { needs, output } = machines[kind]
  if (!output || !craftAvailable(g, kind) || !spend(g.bag, needs)) return false
  g.bag[output]++
  if (!g.learned.includes(output)) g.learned.push(output)
  return true
}

export function settle(g: Game, id: number, world = colony(id)) {
  if (
    world.id !== id ||
    id !== g.planets.length ||
    !realms[id] ||
    id === 0 ||
    !spend(g.bag, { wisp: realms[id].cost })
  )
    return false
  g.planets.push(world)
  return true
}

export function unlockHint(g: Game, k: Kind) {
  const landed = !!current(g)?.sites.length
  if (k === 'hub') return landed ? 'This planet already has a Starport' : undefined
  if (!landed) return 'Place a Starport'
  if (k === 'spire' && g.planets.length < 3) return 'Settle Honeyvale'
  if (k === 'hatchery' && g.delivered.silk < 3 && g.planets.length < 2) return 'Deliver 3 silk'
  const item = machines[k].output
  if (item && !g.learned.includes(item)) return 'Make ' + item + ' by hand on the planet'
  if (k === 'wind' && g.delivered.silk < 1 && !legacyStart(g) && g.planets.length < 2)
    return 'Deliver your first silk'
}
export const unlocked = (g: Game, k: Kind) => !unlockHint(g, k)
export const upgradeCost = (s: Building) =>
  Math.round((machines[s.kind].gold || 100) * Math.pow(1.7, s.level))
export const studyCost = (g: Game, i: number): Cost =>
  Object.fromEntries(
    entries(studies[i].cost).map(([k, n]) => [k, Math.ceil(n * Math.pow(1.75, g.research[i]))]),
  )
export function grid(c: Colony) {
  let load = 0,
    power = 0
  for (const s of c.sites) {
    if (s.longArc) load += 4
    const draw = machines[s.kind].draw
    if (draw > 0) load += draw + s.level - 1
    else power -= draw * s.level
  }
  return { load, power, efficiency: load ? Math.min(1, power / load) : 1 }
}
export function rate(g: Game, c: Colony, s: Building) {
  const i = s.kind === 'apiary' ? 0 : s.kind === 'pump' ? 1 : 2
  const doubled = [null, 'pump', 'apiary', 'mill', 'hatchery'][c.climate] === s.kind
  return (
    (1 + 0.5 * (s.level - 1)) *
    (s.bonus ? 1.3 : 1) *
    (1 + 0.25 * g.research[i]) *
    (doubled ? 2 : 1) *
    (1 + 0.15 * Math.max(0, g.planets.length - 5))
  )
}
export function missing(c: Colony, s: Building) {
  return entries(machines[s.kind].needs)
    .filter(
      ([item]) => !c.sites.some((b) => machines[b.kind].output === item && destinations(c, b).includes(s)),
    )
    .map(([k]) => k)
}
function deposit(g: Game, item: Item, count = 1) {
  const profit = value[item] * count * (1 + g.research[3] * 0.25)
  g.bag[item] += count
  g.delivered[item] += count
  g.bag.coin += profit
  g.delivered.coin += profit
}
function tickColony(g: Game, c: Colony, dt: number) {
  const { efficiency } = grid(c)
  for (let i = c.cargo.length - 1; i >= 0; i--) {
    const p = c.cargo[i]
    p.t += dt / p.duration
    if (p.t < 1) continue
    c.cargo.splice(i, 1)
    const dest = find(c, p.to)
    if (dest?.id) dest.inputs[p.item] += p.longArc ? 2 : 1
    else deposit(g, p.item, p.longArc ? 2 : 1)
  }
  for (const s of c.sites) {
    const spec = machines[s.kind]
    if (!spec.output || s.target === null) continue
    s.progress = Math.min(1, s.progress + (dt * rate(g, c, s) * efficiency) / spec.period)
    if (s.progress < 1) continue
    const item = spec.output
    const trip = dispatch(c, s, item, (dest) => {
      if (!dest.id) return true
      const capacity = machines[dest.kind].needs[item]! * 2
      const reserved = c.cargo.reduce(
        (sum, p) => sum + (p.to === dest.id && p.item === item ? (p.longArc ? 2 : 1) : 0),
        0,
      )
      return dest.inputs[item] + reserved + (s.longArc ? 2 : 1) <= capacity
    })
    if (!trip) continue
    if (s.importStock) {
      for (const [item, need] of entries(spec.needs)) {
        const amount = Math.max(0, need - s.inputs[item])
        if (amount && g.bag[item] >= amount) {
          g.bag[item] -= amount
          s.inputs[item] += amount
        }
      }
    }
    if (!spend(s.inputs, spec.needs)) continue
    s.progress = 0
    trip.commit()
    const length = trip.path.reduce((sum, leg) => sum + distance(leg), 0)
    c.cargo.push({
      from: s.id,
      to: trip.dest.id,
      item,
      t: 0,
      duration: 1.6 + length * 2.7,
      longArc: !!s.longArc,
      ...(trip.path.length > 1 ? { path: trip.path } : s.bends && !s.longArc ? { bends: s.bends } : {}),
    })
  }
}
export function tick(g: Game, seconds: number) {
  g.clock += seconds
  for (const colony of g.planets) tickColony(g, colony, seconds)
}
export function objective(g: Game) {
  const count = (kind: Kind) =>
    g.planets.reduce((n, c) => n + c.sites.filter((s) => s.kind === kind).length, 0)
  return (
    [
      count('mill'),
      g.delivered.silk,
      count('hatchery'),
      g.delivered.wisp,
      g.planets.length - 1,
      (g.planets[1]?.sites.length || 1) - 1,
      g.research.reduce((a, b) => a + b, 0),
      g.planets.length - 2,
      count('spire'),
      g.planets.length - 3,
      g.planets.length - 4,
      g.planets.length - 5,
    ][g.order] || 0
  )
}
export function collect(g: Game) {
  const order = orders[g.order]
  if (!order || objective(g) < order[2]) return false
  g.bag.coin += order[3]
  g.order++
  return true
}

// Short absences use the live fixed step. For long absences, sample the
// stabilized throughput so a week's absence doesn't stall the first frame.
export function catchUp(g: Game, now: number) {
  const seconds = Math.min((2 + 2 * g.research[5]) * 3600, Math.max(0, (now - g.stamp) / 1000))
  g.stamp = now
  let remaining = seconds
  while (remaining >= 0.1) {
    const live = Math.min(remaining, 180)
    const before = stock(),
      inventory = stock()
    for (let i = 0; i < Math.floor(live * 10); i++) {
      if (i === 600) {
        Object.assign(before, g.delivered)
        Object.assign(inventory, g.bag)
      }
      tick(g, 0.1)
    }
    remaining -= live
    if (remaining <= 0) break
    let factor = remaining / 120
    for (const [item, n] of entries(g.bag))
      if (n < inventory[item]) factor = Math.min(factor, n / (inventory[item] - n))
    factor = Math.floor(factor)
    for (const [item, n] of entries(g.delivered)) {
      g.bag[item] += Math.trunc((g.bag[item] - inventory[item]) * factor)
      g.delivered[item] += Math.floor(Math.max(0, n - before[item]) * factor)
    }
    remaining -= 120 * factor
    g.clock += 120 * factor
  }
  return seconds
}
