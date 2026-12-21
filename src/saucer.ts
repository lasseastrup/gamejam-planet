import * as T from 'three'
import { Parts } from './models'
import { Pilot } from './pilot'
import type { Landscape } from './terrain'

const up = new T.Vector3(0, 1, 0)
const ink = 0x152644,
  coral = 0xff442a,
  cream = 0xfff5cd
const lamps = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false })

// The rim, cockpit and paired engines need distinct silhouettes even at
// pocket scale, where the saucer is often only thirty pixels across.
function model() {
  const hull = new Parts(),
    lights = new Parts()
  hull.tube(ink, [0, -0.17, 0], 0.48, 0.28, 0.93, 32)
  hull.tube(coral, [0, -0.045, 0], 0.93, 0.13, 1, 32)
  hull.tube(cream, [0, 0.085, 0], 1, 0.14, 0.72, 32)
  hull.tube(coral, [0, 0.18, 0], 0.74, 0.12, 0.55, 32)
  hull.tube(ink, [0, 0.25, 0], 0.55, 0.13, 0.5, 32)
  hull.ball(0x086090, [0, 0.29, 0], 0.49, [1, 0.92, 1])
  hull.ball(0x21e5fb, [0, 0.41, 0], 0.43, [1, 0.88, 1])
  lights.ball(0xf5ffff, [-0.14, 0.73, 0.11], 0.12, [1, 0.52, 1.3])
  lights.ball(0xbfffff, [0.08, 0.795, 0.07], 0.052)
  lights.tube(0x54faff, [0, -0.31, 0], 0.32, 0.07)
  for (let i = 0; i < 10; i++) {
    const a = (2 * Math.PI * i) / 10
    const x = Math.sin(a),
      z = Math.cos(a)
    hull.ball(ink, [0.83 * x, 0.105, 0.83 * z], 0.115)
    lights.ball(i === 0 ? 0xffdf53 : 0x61ffed, [0.86 * x, 0.16, 0.86 * z], 0.078)
  }
  for (const sign of [-1, 1]) {
    hull.box(coral, [sign * 0.49, 0.06, -0.68], [0.31, 0.41, 0.68], 0.11)
    hull.tube(ink, [sign * 0.49, 0.05, -1], 0.17, 0.19, 0.19, 12, [Math.PI / 2, 0, 0])
    lights.ball(0x90ffff, [sign * 0.49, 0.05, -1.08], 0.14)
  }
  hull.add(new T.ConeGeometry(0.23, 0.39, 4), coral, [0, 0.14, 0.94], [Math.PI / 2, 0, 0])
  const ship = hull.mesh()
  const lit: T.Mesh = lights.mesh()
  lit.material = lamps
  ship.add(lit)
  return ship
}
const hull = model()
const plume = new T.Mesh(
  new T.ConeGeometry(0.009, 0.1, 10).rotateX(-Math.PI / 2).translate(0, 0, -0.05),
  new T.MeshBasicMaterial({
    color: 0x67fff9,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
    toneMapped: false,
  }),
)
const shadow = new T.Mesh(
  new T.CircleGeometry(0.067, 24).rotateX(-Math.PI / 2),
  new T.MeshBasicMaterial({ color: 0x0c2442, transparent: true, opacity: 0.33, depthWrite: false }),
)
const beam = new T.Mesh(
  new T.CylinderGeometry(0.017, 0.061, 1, 20, 1, true),
  new T.MeshBasicMaterial({
    color: 0x52fff3,
    transparent: true,
    opacity: 0.43,
    depthWrite: false,
    side: T.DoubleSide,
    toneMapped: false,
  }),
)
const ring = new T.Mesh(
  new T.TorusGeometry(0.057, 0.005, 6, 36).rotateX(Math.PI / 2),
  new T.MeshBasicMaterial({ color: 0xafffff, toneMapped: false }),
)

export class Saucer extends T.Group {
  readonly pilot = new Pilot()
  readonly ship = hull.clone()
  private jets = [plume.clone(), plume.clone()]
  private shadow = shadow.clone()
  private beam = beam.clone()
  private ripple = ring.clone()
  private destination = ring.clone()
  private reduced = matchMedia('(prefers-reduced-motion: reduce)')
  constructor() {
    super()
    this.add(this.shadow, this.ship, this.beam, this.ripple, this.destination, ...this.jets)
  }
  draw(t: number, land: Landscape, camera: T.Camera, working: boolean) {
    const { up: normal, heading, throttle, charge, target } = this.pilot
    const ground = land.ground(normal.toArray()).radius
    const time = this.reduced.matches ? 0 : t
    const radius = 0.081 * (working ? 1 : 0.52)
    this.shadow.visible = working
    this.shadow.position.copy(normal).multiplyScalar(ground + 0.009)
    this.shadow.quaternion.setFromUnitVectors(up, normal)
    const ship = this.ship
    ship.position.copy(normal).multiplyScalar(1.165 + 0.008 * Math.sin(3 * time) + 0.015 * throttle)
    ship.scale.setScalar(radius)
    const side = new T.Vector3().crossVectors(normal, heading)
    ship.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(side, normal, heading))
    // Tip the canopy into view near the center, banking into a turn.
    const facing = normal.dot(camera.position.clone().normalize())
    ship.rotateOnWorldAxis(
      new T.Vector3(1, 0, 0).applyQuaternion(camera.quaternion),
      -0.52 * Math.max(0, facing) ** 6,
    )
    ship.rotateX(0.17 * throttle + 0.035 * Math.sin(2 * time))
    for (const [i, jet] of this.jets.entries()) {
      jet.visible = throttle > 0.02
      jet.position
        .set(i ? 0.49 : -0.49, 0.05, -1.08)
        .multiplyScalar(radius)
        .applyQuaternion(ship.quaternion)
        .add(ship.position)
      jet.quaternion.copy(ship.quaternion)
      jet.scale.z = throttle * (0.9 + 0.12 * Math.sin(time * 32 + i))
    }

    this.destination.visible = !!target
    this.ripple.visible = this.beam.visible = !!charge
    if (!target) return
    const spot = new T.Vector3(...target.at)
    const mark = this.destination
    mark.quaternion.setFromUnitVectors(up, spot)
    mark.position.copy(spot).multiplyScalar(land.ground(target.at).radius + 0.028)
    mark.scale.setScalar(target.kind === 'flight' ? 0.55 : 1.28 + 0.13 * Math.sin(time * 7))
    if (!charge) return
    const ray = this.beam
    const delta = ship.position.clone().sub(mark.position)
    ray.position.copy(mark.position).lerp(ship.position, 0.5)
    ray.scale.y = delta.length()
    ray.quaternion.setFromUnitVectors(up, delta.normalize())
    this.ripple.quaternion.copy(ray.quaternion)
    this.ripple.position.copy(mark.position).lerp(ship.position, charge)
    this.ripple.scale.setScalar(1 - 0.69 * charge)
  }
}
