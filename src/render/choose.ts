/** Which picture to start with. */
import { writeSave, type Save } from '../core/save.ts'
import { guessTier } from './guess.ts'
import { rank, tierNames, tierOf, type Tier, type TierName } from './tiers.ts'

export interface Choice {
  save: Save
  /** What was asked for. */
  wish: TierName | 'auto'
  tier: Tier
  /** What somebody was thrown out for last time, if they were. */
  fell: TierName | null
}

/** Somebody fell over carrying this much. Less from now on, and we choose it, whatever they said. */
export function lighter(save: Save, than: TierName) {
  const less = tierNames[Math.max(0, rank(than) - 1)]
  if (!save.rated || rank(save.rated) > rank(less)) save.rated = less
  save.options.tier = 'auto'
}

/** As much as this computer can manage, going by what happened last time. */
function best({ rated }: Save): TierName {
  const probe = document.createElement('canvas').getContext('webgl2', { powerPreference: 'high-performance' })
  if (!probe) return 'A'
  const guess = guessTier(probe)
  probe.getExtension('WEBGL_lose_context')?.loseContext()
  return rated && rank(rated) < rank(guess) ? rated : guess
}

/** `fell` is how the last visit ended. `asked` is what the address says, which goes before what the settings say. */
export function choose(save: Save, fell: TierName | null, asked?: string | null): Choice {
  if (fell) {
    lighter(save, fell)
    save.fell = { ...save.fell, [fell]: (save.fell?.[fell] ?? 0) + 1 }
    writeSave(save)
  }
  const known = (t?: string | null): t is TierName => tierNames.includes(t as TierName)
  const wish =
    known(asked) && !(fell && rank(asked) >= rank(fell))
      ? asked
      : known(save.options.tier)
        ? save.options.tier
        : 'auto'
  return { save, wish, tier: tierOf(wish === 'auto' ? best(save) : wish), fell }
}
