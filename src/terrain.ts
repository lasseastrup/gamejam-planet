import * as T from 'three'
import { sampleSurface } from './tinyplanet/planet/props'
import { generateWorld, type WorldData } from './generate'
import { dot, type Colony } from './sim.ts'
import type { Direction, Kind } from './catalog.ts'

// Pocket cottages span about 0.04–0.06 planet radii. The platform model
// is two units across, so a mill occupies roughly one village lot.
export const sizeOf = (kind: Kind) => (kind === 'hub' ? 0.034 : kind === 'wind' ? 0.022 : 0.025)

function makeLandscape(c: Colony, { terrain, p, props, heightScale, baked }: WorldData) {
  const surface = { height: 0, radius: 1, nx: 0, ny: 0, nz: 0 }
  const up = new T.Vector3(0, 0, 1)
  const village = props.villages[0]?.dir || [0, 0, 1]
  const rotation = new T.Quaternion().setFromUnitVectors(
    new T.Vector3(...village),
    new T.Vector3(-0.26, 0.22, 0.93).normalize(),
  )
  const inverse = rotation.clone().invert()
  const trees = props.sets
    .filter((s) => ['broadleaf', 'palm', 'jungle', 'conifer'].includes(s.kind))
    .flatMap((set) =>
      Array.from({ length: set.count }, (_, i) =>
        new T.Vector3()
          .fromArray(set.positions, 3 * i)
          .normalize()
          .applyQuaternion(rotation)
          .toArray(),
      ),
    )
  const villages = props.villages.map((v) => ({
    at: new T.Vector3(...v.dir).applyQuaternion(rotation).toArray(),
    border: Math.cos(v.radius + 0.04),
  }))
  const crowded = (at: Direction) =>
    villages.some((v) => dot(v.at, at) > v.border) || trees.some((t) => dot(at, t) > 0.998)
  function ground(at: Direction) {
    const local = up.fromArray(at).applyQuaternion(inverse)
    sampleSurface(terrain.mesh, local.x, local.y, local.z, surface)
    const water = surface.height < p.seaLevel
    const radius = water ? 1 + p.seaLevel * heightScale : surface.radius
    return { water, radius, depth: p.seaLevel - surface.height }
  }
  function preview(kind: Kind, at: Direction) {
    const { water, depth } = ground(at)
    const bonus = kind === 'pump' ? depth < 0.23 : kind === 'apiary' && trees.some((t) => dot(at, t) > 0.974)
    if (kind === 'pump' && !water) return { error: 'Place the pump on water', bonus: false }
    if (water && kind !== 'pump' && kind !== 'wind') return { error: 'Choose a patch of land', bonus: false }
    if (c.sites.some((b) => dot(b.at, at) > Math.cos(sizeOf(b.kind) + sizeOf(kind) + 0.023)))
      return { error: 'Too close to another building', bonus: false }
    return { error: '', bonus }
  }
  function snap(kind: Kind, at: Direction): Direction {
    if (!preview(kind, at).error) return at
    const axis = new T.Vector3(...at)
    const basis = new T.Vector3(1, 0, 0).projectOnPlane(axis).normalize()
    const tangent = axis.clone().cross(basis)
    for (let i = 1; i <= 38; i++) {
      const r = 0.009 * Math.sqrt(i)
      const site = axis
        .clone()
        .addScaledVector(basis, r * Math.cos(i * 2.4))
        .addScaledVector(tangent, r * Math.sin(i * 2.4))
        .normalize()
        .toArray()
      if (!preview(kind, site).error) return site
    }
    return at
  }
  return { terrain, p, props, rotation, heightScale, baked, crowded, preview, ground, snap }
}

export function landscape(c: Colony, data = generateWorld(c)) {
  const land = makeLandscape(c, data)
  // Generated worlds need a coast where the player can found a settlement.
  // Never move existing buildings or add sites while loading a landscape.
  if (!c.sites.length && c.seed && land.terrain.landFraction < 0.01) {
    c.seed = 0
    return makeLandscape(c, generateWorld(c))
  }
  return land
}
export type Landscape = ReturnType<typeof landscape>
