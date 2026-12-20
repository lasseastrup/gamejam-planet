import test from 'node:test'
import assert from 'node:assert/strict'
import {
  fresh,
  colony,
  build,
  grid,
  tick,
  catchUp,
  recycle,
  studyCost,
  canRoute,
  spend,
  objective,
  collect,
  unlocked,
  rate,
} from '../src/sim.ts'
import { siege, pulse, fight } from '../src/battle.ts'
import { decode } from '../src/storage.ts'

function start() {
  const g = fresh()
  const c = colony(0)
  g.planets.push(c)
  build(c, 'hub', [0, 0, 1], false, true)
  const bee = build(c, 'apiary', [0.6, 0, 0.8])
  const pump = build(c, 'pump', [-0.6, 0, 0.8])
  const wind = build(c, 'wind', [0, 0.6, 0.8])
  const mill = build(c, 'mill', [0, -0.6, 0.8])
  return { g, c, bee, pump, wind, mill }
}
function advance(g, seconds) {
  for (let i = 0; i < seconds * 10; i++) tick(g, 0.1)
}

test('first mill gathers both inputs, supplies silk and unlocks the hatchery', () => {
  const { g, c, bee, pump, mill } = start()
  assert.equal(bee.target, mill.id)
  assert.equal(pump.target, mill.id)
  assert.equal(collect(g), true)
  advance(g, 4)
  assert.equal(g.bag.silk, 0)
  assert.ok(c.cargo.some((parcel) => parcel.t > 0 && parcel.t < 1))
  assert.equal(collect(g), false)
  advance(g, 26)
  assert.equal(unlocked(g, 'hatchery'), true)
  assert.ok(objective(g) >= 3)
  assert.equal(collect(g), true)
  const h = build(c, 'hatchery', [1, 0, 0])
  assert.equal(mill.target, h.id)
  const pump2 = build(c, 'pump', [0, 0, -1])
  assert.equal(pump2.target, h.id)
  assert.equal(collect(g), true)
  advance(g, 50)
  assert.ok(g.bag.wisp >= 4)
  assert.equal(collect(g), true)
  assert.equal(g.order, 4)
})
test('links reject unsupported cargo and overflow reaches the Starport', () => {
  const { g, c, bee, pump, mill } = start()
  assert.equal(canRoute(bee, pump), false)
  assert.equal(canRoute(bee, mill), true)
  assert.equal(canRoute(bee, c.sites[0]), true)
  pump.target = 0
  advance(g, 40)
  assert.equal(mill.inputs.nectar, 4)
  assert.ok(g.bag.nectar > 0)
  assert.equal(g.bag.silk, 0)
})
test('recycling refunds cost, clears connected cargo and routes surviving suppliers home', () => {
  const { g, c, bee, mill } = start()
  advance(g, 4)
  const money = g.bag.coin
  recycle(g, mill)
  assert.equal(bee.target, 0)
  assert.ok(g.bag.coin >= money + mill.paid)
  assert.equal(c.cargo.length, 0)
  const balance = g.bag.coin
  recycle(g, mill)
  assert.equal(g.bag.coin, balance)
  recycle(g, c.sites[0])
  assert.equal(c.sites[0].kind, 'hub')
})
test('grid brownouts reduce throughput and windmills restore it', () => {
  const { g, c, wind } = start()
  build(c, 'hatchery', [0, 0, -1])
  assert.equal(grid(c).efficiency, 1)
  recycle(g, wind)
  assert.equal(grid(c).efficiency, 4 / 7)
  assert.equal(spend(g.bag, { coin: 10, wisp: 3 }), false)
  assert.equal(g.bag.coin, 290)
})
test('remote imports turn another colony’s deliveries into wisps and worldseeds', () => {
  const { g } = start()
  g.planets.push(colony(1), colony(2))
  for (const c of g.planets.slice(1)) build(c, 'hub', [0, 0, 1])
  const c = g.planets[1]
  build(c, 'pump', [1, 0, 0])
  build(c, 'hatchery', [-1, 0, 0]).importStock = true
  const destination = g.planets[2]
  build(destination, 'wind', [0, 1, 0])
  const supply = build(destination, 'apiary', [-1, 0, 0])
  assert.equal(rate(g, destination, supply), 2)
  const spire = build(destination, 'spire', [1, 0, 0])
  spire.importStock = true
  advance(g, 180)
  assert.ok(g.bag.seed > 0)
})
test('short offline simulation matches live ticking, long absences respect the cap', () => {
  const { g } = start()
  const clone = structuredClone(g)
  advance(g, 25)
  catchUp(clone, clone.stamp + 25000)
  assert.deepEqual(clone.bag, g.bag)
  assert.equal(catchUp(clone, clone.stamp + 86400000), 7200)
  assert.ok(clone.bag.silk > 800)
  assert.ok(clone.bag.coin > g.bag.coin)
  clone.research[5] = 5
  assert.equal(catchUp(clone, clone.stamp + 86400000), 12 * 3600)
})
test('saves include in-flight parcels and reject missing destinations and invalid amounts', () => {
  const { g, c } = start()
  advance(g, 4)
  assert.deepEqual(decode(JSON.stringify(g)), g)
  c.cargo[0].to = 43
  assert.throws(() => decode(JSON.stringify(g)))
  g.bag.wisp = -1
  assert.throws(() => decode(JSON.stringify(g)))
})
for (let stage = 1; stage <= 4; stage++)
  test('defense ' + stage + ' can be won with directed fire and pulses', () => {
    const s = siege(stage, 2)
    let result
    for (let i = 0; i < 90 * 60 && !result; i++) {
      pulse(s)
      const target = s.blight.slice().sort((a, b) => a.distance - b.distance)[0]
      result = fight(s, 1 / 60, target?.angle)
    }
    assert.equal(result, 'won')
    assert.ok(s.shield > 0)
  })
test('neglecting a late defense breaks the shield', () => {
  const s = siege(4, 0)
  let result
  for (let i = 0; i < 60 * 60 && !result; i++) result = fight(s, 1 / 60)
  assert.equal(result, 'lost')
})
test('a long belt spends extra power, takes the far arc, and doubles delivery', () => {
  const { g, c, bee } = start()
  bee.target = 0
  bee.longArc = true
  assert.equal(grid(c).load, 8)
  advance(g, 5)
  const p = c.cargo.find((parcel) => parcel.from === bee.id)
  assert.ok(p.duration > 15)
  assert.equal(g.bag.nectar, 0)
  bee.longArc = false
  bee.progress = 0
  // Preserve the route of a parcel already in flight.
  const before = g.bag.nectar
  p.t = 0.9999
  tick(g, 0.1)
  assert.equal(g.bag.nectar - before, 2)
  assert.equal(grid(c).load, 4)
})

test('an idle importer exhausting its supply does not halt other factories offline', () => {
  const { g, c } = start()
  build(c, 'hatchery', [0, 0, -1]).importStock = true
  c.sites.find((s) => s.kind === 'mill').target = 0
  c.sites.find((s) => s.kind === 'pump').target = 0
  g.bag.silk = 25
  catchUp(g, g.stamp + 3600000)
  assert.equal(g.bag.wisp, 25)
  assert.equal(g.bag.silk, 0)
  assert.ok(g.bag.dew > 900)
})

test('all twelve campaign orders, research and procedurally seeded expansion', () => {
  const { g, c } = start()
  const claim = () => assert.ok(collect(g), 'could not claim order ' + g.order)
  claim()
  advance(g, 40)
  claim()
  build(c, 'hatchery', [1, 0, 0])
  build(c, 'pump', [-1, 0, 0])
  claim()
  advance(g, 60)
  claim()
  function settle(i, price) {
    assert.ok(spend(g.bag, { wisp: price }))
    const target = colony(i)
    g.planets.push(target)
    build(target, 'hub', [0, 0, 1])
    claim()
    return target
  }
  const water = settle(1, 4)
  build(water, 'pump', [-1, 0, 0])
  build(water, 'apiary', [1, 0, 0])
  build(water, 'wind', [0, 1, 0])
  claim()
  advance(g, 160)
  for (const i of [0, 1, 3]) {
    assert.ok(spend(g.bag, studyCost(g, i)))
    g.research[i]++
  }
  claim()
  const amber = settle(2, 10)
  assert.ok(unlocked(g, 'spire'))
  build(amber, 'wind', [1, 0, 0])
  build(amber, 'spire', [-1, 0, 0]).importStock = true
  claim()
  advance(g, 1500)
  settle(3, 18)
  settle(4, 32)
  assert.ok(spend(g.bag, { seed: 5 }))
  const generated = colony(5, 49281, 2)
  build(generated, 'hub', [1, 0, 0])
  g.planets.push(generated)
  claim()
  assert.equal(g.order, 12)
  assert.deepEqual(decode(JSON.stringify(g)), g)
})
