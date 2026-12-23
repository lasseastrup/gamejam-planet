/** Builds one member of the cast. Pure: runs in a worker, in Node or on the page. */
import { generateTerrain, type TerrainResult } from '../tinyplanet/planet/generator.ts'
import {
  effectiveHeightScale,
  sanitizeParams,
  shapeParamsOf,
  type PlanetParams,
} from '../tinyplanet/planet/params.ts'
import { getPreset } from '../tinyplanet/planet/presets.ts'
import {
  packLocator,
  placeProps,
  type PackedLocator,
  type PropPlacement,
} from '../tinyplanet/planet/props.ts'
import { cast, type CastMember, type HeadId } from './cast.ts'
import { planting, sculptor } from './sculpt.ts'
import { growTurf, type Turf } from './turf.ts'

export interface WorldData {
  id: HeadId
  params: PlanetParams
  terrain: TerrainResult
  props: PropPlacement
  heightScale: number
  turf: Turf
  /** For finding the ground under your feet. */
  grid: PackedLocator
  /** Climate of the skin before the world's own offsets, for eyelids and lips. */
  skin: { temp: number; moist: number }
}

export function paramsOf(who: CastMember): PlanetParams {
  return sanitizeParams({ ...getPreset(who.preset)!.params, ...who.params })
}

export function generateWorld(id: HeadId, frequency = 96, budget = 2600, grass = 0): WorldData {
  const who = cast[id]
  const params = paramsOf(who)
  const shape = shapeParamsOf(params, frequency)
  shape.detail = 1
  // Climate targets in the cast are what you see, after the world's own offsets.
  const adjusted: CastMember = {
    ...who,
    skin: { ...who.skin, temp: who.skin.temp - params.temperature, moist: who.skin.moist - params.humidity },
    hair: { ...who.hair, temp: who.hair.temp - params.temperature, moist: who.hair.moist - params.humidity },
  }
  const terrain = generateTerrain(shape, false, frequency, sculptor(adjusted, params.seaLevel))
  const props = placeProps(terrain.mesh, params, budget, planting(who))
  const turf = growTurf(terrain.mesh, params, who, id === 'mo' ? 0 : grass)
  const grid = packLocator(terrain.mesh)
  return {
    id,
    params,
    terrain,
    props,
    turf,
    grid,
    heightScale: effectiveHeightScale(shape),
    skin: adjusted.skin,
  }
}
