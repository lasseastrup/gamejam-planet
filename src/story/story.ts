/** The whole evening, in order. */
import { map, pick } from './advice'
import type { Director } from './director'
import type { Company } from './company'
import { finale } from './finale'
import { free } from './free'
import { frost } from './frost'
import { honey } from './honey'
import { lagoon } from './lagoon'
import { line } from './line'
import { mo } from './mo'
import { opening } from './opening'
import { rose } from './rose'
import type { Beat } from './runner'
import type { Singer } from '../audio/theory'
import { PLANETS } from '../world/cast'
import { bram, joins } from './bram'
import { travel } from './travel'

/** Who has their part back, once these have happened. */
const remembered: [string, Singer, Singer][] = [['song', 'bram', 'bram'], ['lsong', 'lagoon', 'lagoon'], ['hsong', 'honey', 'honey'], ['fsong', 'frost', 'frost'], ['top', 'rose', 'rose']] // prettier-ignore

export function* story(d: Director, c: Company): Beat {
  const g = d.game
  for (const [flag, who, id] of remembered)
    if (d.flag(flag)) {
      joins(d, who)
      d.ui?.known.add(id)
    }
  // Closing the page is no reason for anything to be any different.
  for (const id of PLANETS) if (d.flag('been-' + id)) d.open.add(id)
  if (d.flag('sip')) d.talk.rest.H = 'smug'
  if (d.flag('warm')) d.talk.rest.F = 'calm'
  if (d.sound) {
    d.sound.score.whales = !!d.flag('whales')
    d.sound.score.brass = d.flag('jelly') ? 1 : 0
  }
  if (!g.save.chapter) yield opening(d, c.old!, c.flotsam)
  // Somebody coming back would like some music, too.
  else d.music('bram', 0.3)
  c.manners.up.add('bram')
  if (g.save.chapter === 'bram') {
    yield bram(d)
    d.chapter('lagoon')
  }
  if (g.save.chapter === 'lagoon') {
    yield travel(d, c, 'lagoon', { who: 'B', text: 'somebody to see if Lagoon is up', first: true })
    d.ui?.known.add('lagoon')
    yield lagoon(d, c)
    d.mark('lagoon')
    d.chapter('honey')
  }
  if (g.save.chapter === 'honey') {
    yield travel(d, c, 'honey', {
      who: 'L',
      text: 'to know who was loud',
      hints: [
        [
          'Somebody yellow. Scroll out, or press M.',
          'Somebody yellow. Pinch, or press the map button.',
          'Somebody yellow. Press B.',
        ],
        pick('Honeyvale'),
      ],
    })
    d.ui?.known.add('honey')
    yield honey(d, c)
    d.mark('honey')
    d.chapter('frost')
  }
  if (g.save.chapter === 'frost') {
    yield travel(d, c, 'frost', {
      who: 'H',
      text: 'the low one. He was never chatty',
      hints: ['He is a long way out, where it is cold.', map, pick('Frostholm')],
    })
    d.ui?.known.add('frost')
    yield frost(d, c)
    d.chapter('rose')
  }
  if (g.save.chapter === 'rose') {
    yield travel(d, c, 'rose', {
      who: 'F',
      text: 'miss Rose',
      hints: ['She is all in pink.', map, pick('Rosewood')],
    })
    d.ui?.known.add('rose')
    yield rose(d, c)
    d.mark('rose')
    d.chapter('line')
  }
  if (g.save.chapter === 'line') {
    yield line(d, c)
    d.chapter('mo')
  }
  if (g.save.chapter === 'mo') {
    yield mo(d, c)
    d.chapter('finale')
  }
  if (g.save.chapter === 'finale') {
    yield finale(d, c)
    d.chapter('free')
  }
  if (g.save.chapter !== 'free') return
  if (g.save.kept) c.onOver?.()
  else yield free(d, c)
}
