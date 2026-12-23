/** Picture quality, from A to AAAAA. */
import { held } from '../core/device.ts'
import type { QualityDefines } from '../tinyplanet/render/quality'

export type TierName = 'A' | 'AA' | 'AAA' | 'AAAA' | 'AAAAA'
export interface Tier {
  name: TierName
  blurb: string
  /** Upper limit; the real resolution follows the frame rate. */
  pixelRatio: number
  /** And never more than this many million pixels, however big the screen. */
  most: number
  msaa: number
  atmoSteps: number
  /** Ground mesh detail of the world you are on, and of the others. */
  frequency: number
  far: number
  props: number
  grass: number
  shadow: number
  /** How wide each of the six pictures round us is, and how many stars hang in front of them. */
  sky: number
  stars: number
  ao: number
  dof: number
  shafts: number
  /** How big a crowd is, whatever it is a crowd of. */
  crowd: TierName
  defines: QualityDefines
}

const d = (SUN_STEPS: number, SUN_SHADOWS: number): QualityDefines => ({
  SUN_STEPS,
  CLOUD_OCTAVES: 3,
  SHADOW_OCTAVES: 2,
  CLOUD_SHADOWS: 0,
  SUN_SHADOWS,
})

export const tiers: Record<TierName, Tier> = {
  A: { name: 'A', blurb: 'Runs on a potato. The potato is happy.', pixelRatio: 0.8, most: Infinity, msaa: 0, atmoSteps: 6, frequency: 64, far: 40, props: 1080, grass: 0, shadow: 0, sky: 512, stars: 3000, ao: 0, dof: 0, shafts: 0, crowd: 'A', defines: d(3, 0) },
  AA: { name: 'AA', blurb: 'Laptops, trains, laps.', pixelRatio: 1, most: Infinity, msaa: 2, atmoSteps: 8, frequency: 96, far: 56, props: 1500, grass: 24000, shadow: 1024, sky: 768, stars: 5000, ao: 0, dof: 0, shafts: 1, crowd: 'AA', defines: d(3, 1) },
  AAA: { name: 'AAA', blurb: 'What big games call big.', pixelRatio: 1.5, most: Infinity, msaa: 4, atmoSteps: 10, frequency: 128, far: 72, props: 2300, grass: 70000, shadow: 2048, sky: 1024, stars: 7000, ao: 8, dof: 48, shafts: 1, crowd: 'AAA', defines: d(4, 1) },
  AAAA: { name: 'AAAA', blurb: 'Every blade of grass has a name.', pixelRatio: 2, most: Infinity, msaa: 4, atmoSteps: 14, frequency: 160, far: 96, props: 3000, grass: 160000, shadow: 4096, sky: 2048, stars: 9000, ao: 12, dof: 72, shafts: 1, crowd: 'AAAA', defines: d(5, 1) },
  AAAAA: { name: 'AAAAA', blurb: 'For people with crazy computers.', pixelRatio: 3, most: Infinity, msaa: 8, atmoSteps: 20, frequency: 208, far: 128, props: 3600, grass: 360000, shadow: 8192, sky: 4096, stars: 12000, ao: 16, dof: 160, shafts: 1, crowd: 'AAAAA', defines: d(6, 1) },
} // prettier-ignore
export const tierNames = Object.keys(tiers) as TierName[]
/** How far up the list it is. */
export const rank = (name: TierName) => tierNames.indexOf(name)

/**
 * In the hand, the heaviest things stay at home. Nobody can tell on a screen that size, and a phone closes whatever takes up too
 * much room: a full AAAAA is nearly two gigabytes, most of it sky and shadow. Here it has to be a fifth of that.
 */
const light: Partial<Record<TierName, Partial<Tier>>> = {
  AAAA: { frequency: 128, shadow: 2048, sky: 1024 },
  AAAAA: {
    ...tiers.AAAA,
    name: 'AAAAA',
    blurb: tiers.AAAAA.blurb,
    frequency: 128,
    sky: 1024,
    stars: 12000,
    ao: 16,
    dof: 96,
  },
}
/** What goes by that name here. */
export const tierOf = (name: TierName, small = held()): Tier =>
  small ? { ...tiers[name], ...light[name], most: 3.2 } : tiers[name]
