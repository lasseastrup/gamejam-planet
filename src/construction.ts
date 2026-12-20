import { Vector3 } from 'three'
import { machines, type Direction, type Kind } from './catalog.ts'
import { build, current, dot, spend, unlockHint, type Building, type Game } from './sim.ts'
import type { Landscape } from './terrain.ts'

// Sixty columns close around a great circle. Each district chooses its own
// pole so an east-west row follows a parallel and a cross row a meridian.
export const cellAngle = Math.PI / 30
const reach = Math.cos(0.048)
const vector = (at: Direction) => new Vector3(...at)
type Land = Pick<Landscape, 'preview' | 'snap'>
export type Origin = { at: Direction; pole?: Direction; anchor?: Building; extend?: boolean }
export type Lot = { at: Direction; bonus: boolean; error: string }
export interface Plan {
  kind: Kind
  lots: Lot[]
  pole?: Direction
  anchor?: Building
  cost: number
  error: string
}

function tangent(center: Vector3, direction: Vector3) {
  const v = direction.clone().projectOnPlane(center)
  if (v.lengthSq() < 1e-8) {
    v.set(0, 1, 0).projectOnPlane(center)
    if (v.lengthSq() < 1e-8) v.set(0, 0, 1).projectOnPlane(center)
  }
  return v.normalize()
}

// Keep the local axes well conditioned as a district grows. Recenter
// before converging meridians can put adjacent factories too close together.
function frame(at: Direction, pole: Direction) {
  const center = vector(at)
  let north = vector(pole)
  if (Math.abs(center.dot(north)) > 0.58) north = tangent(center, north)
  const east = north.clone().cross(center).normalize()
  const cell = (x: number, y: number): Direction =>
    center
      .clone()
      .applyAxisAngle(east, -y * cellAngle)
      .applyAxisAngle(north, x * cellAngle)
      .normalize()
      .toArray()
  return { north, east, cell }
}

export function gridSlots(anchor: Building, right: Direction): Origin[] {
  const slots: Origin[] = []
  if (anchor.pole) {
    const { north, cell } = frame(anchor.at, anchor.pole)
    const pole = north.toArray()
    for (let x = -2; x <= 2; x++) {
      for (let y = -2; y <= 2; y++) {
        if (x || y) slots.push({ at: cell(x, y), pole, anchor })
      }
    }
  } else {
    // An isolated site offers eight bearings. Only the player's first
    // alignment fixes the orientation, never hovering or moving the camera.
    const center = vector(anchor.at)
    const first = tangent(center, vector(right))
    for (let i = 0; i < 8; i++) {
      const along = first.clone().applyAxisAngle(center, (i * Math.PI) / 4)
      const pole = center.clone().cross(along).normalize()
      const at = center.clone().applyAxisAngle(pole, cellAngle).toArray()
      slots.push({ at, pole: pole.toArray(), anchor })
    }
  }
  return slots
}

export function placementAt(
  sites: Building[],
  land: Land,
  kind: Kind,
  at: Direction,
  right: Direction,
  free: boolean,
  dragging = false,
): { origin: Origin; dots: Direction[] } {
  const dots: Direction[] = []
  if (free || kind === 'hub') return { origin: { at: free ? at : land.snap(kind, at) }, dots }
  let nearest: Building | undefined
  let best = Math.cos(3.4 * cellAngle)
  for (const s of sites) {
    const score = dot(s.at, at)
    if (score > best) {
      nearest = s
      best = score
    }
  }
  let origin: Origin | undefined
  if (nearest) {
    let match = reach
    for (const slot of gridSlots(nearest, right)) {
      if (land.preview(kind, slot.at).error) continue
      dots.push(slot.at)
      const score = dot(at, slot.at)
      if (score > match) {
        origin = slot
        match = score
      }
    }
    if (dragging && best > Math.cos(0.044)) {
      origin = { at: nearest.at, anchor: nearest, pole: nearest.pole, extend: true }
    }
  }
  return { origin: origin ?? { at: land.snap(kind, at) }, dots }
}

export function planConstruction(land: Land, kind: Kind, start: Origin, end?: Direction): Plan {
  const { at, anchor, extend } = start
  let pole = start.pole
  const positions: Direction[] = extend ? [] : [at]
  if (end && kind !== 'hub') {
    const a = vector(at),
      b = vector(end)
    if (!pole && a.angleTo(b) >= cellAngle / 2) pole = a.clone().cross(tangent(a, b)).normalize().toArray()
    if (pole) {
      const { north, east, cell } = frame(at, pole)
      pole = north.toArray()
      // Choose the dominant direction in the local tangent plane. A
      // meridian can continue across a pole without flipping to a parallel.
      const up = a.clone().cross(east)
      const horizontal = Math.abs(b.dot(east)) >= Math.abs(b.dot(up))
      const delta = horizontal
        ? Math.atan2(b.dot(east), b.dot(east.clone().cross(north)))
        : Math.atan2(b.dot(up), b.dot(a))
      const count = Math.round(Math.abs(delta) / cellAngle)
      for (let i = 1; i <= count; i++) {
        const d = i * Math.sign(delta)
        positions.push(horizontal ? cell(d, 0) : cell(0, d))
      }
    }
  }
  const lots = positions.map((at) => ({ at, ...land.preview(kind, at) }))
  return {
    kind,
    lots,
    anchor,
    pole,
    error: lots.length ? (lots.find((l) => l.error)?.error ?? '') : 'Drag farther to extend the row',
    cost: lots.length * machines[kind].gold,
  }
}

// Commit a reviewed plan in one transaction. Previewing never reserves a
// site or spends money, and a bad slot cannot leave half a row behind.
export function construct(g: Game, land: Land, plan: Plan) {
  const c = current(g)
  const { kind, lots, anchor, pole } = plan
  if (unlockHint(g, kind) || plan.error || !lots.length || (anchor && !c.sites.includes(anchor))) return false
  if (lots.some((l) => land.preview(kind, l.at).error)) return false
  if (!spend(g.bag, { coin: plan.cost })) return false
  if (anchor && pole && !anchor.pole) anchor.pole = pole
  for (const lot of lots) {
    const site = build(c, kind, lot.at, lot.bonus)
    if (pole) site.pole = pole
  }
  return true
}
