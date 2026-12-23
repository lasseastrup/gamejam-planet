/**
 * Phones throw out whoever takes up too much room, and they tell nobody: not even the page. So everybody says hello when
 * they come in and goodbye when they leave, and whoever never said goodbye was thrown out.
 */
import { tierNames, type TierName } from '../render/tiers.ts'

const KEY = 'pocket-industries-2-here'
/** How often somebody who is here says so, in milliseconds. */
const BEAT = 2000

export interface Here {
  /** The picture they brought. */
  tier: TierName
  /** Which tab they are in. */
  tab: string
  /** When they came in, and when they were last seen. */
  since: number
  seen: number
}

/** Whether that is somebody who was thrown out, now that they are gone. */
export function thrownOut({ since, seen }: Here, now: number) {
  // They had hardly come in, or they came straight back. Anybody else may just have had a power cut.
  return seen - since < SOON || now - seen < SOON
}
const SOON = 180000

/** Each tab has a name of its own, and keeps it, whatever happens to the page. */
function tab() {
  try {
    return (sessionStorage[KEY] ??= Math.random().toString(36).slice(2)) as string
  } catch {
    return ''
  }
}
function read() {
  try {
    const note = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Here | null
    return note && tierNames.includes(note.tier) ? note : null
  } catch {
    return null
  }
}

/** How the last visit ended: the picture somebody was thrown out for, or nothing if all was well. */
export async function lastVisit(): Promise<TierName | null> {
  const note = read()
  if (!note) return null
  // A moment ago, and not in here? They may well be in another window. Then they will move.
  if (note.tab !== tab() && Date.now() - note.seen < BEAT * 2) {
    await new Promise((r) => setTimeout(r, BEAT * 1.15))
    if (read()?.seen !== note.seen) return null
  }
  return thrownOut(note, Date.now()) ? note.tier : null
}

/** From here on somebody is in, until they say goodbye. Whoever cannot be seen may be thrown out: that is only fair. */
export function hello(tier: TierName) {
  const now = Date.now()
  const note: Here = { tier, tab: tab(), since: now, seen: now }
  let left = false
  const here = () => {
    if (left || document.hidden) return
    note.seen = Date.now()
    try {
      localStorage.setItem(KEY, JSON.stringify(note))
    } catch {
      // Then nobody will ever know.
    }
  }
  const goodbye = () => {
    try {
      // Only for themselves. Somebody may still be in, in another window.
      if (read()?.tab === note.tab) localStorage.removeItem(KEY)
    } catch {
      // It was never there.
    }
  }
  here()
  setInterval(here, BEAT)
  document.addEventListener('visibilitychange', () => (document.hidden ? goodbye() : here()))
  addEventListener('pagehide', () => {
    left = true
    goodbye()
  })
  addEventListener('pageshow', () => {
    left = false
    here()
  })
}
