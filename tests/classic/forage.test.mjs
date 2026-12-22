import test from 'node:test'
import assert from 'node:assert/strict'
import { build, colony, crafts, dot, fresh, handcraft } from '../../src/classic/sim.ts'
import { patches, nextPick, sourceFor, recipeHint, isSource } from '../../src/classic/forage.ts'
import { machines } from '../../src/classic/catalog.ts'

const coast = { ground: ([x]) => ({ water: x > 0 }), crowded: () => false }

test('Plants need a Starport and keep their positions across a reload, even at a pole', () => {
  const c = colony(0)
  assert.deepEqual(patches(c, coast), [])
  build(c, 'hub', [0, 1, 0])
  const plants = patches(c, coast)
  assert.deepEqual(plants, patches(structuredClone(c), coast))
  assert.equal(c.sites.length, 1)
  for (const kind of crafts) assert.ok(plants.some((p) => p.kind === kind))
  for (const [i, p] of plants.entries()) {
    assert.equal(coast.ground(p.at).water, p.kind === 'pump')
    assert.ok(Math.abs(dot(p.at, p.at) - 1) < 1e-10)
    assert.ok(dot(c.sites[0].at, p.at) < 0.99)
    for (const other of plants.slice(i + 1)) assert.ok(dot(p.at, other.at) < 0.954)
  }
})

test('A Starport on any principal axis has distinct harvest sites on the sphere', () => {
  for (const axis of [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ]) {
    for (const sign of [-1, 1]) {
      const c = colony(0)
      build(
        c,
        'hub',
        axis.map((x) => sign * x),
      )
      const spots = patches(c, coast)
      assert.equal(new Set(spots.map((p) => p.at.join(','))).size, 7)
      for (const p of spots) assert.ok(Math.abs(dot(p.at, p.at) - 1) < 1e-10)
    }
  }
})

test('Harvests stay reachable on dry terrain and move clear of player construction', () => {
  const c = colony(0)
  const dry = { ground: () => ({ water: false }), crowded: () => true }
  build(c, 'hub', [0, 0, -1])
  const plants = patches(c, dry)
  build(c, 'mill', plants[0].at)
  const moved = patches(c, dry)
  assert.ok(moved.every((p) => dot(p.at, plants[0].at) <= 0.99))
  assert.ok(crafts.every((k) => moved.some((p) => p.kind === k)))
  assert.deepEqual(moved.slice(0, plants.length - 1), plants.slice(1))
  assert.equal(c.sites.length, 2)
})

test('The next plant follows changing vault stock through all manual recipes', () => {
  const g = fresh()
  g.planets.push(colony(0))
  build(g.planets[0], 'hub', [0, 0, 1])
  for (const kind of crafts) {
    assert.ok(isSource(kind))
    assert.equal(sourceFor(machines[kind].output), kind)
  }
  assert.equal(sourceFor('coin'), undefined)
  assert.equal(recipeHint('mill'), '2 nectar + 1 dew')
  assert.ok(handcraft(g, 'apiary'))
  assert.ok(handcraft(g, 'pump'))
  assert.equal(nextPick(g, 'mill'), 'apiary')
  assert.ok(handcraft(g, 'apiary'))
  assert.equal(nextPick(g, 'mill'), 'mill')
  assert.ok(handcraft(g, 'mill'))
  g.planets.push(colony(1), colony(2))
  assert.equal(nextPick(g, 'spire'), 'pump')
  assert.ok(handcraft(g, 'pump'))
  assert.equal(nextPick(g, 'spire'), 'hatchery')
  assert.ok(handcraft(g, 'hatchery'))
  assert.equal(nextPick(g, 'spire'), 'apiary')
  g.bag.wisp++
  g.bag.nectar = 3
  assert.equal(nextPick(g, 'spire'), 'spire')
  assert.ok(handcraft(g, 'spire'))
  assert.equal(g.bag.seed, 1)
  assert.equal(g.delivered.seed, 0)
})
