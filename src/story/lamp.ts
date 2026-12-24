/** People talk at all hours. If the sun is on somebody else just then, there is a lamp. */
import * as T from 'three'
import { ease, lerp, smooth } from '../core/util'
import type { Part } from '../game'
import type { Place } from '../play/place'
import type { Director } from './director'
import { world } from './lines'

const f = new T.Vector3(),
  v = new T.Vector3()

export class Lamp implements Part {
  constructor(readonly d: Director) {
    d.game.parts.add(this)
  }
  update(dt: number) {
    const { game: g, talk } = this.d
    for (const p of g.places.values()) {
      const L = p.living
      // In a film, or if they wanted it like this, somebody else has seen to the light. And one of them has a lamp of her own.
      const seen = g.grand > 0 || p.chosen || p.id === 'mo'
      const on = p === g.place && !seen && (talk.scene > 0 || world[talk.now?.line.who ?? 'M'] === p.id)
      const want = on ? this.dark(p) : 0
      // In a new picture it is on already.
      L.lamp = seen ? 0 : lerp(L.lamp, want, ease(want < L.lamp ? 1.2 : g.stage.melting ? 12 : 3, dt))
      if (!want && L.lamp < 0.002) L.lamp = 0
      if (!L.lamp) continue
      // Up and to the left of whoever is looking, where a photographer would put it.
      L.lampAt.set(-0.85, 0.95, 1).normalize().multiplyScalar(2.3 * L.size).applyQuaternion(g.stage.camera.quaternion).add(L.position) // prettier-ignore
    }
  }
  /** How badly a face could do with some light: 0 in the sun, 1 at night. */
  private dark(p: Place) {
    f.set(0, 0, 1).transformDirection(p.living.ground.matrixWorld)
    const seen = smooth(0.05, 0.5, f.dot(v.copy(p.game.stage.camera.position).sub(p.position).normalize()))
    return seen * smooth(0.36, -0.02, f.dot(p.living.sunDir))
  }
}
