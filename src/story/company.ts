/** Everybody the story can call on, and how each world is found when you get there. */
import { Flotsam } from '../play/flotsam'
import { Folk } from '../play/folk'
import { slowly } from '../core/slowly'
import type { Game } from '../game'
import { lamp, Life } from '../play/life'
import type { Place } from '../play/place'
import { stock } from '../play/models'
import { Rain } from '../play/rain'
import { bubbleGeometry, bubbleMaterial } from '../play/thing'
import { Tide } from '../play/tide'
import { Fleet } from '../render/fleet'
import { furniture, Office, type Card } from '../render/office'
import { Outside } from '../render/outside'
import { Aurora } from '../render/aurora'
import { Button } from '../render/button'
import { decal } from '../render/decal'
import { Cosy, Ice } from '../render/ice'
import { Beacon, Mark } from '../render/mark'
import { toyMaterial } from '../render/toy'
import type { Old } from '../ui/old'
import { Group, Mesh, Vector3, type BufferGeometry } from 'three'
import { cast, PLANETS } from '../world/cast'
import { aside, loadWorld } from '../world/load'
import type { Director } from './director'
import type { Evening } from './free'
import { PROPER, wear } from './frost'
import type { Row } from './line'
import { Beep } from './beep'
import { Manners } from './manners'
import { cutting } from './title'

const v = new Vector3(),
  w = new Vector3()
const breathe = () => new Promise((r) => setTimeout(r, 24))

export class Company {
  old: Old | null = null
  readonly flotsam: Flotsam
  readonly folk: Folk
  readonly life: Life
  readonly manners: Manners
  readonly beep: Beep
  tide!: Tide
  rain!: Rain
  office!: Office
  row: Row | null = null
  /** Once there is nothing left to do. */
  evening: Evening | null = null
  onEvening: ((e: Evening) => void) | null = null
  /** When it is over for somebody who was only looking. */
  onOver: (() => void) | null = null
  /** Somebody has just been to the other pocket. */
  back = false

  constructor(
    readonly game: Game,
    readonly d: Director,
  ) {
    this.flotsam = new Flotsam(game)
    this.folk = new Folk(game)
    this.life = new Life(game)
    this.life.hush = () => d.talk.scene > 0
    this.manners = new Manners(d)
    this.beep = new Beep(d)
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
        if (flag('bighat')) wear(p, PROPER, true)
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
    if (p.id === 'mo') {
      this.office = new Office(p.living, this.game.tier, this.premises)
      this.game.parts.add({ update: (_, time) => this.office.update(time) })
      p.living.view.root.visible = false
      p.hold = 0.42
      p.living.phase = 0.42
      f.snap('sleepy')
    }
    this.folk.settle(p)
  }
  /** Everybody who was ever sent, parked behind Head Office. */
  get fleet() {
    const all = this.crew()
    if (!all.mesh.parent) this.game.stage.scene.add(all.mesh, all.beams)
    return all
  }
  private boats: Fleet | null = null
  private crew() {
    if (this.boats) return this.boats
    const at = v.set(...cast.mo.home)
    const back = at.clone().normalize()
    return (this.boats = new Fleet(
      this.game.sew().light,
      this.game.tier,
      at
        .clone()
        .addScaledVector(back, 2.1)
        .add(w.set(0, -0.85, 0)),
      back,
    ))
  }

  /** Hang up everybody's pictures, in the order they happened, left to right. */
  peg() {
    const rest = this.game.album.list
    const at = rest.findIndex((s) => s.id === 'w5')
    const last = at < 0 ? null : rest.splice(at, 1)[0]
    // There is only so much string. These would mind it least.
    for (const id of 'h5 n4 whales f8 note z2 w13 s5 d19 r16 l5 band friends l14 top a7'.split(' ')) {
      const i = rest.findIndex((s) => s.id === id)
      if (i >= 0 && rest.length > (last ? 10 : 11)) rest.splice(i, 1)
    }
    const list: Card[] = []
    const first = -Math.floor((rest.length - (last ? 1 : 0)) / 2)
    // Slot nought is in the middle of her forehead.
    rest.forEach((s, i) => {
      let k = first + i
      if (last && k >= 0) k++
      list[k < 0 ? -k * 2 - 1 : k * 2] = s
    })
    if (last) list[0] = last
    return this.office.hang(list)
  }

  private made: Promise<{ her: Aurora; button: Button }> | null = null
  /** Somebody who does not come on until the very end can spend a while in make-up. */
  private makeup() {
    return (this.made ??= (async () => {
      const g = this.game
      const her = new Aurora(await loadWorld('aurora', g.tier), g.tier)
      await breathe()
      return { her, button: new Button(g.sew().light) }
    })())
  }
  private dozing: Promise<void> | null = null
  /** Give the sun a face. Nobody has ever seen it. */
  aurora() {
    return (this.dozing ??= (async () => {
      const g = this.game
      const { her, button } = await this.makeup()
      g.stage.scene.add(her.view.root, ...button.parts)
      for (const p of button.parts) p.visible = false
      g.sun.rouse(her, button)
    })())
  }

  /** What is on the other side of the lining. */
  out: Outside | null = null
  private set: Promise<Outside> | null = null
  /** Most of it stands about, and can be put up long before anybody comes on. */
  private scenery() {
    return (this.set ??= (async () => {
      const o = new Outside(this.game.tier)
      await slowly(o.build(this.game.places.get('bram')!.living.data))
      return o
    })())
  }
  private beyond: Promise<void> | null = null
  outside() {
    return (this.beyond ??= (async () => {
      const g = this.game
      const o = await this.scenery()
      await slowly(o.dress(g.save.colour ?? g.saucer.colour))
      g.stage.scene.add(o.group, o.home.view.root)
      g.stage.posing.add(o.others.look)
      await g.stage.introduce(o.giant.group)
      await g.stage.warm(o.group)
      await g.stage.warm(o.home.view.root)
      g.stage.addAir(o.home.view)
      g.parts.add({ update: (dt, time) => o.update(dt, time, g.stage.height) })
      this.out = o
    })())
  }

  /** Everything in the office, ready to be carried in. */
  private premises?: BufferGeometry
  /**
   * Make whatever takes a while, while somebody is still looking for the button. The other worlds are made off to one
   * side; the rest goes a few milliseconds at a time. Later on there will be something to watch.
   */
  async beforehand() {
    void this.summon()
    const { game, d } = this
    if (!game.save.chapter) await slowly(cutting())
    await slowly(stock())
    await slowly(game.sewing)
    if (d.ui) await slowly(d.ui.studio.album())
    await this.rehearse()
  }
  /** One of everything that turns up later on. The painters never forget, as long as somebody keeps these. */
  private readonly sketches = new Group()
  /**
   * Show them to the painters now. Some of it takes them a moment, and it would be a pity to find that out in the
   * best bit.
   */
  private async rehearse() {
    await this.summon()
    const { stage, places, tier } = this.game
    const bram = places.get('bram')!,
      frost = places.get('frost')!
    const late = aside() ? await this.makeup() : null
    const paints = this.sketches
    await slowly(
      (function* (c: Company) {
        yield paints.add(decal(bram, new Vector3(0, 1, 0), 0.05, () => {}))
        yield paints.add(
          new Mesh(bubbleGeometry, bubbleMaterial(bram)),
          new Beacon(),
          new Mark(1),
          new Cosy(1, 2),
        )
        const frozen = toyMaterial(bram.living.view.uniforms, tier.defines, { doubleSide: true, ghost: true })
        yield paints.add(new Mesh(bubbleGeometry, frozen), lamp(bram))
        yield paints.add(new Ice(frost.living.view, tier.defines))
        yield c.crew()
      })(this),
    )
    const { mesh, beams } = this.crew()
    const set = await this.scenery()
    for (const o of [
      paints,
      places.get('mo')!.living.view.root,
      this.game.sew().group,
      mesh,
      beams,
      ...(late ? [late.her.view.root, ...late.button.parts] : []),
      set.group,
      set.home.view.root,
    ]) {
      await stage.introduce(o)
      await breathe()
    }
  }

  private coming: Promise<void> | null = null
  /** Make the rest of the neighbourhood while nobody is looking. */
  summon() {
    return (this.coming ??= (async () => {
      for (const id of PLANETS)
        if (!this.game.places.has(id))
          this.furnish(
            await this.game.bring(id, async (data) => {
              if (id === 'mo') this.premises = await slowly(furniture(data))
            }),
          )
    })())
  }
}
