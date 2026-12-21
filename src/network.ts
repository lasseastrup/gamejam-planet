import { beltLength, beltPath, maxBends } from './belts.ts'
import { machines, type Direction, type Item } from './catalog.ts'
import type { Colony, Building, Parcel, Game } from './sim.ts'

export interface Link {
  target: number
  bends?: Direction[]
}
export interface Junction {
  id: number
  at: Direction
  links: Link[]
  next: Partial<Record<Item, number>>
}
export type Node = Building | Junction
export interface Segment {
  from: number
  to: number
  start: Direction
  end: Direction
  bends?: Direction[]
  longArc?: boolean
}
export type Tap = { at: Direction; segment: Segment; index: number }
export type Port = Node | Tap
export const isBuilding = (port: Port): port is Building => 'kind' in port
export const isTap = (port: Port): port is Tap => 'segment' in port
export function node(c: Colony, id: number) {
  return c.sites.find((b) => b.id === id) ?? c.junctions.find((j) => j.id === id)
}
function links(n: Node): Link[] {
  return 'links' in n ? n.links : n.target === null ? [] : [{ target: n.target, bends: n.bends }]
}
function segment(n: Node, l: Link, to: Node): Segment {
  return {
    from: n.id,
    to: to.id,
    start: n.at,
    end: to.at,
    bends: l.bends,
    longArc: !!('kind' in n && n.longArc && 'kind' in to),
  }
}
export function segments(c: Colony) {
  return [...c.sites, ...c.junctions].flatMap((n) => links(n).map((l) => segment(n, l, node(c, l.target)!)))
}
export function parcelSegments(c: Colony, p: Parcel): Segment[] {
  return (
    p.path ?? [
      {
        from: p.from,
        to: p.to,
        start: node(c, p.from)!.at,
        end: node(c, p.to)!.at,
        bends: p.bends,
        longArc: p.longArc,
      },
    ]
  )
}
export const distance = (s: Segment) => beltLength(s.start, s.end, s.bends, s.longArc)
export function beltPrice(g: Game, from: Direction, to: Direction, bends: Direction[]) {
  return Math.ceil((2 + 4 * beltLength(from, to, bends)) * (1 - 0.12 * g.research[4]))
}
export function accepts(b: Building, item: Item) {
  return b.kind === 'hub' || !!machines[b.kind].needs[item]
}

// Follow a branch until the next machine. A processor's output is a new line.
function endpoints(c: Colony, id: number, seen = new Set<number>()): Building[] {
  if (seen.has(id)) return []
  seen.add(id)
  const n = node(c, id)
  if (!n) return []
  return 'kind' in n ? [n] : n.links.flatMap((l) => endpoints(c, l.target, seen))
}
export function destinations(c: Colony, b: Building) {
  const item = machines[b.kind].output
  return item && b.target !== null ? endpoints(c, b.target).filter((d) => accepts(d, item)) : []
}

// Walking the junctions in dependency order also detects loops on import.
function flows(c: Colony) {
  const incoming = new Map<number, Set<Item>>()
  const pending = new Map(c.junctions.map((j) => [j.id, 0]))
  const pass = (id: number, items: Iterable<Item>) => {
    if (!pending.has(id)) return
    const set = incoming.get(id) ?? new Set<Item>()
    // A branch of a mixed belt carries only items with an accepting
    // building downstream. An upstream split can filter out one input.
    const ends = endpoints(c, id)
    for (const k of items) if (ends.some((b) => accepts(b, k))) set.add(k)
    incoming.set(id, set)
  }
  for (const s of c.sites) {
    const item = machines[s.kind].output
    if (item && s.target !== null) pass(s.target, [item])
  }
  for (const j of c.junctions)
    for (const l of j.links) if (pending.has(l.target)) pending.set(l.target, pending.get(l.target)! + 1)
  const queue = c.junctions.filter((j) => !pending.get(j.id))
  for (const j of queue) {
    for (const l of j.links) {
      pass(l.target, incoming.get(j.id) ?? [])
      const count = pending.get(l.target)
      if (count !== undefined) {
        pending.set(l.target, count - 1)
        if (count === 1) queue.push(node(c, l.target) as Junction)
      }
    }
  }
  return { incoming, cyclic: queue.length !== c.junctions.length }
}
export function validNetwork(c: Colony) {
  const { incoming, cyclic } = flows(c)
  if (cyclic) return false
  for (const j of c.junctions) {
    const items = incoming.get(j.id)
    if (!items?.size || !j.links.length || new Set(j.links.map((l) => l.target)).size !== j.links.length)
      return false
    const outputs = j.links.map((l) => endpoints(c, l.target))
    const usable = (ends: Building[], item: Item) => ends.some((b) => accepts(b, item))
    if (outputs.some((ends) => ![...items].some((k) => usable(ends, k)))) return false
    for (const k of items) if (!outputs.some((ends) => usable(ends, k))) return false
  }
  return c.sites.every((b) => b.target === null || destinations(c, b).length > 0)
}
export function sourceItems(c: Colony, port: Port): Item[] {
  const n = isTap(port) ? node(c, port.segment.from) : port
  if (!n) return []
  if ('kind' in n && !machines[n.kind].output) return []
  const items = 'kind' in n ? [machines[n.kind].output!] : [...(flows(c).incoming.get(n.id) ?? [])]
  if (!isTap(port)) return items
  const ends = endpoints(c, port.segment.to)
  return items.filter((k) => ends.some((b) => accepts(b, k)))
}
export function compatible(c: Colony, start: Port, end: Port) {
  if (start === end) return false
  const dest = isTap(end) ? end.segment.to : end.id
  const ends = endpoints(c, dest)
  return sourceItems(c, start).some((k) => ends.some((d) => accepts(d, k)))
}

// Choose the next accepting branch for this item. Commit the cursors only
// once the factory actually consumes its inputs and ships one parcel.
export function dispatch(c: Colony, source: Building, item: Item, room: (b: Building) => boolean) {
  const seen = new Set<number>()
  const path: Segment[] = []
  const turns: { j: Junction; next: number }[] = []
  function visit(n: Node): Building | undefined {
    if (seen.has(n.id)) return
    seen.add(n.id)
    const exits = links(n)
    const turn = 'links' in n ? (n.next[item] ?? 0) : 0
    for (let i = 0; i < exits.length; i++) {
      const index = (turn + i) % exits.length,
        l = exits[index]
      const to = node(c, l.target)!
      path.push(segment(n, l, to))
      const dest: Building | undefined =
        'kind' in to ? (accepts(to, item) && room(to) ? to : undefined) : visit(to)
      if (dest) {
        if ('links' in n) turns.push({ j: n, next: (index + 1) % exits.length })
        return dest
      }
      path.pop()
    }
  }
  const dest = visit(source)
  if (!dest) return
  return {
    dest,
    path,
    commit: () => {
      for (const t of turns) t.j.next[item] = t.next
    },
  }
}

function setOutput(s: Building, link?: Link) {
  s.target = link?.target ?? null
  if (link?.bends) s.bends = link.bends
  else delete s.bends
  s.longArc = false
}
function replace(n: Node, target: number, link?: Link) {
  if ('kind' in n) setOutput(n, link)
  else n.links = n.links.flatMap((l) => (l.target !== target ? [l] : link ? [link] : []))
}

// Drop only dangling or incompatible paths. Freight already moving owns
// its geometry, even if a junction disappears while it is in transit.
export function prune(c: Colony) {
  let changed = true
  while (changed) {
    changed = false
    for (const b of c.sites)
      if (b.target !== null && !destinations(c, b).length) {
        setOutput(b)
        changed = true
      }
    const { incoming } = flows(c)
    for (const j of c.junctions) {
      const items = incoming.get(j.id)
      const before = j.links.length
      j.links = j.links.filter(
        (l) => items && endpoints(c, l.target).some((b) => [...items].some((k) => accepts(b, k))),
      )
      if (before !== j.links.length) changed = true
    }
    const before = c.junctions.length
    c.junctions = c.junctions.filter((j) => j.links.length)
    if (before !== c.junctions.length) changed = true
  }
}

export function removeSection(c: Colony, from: number, to: number) {
  const n = node(c, from)
  if (n && links(n).some((l) => l.target === to)) {
    replace(n, to)
    prune(c)
  }
}
function controls(points: Direction[]) {
  // Keep the sampled shape on both sides, including far-side arcs.
  const inside = points.slice(1, -1)
  const step = Math.ceil(inside.length / maxBends)
  return inside.length ? inside.filter((_, i) => i % step === 0) : undefined
}
function insert(c: Colony, port: Port): Node | undefined {
  if (!isTap(port)) return node(c, port.id)
  const { segment: s, index } = port
  const n = node(c, s.from)
  if (!n || !links(n).some((l) => l.target === s.to)) return
  const points = beltPath(s.start, s.end, s.bends, s.longArc).map((p) => p.toArray())
  if (!Number.isInteger(index) || index < 1 || index >= points.length - 1) return
  const at = points[index]
  if (at.some((v, i) => Math.abs(v - port.at[i]) > 1e-6)) return
  const j: Junction = {
    id: c.nextId++,
    at,
    links: [{ target: s.to, bends: controls(points.slice(index)) }],
    next: {},
  }
  const boosted = 'kind' in n && n.longArc
  replace(n, s.to, { target: j.id, bends: controls(points.slice(0, index + 1)) })
  if (boosted && 'kind' in n) n.longArc = true
  c.junctions.push(j)
  return j
}

// Edit a draft. An invalid drop cannot cut an existing line, spend money,
// advance a splitter, or invalidate the renderer’s live building references.
export function connect(g: Game, from: Port, to: Port, bends: Direction[]): string {
  const c = g.planets[g.here]
  if (!bends.length || bends.length > maxBends || !compatible(c, from, to))
    return 'No compatible destination on this line'
  const cost = beltPrice(g, from.at, to.at, bends)
  if (g.bag.coin < cost) return 'Need ' + Math.ceil(cost - g.bag.coin) + ' more crowns'
  const draft: Colony = {
    ...c,
    sites: c.sites.map((s) => ({ ...s })),
    junctions: c.junctions.map((j) => ({ ...j, links: [...j.links] })),
  }
  const a = insert(draft, from),
    b = insert(draft, to)
  if (!a || !b || a === b) return 'Choose a different belt'
  const link = { target: b.id, bends }
  if ('kind' in a) setOutput(a, link)
  else a.links.push(link)
  if (flows(draft).cyclic) return 'Belts cannot form a loop'
  prune(draft)
  if (
    !validNetwork(draft) ||
    ('links' in a && !a.links.includes(link)) ||
    !node(draft, a.id) ||
    !node(draft, b.id) ||
    ('kind' in a && a.target !== b.id)
  )
    return 'Choose a different belt'
  for (const [i, s] of draft.sites.entries()) {
    if (!s.bends) delete c.sites[i].bends
    Object.assign(c.sites[i], s)
  }
  c.junctions = draft.junctions
  c.nextId = draft.nextId
  g.bag.coin -= cost
  return ''
}
