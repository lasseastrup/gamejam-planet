import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Raycaster, Vector2, Vector3 } from 'three'
import { OrbitCamera } from '../../src/classic/orbit.ts'

const viewportHeight = 880
const halfTurn = viewportHeight / 1.1
const front = new Vector3(0, 0, 1)
const right = new Vector3(1, 0, 0)

function camera() {
  const view = new OrbitCamera()
  view.frame(240, 1020)
  return view
}

function settle(view) {
  for (let i = 0; i < 300; i++) if (!view.advance(1 / 60)) return
  assert.fail('Camera did not settle')
}

function close(a, b) {
  assert.ok(a.distanceTo(b) < 0.00001, `${a.toArray()} expected ${b.toArray()}`)
}

test('camera travels around the world, keeps the center in view and eases through the poles', () => {
  const cam = camera()
  const distance = cam.position.length()
  cam.orbit(0, halfTurn, viewportHeight)
  cam.advance(1 / 60)
  assert.ok(Math.abs(cam.position.angleTo(front) - Math.PI * 0.07) < 1e-8)
  for (let i = 0; i < 240; i++) {
    cam.advance(1 / 60)
    assert.ok(Math.abs(cam.position.length() - distance) < 1e-8)
    assert.ok(Math.abs(cam.position.dot(cam.up)) < 1e-8)
    close(cam.getWorldDirection(new Vector3()), cam.position.clone().normalize().negate())
  }
  close(cam.position.clone().normalize(), front.clone().negate())
  close(cam.up, new Vector3(0, -1, 0))
  cam.orbit(halfTurn / 2, 0, viewportHeight)
  settle(cam)
  close(cam.position.clone().normalize(), right.clone().negate())
})

test('drag damping matches across frame rates and can stop for a precise click', () => {
  const positions = [30, 60, 120].map((fps) => {
    const cam = camera()
    cam.orbit(halfTurn / 2, 0, viewportHeight)
    for (let i = 0; i < fps / 2; i++) cam.advance(1 / fps)
    assert.ok(cam.position.x < 0 && cam.position.z > 0)
    cam.stop()
    assert.equal(cam.advance(1 / fps), false)
    return cam.position
  })
  close(positions[0], positions[1])
  close(positions[1], positions[2])
})

test('focus, zoom and resize keep world-space hits aligned, and reset restores the original pose', () => {
  const cam = camera()
  const home = cam.position.clone()
  cam.orbit(234, -461, viewportHeight)
  settle(cam)
  const site = new Vector3(-2, 1, -3).normalize()
  cam.focusOn(site.toArray())
  settle(cam)
  close(cam.position.clone().normalize(), site)
  cam.dolly(0.1)
  settle(cam)
  assert.ok(cam.position.length() > home.length())
  assert.equal(cam.radius, 168)
  cam.frame(160, 680)
  cam.dolly(8)
  settle(cam)
  assert.ok(cam.position.length() < home.length())
  assert.equal(cam.radius, 160 * 1.3)
  const ray = new Raycaster()
  ray.setFromCamera(new Vector2(), cam)
  close(ray.ray.direction, site.clone().negate())
  const neighbor = site.clone().addScaledVector(cam.up, 0.3).normalize()
  const ndc = neighbor.clone().project(cam)
  assert.ok(ndc.y > 0)
  ray.setFromCamera(new Vector2(ndc.x, ndc.y), cam)
  close(ray.ray.direction, neighbor.sub(cam.position).normalize())
  cam.home()
  settle(cam)
  close(cam.position, home)
  close(cam.up, new Vector3(0, 1, 0))
  assert.equal(cam.radius, 160)
})
