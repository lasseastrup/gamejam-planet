/** A crate that has just been opened: a lid and four sides, all with plans of their own. */
import * as T from 'three'
import { ease, smooth } from '../core/util'
import { toyMaterial } from '../render/toy'
import { SHADOW_LAYER } from '../tinyplanet/render/SunShadow'
import { crateBoards } from './models'
import type { Thing } from './thing'

const GRAVITY = 2.5
/** How long they lie about. */
const STAY = 2.4

const up = new T.Vector3(),
  v = new T.Vector3(),
  q = new T.Quaternion()

interface Board {
  mesh: T.Mesh
  vel: T.Vector3
  /** It turns about this, so many radians a second. */
  axis: T.Vector3
  speed: number
  /** Its flat side, in its own terms. */
  face: T.Vector3
  down: boolean
}

/** They start exactly where the crate was, so that nobody sees it go. */
export function fling(crate: Thing, knock: (loud: number) => void) {
  const { place, root, body } = crate
  const { game, living } = place
  const turn = root.quaternion.clone().multiply(body.quaternion)
  const size = body.scale.y
  const toy = toyMaterial(living.view.uniforms, game.tier.defines, { doubleSide: true, name: 'Thing' })
  const lit = (toy.uniforms.uLift.value = crate.toy.uniforms.uLift.value)
  up.copy(crate.dir)
  const boards = crateBoards().map(({ geometry, at, out }): Board => {
    const mesh = new T.Mesh(geometry, toy)
    mesh.layers.enable(SHADOW_LAYER)
    mesh.scale.setScalar(size)
    mesh.quaternion.copy(turn)
    mesh.position.copy(root.position).addScaledVector(v.copy(at).applyQuaternion(turn), size)
    living.ground.add(mesh)
    const lid = !out.lengthSq()
    const away = lid ? new T.Vector3().randomDirection() : out.clone().applyQuaternion(turn)
    away.addScaledVector(up, -away.dot(up)).normalize()
    return {
      mesh,
      vel: away
        .clone()
        .multiplyScalar((lid ? 0.3 : 0.5) + Math.random() * 0.2)
        .addScaledVector(up, (lid ? 1.25 : 0.55) + Math.random() * 0.3),
      axis: new T.Vector3().crossVectors(up, away).normalize(),
      speed: (lid ? 9 : 6) + Math.random() * 4,
      face: lid ? new T.Vector3(0, 1, 0) : out,
      down: false,
    }
  })
  let age = 0
  const part = {
    update(dt: number) {
      age += dt
      toy.uniforms.uLift.value = lit * (1 - smooth(0, 0.4, age))
      const left = 1 - smooth(STAY, STAY + 0.35, age)
      for (const b of boards) {
        const { mesh, vel, axis } = b
        up.copy(mesh.position).normalize()
        const floor = living.topAt(up) + size * 0.04
        if (!b.down) {
          vel.addScaledVector(up, -GRAVITY * dt)
          mesh.position.addScaledVector(vel, dt)
          mesh.quaternion.premultiply(q.setFromAxisAngle(axis, b.speed * dt))
          const into = -vel.dot(up)
          if (mesh.position.length() < floor && into > 0) {
            mesh.position.setLength(floor)
            vel.addScaledVector(up, into).multiplyScalar(0.6)
            b.speed *= 0.5
            if (into > 0.35) vel.addScaledVector(up, into * 0.4)
            else b.down = true
            if (into > 0.2) knock(Math.min(1, into))
          }
        } else {
          // Flat on its back, or on its face.
          vel.multiplyScalar(Math.exp(-dt * 9))
          mesh.position.addScaledVector(vel, dt)
          up.copy(mesh.position).normalize()
          mesh.position.setLength(floor)
          v.copy(b.face).applyQuaternion(mesh.quaternion)
          q.setFromUnitVectors(v, v.dot(up) < 0 ? up.negate() : up)
          mesh.quaternion.premultiply(q.slerp(still, 1 - ease(14, dt)))
        }
        mesh.scale.setScalar(size * Math.max(0.001, left))
      }
      if (left > 0) return
      for (const b of boards) b.mesh.removeFromParent()
      toy.dispose()
      queueMicrotask(() => game.parts.splice(game.parts.indexOf(part), 1))
    },
  }
  game.parts.push(part)
}
const still = new T.Quaternion()
