/** One thing in the world. If the beam has touched it, it is awake. */
import * as T from 'three'
import { ease, lerp, Spring, wander } from '../core/util'
import type { PropKind } from '../tinyplanet/planet/props'
import { SHADOW_LAYER } from '../tinyplanet/render/SunShadow'
import { toyMaterial, type Toy } from '../render/toy'
import { fullName, items, products, type Item, type Mod } from './catalog'
import { geometryOf } from './models'
import type { Place } from './place'

export type State = 'ground' | 'held' | 'air' | 'orbit' | 'hung' | 'gone'
export interface Ring {
  radius: number
  /** Bars per lap. */
  bars: number
  /** Which eighth of the lap it passes the front on. */
  slot: number
  /** Plane of the lap, planet space: `u` is the front, `v` a quarter lap later. */
  u: T.Vector3
  v: T.Vector3
}

const m4 = new T.Matrix4(),
  va = new T.Vector3(),
  vb = new T.Vector3(),
  vc = new T.Vector3(),
  qa = new T.Quaternion()
let count = 0

export class Thing {
  readonly key = ++count
  readonly id: string
  readonly item: Item | null
  place: Place
  state: State = 'ground'
  /** Planet space. */
  readonly pos = new T.Vector3()
  readonly vel = new T.Vector3()
  readonly dir = new T.Vector3(0, 0, 1)
  /** Which way is up for it, planet space. */
  readonly up = new T.Vector3(0, 1, 0)
  yaw = 0
  readonly mods = new Set<Mod>()
  readonly root = new T.Group()
  readonly body: T.Mesh<T.BufferGeometry, Toy>
  readonly toy: Toy
  readonly squash = new Spring(0, 260, 0.3)
  readonly grow = new Spring(0, 160, 0.45)
  readonly leanX = new Spring(0, 60, 0.22)
  readonly leanZ = new Spring(0, 60, 0.22)
  readonly lift = new Spring(0, 200, 0.4)
  /** Off the ground, in radii, because somebody has as good as got hold of it; and how far that is going. */
  raise = 0
  rise = 0
  /** 0..1 while it is singing. */
  sing = 0
  private singFor = 0
  private singLoud = 1
  awake = false
  /** Counts up; things that were just made should not be eaten by the next thing. */
  age = 0
  ring: Ring | null = null
  /** Eighth of the day on which dawn reaches it, and dusk. */
  step = -1
  dusk = -1
  note = 60
  /** Not to be grabbed or combined: part of the story. */
  fixed = false
  /** May not be combined, but can be carried. */
  solo = false
  /** Comes down again, however far out it is let go of. */
  homing = false
  /** Somebody has let go of it, and it has not come to rest yet. */
  meant = false
  /** Has nothing to contribute to the music. */
  mute = false
  /** Height in planet radii, for things that are not in the catalogue. */
  own = 0
  /** Held at a fixed distance from the middle, and stays wherever it is left. Moons do this. */
  leash = 0
  /** How strong a beam it takes. */
  heavy = 0
  highlight = 0
  /** A little more light on its face, for its close-up. */
  limelight = 0
  bounces = 0
  /** Bits of scenery hiding while it is here. */
  readonly standingOn: [PropKind, number][] = []
  /** How fast it turns to whoever is watching. */
  keen = 3
  /** Bends over to look whoever is watching in the eye, even from below. */
  peers = false
  /** Something it does every frame. */
  behave: ((dt: number, time: number) => void) | null = null
  private blinkAt = 1 + Math.random() * 4
  private blink = 0
  private extras: T.Object3D[] = []
  private bubble: T.Mesh | null = null
  private seed = Math.random() * 100
  private tipped = 0

  constructor(id: string, place: Place, geometry?: T.BufferGeometry) {
    this.id = id
    this.item = items[id] ?? null
    this.place = place
    this.toy = toyMaterial(place.living.view.uniforms, place.game.tier.defines, {
      doubleSide: true,
      name: 'Thing',
    })
    this.toy.uniforms.uObj.value.w = Math.random() * 6
    this.body = new T.Mesh(geometry ?? geometryOf(id), this.toy)
    this.body.layers.enable(SHADOW_LAYER)
    this.root.add(this.body)
    this.root.name = id
    place.living.ground.add(this.root)
    this.grow.x = 0.01
    this.grow.to = 1
  }

  get name() {
    return fullName(this.id, this.mods)
  }
  /** Height in planet radii, with everything it has been given. */
  get size() {
    const base = this.own || (this.item?.size ?? products[this.id as Mod]?.size ?? 0.1)
    return base * (this.mods.has('big') ? 2.3 : 1) * this.place.thingScale
  }
  get floats() {
    return (
      ((this.item?.floats ?? (this.id === 'bubble' ? 0.2 : 0)) + (this.mods.has('bubble') ? 0.09 : 0)) *
      this.place.thingScale
    )
  }
  get animal() {
    return !!this.item?.animal
  }

  /** Move to another world without appearing to move. */
  adopt(place: Place) {
    if (place === this.place) return
    const from = this.place,
      i = from.things.indexOf(this)
    if (i < 0) return
    from.fillIn(this)
    from.things.splice(i, 1)
    place.things.push(this)
    this.root.updateWorldMatrix(true, false)
    va.setFromMatrixPosition(this.root.matrixWorld)
    place.living.ground.updateWorldMatrix(true, false)
    place.living.ground.worldToLocal(va)
    this.pos.copy(va)
    this.vel.set(0, 0, 0)
    this.place = place
    place.living.ground.add(this.root)
    // Light from the new sky.
    Object.assign(this.toy.uniforms, place.living.view.uniforms)
    for (const e of this.extras)
      e.traverse((o) => o instanceof T.Mesh && Object.assign(o.material.uniforms, place.living.view.uniforms))
    this.toy.uniformsNeedUpdate = true
  }

  give(mod: Mod) {
    if (this.mods.has(mod)) return false
    this.mods.add(mod)
    const b = this.body.geometry.boundingBox!
    const u = this.toy.uniforms
    const extra = (o: T.Mesh) => {
      o.layers.enable(SHADOW_LAYER)
      this.body.add(o)
      this.extras.push(o)
      return o
    }
    const toy = (o: Parameters<typeof toyMaterial>[2] = {}) =>
      toyMaterial(this.place.living.view.uniforms, this.place.game.tier.defines, { doubleSide: true, ...o })
    if (mod === 'hat') {
      const [x, y, z, s] = hatOn[this.id] ?? [
        0,
        b.max.y - 0.05,
        0,
        Math.min(0.42, 0.2 + (b.max.x - b.min.x) * 0.2),
      ]
      const hat = extra(new T.Mesh(geometryOf('hat'), toy()))
      hat.position.set(x, y, z)
      hat.scale.setScalar(s * 1.25)
      hat.rotation.set(-0.06, 0, 0.13)
    }
    if (mod === 'ice') {
      u.uObj2.value.x = 1
      const c = b.getCenter(new T.Vector3()),
        s = b.getSize(new T.Vector3())
      const g = iceBox()
      const m = extra(new T.Mesh(g, toy({ ghost: true })))
      m.material = Object.assign(m.material as Toy, { depthWrite: false })
      ;(m.material as Toy).uniforms.uObj2.value.set(0, 0, 0, 0.4)
      m.layers.set(0)
      m.position.copy(c)
      m.scale.set(s.x + 0.2, s.y + 0.16, s.z + 0.2)
      m.renderOrder = 4
    }
    if (mod === 'bubble') {
      const c = b.getCenter(new T.Vector3())
      const m = extra(new T.Mesh(bubbleGeometry, bubbleMaterial(this.place)))
      m.layers.set(0)
      m.position.copy(c)
      m.scale.setScalar(b.getSize(new T.Vector3()).length() * 0.6)
      m.renderOrder = 5
      this.bubble = m
    }
    if (mod === 'rose') u.uObj2.value.z = 1
    if (mod === 'electric') u.uObj2.value.y = 1
    this.squash.kick(4)
    this.grow.kick(3)
    return true
  }

  /** Without it after all. */
  takeOff(mod: Mod) {
    if (!this.mods.delete(mod)) return false
    // Easier to undress completely and put the rest back on.
    const rest = [...this.mods]
    this.mods.clear()
    for (const e of this.extras) {
      e.removeFromParent()
      e.traverse((o) => o instanceof T.Mesh && (o.material as T.Material).dispose())
    }
    this.extras.length = 0
    this.bubble = null
    this.toy.uniforms.uObj2.value.set(0, 0, 0, this.toy.uniforms.uObj2.value.w)
    for (const m of rest) this.give(m)
    return true
  }

  /** Open its mouth for a moment. */
  hum(seconds: number, loud = 1) {
    this.singFor = seconds
    this.singLoud = loud
    if (loud > 0.6 && !this.mods.has('ice')) {
      this.lift.kick(1.1 * loud)
      this.squash.kick(-2.4 * loud)
    }
  }

  /** Put it somewhere on the ground at once. */
  stand(dir: T.Vector3) {
    this.dir.copy(dir).normalize()
    this.pos.copy(this.dir).multiplyScalar(this.place.floor(this.dir, this) + this.floats)
    this.up.copy(this.dir)
    this.state = 'ground'
  }

  update(dt: number, time: number) {
    this.age += dt
    const u = this.toy.uniforms
    // Eyes and mouth.
    this.blinkAt -= dt
    if (this.blinkAt < 0) {
      this.blink = 1
      this.blinkAt = 1.5 + Math.random() * 5
    }
    this.blink = Math.max(0, this.blink - dt * 7)
    this.singFor -= dt
    this.sing = lerp(this.sing, this.singFor > 0 ? this.singLoud : 0, ease(this.singFor > 0 ? 28 : 9, dt))
    const asleep = this.awake ? 0 : 1
    u.uObj.value.x = this.sing * (0.8 + 0.2 * Math.sin(time * 31 + this.seed))
    u.uObj.value.y = Math.max(asleep * (1 - this.sing), Math.sin(Math.min(1, this.blink) * Math.PI))
    u.uObj.value.z = lerp(u.uObj.value.z, this.singFor > 0 ? this.singLoud : 0, ease(6, dt))
    u.uLift.value = lerp(u.uLift.value, Math.max(this.highlight, this.limelight), ease(16, dt))
    this.behave?.(dt, time)

    const q = this.squash.step(dt)
    this.grow.step(dt)
    this.lift.step(dt)
    this.leanX.step(dt)
    this.leanZ.step(dt)
    this.raise = lerp(this.raise, this.rise, ease(this.rise ? 30 : 16, dt))
    const s = this.size * Math.max(0.001, this.grow.x)
    this.body.scale.set(s * (1 + q * 0.5), s * Math.max(0.2, 1 - q), s * (1 + q * 0.5))
    if (this.bubble) this.bubble.rotation.y = time * 0.3
    this.orient(time, this.age < dt * 2 ? 1 : ease(this.state === 'held' ? 10 : this.keen, dt))
  }
  /** Upright, and turned towards whoever is watching: some of the way there, or (1) at once. */
  orient(time: number, k: number) {
    const loose = this.state === 'orbit' || this.state === 'held' || this.state === 'hung'
    const up = va.copy(loose ? this.up : this.dir)
    // Seen from straight above everything is a roof, so lean back a little and show your face.
    const square = Math.max(0, this.place.gaze.dot(this.dir))
    const tip =
      (this.animal ? 1.25 : 0.7) *
      square *
      square *
      (this.state === 'orbit' ? 0 : 1) *
      (1 - Math.min(1, this.size * 1.6 - 0.35))
    if (tip > 0) up.addScaledVector(this.place.above, tip).normalize()
    this.tipped = up.angleTo(this.dir)
    let bob = 0
    if (this.floats > 0 && this.state === 'ground') bob = Math.sin(time * 1.4 + this.seed) * 0.012
    vb.copy(this.place.eye)
    if (this.peers) {
      vb.sub(this.pos).normalize()
      up.addScaledVector(vb, -up.dot(vb)).normalize()
    }
    vb.addScaledVector(up, -vb.dot(up))
    if (vb.lengthSq() < 1e-6) vb.set(0, 1, 0.01).addScaledVector(up, -up.y)
    vb.normalize()
    vc.crossVectors(up, vb)
    m4.makeBasis(vc, up, vb)
    qa.setFromRotationMatrix(m4)
    if (k < 1) this.root.quaternion.slerp(qa, k)
    else this.root.quaternion.copy(qa)
    const idle =
      this.state === 'ground' && this.animal && this.awake ? wander(time * 0.7, this.seed) * 0.22 : 0
    this.body.rotation.set(this.leanX.x, this.yaw + idle, this.leanZ.x)
    this.root.position.copy(this.pos).addScaledVector(up, Math.max(0, this.lift.x) * 0.05 + bob + this.raise)
    // Keep the back foot out of the soil.
    if (!loose && tip > 0)
      this.root.position.addScaledVector(
        this.dir,
        Math.sin(this.tipped) * this.size * Math.max(0, this.grow.x) * 0.16,
      )
  }

  dispose() {
    this.state = 'gone'
    this.root.removeFromParent()
    this.toy.dispose()
    for (const e of this.extras)
      e.traverse((o) => o instanceof T.Mesh && (o.material as T.Material).dispose())
  }
}

/** Where a hat goes: x, y, z and size in model units. */
const hatOn: Record<string, [number, number, number, number]> = {
  sheep: [0, 0.78, 0.36, 0.36],
  hippie: [0, 0.8, 0.36, 0.34],
  oddsheep: [0, 0.62, 0.36, 0.34],
  pricklamb: [0, 0.8, 0.36, 0.36],
  cow: [0, 0.86, 0.42, 0.34],
  buttercup: [0, 0.86, 0.42, 0.34],
  opera: [0, 0.8, 0.32, 0.3],
  camel: [0, 0.94, 0.42, 0.26],
  swan: [0, 0.97, 0.34, 0.22],
  penguin: [0, 0.9, 0, 0.44],
  lamb: [0, 0.86, 0.2, 0.4],
  snowman: [0, 0.76, 0, 0.36],
  tree: [0, 0.88, 0, 0.42],
  pine: [0, 0.86, 0, 0.24],
}

let ice: T.BufferGeometry | null = null
function iceBox() {
  if (ice) return ice
  const g = new T.BoxGeometry(1, 1, 1, 3, 3, 3).toNonIndexed()
  const p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const h = Math.sin(p.getX(i) * 31 + p.getY(i) * 57 + p.getZ(i) * 83) * 0.035
    const round = 1 - 0.09 * (Math.abs(p.getX(i)) > 0.4 && Math.abs(p.getY(i)) > 0.4 ? 1 : 0)
    p.setXYZ(i, p.getX(i) * (1 + h) * round, p.getY(i) * (1 + h), p.getZ(i) * (1 + h) * round)
  }
  g.computeVertexNormals()
  const n = p.count
  const colour = new Float32Array(n * 3),
    fx = new Float32Array(n * 4)
  const c = new T.Color('#bfe9ff')
  for (let i = 0; i < n; i++) {
    c.toArray(colour, i * 3)
    fx[i * 4 + 1] = 0.95
  }
  g.setAttribute('color', new T.BufferAttribute(colour, 3))
  g.setAttribute('aFx', new T.BufferAttribute(fx, 4))
  g.setAttribute('aFace', new T.BufferAttribute(new Float32Array(n * 4), 4))
  return (ice = g)
}

export const bubbleGeometry = new T.SphereGeometry(1, 40, 28)
export function bubbleMaterial(place: Place) {
  const u = place.living.view.uniforms
  return new T.ShaderMaterial({
    name: 'Bubble',
    uniforms: { uTime: u.uTime, uSunDir: u.uSunDir, uPlanetCenter: u.uPlanetCenter },
    vertexShader: /* glsl */ `
      uniform float uTime; varying vec3 vN; varying vec3 vP;
      void main() {
        vec3 p = position * (1.0 + 0.02 * sin(uTime * 2.3 + position.y * 5.0) + 0.015 * sin(uTime * 3.1 + position.x * 6.0));
        vN = normalize(mat3(modelMatrix) * normal);
        vec4 w = modelMatrix * vec4(p, 1.0); vP = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform vec3 uSunDir, uPlanetCenter; varying vec3 vN; varying vec3 vP;
      void main() {
        vec3 N = normalize(vN), V = normalize(cameraPosition - vP);
        float f = pow(1.0 - abs(dot(N, V)), 2.2);
        float day = smoothstep(-0.2, 0.3, dot(normalize(vP - uPlanetCenter), uSunDir)) * 0.85 + 0.15;
        float film = f * 5.0 + N.y * 2.4 + sin(N.x * 4.0 + uTime * 0.7) * 0.6;
        vec3 rainbow = 0.5 + 0.5 * cos(6.2832 * (film * 0.32 + vec3(0.0, 0.33, 0.67)));
        vec3 H = normalize(uSunDir + V);
        float s = pow(max(dot(N, H), 0.0), 180.0) * 4.0;
        vec3 rv = (viewMatrix * vec4(reflect(-V, N), 0.0)).xyz;
        vec2 w = abs(rv.xy - vec2(-0.45, 0.55)) - vec2(0.10, 0.13);
        float win = (1.0 - smoothstep(0.0, 0.06, max(w.x, w.y))) * step(0.0, rv.z + 0.6);
        gl_FragColor = vec4((rainbow * f * 1.15 + vec3(0.55, 0.85, 1.0) * f * 0.35 + win * 0.55) * day + s, f * 0.35);
      }`,
    transparent: true,
    depthWrite: false,
    blending: T.CustomBlending,
    blendSrc: T.OneFactor,
    blendDst: T.OneMinusSrcAlphaFactor,
  })
}
