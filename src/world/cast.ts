/**
 * Who everybody is: how each world is generated, where it hangs, and the shape of its face.
 * Faces look along +Z with +Y up. Angles are radians on a unit sphere.
 */
import type { PlanetParams } from '../tinyplanet/planet/params.ts'

export type PlanetId = 'bram' | 'lagoon' | 'honey' | 'frost' | 'rose' | 'mo'
/** Somebody with a face, on the map or not. */
export type HeadId = PlanetId | 'aurora'
export const PLANETS: readonly PlanetId[] = ['bram', 'lagoon', 'honey', 'frost', 'rose', 'mo']

export type Shrub =
  'bush' | 'conifer' | 'broadleaf' | 'palm' | 'cactus' | 'rock' | 'icicle' | 'blossom' | 'kelp' | 'flame'

export interface FaceSpec {
  /** How high the skin sits above the sea, in terrain units. */
  land: number
  plate: { w: number; h: number; y: number }
  eye: {
    x: number
    y: number
    r: number
    /** 0 = half out of the ground, 1 = flush. */
    sink: number
    iris: string
    iris2: string
    size: number
    /** Resting openness of the upper lid. */
    rest: number
    lash?: Shrub
  }
  brow: { kind: Shrub; n: number; y: number; w: number; arc: number; size: number; tint: string }
  nose: { y: number; r: number; h: number; wide: number }
  mouth: { y: number; w: number; lip: number; tint: string | null; teeth: number; tongue: string }
  cheek: { x: number; y: number; r: number; h: number }
  blush: string
  tash?: {
    kind: Shrub
    rows: number
    n: number
    w: number
    y: number
    droop: number
    size: number
    tint: string
  }
  beard?: { kind: Shrub; n: number; size: number; tint: string }
}

export interface CastMember {
  id: HeadId
  /** What everyone calls them. */
  name: string
  /** What it says on the map. */
  title: string
  colour: string
  scale: number
  home: [number, number, number]
  preset: string
  params: Partial<PlanetParams>
  /**
   * Target climate of the skin and of the "hair" on top and at the back.
   * Bump: how coarse the skin is. Tint: a complexion that does not depend on the climate.
   */
  skin: { temp: number; moist: number; bump?: number; tint?: string; freckles?: number }
  hair: { temp: number; moist: number; line: number; land: number }
  face: FaceSpec
}

const shared: Partial<PlanetParams> = {
  sunIntensity: 1.5,
  atmoDensity: 0.96,
  moons: 0,
  spinSpeed: 0,
  axialTilt: 0,
  aurora: 0,
  cityLights: 0,
}

export const cast: Record<HeadId, CastMember> = {
  bram: {
    id: 'bram',
    name: 'Bram',
    title: 'Bramblewick',
    colour: '#b9f27c',
    scale: 1,
    home: [0, 0, 24],
    preset: 'pocket',
    params: {
      ...shared,
      seed: 5150,
      cGrass: '#92d94c',
      cDeep: '#175dcd',
      cForest: '#34a43a',
      cJungle: '#279547',
      cDesert: '#c79a62',
      cloudCoverage: 0,
      cloudAltitude: 0.15,
      houses: 0,
      trees: 0.95,
      rocks: 0.4,
      seaLevel: 0.1,
    },
    skin: { temp: 0.56, moist: 0.3 },
    hair: { temp: 0.56, moist: 0.62, line: 0.5, land: 1 },
    face: {
      land: 0.17,
      plate: { w: 0.62, h: 0.66, y: -0.06 },
      eye: { x: 0.27, y: 0.13, r: 0.172, sink: 0.3, iris: '#5c3513', iris2: '#c07a2c', size: 0.6, rest: 0.6 },
      brow: { kind: 'bush', n: 10, y: 0.285, w: 0.17, arc: 0.035, size: 0.095, tint: '#3d7a4a' },
      nose: { y: -0.075, r: 0.115, h: 0.1, wide: 1.12 },
      mouth: { y: -0.4, w: 0.2, lip: 0.017, tint: '#74ab3b', teeth: 2, tongue: '#e8717b' },
      cheek: { x: 0.44, y: -0.17, r: 0.15, h: 0.035 },
      blush: '#ff8a72',
      tash: {
        kind: 'conifer',
        rows: 3,
        n: 19,
        w: 0.36,
        y: -0.235,
        droop: 0.11,
        size: 0.088,
        tint: '#3f7d5c',
      },
    },
  },
  lagoon: {
    id: 'lagoon',
    name: 'Lagoon',
    title: 'Lagoon',
    colour: '#7df3ee',
    scale: 1.12,
    home: [25, 1.5, 17],
    preset: 'isle',
    params: {
      ...shared,
      seed: 777777,
      seaLevel: 0.3,
      cDeep: '#1459ae',
      cShallow: '#43ffe2',
      cSand: '#ffe7bb',
      cGrass: '#ffdcb0',
      cloudCoverage: 0,
      cloudAltitude: 0.15,
      houses: 0,
      trees: 0.8,
      oceanGlow: 0.18,
    },
    skin: { temp: 0.62, moist: 0.31, bump: 0.35, tint: '#ffdca6', freckles: 0.8 },
    hair: { temp: 0.8, moist: 0.8, line: 0.52, land: 0 },
    face: {
      land: 0.09,
      plate: { w: 0.6, h: 0.62, y: -0.06 },
      eye: {
        x: 0.28,
        y: 0.12,
        r: 0.176,
        sink: 0.3,
        iris: '#1470b8',
        iris2: '#5ff0e4',
        size: 0.66,
        rest: 0.66,
        lash: 'kelp',
      },
      brow: { kind: 'kelp', n: 13, y: 0.29, w: 0.15, arc: 0.05, size: 0.062, tint: '#1f8a6a' },
      nose: { y: -0.08, r: 0.09, h: 0.06, wide: 0.95 },
      mouth: { y: -0.35, w: 0.18, lip: 0.028, tint: '#ff7f7a', teeth: 0, tongue: '#f28a9a' },
      cheek: { x: 0.43, y: -0.16, r: 0.14, h: 0.03 },
      blush: '#ff8fa0',
    },
  },
  honey: {
    id: 'honey',
    name: 'Honey',
    title: 'Honeyvale',
    colour: '#ffc65c',
    scale: 1.25,
    home: [-26, -1, 20],
    preset: 'dune',
    params: {
      ...shared,
      seed: 4242,
      size: 0.05,
      heightScale: 0.055,
      seaLevel: -0.42,
      terraces: 0.25,
      craters: 0,
      cDesert: '#eda850',
      cGrass: '#a6d64e',
      cForest: '#4fae3e',
      cJungle: '#3f9f3c',
      cSavanna: '#d8b04e',
      cSand: '#ffd890',
      cRock: '#b05f3c',
      cloudStyle: 'puffs',
      cloudCoverage: 0,
      cloudAltitude: 0.15,
      atmoHeight: 0.22,
      cSky: '#ff9f6a',
      trees: 0.7,
      rocks: 0.6,
      houses: 0,
    },
    skin: { temp: 0.8, moist: 0.07 },
    hair: { temp: 0.8, moist: 0.1, line: 0.54, land: 0 },
    face: {
      land: 0.5,
      plate: { w: 0.6, h: 0.64, y: -0.06 },
      eye: {
        x: 0.27,
        y: 0.12,
        r: 0.17,
        sink: 0.3,
        iris: '#5b3a14',
        iris2: '#ffb52e',
        size: 0.62,
        rest: 0.72,
        lash: 'palm',
      },
      brow: { kind: 'cactus', n: 8, y: 0.29, w: 0.15, arc: 0.07, size: 0.045, tint: '#5e9a3c' },
      nose: { y: -0.075, r: 0.09, h: 0.075, wide: 1 },
      mouth: { y: -0.36, w: 0.235, lip: 0.037, tint: '#d8432f', teeth: 8, tongue: '#e0606a' },
      cheek: { x: 0.44, y: -0.15, r: 0.15, h: 0.042 },
      blush: '#ff6d4a',
    },
  },
  frost: {
    id: 'frost',
    name: 'Frost',
    title: 'Frostholm',
    colour: '#bfe6ff',
    scale: 1.5,
    home: [-50, 3, -42],
    preset: 'snowglobe',
    params: {
      ...shared,
      seed: 2412,
      cDeep: '#2561be',
      cloudCoverage: 0,
      cloudAltitude: 0.15,
      houses: 0,
      trees: 0.7,
      aurora: 0.9,
      seaLevel: 0,
      sunIntensity: 1.12,
      cSnow: '#dfeaf6',
    },
    skin: { temp: 0.42, moist: 0.35, tint: '#e4ebfb' },
    hair: { temp: 0.36, moist: 0.75, line: 0.5, land: 1 },
    face: {
      land: 0.3,
      plate: { w: 0.64, h: 0.66, y: -0.07 },
      eye: {
        x: 0.25,
        y: 0.12,
        r: 0.135,
        sink: 0.34,
        iris: '#23527c',
        iris2: '#9fdcff',
        size: 0.66,
        rest: 0.6,
      },
      brow: { kind: 'rock', n: 9, y: 0.215, w: 0.19, arc: 0.0, size: 0.12, tint: '#5d7ea6' },
      nose: { y: -0.08, r: 0.15, h: 0.12, wide: 1.15 },
      mouth: { y: -0.4, w: 0.29, lip: 0.024, tint: null, teeth: 6, tongue: '#c86a86' },
      cheek: { x: 0.47, y: -0.2, r: 0.16, h: 0.03 },
      blush: '#ff9fb0',
      beard: { kind: 'icicle', n: 19, size: 0.13, tint: '#d9f1ff' },
    },
  },
  rose: {
    id: 'rose',
    name: 'Rose',
    title: 'Rosewood',
    colour: '#ff9fc6',
    scale: 0.92,
    home: [34, -2, -25],
    preset: 'pocket',
    params: {
      ...shared,
      sunIntensity: 1.22,
      atmoDensity: 0.62,
      seed: 44109,
      cSky: '#ffa3c2',
      cJungle: '#dc3b8c',
      cForest: '#f86b9c',
      cGrass: '#f9b7b0',
      cTaiga: '#af4888',
      cSavanna: '#e695b1',
      cDeep: '#4f4aa0',
      cSand: '#ffe3dc',
      cloudCoverage: 0,
      cloudAltitude: 0.15,
      houses: 0,
      trees: 0.95,
    },
    skin: { temp: 0.56, moist: 0.3 },
    hair: { temp: 0.57, moist: 0.72, line: 0.46, land: 1 },
    face: {
      land: 0.17,
      plate: { w: 0.6, h: 0.62, y: -0.06 },
      eye: {
        x: 0.27,
        y: 0.12,
        r: 0.18,
        sink: 0.3,
        iris: '#5a2a82',
        iris2: '#e58cff',
        size: 0.66,
        rest: 0.88,
        lash: 'blossom',
      },
      brow: { kind: 'blossom', n: 8, y: 0.31, w: 0.14, arc: 0.06, size: 0.04, tint: '#c2408a' },
      nose: { y: -0.08, r: 0.07, h: 0.05, wide: 0.95 },
      mouth: { y: -0.33, w: 0.145, lip: 0.031, tint: '#e0336c', teeth: 6, tongue: '#f0708c' },
      cheek: { x: 0.42, y: -0.15, r: 0.13, h: 0.03 },
      blush: '#ff4f8b',
    },
  },
  mo: {
    id: 'mo',
    name: 'Maureen',
    title: 'Head Office',
    colour: '#ffd9a0',
    scale: 0.42,
    home: [62, 4, -78],
    preset: 'luna',
    params: {
      ...shared,
      seed: 6,
      size: 0,
      heightScale: 0.05,
      liquid: 'none',
      seaLevel: -0.6,
      craters: 0.42,
      atmoDensity: 0,
      cloudCoverage: 0,
      trees: 0,
      rocks: 0.5,
      houses: 0,
      cTundra: '#a59c94',
      cTaiga: '#a59c94',
      cGrass: '#b4aaa0',
      cForest: '#a79d95',
      cDesert: '#b8ada2',
      cSavanna: '#b1a79c',
      cJungle: '#a59c94',
      cRock: '#857c78',
      cSand: '#c0b5aa',
    },
    skin: { temp: 0.6, moist: 0.3 },
    hair: { temp: 0.6, moist: 0.3, line: 0.6, land: 0 },
    face: {
      land: 0.5,
      plate: { w: 0.62, h: 0.62, y: -0.05 },
      eye: { x: 0.27, y: 0.1, r: 0.2, sink: 0.26, iris: '#5e3b28', iris2: '#c98d58', size: 0.62, rest: 0.9 },
      brow: { kind: 'rock', n: 6, y: 0.33, w: 0.13, arc: 0.03, size: 0.05, tint: '#6d625f' },
      nose: { y: -0.1, r: 0.08, h: 0.05, wide: 1 },
      mouth: { y: -0.34, w: 0.17, lip: 0.024, tint: '#a2645a', teeth: 4, tongue: '#d8747e' },
      cheek: { x: 0.44, y: -0.16, r: 0.14, h: 0.03 },
      blush: '#ff9a86',
    },
  },
  // Not on the map, because she is where the map gets its light from.
  aurora: {
    id: 'aurora',
    name: 'Aurora',
    title: 'Aurora',
    colour: '#ffe98a',
    scale: 4.6,
    home: [0, 0, 0],
    preset: 'luna',
    params: {
      ...shared,
      seed: 9,
      size: 0,
      heightScale: 0.02,
      liquid: 'none',
      seaLevel: -0.6,
      craters: 0,
      mountainHeight: 0.05,
      roughness: 0.2,
      atmoDensity: 0,
      cloudCoverage: 0,
      trees: 0,
      rocks: 0,
      houses: 0,
    },
    skin: { temp: 0.6, moist: 0.3 },
    hair: { temp: 0.6, moist: 0.3, line: 0.6, land: 0 },
    face: {
      land: 0.5,
      plate: { w: 0.66, h: 0.68, y: -0.05 },
      eye: {
        x: 0.27,
        y: 0.1,
        r: 0.178,
        sink: 0.3,
        iris: '#a8440c',
        iris2: '#ffc648',
        size: 0.68,
        rest: 0.8,
        lash: 'flame',
      },
      brow: { kind: 'flame', n: 11, y: 0.315, w: 0.18, arc: 0.055, size: 0.135, tint: '#ff7a1c' },
      nose: { y: -0.09, r: 0.11, h: 0.1, wide: 1.02 },
      mouth: { y: -0.375, w: 0.21, lip: 0.028, tint: '#b81606', teeth: 0, tongue: '#ff7a5c' },
      cheek: { x: 0.45, y: -0.17, r: 0.16, h: 0.04 },
      blush: '#ff3c28',
    },
  },
}
