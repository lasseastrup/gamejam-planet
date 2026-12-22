import test from 'node:test'
import assert from 'node:assert/strict'
import {
  fresh,
  handcraft,
  settle,
  colony,
  build,
  grid,
  tick,
  catchUp,
  recycle,
  studyCost,
  canRoute,
  route,
  spend,
  objective,
  collect,
  unlocked,
  rate,
} from '../../src/classic/sim.ts'
import { connect } from '../../src/classic/network.ts'
import {
  beltPath,
  beltLength,
  smoothBends,
  sampleStroke,
  maxStroke,
  maxBends,
} from '../../src/classic/belts.ts'
import { decode } from '../../src/classic/storage.ts'
import { machines, kinds } from '../../src/classic/catalog.ts'

function start(linked = true) {
  const g = fresh()
  g.learned.push('nectar', 'dew', 'silk')
  const c = colony(0)
  g.planets.push(c)
  build(c, 'hub', [0, 0, 1])
  const bee = build(c, 'apiary', [0.6, 0, 0.8])
  const pump = build(c, 'pump', [-0.6, 0, 0.8])
  const wind = build(c, 'wind', [0, 0.6, 0.8])
  const mill = build(c, 'mill', [0, -0.6, 0.8])
  if (linked) {
    route(c, bee, mill)
    route(c, pump, mill)
    route(c, mill, c.sites[0])
  }
  return { g, c, bee, pump, wind, mill }
}
function advance(g, seconds) {
  for (let i = 0; i < seconds * 10; i++) tick(g, 0.1)
}

test('fresh factories and processors stay disconnected even after time away', () => {
  const { g, c, bee, pump, mill, wind } = start(false)
  assert.ok(c.sites.every((b) => b.target === null))
  mill.importStock = true
  g.bag.nectar = 6
  g.bag.dew = 3
  const stock = { ...g.bag }
  catchUp(g, g.stamp + 3600000)
  assert.deepEqual(g.bag, stock)
  assert.deepEqual(c.cargo, [])
  assert.equal(route(c, bee, pump), false)
  assert.equal(route(c, wind, mill), false)
  const other = colony(1)
  build(other, 'hub', [0, 0, 1])
  assert.equal(route(c, bee, build(other, 'mill', [1, 0, 0])), false)
  assert.equal(route(c, bee, c.sites[0]), true)
  build(c, 'mill', [1, 0, 0])
  assert.equal(bee.target, 0)
  assert.equal(pump.target, null)
  advance(g, 10)
  assert.ok(g.bag.nectar > stock.nectar)
  assert.equal(g.bag.silk, 0)
})

test('old saves keep Starport links while disconnected lines survive a round trip', () => {
  const { g, c, bee, pump, mill, wind } = start()
  wind.target = c.sites[0].target = 0
  const copy = decode(JSON.stringify(g)).planets[0]
  assert.equal(copy.sites[bee.id].target, mill.id)
  assert.equal(copy.sites[mill.id].target, 0)
  assert.equal(copy.sites[wind.id].target, null)
  route(c, pump, null)
  assert.equal(decode(JSON.stringify(g)).planets[0].sites[pump.id].target, null)
  pump.target = 490
  assert.throws(() => decode(JSON.stringify(g)))
})

test('removing a belt stops future shipments, releases power and lets existing cargo arrive', () => {
  const { g, c, bee, mill } = start()
  bee.longArc = true
  advance(g, 4)
  assert.equal(c.cargo.filter((p) => p.from === bee.id).length, 1)
  route(c, bee, null)
  assert.equal(grid(c).load, 4)
  advance(g, 40)
  assert.equal(mill.inputs.nectar, 0)
  assert.equal(g.delivered.silk, 1)
  assert.equal(g.delivered.nectar, 0)
  assert.ok(c.cargo.every((p) => p.from !== bee.id))
})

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
  assert.ok(handcraft(g, 'pump'))
  assert.ok(handcraft(g, 'hatchery'))
  assert.equal(unlocked(g, 'hatchery'), true)
  assert.ok(objective(g) >= 3)
  assert.equal(collect(g), true)
  const h = build(c, 'hatchery', [1, 0, 0])
  assert.equal(mill.target, 0)
  route(c, mill, h)
  route(c, h, c.sites[0])
  const pump2 = build(c, 'pump', [0, 0, -1])
  assert.equal(pump2.target, null)
  route(c, pump2, h)
  assert.equal(collect(g), true)
  advance(g, 50)
  assert.ok(g.bag.wisp >= 4)
  assert.equal(collect(g), true)
  assert.equal(g.order, 4)
})
test('full inputs stop suppliers without creating automatic overflow belts', () => {
  const { g, c, bee, pump, mill } = start()
  assert.equal(canRoute(bee, pump), false)
  assert.equal(canRoute(bee, mill), true)
  assert.equal(canRoute(bee, c.sites[0]), true)
  route(c, pump, c.sites[0])
  advance(g, 40)
  assert.equal(mill.inputs.nectar, 4)
  assert.equal(g.bag.nectar, 0)
  assert.ok(g.bag.dew > 0)
  assert.equal(g.bag.silk, 0)
})
test('recycling refunds cost, clears connected cargo and disconnects surviving suppliers', () => {
  const { g, c, bee, mill } = start()
  advance(g, 4)
  const money = g.bag.coin
  recycle(g, mill)
  assert.equal(bee.target, null)
  assert.equal(g.bag.coin, money + mill.paid)
  assert.equal(g.delivered.nectar, 0)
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
  const pump = build(c, 'pump', [1, 0, 0])
  const hatchery = build(c, 'hatchery', [-1, 0, 0])
  hatchery.importStock = true
  route(c, pump, hatchery)
  route(c, hatchery, c.sites[0])
  const destination = g.planets[2]
  build(destination, 'wind', [0, 1, 0])
  const supply = build(destination, 'apiary', [-1, 0, 0])
  assert.equal(rate(g, destination, supply), 2)
  const spire = build(destination, 'spire', [1, 0, 0])
  spire.importStock = true
  route(destination, supply, spire)
  route(destination, spire, destination.sites[0])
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
test('settling costs wisps once, in order, and leaves each planet untouched', () => {
  const g = fresh()
  g.planets.push(colony(0))
  assert.equal(settle(g, 1), false)
  g.bag.wisp = 64
  assert.equal(settle(g, 2), false)
  for (let i = 1; i <= 4; i++) {
    assert.ok(settle(g, i))
    assert.equal(settle(g, i), false)
    assert.deepEqual(g.planets[i], colony(i))
  }
  assert.equal(g.bag.wisp, 0)
  assert.equal(settle(g, 5), false)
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
  const hatchery = build(c, 'hatchery', [0, 0, -1])
  hatchery.importStock = true
  route(c, hatchery, c.sites[0])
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
  assert.ok(handcraft(g, 'pump'))
  assert.ok(handcraft(g, 'hatchery'))
  const hatchery = build(c, 'hatchery', [1, 0, 0])
  const pump = build(c, 'pump', [-1, 0, 0])
  route(
    c,
    c.sites.find((s) => s.kind === 'mill'),
    hatchery,
  )
  route(c, pump, hatchery)
  route(c, hatchery, c.sites[0])
  claim()
  advance(g, 60)
  claim()
  function land(i) {
    assert.ok(settle(g, i))
    const target = g.planets[i]
    build(target, 'hub', [0, 0, 1])
    claim()
    return target
  }
  const water = land(1)
  route(water, build(water, 'pump', [-1, 0, 0]), water.sites[0])
  route(water, build(water, 'apiary', [1, 0, 0]), water.sites[0])
  build(water, 'wind', [0, 1, 0])
  claim()
  advance(g, 160)
  for (const i of [0, 1, 3]) {
    assert.ok(spend(g.bag, studyCost(g, i)))
    g.research[i]++
  }
  claim()
  const amber = land(2)
  assert.ok(handcraft(g, 'spire'))
  assert.ok(unlocked(g, 'spire'))
  build(amber, 'wind', [1, 0, 0])
  const spire = build(amber, 'spire', [-1, 0, 0])
  spire.importStock = true
  route(amber, spire, amber.sites[0])
  claim()
  advance(g, 1500)
  land(3)
  land(4)
  assert.ok(spend(g.bag, { seed: 5 }))
  const generated = colony(5, 49281, 2)
  build(generated, 'hub', [1, 0, 0])
  g.planets.push(generated)
  claim()
  assert.equal(g.order, 12)
  assert.deepEqual(decode(JSON.stringify(g)), g)
})

test('empty planets can be saved, revisited and simulated without adding anything', () => {
  const g = fresh()
  const c = colony(0)
  g.planets.push(c)
  assert.deepEqual(
    kinds.filter((k) => unlocked(g, k)),
    ['hub'],
  )
  assert.deepEqual(grid(c), { power: 0, load: 0, efficiency: 1 })
  assert.throws(() => build(c, 'apiary', [1, 0, 0]))
  catchUp(g, g.stamp + 3600000)
  assert.deepEqual(c, colony(0))
  assert.deepEqual(decode(JSON.stringify(g)), g)
  c.nextId = 1
  assert.throws(() => decode(JSON.stringify(g)))
  c.nextId = 0
  c.cargo.push({ from: 0, to: 0 })
  assert.throws(() => decode(JSON.stringify(g)))
})

test('manual work gives way to a paid production line on the starting budget', () => {
  const g = fresh(),
    c = colony(0)
  g.planets.push(c)
  const place = (kind, at) => {
    assert.ok(unlocked(g, kind), kind)
    assert.ok(spend(g.bag, { coin: machines[kind].gold }))
    const b = build(c, kind, at)
    assert.equal(b.target, null)
    return b
  }
  const hub = place('hub', [0, 0, 1])
  assert.equal(hub.id, 0)
  assert.equal(g.bag.coin, 240)
  assert.throws(() => build(c, 'hub', [0, 0, -1]))
  assert.deepEqual(
    kinds.filter((k) => unlocked(g, k)),
    [],
  )
  assert.equal(handcraft(g, 'pump'), false)
  assert.ok(handcraft(g, 'apiary'))
  const bee = place('apiary', [0.6, 0, 0.8])
  assert.ok(handcraft(g, 'pump'))
  const pump = place('pump', [-0.6, 0, 0.8])
  assert.equal(handcraft(g, 'mill'), false)
  assert.equal(g.bag.nectar, 1)
  assert.ok(handcraft(g, 'apiary'))
  assert.ok(handcraft(g, 'mill'))
  assert.equal(g.bag.silk, 1)
  assert.equal(g.delivered.silk, 0)
  assert.equal(g.bag.nectar, 0)
  assert.equal(g.bag.dew, 0)
  assert.equal(handcraft(g, 'hatchery'), false)
  const mill = place('mill', [0, -0.6, 0.8])
  assert.equal(grid(c).efficiency, 1)
  assert.equal(collect(g), true)
  for (const [a, b] of [
    [bee, mill],
    [pump, mill],
    [mill, hub],
  ])
    assert.equal(connect(g, a, b, smoothBends(a.at, [], b.at)), '')
  assert.ok(g.bag.coin < 150)
  assert.equal(unlocked(g, 'wind'), false)
  advance(g, 16)
  assert.ok(unlocked(g, 'wind'))
  assert.equal(unlocked(g, 'hatchery'), false)
  advance(g, 24)
  assert.equal(collect(g), true)
  place('wind', [0, 0.6, 0.8])
  assert.ok(handcraft(g, 'pump'))
  assert.ok(handcraft(g, 'hatchery'))
  place('hatchery', [1, 0, 0])
  place('pump', [0, 0, -1])
  assert.equal(grid(c).efficiency, 1)
  assert.deepEqual(decode(JSON.stringify(g)), g)
  assert.equal(unlocked(g, 'spire'), false)
})

test('previous saves keep starter factories and belts, while new colonies still require a Starport', () => {
  const { g, c } = start()
  delete g.learned
  delete c.junctions
  for (const site of c.sites) delete site.starter
  const loaded = decode(JSON.stringify(g))
  assert.equal(loaded.planets[0].sites[1].target, 4)
  for (const k of ['apiary', 'pump', 'mill', 'wind']) assert.ok(unlocked(loaded, k))
  assert.equal(unlocked(loaded, 'hatchery'), false)
  loaded.planets.push(colony(1))
  loaded.here = 1
  assert.deepEqual(
    kinds.filter((k) => unlocked(loaded, k)),
    ['hub'],
  )
  advance(loaded, 30)
  assert.ok(loaded.delivered.silk > 0)
  assert.deepEqual(loaded.planets[1], colony(1))
  assert.deepEqual(decode(JSON.stringify(loaded)), loaded)
  build(loaded.planets[1], 'hub', [0, 0, 1])
  assert.equal(unlocked(loaded, 'hub'), false)
  assert.equal(unlocked(loaded, 'apiary'), true)
})

test('drawn belts follow smooth bends on the sphere and longer detours cost time', () => {
  const a = [0, 0, 1],
    b = [1, 0, 0],
    bend = [0, 1, 0]
  const stroke = []
  for (let i = 0; i < 20; i++) sampleStroke(stroke, bend)
  assert.equal(stroke.length, 1)
  const bends = smoothBends(a, stroke, b)
  const path = beltPath(a, b, bends)
  assert.ok(path[0].distanceTo({ x: 0, y: 0, z: 1 }) < 1e-8)
  assert.ok(path.at(-1).distanceTo({ x: 1, y: 0, z: 0 }) < 1e-8)
  assert.ok(path.every((v) => Math.abs(v.length() - 1) < 1e-8))
  assert.ok(path.some((v) => v.y > 0.95))
  assert.ok(beltLength(a, b, bends) > beltLength(a, b) + 1)
  assert.equal(beltLength(a, b, bends, true), Math.PI * 1.5)
  for (let i = 0; i < maxStroke * 3; i++) sampleStroke(stroke, [Math.cos(i / 25), Math.sin(i / 25), 0])
  assert.ok(stroke.length <= maxStroke)
  assert.ok(smoothBends(a, stroke, b).length <= maxBends)
})

test('redrawing between the same endpoints preserves the old path for cargo already in transit', () => {
  const { g, c, bee, mill } = start(false)
  const original = smoothBends(bee.at, [[0, 1, 0]], mill.at)
  const replacement = smoothBends(bee.at, [[0, 0, 1]], mill.at)
  assert.ok(route(c, bee, mill, original))
  advance(g, 3.2)
  assert.equal(c.cargo.length, 1)
  assert.ok(route(c, bee, mill, replacement))
  advance(g, 3)
  const loaded = decode(JSON.stringify(g))
  const colony = loaded.planets[0]
  assert.deepEqual(colony.sites[bee.id].bends, replacement)
  assert.deepEqual(
    colony.cargo.map((p) => p.bends),
    [original, replacement],
  )
  assert.ok(colony.cargo[0].duration > colony.cargo[1].duration)
  route(colony, colony.sites[bee.id], null)
  assert.equal(colony.sites[bee.id].bends, undefined)
  advance(loaded, 20)
  assert.equal(colony.sites[mill.id].inputs.nectar, 2)
  assert.equal(colony.cargo.length, 0)
})

test('invalid saved stroke geometry is rejected on both machines and moving parcels', () => {
  const { g, c, bee, mill } = start(false)
  const tooMany = Array(maxBends + 1).fill([0, 1, 0])
  assert.equal(route(c, bee, mill, tooMany), false)
  assert.equal(bee.target, null)
  route(c, bee, mill, [[0, 0, 1]])
  advance(g, 3.2)
  for (const owner of [bee, c.cargo[0]]) {
    const bends = owner.bends
    for (const invalid of [[], [[1, 2, 3]], [[0, 1]], tooMany]) {
      owner.bends = invalid
      assert.throws(() => decode(JSON.stringify(g)))
    }
    owner.bends = bends
  }
  bee.target = null
  assert.throws(() => decode(JSON.stringify(g)))
})
