import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { layout, Flight } from '../../src/classic/flight.ts'
import { OrbitCamera } from '../../src/classic/orbit.ts'

const sizes = [
  [1280, 800, 227, 372.5],
  [390, 844, 156, 417],
  [844, 390, 105, 185.5],
  [2560, 1080, 339, 512.5],
]
const origin = { x: 0, y: 0 }
function close(a, b) {
  assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`)
}
const points = [new Vector3(), new Vector3(0.3, -0.4, 0.84), new Vector3(-0.9, 0.26, 0.1)]

test('The flight starts at the same pixel for every surface point, including after a roll or zoom', () => {
  const flight = new Flight()
  const orbit = new OrbitCamera()
  orbit.orbit(57, 381, 670)
  orbit.advance(3)
  orbit.orbit(-260, 66, 680)
  orbit.advance(3)
  for (const [w, h, radius, top] of sizes) {
    const map = layout(w, h, 5)
    const side = Math.round(radius * 4.25)
    orbit.frame(radius, side)
    for (const factor of [0.1, 20]) {
      orbit.dolly(factor)
      orbit.advance(4)
      for (const [id, path] of map.paths.entries()) {
        const f = flight.frame(map, id, orbit, top, 0, 0.33, -0.18, { x: 51, y: -73 })
        const center = flight.position(path.center)
        const local = flight.relativeTo(center, orbit.quaternion)
        const hit = flight.project(center, map, f)
        close(hit.radius, orbit.radius)
        close(hit.x, w / 2)
        close(hit.y, top)
        for (const pt of points) {
          const a = pt.clone().project(orbit),
            b = pt.clone().project(local)
          close(a.x * side, b.x * w)
          close(top - (a.y * side) / 2, ((1 - b.y) * h) / 2)
        }
        // No other planet or sun should pop into view when the viewport expands.
        for (const neighbor of [...map.paths.map((p) => p.center), new Vector3()]) {
          if (neighbor === path.center) continue
          const { x, y, radius, depth } = flight.project(flight.position(neighbor), map, f)
          assert.ok(
            depth < 0 || x < -radius || y < -radius || x > w + radius || y > h + radius,
            `neighbor visible from ${id} at ${w}x${h}`,
          )
        }
      }
    }
  }
})

test('All five destinations stay in view at system scale regardless of departure planet', () => {
  const flight = new Flight()
  const orbit = new OrbitCamera()
  for (const [w, h, radius, y] of sizes) {
    const map = layout(w, h, 5)
    orbit.frame(radius, radius * 4.25)
    for (const tilt of [-1, 0, 1]) {
      const positions = []
      for (let id = 0; id < 5; id++) {
        const f = flight.frame(map, id, orbit, y, 1, 0.34 * tilt, 0.23 * tilt, origin)
        for (const [i, path] of map.paths.entries()) {
          const point = flight.position(path.center)
          const hit = flight.project(point, map, f)
          assert.ok(
            hit.depth > 0 &&
              hit.x > hit.radius &&
              hit.x < w - hit.radius &&
              hit.y > hit.radius &&
              hit.y < h - hit.radius,
            `offscreen world ${i} at ${w}x${h}`,
          )
          if (id === 0) positions.push(hit)
          else for (const key of ['x', 'y', 'radius']) close(hit[key], positions[i][key])
          const center = new Vector3().project(flight.relativeTo(point, orbit.quaternion))
          close(((1 + center.x) * w) / 2, hit.x)
          close(((1 - center.y) * h) / 2, hit.y)
        }
      }
    }
  }
})

test('Dolly is continuous, monotone and can retrace a flight mid-zoom', () => {
  const flight = new Flight()
  const orbit = new OrbitCamera()
  for (const [w, h, radius, top] of sizes) {
    orbit.frame(radius, Math.round(radius * 4.25))
    const map = layout(w, h, 5)
    for (const [id, path] of map.paths.entries()) {
      const at = (t) => {
        const f = flight.frame(map, id, orbit, top, t, 0.1, 0.09, origin)
        return flight.project(flight.position(path.center), map, f)
      }
      const outward = Array.from({ length: 101 }, (_, index) => at(index / 100))
      for (let i = 100; i > 0; i--) {
        assert.ok(outward[i].radius < outward[i - 1].radius)
        assert.deepEqual(outward[i], at(i / 100))
      }
    }
  }
})
