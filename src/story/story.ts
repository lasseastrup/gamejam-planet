/** The whole evening, in order. */
import type { Director } from './director'
import { bram } from './bram'
import type { Company } from './company'
import { lagoon } from './lagoon'
import { opening } from './opening'
import type { Beat } from './runner'
import { travel } from './travel'

export function* story(d: Director, c: Company): Beat {
  const g = d.game
  if (!g.save.chapter) yield opening(d, c.old!, c.flotsam)
  c.manners.up.add('bram')
  if (g.save.chapter === 'bram') {
    yield bram(d)
    d.chapter('lagoon')
  }
  if (g.save.chapter === 'lagoon') {
    yield travel(d, c, 'lagoon', { who: 'B', text: 'somebody to see if Lagoon is up', first: true })
    yield lagoon(d, c)
    d.chapter('honey')
  }
}
