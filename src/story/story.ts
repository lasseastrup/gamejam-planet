/** The whole evening, in order. */
import type { Flotsam } from '../play/flotsam'
import type { Folk } from '../play/folk'
import type { Old } from '../ui/old'
import type { Director } from './director'
import { bram } from './bram'
import { opening } from './opening'
import type { Beat } from './runner'

export interface Company {
  old: Old | null
  flotsam: Flotsam
  folk: Folk
}
export function* story(d: Director, c: Company): Beat {
  if (!d.game.save.chapter) yield opening(d, c.old!, c.flotsam)
  yield bram(d)
}
