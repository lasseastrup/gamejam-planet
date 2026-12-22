// Workbench: look at one character under any light and any mood.
import * as T from 'three'
import { generateWorld } from '../src/world/generate'
import type { PlanetId } from '../src/world/cast'
import { Living } from '../src/render/living'
import { Stage } from '../src/render/stage'
import { tiers, type TierName } from '../src/render/tiers'
import { paintSky, starField } from '../src/render/sky'
import { Sun, SUN_RADIUS } from '../src/render/sun'
import type { Mood } from '../src/render/face'

const q = new URLSearchParams(location.search)
const num = (k: string, d: number) => (q.has(k) ? Number(q.get(k)) : d)
const tier = { ...tiers[(q.get('tier') ?? 'AAA') as TierName] }
if (q.has('ratio')) tier.pixelRatio = num('ratio', 1)
const canvas = document.querySelector('canvas')!
const stage = new Stage(canvas, tier)
stage.resize(innerWidth, innerHeight)
const t0 = performance.now()
const id = (q.get('who') ?? 'bram') as PlanetId
const world = generateWorld(id, num('freq', tier.frequency), num('props', tier.props), num('grass', tier.grass))
console.log('generated', Math.round(performance.now() - t0), 'ms', world.terrain.vertexCount, 'grass', world.turf.count)
const p = new Living(world, tier)
stage.scene.add(p.view.root)
stage.addAir(p.view)
const sky = paintSky(stage.renderer, num('sky', 512))
stage.scene.background = sky
stage.scene.add(starField(600, 5000))
const sun = new Sun()
sun.u.uAwake.value = num('awake', 0.3)
stage.scene.add(sun)
p.phase = num('phase', 0.42)
p.face.snap((q.get('mood') ?? 'calm') as Mood)
if (q.has('extra')) p.face.express((q.get('mood') ?? 'calm') as Mood, JSON.parse(q.get('extra')!))
if (q.has('dawn')) p.view.uniforms.uDawn.value.w = num('dawn', 1)
if (q.has('staff')) p.view.uniforms.uStaff.value = num('staff', 1)
stage.aperture = num('dof', 0)
stage.exposure = num('exp', 0.66)

const place = () => {
  const yaw = num('yaw', 0),
    pitch = num('pitch', 0.06),
    dist = num('dist', 3.5) * p.who.scale
  const dir = new T.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
  const root = p.view.root
  const at = dir.multiplyScalar(dist).applyQuaternion(root.quaternion).add(p.position)
  stage.camera.position.copy(at)
  stage.camera.up.set(0, 1, 0).applyQuaternion(root.quaternion)
  const aim = new T.Vector3(num('ax', 0), num('ay', 0), num('az', 0)).multiplyScalar(p.who.scale).applyQuaternion(root.quaternion).add(p.position)
  stage.camera.lookAt(aim)
  stage.focus = at.distanceTo(p.position) - 1 * p.who.scale
}
let frame = 0
const frames = num('frames', 3)
const step = num('dt', 1 / 30)
let time = num('time', 3)
const warm = num('warm', 60)
for (let i = 0; i < warm; i++) {
  time += 1 / 60
  p.face.looking = true
  p.update(time, 1 / 60)
  place()
  p.face.lookAt.copy(stage.camera.position)
  if (q.has('look')) {
    const [x, y, z] = q.get('look')!.split(',').map(Number)
    p.face.lookAt.set(x, y, z).multiplyScalar(p.who.scale).applyQuaternion(p.view.root.quaternion).add(p.position)
  }
}
stage.occluders = [{ center: p.position, radius: p.who.scale }]
function tick() {
  time += step
  p.update(time, step)
  place()
  sun.update(time)
  p.view.renderShadows(stage.renderer, stage.scene)
  stage.render(time, step)
  frame++
  if (frame >= frames) {
    stage.renderer.getContext().finish()
    document.title = 'ready'
    ;(window as never as { ready: boolean }).ready = true
    console.log('triangles', stage.renderer.info.render.triangles, 'calls', stage.renderer.info.render.calls)
    if (!q.has('live')) return
  }
  requestAnimationFrame(tick)
}
void SUN_RADIUS
;(window as never as { p: Living; stage: Stage }).p = p
tick()
