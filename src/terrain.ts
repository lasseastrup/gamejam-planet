import * as T from 'three'
import { generateTerrain } from './tinyplanet/planet/generator'
import { effectiveHeightScale, shapeParamsOf, type PlanetParams } from './tinyplanet/planet/params'
import { getPreset } from './tinyplanet/planet/presets'
import { placeProps, sampleSurface } from './tinyplanet/planet/props'
import { build, dot, type Colony } from './sim.ts'
import type { Direction, Kind } from './catalog.ts'

const palettes: Partial<PlanetParams>[] = [
  { seed: 5150, cGrass: '#92d94c', cDeep: '#175dcd', cForest: '#34a43a', cJungle: '#279547' },
  { preset: 'isle', seed: 777777, seaLevel: 0.25, cDeep: '#1459ae', cShallow: '#43ffe2' },
  {
    seed: 188,
    temperature: 0.18,
    seaLevel: 0.14,
    humidity: 0.18,
    cSky: '#ffa070',
    cGrass: '#ffb840',
    cSavanna: '#f19936',
    cTaiga: '#ae3b24',
    cForest: '#f56722',
    cJungle: '#ee502a',
    cRoof: '#8b3134',
    cDeep: '#2265ad',
  },
  { preset: 'snowglobe', seed: 2412, cDeep: '#2561be' },
  {
    seed: 44109,
    cSky: '#ffa3c2',
    cJungle: '#dc3b8c',
    cForest: '#f86b9c',
    cGrass: '#f6aba0',
    cTaiga: '#af4888',
    cSavanna: '#e695b1',
    cDeep: '#4f4aa0',
  },
]
// Pocket cottages span about 0.04–0.06 planet radii. The platform model
// is two units across, so a mill occupies roughly one village lot.
export const sizeOf = (kind: Kind) => (kind === 'hub' ? 0.034 : kind === 'wind' ? 0.022 : 0.025)

function makeLandscape(c: Colony) {
  const palette = palettes[c.climate]
  const p = {
    ...getPreset(palette.preset || 'pocket')!.params,
    ...palette,
    sunElevation: 34,
    sunAzimuth: -31,
    sunIntensity: 1.42,
    atmoDensity: 0.96,
    cloudCoverage: 0.29,
    cloudAltitude: 0.112,
    houses: 0.65,
    trees: 0.92,
    moons: 0,
    spinSpeed: 0,
    axialTilt: 0,
    aurora: 0,
  }
  if (c.seed) p.seed = c.seed
  const shape = shapeParamsOf(p, 82)
  const terrain = generateTerrain(shape)
  const props = placeProps(terrain.mesh, p, 2700)
  const heightScale = effectiveHeightScale(shape)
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
  // Start around a village, adjusting for the actual coast and terrain of each seed.
  function nearest(kind: Kind, x: number, y: number) {
    for (let i = 0; i < 3200; i++) {
      const radius = 0.024 * Math.sqrt(i)
      const u = x + radius * Math.cos(i * 2.4),
        v = y + radius * Math.sin(i * 2.4)
      if (u * u + v * v > 0.83) continue
      const at: Direction = [u, v, Math.sqrt(1 - u * u - v * v)]
      const site = preview(kind, at)
      if (!site.error) return { at, bonus: site.bonus }
    }
    return null
  }
  return { terrain, p, props, rotation, heightScale, preview, ground, nearest, snap }
}

export function landscape(c: Colony) {
  let land = makeLandscape(c)
  if (!c.sites.length) {
    const start = (kind: Kind, x: number, y: number) => {
      const s = land.nearest(kind, x, y)
      if (s) build(c, kind, s.at, s.bonus, true)
    }
    start('hub', 0.065, 0.19)
    if (!c.id) {
      start('apiary', -0.53, -0.185)
      start('pump', -0.04, -0.48)
      start('apiary', 0.53, -0.19)
      start('wind', -0.38, 0.48)
    }
    if (!c.sites.length && c.seed) {
      // An all-ocean random draw has nowhere for the Starport. Use the
      // known habitable seed for this climate before committing the colony.
      c.seed = 0
      land = makeLandscape(c)
      start('hub', 0.065, 0.19)
    }
    if (!c.sites.length) throw Error('This world has no dry land.')
  }
  return land
}
export type Landscape = ReturnType<typeof landscape>
