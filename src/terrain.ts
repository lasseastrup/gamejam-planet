import * as T from 'three'
import { generateTerrain } from './tinyplanet/planet/generator'
import { effectiveHeightScale, shapeParamsOf, type PlanetParams } from './tinyplanet/planet/params'
import { getPreset } from './tinyplanet/planet/presets'
import { placeProps, sampleSurface } from './tinyplanet/planet/props'
import { dot, type Colony } from './sim.ts'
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
  return { terrain, p, props, rotation, heightScale, preview, ground, snap }
}

export function landscape(c: Colony) {
  const land = makeLandscape(c)
  // Generated worlds need a coast where the player can found a settlement.
  // Never move existing buildings or add sites while loading a landscape.
  if (!c.sites.length && c.seed && land.terrain.landFraction < 0.01) {
    c.seed = 0
    return makeLandscape(c)
  }
  return land
}
export type Landscape = ReturnType<typeof landscape>
