/** Getting from one world to the next. */
import type { PlanetId } from '../world/cast'
import type { Company } from './company'
import type { Director } from './director'
import type { Who } from './lines'
import { race, type Beat } from './runner'

/** Open the map, and wait for the player to turn up somewhere. */
export function* travel(
  d: Director,
  c: Company,
  to: PlanetId,
  o: { who: Who; text: string; first?: boolean; hints?: string[] },
): Beat {
  const g = d.game
  void c
  // They may still be putting themselves together.
  yield () => g.places.has(to)
  const p = d.place(to)
  g.rig.overview = true
  d.ui?.show('map', 'guide', 'photo', 'options')
  d.open.add(to)
  if (g.place === p) return
  if (d.flag('been-' + to)) {
    // Picking up where they left off.
    g.visit(p)
    yield () => g.place === p && !g.rig.travelling
    if (to !== 'mo') d.music(to, 0.3)
    return
  }
  let looked = false
  const off = g.on('zoom', ({ far }) => {
    if (far) looked = true
  })
  const glow = d.ui?.buttons.map
  glow?.classList.add('want')
  yield race(
    d.ask({
      who: o.who,
      text: o.text,
      done: () => g.place === p,
      hints: o.hints ?? [
        'Scroll out, or press M, to see the neighbourhood.',
        `Then point at ${p.living.who.title}, and click.`,
      ],
      spot: () => (g.rig.far > 0.5 ? p.position.clone() : null),
      solve: () => {
        if (!g.rig.isWide && !g.rig.travelling) g.rig.stepBack()
        else if (g.rig.far > 0.98 && (looked || !o.first) && !d.talk.now) g.visit(p)
      },
    }),
    (function* (): Beat {
      yield () => looked
      glow?.classList.remove('want')
      if (o.first && !d.flag('map')) {
        d.mark('map')
        d.music('space', 0.5)
        yield 0.7
        yield d.say('z11')
      }
      yield () => false
    })(),
  )
  off()
  glow?.classList.remove('want')
  d.mark('been-' + to)
  yield () => !g.rig.travelling
}
