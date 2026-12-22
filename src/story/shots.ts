/** Pictures with more than one person in them. */
import * as T from 'three'
import type { Place } from '../play/place'
import type { Pose } from '../play/track'

const Y = new T.Vector3(0, 1, 0)
const f = new T.Vector3(),
  x = new T.Vector3()
/** Which way somebody is looking, in the world. */
export const facing = (p: Place, o = new T.Vector3()) =>
  o.set(0, 0, 1).transformDirection(p.living.ground.matrixWorld)
export interface Close {
  /** In radii of whoever it is. */
  dist?: number
  side?: number
  up?: number
  /** Look this far below them, which leaves room for the words. */
  drop?: number
  /** Look past them, sideways. */
  past?: number
  fov?: number
}
/** Face to face, wherever they are hanging and however big they are. */
export const close =
  (p: Place, o: Close = {}) =>
  (): Pose => {
    const s = p.living.size
    facing(p, f)
    x.crossVectors(Y, f).normalize()
    return {
      at: p.position.clone().addScaledVector(f, (o.dist ?? 3.3) * s).addScaledVector(x, (o.side ?? 0) * s).addScaledVector(Y, (o.up ?? 0.12) * s), // prettier-ignore
      to: p.position
        .clone()
        .addScaledVector(Y, -(o.drop ?? 0.3) * s)
        .addScaledVector(x, (o.past ?? 0) * s),
      fov: o.fov ?? 38,
    }
  }
export const pose = (at: [number, number, number], to: [number, number, number], fov = 40): Pose => ({
  at: new T.Vector3(...at),
  to: new T.Vector3(...to),
  fov,
})
