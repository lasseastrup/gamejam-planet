/** The neighbours. They come with cottages, and mostly potter about. */
import * as T from 'three'
import type { Game, Part } from '../game'
import { clamp, ease } from '../core/util'
import type { Place } from './place'
import { Thing } from './thing'

const homes: Record<string, number> = {
  cottage: 1,
  village: 3,
  town: 4,
  tower: 1,
  tearoom: 1,
  damphouse: 1,
  knitwear: 1,
  dairy: 1,
  windmill: 1,
  bakery: 1,
  observatory: 1,
  saloon: 2,
  igloo: 1,
  lighthouse: 1,
  theatre: 2,
  treehouse: 1,
  castle: 1,
}
const v = new T.Vector3(),
  w = new T.Vector3(),
  q = new T.Quaternion()

export class Folk implements Part {
  readonly all: Thing[] = []
  /** Everybody look over there. */
  constructor(readonly game: Game) {
    game.parts.push(this)
    game.on('make', ({ thing }) => {
      const n = homes[thing.id]
      if (n) this.move(thing, n)
    })
  }
  /** People move in. */
  move(home: Thing, n: number, quietly = false) {
    const p = home.place
    const here = this.all.filter((t) => t.place === p && t.state !== 'gone').length
    for (let i = 0; i < n && here + i < 14; i++) {
      const id = 'folk' + ((this.all.length + i) % 5)
      v.copy(home.dir).add(w.randomDirection().multiplyScalar(0.05)).normalize()
      const t = p.spawn(id, v, { awake: true })
      t.solo = t.mute = true
      t.grow.to = 0.62
      t.grow.x = quietly ? 0.62 : 0.01
      this.potter(t, home.dir.clone())
      this.all.push(t)
      if (!quietly) {
        t.pos.addScaledVector(t.dir, 0.02)
        t.vel.copy(t.dir).multiplyScalar(0.75).add(w.randomDirection().multiplyScalar(0.22))
        t.state = 'air'
      }
    }
  }
  private potter(t: Thing, home: T.Vector3) {
    const goal = new T.Vector3().copy(home)
    let wait = 1 + Math.random() * 3,
      stride = Math.random() * 6
    t.behave = (dt) => {
      if (t.state !== 'ground') {
        // Carried somewhere new? Then this is home now.
        if (t.state === 'held') home.copy(t.dir)
        wait = 1
        return
      }
      const p = t.place
      if (p.wet(t.dir)) {
        // Nobody can swim.
        const dry = p.dry(...lonLatOf(t.dir))
        goal.copy(dry)
        home.copy(dry)
        wait = 0
      }
      if ((wait -= dt) > 0) return
      const gap = t.dir.angleTo(goal)
      if (gap < 0.012) {
        wait = 1.2 + Math.random() * 5
        for (let i = 0; i < 6; i++) {
          goal
            .copy(home)
            .add(w.randomDirection().multiplyScalar(0.05 + Math.random() * 0.15))
            .normalize()
          if (!p.wet(goal) && !p.facePart(goal, 1.1)) break
          goal.copy(home)
        }
        return
      }
      v.crossVectors(t.dir, goal).normalize()
      q.setFromAxisAngle(v, Math.min(gap, 0.055 * dt))
      t.dir.applyQuaternion(q).normalize()
      stride += dt * 11
      t.pos.copy(t.dir).multiplyScalar(p.floor(t.dir) + Math.abs(Math.sin(stride)) * 0.006)
      t.leanZ.to = Math.sin(stride) * 0.12
      t.yaw +=
        (clamp(Math.sign(w.crossVectors(t.dir, p.gaze).dot(v.copy(goal).sub(t.dir))) * -0.7, -0.7, 0.7) -
          t.yaw) *
        ease(5, dt)
    }
  }
  update() {
    // They wave when you are near.
    const h = this.game.hand.hover
    if (
      h.kind === 'thing' &&
      this.all.includes(h.thing) &&
      h.thing.state === 'ground' &&
      Math.abs(h.thing.lift.x) < 0.02
    )
      h.thing.lift.kick(1.2)
  }
  /** After loading: one household per home, as before. */
  settle(p: Place) {
    for (const t of [...p.things]) if (homes[t.id] && t.state === 'ground') this.move(t, homes[t.id], true)
  }
}
const lonLatOf = (d: T.Vector3): [number, number] => [Math.atan2(d.x, d.z), Math.asin(clamp(d.y, -1, 1))]
