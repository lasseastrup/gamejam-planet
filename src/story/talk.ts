/** Speaking: one voice at a time, with lips, words and manners. */
import type { Game, Part } from '../game'
import type { Sound } from '../audio/sound'
import type { Through } from '../audio/engine'
import type { Face, Mood } from '../render/face'
import type { UI } from '../ui/ui'
import { lines, world, type Line, type Who } from './lines'
import type { Wait } from './runner'

interface Speaking {
  line: Line
  time: number
  voice: { time: () => number; over: boolean; stop: () => void } | null
  /** Give up on the recording after this long and just show the words. */
  patience: number
  tail: number
  loud: boolean
}
export interface How {
  through?: Through
  /** Quiet after the line, seconds. */
  tail?: number
  mood?: Mood
  gain?: number
}

export class Talk implements Part {
  now: Speaking | null = null
  /** Seconds since anybody said anything. */
  quiet = 9
  /** How everyone looks when nobody is talking. */
  readonly rest: Partial<Record<Who, Mood>> = {}
  private relax: Partial<Record<Who, number>> = {}
  private queue: string[] = []
  private heard = new Map<string, number>()
  private time = 0
  /** Chatter is off during scenes. */
  scene = 0
  /** Is Maureen still a voice on the radio? */
  radio = true
  /** Whether she can be heard at all. */
  onAir = true
  /** Under water, a long way off, enormous. */
  special: Partial<Record<Who, Through>> = {}

  constructor(
    readonly game: Game,
    readonly sound: Sound | null,
    readonly ui: UI | null,
  ) {
    game.parts.push(this)
  }

  face(who: Who): Face | null {
    if (who === 'M' && this.radio) return null
    const id = world[who]
    return (id && this.game.places.get(id)?.living.face) || null
  }
  private begin(id: string, how: How) {
    this.end(false)
    const line = lines[id]
    if (!line) throw new Error('No such line: ' + id)
    const now: Speaking = {
      line,
      time: 0,
      voice: null,
      patience: 1.2,
      tail: how.tail ?? 0.32,
      loud: !!this.sound?.ready,
    }
    this.now = now
    this.heard.set(id, this.time)
    const through =
      how.through ??
      this.special[line.who] ??
      (line.who === 'M' && this.radio ? 'radio' : line.who === 'G' ? 'giant' : 'plain')
    if (now.loud) {
      this.sound!.hush(true)
      void this.sound!.engine.say(id, through, how.gain ?? 1).then((v) => {
        if (this.now === now && now.time < now.patience) now.voice = v
        else v?.stop()
        if (!v) now.patience = 0
      })
    } else now.patience = 0
    const f = this.face(line.who)
    if (f) {
      f.express(how.mood ?? line.mood)
      f.speak(line.lips, () => this.clock)
      this.relax[line.who] = 0
    }
    this.ui?.speak(line, through)
    this.game.emit('line', { id })
  }
  /** Seconds since the first word, or less than nothing while the recording is still on its way. */
  get clock() {
    const n = this.now
    if (!n) return 99
    return n.voice ? n.voice.time() : n.time < n.patience ? -0.01 : n.time - n.patience
  }
  private end(relax = true) {
    const n = this.now
    if (!n) return
    this.now = null
    n.voice?.stop()
    if (n.loud) this.sound!.hush(false)
    this.face(n.line.who)?.speak(null)
    if (n.line.who === 'A') this.game.sun.u.uSing.value = 0
    if (relax) this.relax[n.line.who] = 1.1
    this.quiet = 0
    this.ui?.hush()
    this.game.emit('lineDone', { id: n.line.id })
  }

  /** Say something, however long it takes. */
  say(id: string, how: How = {}): Wait {
    let mine: Speaking | null = null
    return () => {
      if (!mine) {
        this.begin(id, how)
        mine = this.now
        return false
      }
      return this.now !== mine
    }
  }
  /** Mention something, if there is a lull. */
  chat(id: string, again = 90): boolean {
    if (this.now || this.scene > 0 || this.quiet < 3 || this.queue.length) return false
    const last = this.heard.get(id)
    if (last !== undefined && this.time - last < again) return false
    this.queue.push(id)
    return true
  }
  said(id: string) {
    return this.heard.has(id)
  }
  /** The player has read it already. */
  skip() {
    if (this.now && this.now.time > 0.25) this.end()
    else return false
    return true
  }
  hush() {
    this.queue.length = 0
    this.end()
  }

  update(dt: number) {
    this.time += dt
    if (!this.now) {
      this.quiet += dt
      const next = this.queue.shift()
      if (next) this.begin(next, {})
    }
    const n = this.now
    if (n) {
      n.time += dt
      const t = this.clock
      this.ui?.words(t, n.line)
      if (n.line.who === 'A') this.game.sun.u.uSing.value = mouth(n.line, t)
      if (t > n.line.time + n.tail || (n.voice?.over && t > n.line.time)) this.end()
    }
    for (const k of Object.keys(this.relax) as Who[]) {
      const left = this.relax[k]!
      if (!left) continue
      this.relax[k] = left - dt
      if (left - dt <= 0) {
        this.relax[k] = 0
        this.face(k)?.express(this.rest[k] ?? 'calm')
      }
    }
  }
}

/** How open a mouth is at a moment, for faces that are only drawn on. */
const mouth = (l: Line, t: number) => {
  let v = 0
  for (const [at, open] of l.lips) {
    if (at > t) break
    v = open
  }
  return v
}
