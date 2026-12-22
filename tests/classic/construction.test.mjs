import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import {
  cellAngle,
  construct,
  gridSlots,
  placementAt,
  planConstruction,
} from '../../src/classic/construction.ts'
import { build, handcraft, colony, fresh, dot, recycle } from '../../src/classic/sim.ts'
import { decode } from '../../src/classic/storage.ts'

const front = [0, 0, 1],
  right = [1, 0, 0],
  up = [0, 1, 0]
const location = (x, y = 0) =>
  new Vector3(...front)
    .applyAxisAngle(new Vector3(...right), -cellAngle * y)
    .applyAxisAngle(new Vector3(...up), cellAngle * x)
    .toArray()
const close = (a, b) => assert.ok(new Vector3(...a).distanceTo(new Vector3(...b)) < 1e-8)
function settlement() {
  const g = fresh()
  const c = colony(0)
  g.planets.push(c)
  const hub = build(c, 'hub', front)
  handcraft(g, 'apiary')
  const land = {
    preview: (_, at) => ({
      bonus: at[1] > 0.05,
      error: c.sites.some((b) => dot(b.at, at) > Math.cos(0.082)) ? 'Occupied' : '',
    }),
    snap: (_, at) => at,
  }
  const pick = (at, free = false, drag = false) => placementAt(c.sites, land, 'apiary', at, right, free, drag)
  return { g, c, land, hub, pick }
}

test('the first neighbor sets the bearing, with free placement away from the grid or with Alt', () => {
  const { g, c, land, hub, pick } = settlement()
  const raw = location(1.14, 0.07)
  const { origin, dots } = pick(raw)
  assert.equal(dots.length, 8)
  close(origin.at, location(1))
  assert.equal(hub.pole, undefined)
  close(pick(raw, true).origin.at, raw)
  assert.equal(pick(raw, true).dots.length, 0)
  const distant = location(7.21)
  close(pick(distant).origin.at, distant)
  assert.equal(pick(distant).dots.length, 0)
  assert.ok(construct(g, land, planConstruction(land, 'apiary', origin)))
  close(hub.pole, up)
  close(c.sites[1].pole, up)
  const next = pick(location(2.15, 0.083)).origin
  close(next.at, location(2))
  const restored = decode(JSON.stringify(g)).planets[0]
  assert.deepEqual(gridSlots(restored.sites[1], front), gridSlots(c.sites[1], right))
  recycle(g, hub)
  recycle(g, c.sites[1])
  close(pick(raw).origin.at, location(1))
})

test('dragging from a placed anchor extends a row without purchasing that anchor again', () => {
  const { g, c, land, hub, pick } = settlement()
  const before = structuredClone(g)
  const row = planConstruction(land, 'apiary', pick(front, false, true).origin, location(5.1))
  assert.deepEqual(g, before)
  assert.equal(row.cost, 175)
  assert.equal(row.lots.length, 5)
  assert.ok(construct(g, land, row))
  assert.equal(g.bag.coin, 65)
  assert.equal(c.sites[0], hub)
  for (const [i, b] of c.sites.entries()) {
    close(b.at, location(i))
    assert.equal(b.target, null)
    close(b.pole, up)
  }
  assert.equal(construct(g, land, row), false)
  assert.equal(g.bag.coin, 65)
  assert.deepEqual(c.cargo, [])
})

test('parallel and perpendicular drags follow the same grid in both directions', () => {
  const { g, c, land, pick } = settlement()
  g.bag.coin = 1000
  const row = (start, end) => planConstruction(land, 'apiary', pick(start).origin, end)
  const first = row(location(1), location(5))
  assert.ok(construct(g, land, first))
  const parallel = row(location(5, 1.08), location(1.02, 1.13))
  assert.ok(construct(g, land, parallel))
  assert.equal(parallel.lots.length, 5)
  parallel.lots.forEach((lot, i) => {
    close(lot.at, location(5 - i, 1))
    close(c.sites[i + 6].at, lot.at)
    assert.ok(c.sites[i + 6].bonus)
  })
  const cross = row(location(3, -1), location(2.9, -4))
  assert.equal(cross.lots.length, 4)
  cross.lots.forEach((lot, i) => close(lot.at, location(3, -1 - i)))
})

test('a blocked site, a late obstruction or insufficient funds leaves the entire order untouched', () => {
  const { g, c, land, pick } = settlement()
  const before = structuredClone(g)
  const start = pick(location(1)).origin
  const coast = {
    ...land,
    preview: (kind, at) =>
      dot(at, location(2)) > 0.999 ? { error: 'Water', bonus: false } : land.preview(kind, at),
  }
  const blocked = planConstruction(coast, 'apiary', start, location(4))
  assert.equal(blocked.error, 'Water')
  assert.equal(construct(g, coast, blocked), false)
  const expensive = planConstruction(land, 'apiary', start, location(8))
  assert.equal(construct(g, land, expensive), false)
  assert.deepEqual(g, before)
  const pending = planConstruction(land, 'apiary', start, location(4))
  build(c, 'apiary', location(3))
  const changed = structuredClone(g)
  assert.equal(construct(g, land, pending), false)
  assert.deepEqual(g, changed)
})

test('grid directions survive polar placements and malformed orientations are rejected', () => {
  const { g, hub } = settlement()
  for (const at of [up, right, front]) {
    hub.at = at
    for (const pole of [undefined, up, right, front]) {
      hub.pole = pole
      for (const slot of gridSlots(hub, right)) {
        assert.ok(Math.abs(Math.hypot(...slot.at) - 1) < 1e-8)
        assert.ok(Math.abs(Math.hypot(...slot.pole) - 1) < 1e-8)
      }
    }
  }
  hub.pole = [0, 0, 0]
  assert.throws(() => decode(JSON.stringify(g)))
})
