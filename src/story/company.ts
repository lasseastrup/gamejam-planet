/** Everybody the story can call on, and how each world is found when you get there. */
import { Flotsam } from '../play/flotsam'
import { Folk } from '../play/folk'
import type { Game } from '../game'
import { Life } from '../play/life'
import type { Place } from '../play/place'
import { Rain } from '../play/rain'
import { Tide } from '../play/tide'
import type { Old } from '../ui/old'
import { PLANETS } from '../world/cast'
import type { Director } from './director'
import { Manners } from './manners'

export class Company {
  old: Old | null = null
  readonly flotsam: Flotsam
  readonly folk: Folk
  readonly life: Life
  readonly manners: Manners
  tide!: Tide
  rain!: Rain

  constructor(
    readonly game: Game,
    readonly d: Director,
  ) {
    this.flotsam = new Flotsam(game)
    this.folk = new Folk(game)
    this.life = new Life(game)
    this.life.hush = () => d.talk.scene > 0
    this.manners = new Manners(d)
  }

  /** A world has just been made. Put everything where it was. */
  furnish(p: Place) {
    const { save } = this.game
    const flag = (k: string) => !!save.flags[k]
    const f = p.living.face
    p.restore(save.things[p.id], save.taken[p.id])
    if (p.id === 'bram') {
      p.wild('sheep', [[1.25, 0.2], [2.3, -0.15], [-1.7, 0.25], [-2.35, -0.2]]) // prettier-ignore
      p.wild('cow', [[1.55, -0.2], [-1.3, -0.25], [2.6, 0.5]]) // prettier-ignore
      this.life.overcast(p)
      if (flag('lid')) this.manners.up.add('bram')
    }
    if (p.id === 'lagoon') {
      this.tide = new Tide(this.game, p)
      p.wild('shell', [[0.95, -0.35], [-1.1, 0.35], [1.8, 0.1], [-2, -0.3]]) // prettier-ignore
      p.wild('fish', [[1.3, 0.2], [-1.5, -0.1]]) // prettier-ignore
      p.wild('rock', [[0.85, 0.42], [-0.9, -0.3]]) // prettier-ignore
      if (flag('air')) {
        this.manners.up.add('lagoon')
        this.life.stocked.add('lagoon')
      } else {
        f.snap('asleep')
        f.asleep = true
      }
    }
    if (p.id === 'honey') {
      this.rain = new Rain(this.game, p)
      p.wild('camel', [[1.2, 0.1], [-1.4, 0.3]]) // prettier-ignore
      p.wild('royalhive', [[0.98, -0.32]]) // prettier-ignore
      if (flag('sip')) this.manners.up.add('honey')
      else f.snap('sleepy')
    }
    if (p.id === 'frost') {
      if (flag('warm')) {
        this.manners.up.add('frost')
        this.life.stocked.add('frost')
      } else {
        f.snap('cross')
        f.asleep = true
      }
    }
    if (p.id === 'rose') {
      p.wild('swan', [[1.2, 0.05], [-1.4, 0.2]]) // prettier-ignore
      p.wild('butterfly', [[0.8, 0.5], [-0.9, 0.45], [2.2, 0.2]]) // prettier-ignore
      p.wild('gramophone', [[-1.05, -0.3]])
      if (flag('peek')) this.manners.up.add('rose')
      else {
        f.snap('asleep')
        f.asleep = true
      }
      if (flag('gifts')) this.life.stocked.add('rose')
    }
    this.folk.settle(p)
  }

  private coming: Promise<void> | null = null
  /** Make the rest of the neighbourhood while nobody is looking. */
  summon() {
    return (this.coming ??= (async () => {
      for (const id of PLANETS) if (!this.game.places.has(id)) this.furnish(await this.game.bring(id))
    })())
  }
}
