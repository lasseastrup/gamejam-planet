import assert from 'node:assert/strict'
import test from 'node:test'
import { beltPath, smoothBends } from '../../src/classic/belts.ts'
import {
  beltPrice,
  connect,
  destinations,
  dispatch,
  distance,
  removeSection,
  segments,
  validNetwork,
} from '../../src/classic/network.ts'
import { build, colony, fresh, missing, recycle, tick } from '../../src/classic/sim.ts'
import { decode } from '../../src/classic/storage.ts'

function factory() {
  const g = fresh()
  const c = colony(0)
  g.planets.push(c)
  const hub = build(c, 'hub', [0, 0, 1])
  const bee = build(c, 'apiary', [0.8, 0, 0.6])
  const pump = build(c, 'pump', [-0.8, 0, 0.6])
  const mill = build(c, 'mill', [0, 0.6, 0.8])
  const hatchery = build(c, 'hatchery', [0, -0.8, 0.6])
  const link = (a, b, via = []) => connect(g, a, b, smoothBends(a.at, via, b.at))
  const tap = (from, to) => {
    const segment = segments(c).find((s) => s.from === from.id && s.to === to.id)
    const points = beltPath(segment.start, segment.end, segment.bends, segment.longArc)
    const index = Math.floor(points.length / 2)
    return { segment, index, at: points[index].toArray() }
  }
  return { g, c, hub, bee, pump, mill, hatchery, link, tap }
}
test('only the new stroke costs crowns, with discounts and no charge on failure', () => {
  const { g, c, hub, bee, pump, mill, tap, link } = factory()
  const start = g.bag.coin
  const bends = smoothBends(bee.at, [], hub.at)
  const direct = beltPrice(g, bee.at, hub.at, bends)
  const curved = smoothBends(bee.at, [mill.at], hub.at)
  const price = beltPrice(g, bee.at, hub.at, curved)
  assert.ok(price > direct)
  assert.equal(connect(g, bee, hub, curved), '')
  assert.equal(g.bag.coin, start - price)
  const length = distance(segments(c)[0])
  const target = tap(bee, hub)
  g.research[4] = 5
  assert.ok(beltPrice(g, bee.at, hub.at, curved) < price)
  const cost = beltPrice(g, pump.at, target.at, smoothBends(pump.at, [], target.at))
  g.bag.coin = cost - 1
  const before = JSON.stringify(g)
  assert.match(link(pump, target), /crowns/)
  assert.equal(JSON.stringify(g), before)
  g.bag.coin++
  assert.equal(link(pump, target), '')
  assert.equal(g.bag.coin, 0)
  const retained = segments(c)
    .filter((s) => s.from !== pump.id)
    .reduce((sum, s) => sum + distance(s), 0)
  assert.ok(Math.abs(retained - length) < 0.01)
  assert.deepEqual(destinations(c, pump), [hub])
})
test('mixed cargo merges onto one line and splits only to compatible receivers', () => {
  const { g, c, hub, bee, pump, mill, hatchery, link, tap } = factory()
  assert.equal(link(bee, hub), '')
  assert.equal(link(pump, tap(bee, hub)), '')
  const joint = c.junctions[0]
  assert.equal(link(tap(joint, hub), mill), '')
  assert.deepEqual(missing(c, mill), [])
  assert.equal(link(tap(c.junctions[1], hub), hatchery), '')
  assert.deepEqual(missing(c, hatchery), ['silk'])
  assert.deepEqual(destinations(c, bee), [hub, mill])
  assert.deepEqual(destinations(c, pump), [hub, hatchery, mill])
  const send = (b, k, avoid) => {
    const trip = dispatch(c, b, k, (d) => d !== avoid)
    assert.ok(trip)
    trip.commit()
    return trip.dest
  }
  assert.equal(send(bee, 'nectar'), hub)
  assert.equal(send(pump, 'dew'), hub)
  assert.equal(send(pump, 'dew'), mill)
  assert.equal(send(bee, 'nectar'), mill)
  assert.equal(send(pump, 'dew'), hatchery)
  assert.equal(send(pump, 'dew', mill), hub)
  assert.ok(validNetwork(decode(JSON.stringify(g)).planets[0]))
})
test('splitters survive save and reload, respect in-flight capacity, and retain cargo on a cut', () => {
  const { g, c, hub, bee, mill, link, tap } = factory()
  assert.equal(link(bee, hub), '')
  assert.equal(link(tap(bee, hub), mill), '')
  const joint = c.junctions[0]
  const send = () => {
    bee.progress = 1
    tick(g, 0.01)
  }
  send()
  assert.equal(c.cargo[0].to, 0)
  const copy = decode(JSON.stringify(g))
  copy.planets[0].sites[1].progress = 1
  tick(copy, 0.01)
  assert.equal(copy.planets[0].cargo[1].to, mill.id)
  mill.inputs.nectar = 3
  send()
  send()
  send()
  assert.deepEqual(
    c.cargo.map((p) => p.to),
    [0, mill.id, 0, 0],
  )
  removeSection(c, joint.id, mill.id)
  assert.deepEqual(destinations(c, bee), [hub])
  assert.equal(c.cargo[1].path.length, 2)
  removeSection(c, bee.id, joint.id)
  assert.equal(c.junctions.length, 0)
  const restored = decode(JSON.stringify(g))
  for (let i = 0; i < 150; i++) tick(restored, 0.1)
  assert.equal(restored.delivered.nectar, 3)
  assert.equal(restored.planets[0].sites[3].inputs.nectar, 4)
})
test('loops, impossible inputs and duplicated branches leave the original lines intact', () => {
  const { g, c, hub, bee, pump, mill, hatchery, link, tap } = factory()
  assert.equal(link(bee, hub), '')
  assert.equal(link(pump, tap(bee, hub)), '')
  assert.equal(link(tap(c.junctions[0], hub), mill), '')
  const [a, b] = c.junctions
  const original = JSON.stringify(g)
  assert.match(link(b, a), /loop/)
  assert.ok(link(b, mill))
  assert.ok(link(bee, hatchery))
  assert.ok(link(tap(bee, a), tap(bee, a)))
  assert.equal(JSON.stringify(g), original)
  const broken = structuredClone(g)
  broken.planets[0].junctions[1].links.push({ target: a.id })
  assert.throws(() => decode(JSON.stringify(broken)))
  recycle(g, mill)
  assert.deepEqual(destinations(c, bee), [hub])
  assert.deepEqual(destinations(c, pump), [hub])
  recycle(g, bee)
  assert.deepEqual(destinations(c, pump), [hub])
  assert.ok(validNetwork(c))
})
test('a saved branch carrying only dew can itself split without admitting nectar', () => {
  const { g, c, hub, bee, pump, hatchery, link, tap } = factory()
  const other = build(c, 'hatchery', [0, 1, 0])
  assert.equal(link(bee, hub), '')
  assert.equal(link(pump, tap(bee, hub)), '')
  assert.equal(link(tap(c.junctions[0], hub), hatchery), '')
  assert.equal(link(tap(c.junctions[1], hatchery), other), '')
  assert.deepEqual(destinations(c, bee), [hub])
  assert.deepEqual(destinations(c, pump), [hub, hatchery, other])
  recycle(g, pump)
  assert.deepEqual(destinations(c, bee), [hub])
  assert.ok(validNetwork(c))
  decode(JSON.stringify(g))
})

test('a bridge cuts both lines in one purchase and survives removing either supplier', () => {
  const { g, c, hub, bee, pump, mill, link, tap } = factory()
  assert.equal(link(bee, mill), '')
  assert.equal(link(pump, hub), '')
  const a = tap(pump, hub)
  const b = tap(bee, mill)
  const before = g.bag.coin
  assert.equal(link(a, b), '')
  assert.equal(g.bag.coin, before - beltPrice(g, a.at, b.at, smoothBends(a.at, [], b.at)))
  assert.equal(c.junctions.length, 2)
  assert.deepEqual(destinations(c, pump), [hub, mill])
  assert.deepEqual(destinations(c, bee), [mill])
  const restored = decode(JSON.stringify(g))
  recycle(g, bee)
  assert.deepEqual(destinations(c, pump), [hub, mill])
  recycle(restored, restored.planets[0].sites[2])
  assert.deepEqual(
    missing(
      restored.planets[0],
      restored.planets[0].sites.find((s) => s.id === mill.id),
    ),
    ['dew'],
  )
  assert.ok(validNetwork(restored.planets[0]))
})
test('splitting a boosted far-side belt preserves the long path and in-flight freight', () => {
  const { g, c, hub, bee, mill, link, tap } = factory()
  assert.equal(link(bee, hub), '')
  bee.longArc = true
  bee.progress = 1
  tick(g, 0.1)
  const length = distance(segments(c)[0])
  assert.ok(length > Math.PI)
  assert.equal(link(tap(bee, hub), mill), '')
  const main = segments(c).filter((s) => s.to !== mill.id)
  assert.ok(Math.abs(main.reduce((sum, s) => sum + distance(s), 0) - length) < 0.01)
  bee.progress = 1
  tick(g, 0.1)
  const saved = decode(JSON.stringify(g))
  const cargo = saved.planets[0].cargo
  assert.ok(cargo[0].longArc && cargo[1].longArc)
  assert.equal(cargo[0].path, undefined)
  assert.equal(cargo[1].path.length, 2)
  for (let i = 0; i < 200; i++) tick(saved, 0.1)
  assert.ok(saved.bag.nectar >= 4)
})
