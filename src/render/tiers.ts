/** Picture quality, from A to AAAAA. */
import type { QualityDefines } from '../tinyplanet/render/quality'

export type TierName = 'A' | 'AA' | 'AAA' | 'AAAA' | 'AAAAA'
export interface Tier {
  name: TierName
  blurb: string
  /** Upper limit; the real resolution follows the frame rate. */
  pixelRatio: number
  msaa: number
  atmoSteps: number
  /** Ground mesh detail of the world you are on, and of the others. */
  frequency: number
  far: number
  props: number
  grass: number
  shadow: number
  ao: number
  dof: number
  shafts: number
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
  A: { name: 'A', blurb: 'Runs on a potato. The potato is happy.', pixelRatio: 0.8, msaa: 0, atmoSteps: 6, frequency: 64, far: 40, props: 900, grass: 0, shadow: 0, ao: 0, dof: 0, shafts: 0, defines: d(3, 0) },
  AA: { name: 'AA', blurb: 'Laptops, trains, laps.', pixelRatio: 1, msaa: 2, atmoSteps: 8, frequency: 96, far: 56, props: 1500, grass: 24000, shadow: 1024, ao: 0, dof: 0, shafts: 1, defines: d(3, 1) },
  AAA: { name: 'AAA', blurb: 'What big games call big.', pixelRatio: 1.5, msaa: 4, atmoSteps: 10, frequency: 128, far: 72, props: 2300, grass: 70000, shadow: 2048, ao: 8, dof: 48, shafts: 1, defines: d(4, 1) },
  AAAA: { name: 'AAAA', blurb: 'Every blade of grass has a name.', pixelRatio: 2, msaa: 4, atmoSteps: 14, frequency: 160, far: 96, props: 3000, grass: 160000, shadow: 4096, ao: 12, dof: 72, shafts: 1, defines: d(5, 1) },
  AAAAA: { name: 'AAAAA', blurb: 'For people with crazy computers.', pixelRatio: 3, msaa: 8, atmoSteps: 20, frequency: 208, far: 128, props: 3600, grass: 360000, shadow: 8192, ao: 16, dof: 160, shafts: 1, defines: d(6, 1) },
} // prettier-ignore
export const tierNames = Object.keys(tiers) as TierName[]
