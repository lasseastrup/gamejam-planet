/** Things that have been thrown clear of everybody. */
import * as T from 'three'
import type { Game, Part } from '../game'
import { toyMaterial, type Toy } from '../render/toy'

interface Bit {
  mesh: T.Mesh<T.BufferGeometry, Toy>
  vel: T.Vector3
  spin: T.Vector3
  drag: number
  life: number
}
export class Flotsam implements Part {
  readonly bits: Bit[] = []
  constructor(readonly game: Game) {
    game.parts.push(this)
  }
  throw(
    g: T.BufferGeometry,
    at: T.Vector3,
    vel: T.Vector3,
    o: { size: number; spin?: number; drag?: number; life?: number; turn?: T.Quaternion },
  ) {
    const game = this.game
    const m = new T.Mesh(
      g,
      toyMaterial(
        game.place.living.view.uniforms,
        { ...game.tier.defines, SUN_SHADOWS: 0 },
        { doubleSide: true },
      ),
    )
    m.position.copy(at)
    m.scale.setScalar(o.size)
    if (o.turn) m.quaternion.copy(o.turn)
    game.stage.scene.add(m)
    const b: Bit = {
      mesh: m,
      vel: vel.clone(),
      spin: new T.Vector3().randomDirection().multiplyScalar(o.spin ?? 4),
      drag: o.drag ?? 0,
      life: o.life ?? 1e9,
    }
    this.bits.push(b)
    return b
  }
  update(dt: number) {
    for (const b of [...this.bits]) {
      b.mesh.position.addScaledVector(b.vel, dt)
      b.vel.multiplyScalar(Math.exp(-dt * b.drag))
      b.mesh.rotateX(b.spin.x * dt)
      b.mesh.rotateY(b.spin.y * dt)
      b.mesh.rotateZ(b.spin.z * dt)
      if ((b.life -= dt) < 0) this.drop(b)
    }
  }
  drop(b: Bit) {
    b.mesh.removeFromParent()
    b.mesh.material.dispose()
    this.bits.splice(this.bits.indexOf(b), 1)
  }
}
