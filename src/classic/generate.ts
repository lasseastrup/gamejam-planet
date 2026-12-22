import { generateTerrain } from './tinyplanet/planet/generator'
import { effectiveHeightScale, shapeParamsOf, type PlanetParams } from './tinyplanet/planet/params'
import { getPreset } from './tinyplanet/planet/presets'
import { placeProps } from './tinyplanet/planet/props'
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
export function generateWorld(c: { climate: number; seed: number }) {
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
  return { terrain, p, props, heightScale }
}
export type WorldData = ReturnType<typeof generateWorld> & { baked?: Float32Array }
