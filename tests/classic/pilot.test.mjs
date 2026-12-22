import test from 'node:test'
import assert from 'node:assert/strict'
import { Quaternion, Vector3 } from 'three'
import { Pilot, beamSeconds } from '../../src/classic/pilot.ts'
import { OrbitCamera } from '../../src/classic/orbit.ts'
import { build, colony, fresh, route, tick } from '../../src/classic/sim.ts'
import { harvest, patches, inReach, regrow, regrowTime, collectPort } from '../../src/classic/forage.ts'
import { decode } from '../../src/classic/storage.ts'

const dry = { ground: () => ({ water: false }), crowded: () => false }
const front = new Quaternion()
function start() {
  const g = fresh()
  const c = colony(0)
  g.planets.push(c)
  const hub = build(c, 'hub', [0, 0, 1])
  const ship = new Pilot()
  c.pilot = [...hub.at]
  ship.load(c)
  return { g, c, ship, hub, plants: patches(c, dry) }
}

test('Screen-relative steering continues over both poles and preserves the camera zoom', () => {
  const { ship, c } = start()
  const camera = new OrbitCamera()
  camera.frame(225, 960)
  camera.dolly(1.25)
  let north = false,
    south = false
  for (let i = 0; i < 380; i++) {
    ship.advance(1 / 60, camera.quaternion, 0, 1)
    camera.advance(1 / 60, ship.up)
    const forward = new Vector3(0, 0, 1).applyQuaternion(camera.quaternion)
    assert.ok(ship.up.angleTo(forward) < 0.14)
    assert.ok(ship.heading.dot(camera.up) > 0.98)
    assert.ok(Math.abs(ship.heading.dot(ship.up)) < 1e-10)
    if (ship.up.y > 0.999) north = true
    if (ship.up.y < -0.999) south = true
  }
  assert.ok(north && south)
  assert.ok(Math.abs(Math.hypot(...c.pilot) - 1) < 1e-10)
  assert.equal(camera.radius, 225 * 1.25)
  const parked = structuredClone(c.pilot)
  camera.orbit(800, 600, 800)
  camera.advance(1)
  assert.deepEqual(c.pilot, parked)
})

test('Flight, diagonal speed and braking are consistent across frame rates', () => {
  function fly(fps, x, y) {
    const { ship } = start()
    for (let i = 0; i < fps; i++) ship.advance(1 / fps, front, x, y)
    const atRelease = ship.up.clone()
    for (let i = 0; i < fps; i++) ship.advance(1 / fps, front)
    assert.ok(ship.up.angleTo(atRelease) < 0.065)
    assert.equal(ship.throttle, 0)
    return ship.up
  }
  const p = fly(30, 1, 0)
  assert.ok(p.x > 0.8)
  assert.ok(p.distanceTo(fly(144, 1, 0)) < 0.0002)
  assert.ok(Math.abs(p.z - fly(60, 1, -1).z) < 0.0002)
})

test('The opposite side is reachable, no overshoot or instant harvesting', () => {
  const { c, ship } = start()
  const target = { at: [0, 0, -1], kind: 'apiary', slot: 0 }
  ship.fly(target)
  for (let i = 0; i < 30; i++) assert.equal(ship.advance(0.1, front), undefined)
  assert.ok(inReach(c, target.at))
  assert.ok(ship.charge > 0 && ship.charge < 1)
  ship.fly(target)
  assert.equal(ship.advance(beamSeconds, front), target)
  assert.equal(ship.advance(10, front), undefined)
  ship.fly({ kind: 'flight', at: [0, 1, 0] })
  ship.advance(10, front)
  assert.ok(ship.up.y > 0.999999)
  assert.equal(ship.target, undefined)
})

test('Interruptions cannot bank a partial beam or leave a harvest queued', () => {
  const { g, c, plants, ship } = start()
  const flower = plants[0]
  assert.equal(harvest(g, flower), false)
  ship.fly(flower)
  ship.advance(0.6, front)
  assert.ok(ship.charge > 0)
  ship.advance(0.1, front, 1, -1)
  assert.equal(ship.target, undefined)
  assert.equal(ship.charge, 0)
  assert.equal(ship.advance(2, front), undefined)
  ship.fly(flower)
  ship.advance(0.3, front)
  ship.load(c)
  assert.equal(ship.advance(3, front), undefined)
  assert.equal(g.bag.nectar, 0)
})

test('Two flowers unlock silk without waiting. Relocating a plant, reloading or speeding production cannot refresh it', () => {
  const { g, c, plants, ship, hub } = start()
  function pick(f) {
    ship.fly(f)
    const target = ship.advance(5, front)
    return harvest(g, target)
  }
  const [flower, lily, mill, , , other] = plants
  assert.ok(pick(flower))
  assert.equal(pick(flower), false)
  assert.ok(pick(lily))
  assert.equal(pick(mill), false)
  assert.equal(g.bag.nectar, 1)
  assert.equal(g.bag.dew, 1)
  assert.ok(pick(other))
  assert.ok(pick(mill))
  assert.equal(g.bag.silk, 1)
  assert.equal(g.delivered.silk, 0)
  assert.equal(g.bag.nectar, 0)
  assert.equal(g.bag.dew, 0)
  const bee = build(c, 'apiary', flower.at)
  route(c, bee, hub)
  const moved = patches(c, dry).find((f) => f.slot === flower.slot)
  assert.notDeepEqual(moved.at, flower.at)
  assert.equal(pick(moved), false)
  const restored = decode(JSON.stringify(g))
  assert.deepEqual(restored.planets[0].pilot, c.pilot)
  const period = regrowTime.apiary
  for (let i = 0; i < period * 10; i++) tick(restored, 0.1)
  // The seventh shipment is still on the belt when the flowers reopen.
  assert.ok(restored.delivered.nectar >= 6)
  assert.ok(restored.delivered.nectar + restored.planets[0].cargo.length >= 7)
  assert.equal(harvest(restored, moved), false)
  regrow(restored, period - 0.01)
  assert.equal(harvest(restored, moved), false)
  regrow(restored, 0.02)
  assert.ok(harvest(restored, moved))
})

test('Port visits are local, rate limited and never count as deliveries', () => {
  const { g, c } = start()
  assert.ok(collectPort(g))
  assert.equal(collectPort(g), false)
  assert.equal(g.delivered.coin, 0)
  assert.equal(g.minted, 1)
  regrow(g, 6)
  c.pilot = [1, 0, 0]
  assert.equal(collectPort(g), false)
  c.pilot = [0, 0, 1]
  assert.ok(collectPort(g))
  assert.equal(g.minted, 2)
})

test('Legacy saves can start flying, and invalid pilot positions or timers are rejected', () => {
  const { g, c, ship } = start()
  delete c.pilot
  const restored = decode(JSON.stringify(g))
  ship.load(restored.planets[0])
  assert.ok(Math.abs(ship.up.length() - 1) < 1e-10)
  for (const field of [
    { pilot: [0, 0, 0] },
    { regrowth: [0] },
    { regrowth: Array(7).fill(-1) },
    { portWait: 1e10 },
  ]) {
    const invalid = structuredClone(g)
    Object.assign(invalid.planets[0], field)
    assert.throws(() => decode(JSON.stringify(invalid)))
  }
})
