import { CatmullRomCurve3, Vector3 } from 'three'
import type { Direction } from './catalog.ts'

// Unit directions, never screen coordinates. Sample on the sphere so a belt
// stays on its island after zooming, orbiting or loading the save on a phone.
export const maxBends = 96
export const maxStroke = 512
const vec = (at: Direction) => new Vector3(...at)

export function sampleStroke(stroke: Direction[], at: Direction) {
  const prev = stroke.at(-1)
  if (prev && vec(prev).distanceToSquared(vec(at)) < 0.016 ** 2) return
  // Bound memory even if a player keeps scribbling without lifting a finger.
  if (stroke.length >= maxStroke) stroke.splice(0, stroke.length, ...stroke.filter((_, i) => i % 2 === 0))
  stroke.push(at)
}

// Resample by distance before smoothing so a pause or a slow turn doesn't
// leave a knot of nearly identical points. The end caps snap to the machines.
export function smoothBends(start: Direction, stroke: Direction[], end: Direction): Direction[] {
  const first = vec(start),
    last = vec(end)
  const raw = stroke.map(vec)
  while (raw.length && raw[0].distanceTo(first) < 0.047) raw.shift()
  while (raw.length && raw.at(-1)!.distanceTo(last) < 0.055) raw.pop()
  const input = [first, ...raw, last]
  const lengths = [0]
  for (let i = 1; i < input.length; i++) lengths.push(lengths[i - 1] + input[i].distanceTo(input[i - 1]))
  const length = lengths.at(-1)!
  const steps = Math.min(maxBends + 1, Math.max(2, Math.round(length / 0.078)))
  const spaced = [first]
  for (let i = 1, j = 1; i < steps; i++) {
    const d = (length * i) / steps
    while (j < input.length - 1 && lengths[j] < d) j++
    const f = (d - lengths[j - 1]) / Math.max(1e-8, lengths[j] - lengths[j - 1])
    spaced.push(input[j - 1].clone().lerp(input[j], f).normalize())
  }
  spaced.push(last)
  const bends: Direction[] = []
  for (let i = 1; i < steps; i++) {
    const p = spaced[i]
      .clone()
      .multiplyScalar(0.6)
      .addScaledVector(spaced[i - 1], 0.2)
      .addScaledVector(spaced[i + 1], 0.2)
    if (p.lengthSq() > 1e-6) bends.push(p.normalize().toArray())
  }
  return bends
}

function arc(a: Vector3, b: Vector3, long: boolean) {
  const axis = a.clone().cross(b)
  if (axis.lengthSq() < 1e-12) axis.set(0, 1, 0).cross(a)
  if (axis.lengthSq() < 1e-12) axis.set(0, 0, 1).cross(a)
  axis.normalize()
  const angle = a.angleTo(b) - (long ? Math.PI * 2 : 0)
  const count = Math.max(2, Math.ceil(Math.abs(angle) * 40))
  return Array.from({ length: count + 1 }, (_, i) => a.clone().applyAxisAngle(axis, (angle * i) / count))
}

// The same centerline determines rails, the drawing preview and travel time.
// Saves from before drawing used great circles. Long route temporarily takes
// the far arc, leaving the drawn route available when it is switched off.
export function beltPath(from: Direction, to: Direction, bends?: Direction[], long = false) {
  const a = vec(from),
    b = vec(to)
  if (!bends?.length || long) return arc(a, b, long)
  const points = [a, ...bends.map(vec), b]
  const curve = new CatmullRomCurve3(points)
  const count = Math.min(400, Math.max(3, Math.ceil(curve.getLength() * 40)))
  return curve.getSpacedPoints(count).map((p) => p.normalize())
}

const lengths = new WeakMap<Direction[], number>()
export function beltLength(from: Direction, to: Direction, bends?: Direction[], long = false) {
  if (long || !bends?.length) {
    const angle = vec(from).angleTo(vec(to))
    return long ? Math.PI * 2 - angle : angle
  }
  // Each edit creates a new, immutable list of bends. In-flight parcels
  // keep their original list even if the endpoints stay the same.
  const cached = lengths.get(bends)
  if (cached !== undefined) return cached
  const path = beltPath(from, to, bends)
  let length = 0
  for (let i = 1; i < path.length; i++) length += path[i - 1].angleTo(path[i])
  lengths.set(bends, length)
  return length
}
