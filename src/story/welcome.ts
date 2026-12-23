/** The front door, for anybody who has been here before. */
import * as T from 'three'
import { device } from '../core/device'
import { hash, wrap } from '../core/util'
import type { Save } from '../core/save'
import type { Part } from '../game'
import { burst } from '../play/effects'
import type { Place } from '../play/place'
import type { TierName } from '../render/tiers'
import { h } from '../ui/dom'
import { DAY, type Director } from './director'
import { Evening } from './free'
import { visiting } from './moments'
import { Title } from './title'

/** What had just happened. */
const last: Record<string, string> = {
  bram: 'Somebody has only just woken up.',
  lagoon: 'Bram thinks Lagoon might be awake.',
  honey: 'Somebody out there was very loud.',
  frost: 'Somebody out there has not said a word.',
  rose: 'Frost misses Rose.',
  line: 'Everybody is up.',
  mo: 'Somebody is still missing.',
  finale: 'It is nearly morning.',
  free: 'Good morning.',
}
const spent = (s: number) => {
  const m = Math.round(s / 60)
  if (m < 1) return 'less than a minute'
  if (m < 60) return m === 1 ? 'one minute' : `${m} minutes`
  const q = Math.floor(m / 60)
  return `${q === 1 ? 'one hour' : q + ' hours'}${m % 60 ? ` and ${m % 60} min` : ''}`
}
export function whereabouts(s: Save) {
  const found = new Set(s.found).size + s.mods.length + (s.met?.length ?? 0)
  return {
    last: visiting(s)?.form ?? last[s.chapter] ?? '',
    sum: [
      s.played > 30 ? `${spent(s.played)} on the job` : '',
      s.chapter === 'free' ? `${found} of ${Evening.total} found` : '',
    ]
      .filter(Boolean)
      .join(' · '),
  }
}

const v = new T.Vector3()
/** Low G to high G, without a wrong note in it. */
const scale = [55, 57, 59, 62, 64, 67, 69, 71, 74, 76, 79, 81, 83, 86, 88, 91]

export class Welcome implements Part {
  readonly title: Title
  private readonly was = new T.Vector2()
  private idle = 0
  private on = -1
  private doze = 0
  private snore = 0
  private before
  private band = false
  private off: (() => void) | null = null
  /** Everybody else, waiting round the corner until the door is open. */
  private readonly round = new Set<Place>()
  private readonly press = () => {
    this.idle = 0
    void this.listen().then(() => {
      if (!this.band && !this.off) this.d.music('bram', 0.2)
      this.band = true
      if (this.on >= 0) this.ring(this.on, 0.34)
    })
    const { pointer } = this.d.game.input
    if (this.title.touch(pointer, this.was.set(0, 0), true) < 0) this.boop()
  }

  /** `listen` lets the sound out, which may only be done by a finger. */
  constructor(
    private readonly d: Director,
    private readonly listen: () => Promise<void>,
  ) {
    const g = d.game,
      p = d.place('bram'),
      f = p.living.face
    this.before = { hold: p.hold, looking: f.looking }
    p.hold = p.living.phase = DAY
    g.rig.locked = true
    this.title = new Title(g, d.sound, g.save.colour)
    this.title.layout = (aspect) =>
      aspect > 1.15 ? { x: -0.46 * aspect, y: 0.12, size: Math.min(0.37 * aspect, 0.86) } : null
    this.pose()
    this.title.hang()
    f.snap('happy')
    f.looking = true
    this.was.copy(g.input.pointer)
    g.input.el.addEventListener('pointerdown', this.press)
    g.parts.add(this)
  }
  private pose() {
    const { rig, stage } = this.d.game
    const { aspect } = stage.camera,
      wide = aspect > 1.15
    rig.cut({ yaw: wide ? 0.3 : 0, pitch: 0.05, roll: 0, dist: wide ? 4.05 * Math.max(1, 1.72 / aspect) : 4.3, aim: [0, 0, 0], fov: 38, shift: wide ? [0.45, -0.03] : [0, -0.12], aperture: 0.16 }) // prettier-ignore
  }

  update(dt: number) {
    const g = this.d.game,
      p = this.d.place('bram'),
      f = p.living.face,
      cam = g.stage.camera,
      at = g.input.pointer
    if (this.off) {
      if (g.song.leap) return
      g.parts.delete(this)
      p.hold = this.before.hold
      for (const q of this.round) q.living.view.root.visible = true
      return this.off()
    }
    for (const q of g.places.values())
      if (q !== p && q.living.view.root.visible) {
        q.living.view.root.visible = false
        this.round.add(q)
      }
    this.pose()
    // Whatever you are pointing at must be interesting.
    f.lookAt.copy(v.set(at.x, at.y, 0.5).unproject(cam).sub(cam.position).setLength(cam.position.distanceTo(p.position) * 0.55).add(cam.position)) // prettier-ignore
    const by = this.was.sub(at).negate()
    if (by.lengthSq() > 1e-7) {
      this.idle = 0
      const n = this.title.touch(at, by, false)
      if (n !== this.on && n >= 0) this.ring(n, 0.12)
      this.on = n
    } else this.idle += dt
    this.was.copy(at)
    // He is not asleep. He is resting his eyes.
    const doze = this.idle > 26 ? 2 : this.idle > 17 ? 1 : 0
    if (doze !== this.doze) {
      if (doze === 2) f.express('asleep')
      else if (doze) f.express('sleepy')
      else {
        f.express(this.doze === 2 ? 'surprise' : 'happy')
        p.living.hop.kick(this.doze === 2 ? 1.1 : 0)
        if (this.doze === 2) this.awoke = 0.9
      }
      this.doze = doze
    }
    if (this.awoke > 0 && (this.awoke -= dt) <= 0 && !this.doze) f.express('happy')
    if (doze === 2 && (this.snore -= dt) < 0) {
      this.snore = 1.5
      burst(p, v.set(0.32, 0.66, 0.82), { kind: 'z', n: 1, colour: '#e8eeff', size: 0.11 + 0.05 * hash(g.time), speed: 0.1, up: 0.32, weight: -0.1, life: 2.8, drag: 0.8 }) // prettier-ignore
    }
  }
  private awoke = 0
  private ring(i: number, gain: number) {
    const s = this.d.sound
    if (!s?.ready) return
    const e = s.engine
    e.play('marimba', { note: scale[i], gain, bus: 'effects', room: 0.4, pan: -0.3 })
    e.play('pizz', { note: scale[i], gain: gain * 0.7, bus: 'effects', room: 0.4, pan: -0.3 })
  }
  /** On the nose, or thereabouts. */
  private boop() {
    const p = this.d.place('bram'),
      { input, stage } = this.d.game
    stage.project(p.position, v)
    const far = Math.hypot(
      (v.x * 2 - 1 - input.pointer.x) * stage.camera.aspect,
      v.y * 2 - 1 - input.pointer.y,
    )
    if (far > 0.75) return
    p.living.squash.kick(-1.4)
    p.living.face.express('delight')
    this.awoke = 0.8
    this.d.sound?.engine.play('bongo', { gain: 0.3, rate: 0.7, bus: 'effects', room: 0.3, pan: 0.4 })
  }
  /** In you go, then: as soon as the band has found the beginning, so that it is still morning. */
  leave() {
    const g = this.d.game,
      f = this.d.place('bram').living.face
    g.input.el.removeEventListener('pointerdown', this.press)
    this.title.lift()
    f.looking = this.before.looking
    f.express('happy')
    g.rig.yaw.set(wrap(g.rig.yaw.x))
    g.rig.free()
    g.song.skipTo(0, this.band ? 1 / 4 : 1 / 32, 0.02)
    return new Promise<void>((done) => (this.off = done))
  }
}

/** What it says on the door. */
/** Why it does not look the way it did, for somebody whose browser threw them out. */
export const excuse = (fell: TierName) =>
  fell === 'A'
    ? `That was a bit much for this ${device()}, and there is no lighter picture than this one. It may help to close a few other things.`
    : `The picture was a bit much for this ${device()} last time, so here is a lighter one.`

export function door(
  s: Save,
  o: {
    go: () => void
    again: () => void
    show: () => void
    home: () => void
    settings: () => void
    fell: TierName | null
  },
) {
  const where = whereabouts(s)
  const start = s.kept
    ? h('button', { class: 'plain', onclick: o.home }, 'Back to this evening')
    : h('button', { class: 'plain', onclick: () => ask(true) }, 'Start again')
  const both = [h('button', { class: 'plain', onclick: o.settings }, 'Settings'), start]
  const row = h('div', { class: 'row' }, ...both)
  const ask = (on: boolean) => {
    if (!on) row.replaceChildren(...both)
    else
      row.replaceChildren(
        h('span', null, 'Everybody back to sleep? Really?'),
        h('button', { class: 'plain sure', onclick: o.again }, 'Goodnight'),
        // Everything they have made since would be a lot to lose, for the sake of showing somebody a sneeze.
        ...(s.chapter === 'free'
          ? [h('button', { class: 'plain', onclick: o.show }, 'Only to show somebody')]
          : []),
        h('button', { class: 'plain', onclick: () => (ask(false), start.focus()) }, 'No!'),
      )
    if (on) row.querySelector<HTMLElement>('button:last-child')!.focus()
  }
  return h(
    'div',
    { class: 'door' },
    h('button', { class: 'primary', id: 'go', onclick: o.go }, 'Carry on'),
    h('p', null, where.last),
    ...(where.sum ? [h('p', { class: 'sum' }, where.sum)] : []),
    row,
    ...(o.fell
      ? [h('p', { class: 'excuse' }, excuse(o.fell), ' Everything else is where you left it.')]
      : []),
  )
}
