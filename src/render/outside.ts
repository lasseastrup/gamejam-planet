/** Out. */
import * as T from 'three'
import { hash, TAU } from '../core/util'
import { drawPilot } from '../play/pilot'
import { Saucer } from '../play/saucer'
import { geometryOf } from '../play/models'
import { NOISE_GLSL } from '../tinyplanet/render/shaders/noise'
import type { WorldData } from '../world/generate'
import { bigMaterial, createBigLight, MORNING_GLSL } from './big'
import { decal } from './decal'
import { Giant, GIANT } from './giant'
import { Kit, type XYZ } from './kit'
import { Living } from './living'
import type { Tier } from './tiers'

/** Which way the stitches go, up here. */
export const highSeam = new T.Vector3(0.35, 0.9, -0.11).normalize()

/** Morning, all the way round. */
export class Morning {
  readonly mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  constructor(sun: T.Vector3, bright: T.IUniform<number>) {
    const m = new T.ShaderMaterial({
      name: 'Morning',
      uniforms: {
        uSunAt: { value: sun },
        uPole: { value: highSeam },
        uSeam: { value: 0 },
        uTime: { value: 0 },
        uBright: bright,
      },
      vertexShader:
        'varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
      fragmentShader: /* glsl */ `
        ${NOISE_GLSL}
        ${MORNING_GLSL}
        uniform vec3 uSunAt, uPole; uniform float uSeam, uTime, uBright; varying vec3 vD;
        float wool(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 6; i++) { s += a * (1.0 - abs(snoise(p)) * 1.35); p = p * 2.03 + 9.1; a *= 0.5; } return s; }
        // How much cloud there is that way, and how thick it is.
        float cloud(vec3 d, float at, float size) {
          vec3 q = vec3(d.x, d.y * 2.1, d.z) * size + vec3(uTime * 0.005, 0.0, at);
          float where = snoise(q * 0.62 + 3.0) * 0.62 + snoise(q * 1.5 + at) * 0.22;
          return where + (wool(q * 1.6) - 0.45) * 0.52 - 0.10;
        }
        void main() {
          vec3 d = normalize(vD);
          float s = max(dot(d, uSunAt), 0.0), y = d.y;
          vec3 col = morning(d, uSunAt);
          col += vec3(1.0, 0.92, 0.72) * smoothstep(0.9983, 0.9988, s) * 7.0;
          // Somebody has made clouds out of wool.
          for (int i = 0; i < 2; i++) {
            float at = float(i) * 17.0, size = i == 0 ? 2.6 : 1.5;
            float n = cloud(d, at, size);
            float c = smoothstep(0.03, 0.22, n) * (i == 0 ? 0.80 : 0.96) * smoothstep(0.72, 0.22, abs(y + (i == 0 ? -0.10 : 0.20)));
            if (c < 0.004) continue;
            float toSun = cloud(normalize(d + (uSunAt - d * dot(uSunAt, d)) * 0.07 + vec3(0.0, 0.035, 0.0)), at, size);
            float lit = clamp(0.60 + (n - toSun) * 2.3, 0.0, 1.0);
            vec3 shade = mix(vec3(0.42, 0.42, 0.86), vec3(0.96, 0.50, 0.56), smoothstep(-0.40, 0.12, y));
            vec3 light = mix(vec3(1.02, 0.90, 0.84), vec3(1.34, 1.12, 0.82), pow(s, 2.0));
            col = mix(col, mix(shade, light, lit) + vec3(1.0, 0.7, 0.4) * pow(s, 7.0) * (1.0 - c) * 0.6, c);
          }
          // It gets dark a long way out, and bluer.
          float l = dot(col, vec3(0.3, 0.5, 0.2));
          vec3 night = mix(vec3(0.050, 0.022, 0.150), vec3(0.008, 0.012, 0.062), smoothstep(-0.15, 0.5, y));
          night += vec3(0.30, 0.085, 0.12) * exp(-pow((y + 0.10) * 5.0, 2.0)) * (0.22 + 0.78 * pow(s, 1.5));
          col = mix(night * (0.45 + 1.1 * l * l), col, smoothstep(0.1, 1.0, uBright));
          // It goes all the way round, if you know where to look.
          if (uSeam > 0.001) {
            float b = dot(d, uPole);
            vec3 a1 = normalize(cross(uPole, vec3(0.0, 1.0, 0.0))), a2 = cross(uPole, a1);
            float along = atan(dot(d, a2), dot(d, a1)) * 44.0;
            float w = max(fwidth(b), 1e-4);
            float dash = smoothstep(0.34, 0.28, abs(fract(along) - 0.5));
            float row = smoothstep(0.0024 + w, 0.0024 - w, abs(abs(b) - 0.0125)) * dash;
            col *= 1.0 - 0.20 * uSeam * exp(-b * b * 1700.0) + 0.16 * uSeam * exp(-b * b * 14000.0);
            col = mix(col, vec3(1.55, 0.95, 0.30), row * uSeam);
          }
          gl_FragColor = vec4(col, 1.0);
        }`,
      side: T.BackSide,
      depthWrite: false,
      depthTest: false,
    })
    this.mesh = new T.Mesh(new T.SphereGeometry(1, 48, 32), m)
    this.mesh.renderOrder = -30
    this.mesh.frustumCulled = false
    this.mesh.visible = false
  }
  get u() {
    return this.mesh.material.uniforms
  }
}

// ---------------------------------------------------------------- everybody else

const Y = new T.Vector3(0, 1, 0)
const va = new T.Vector3(),
  vb = new T.Vector3(),
  qa = new T.Quaternion(),
  qb = new T.Quaternion(),
  m4 = new T.Matrix4()
/** Where the lamp is, on a world that is one across. */
const LAMP: XYZ = [0.155, 1.57, 0.08]
/** How tall one pilot unit is, over there. */
const TALL = 0.3

/** Somebody, asleep, with somebody on top of them, holding something up. */
function* neighbour(i: number, near: boolean): Generator<void, T.BufferGeometry> {
  const k = new Kit(400 + i)
  const kind = i % 10
  const ground = ['#7fd04c', '#2f95ea', '#f3b45a', '#f4f8ff', '#ff8fb8', '#7a5fd0', '#ffe05a', '#53c9b0', '#ff8660', '#b6e06a'][kind]
  const other = ['#3fa0ea', '#9ce05a', '#d9853c', '#a9d2f4', '#e8558a', '#4a3aa0', '#eab93c', '#fff0c0', '#ffd34d', '#6fb04c'][kind]
  const coat = ['#ff5a3c', '#2fb3a3', '#ffb52e', '#7a5cf0', '#ff6f9f', '#3f8fe0', '#58b15a', '#e0483a', '#f08a2c', '#4f62c9'][(i * 7 + 3) % 10]
  const fine = near ? 1 : 0.5
  const soft = { soft: 0.75, gloss: 0.03 }
  k.ball(ground, [0, 0, 0], 1, [1, 1, 1], soft, near ? 4 : 1.8)
  yield
  const dir = (j: number, clear: number) => {
    // Not in their face, and not where somebody is standing.
    for (let t = 0; t < 40; t++) {
      va.set(hash(i * 31 + j * 7.3 + t) - 0.5, hash(i * 17 + j * 3.1 + t + 40) - 0.5, hash(i * 13 + j * 5.7 + t + 80) - 0.5).normalize()
      if ((va.z < 0 || Math.hypot(va.x, va.y - 0.06) > clear) && va.y < 0.86) break
    }
    return va
  }
  // Seas and meadows: slices of slightly larger balls.
  for (let j = 0; j < 8; j++) {
    const wide = 0.26 + 0.36 * hash(i * 5 + j)
    let a = 0.05,
      b = 0.995
    for (let n = 0; n < 22; n++) {
      const r = (a + b) / 2,
        c = 1.03 - r
      if (Math.acos(Math.min(1, (1 + c * c - r * r) / (2 * c))) < wide) a = r
      else b = r
    }
    dir(j, 0.6).multiplyScalar(1.03 - a)
    k.ball(other, va.toArray() as XYZ, a, [1, 1, 1], { soft: 0.7, gloss: kind < 2 ? 0.35 : 0.03 }, near ? 3 : 1.4)
    yield
  }
  const stand = (d: T.Vector3, scale: number, draw: () => void) => {
    qa.setFromUnitVectors(Y, d)
    const e = new T.Euler().setFromQuaternion(qa)
    k.at(d.clone().multiplyScalar(0.99).toArray() as XYZ, [e.x, e.y, e.z], scale, draw)
  }
  const n = near ? 44 : 16
  for (let j = 0; j < n; j++) {
    if (j % 8 === 7) yield
    const s = 0.17 + 0.13 * hash(i + j * 1.7)
    stand(dir(j + 50, 0.78), s, () => {
      const c = (i + j) % 3
      if (kind === 5) k.cone(['#cbb8ff', '#7ff0ff', '#ff9de0'][c], [0, 0.4, 0], 0.22, 0.95, [0, 0, 0], { gloss: 0.8, glow: 0.2 }, 6)
      else if (kind === 2) {
        k.tube('#57ad5c', [0, 0.35, 0], 0.13, 0.75, 0.13, [0, 0, 0], soft, 8)
        k.ball('#57ad5c', [0, 0.73, 0], 0.13, [1, 1, 1], soft, 0.5 * fine)
        k.rope('#57ad5c', [[0, 0.3, 0], [0.26, 0.34, 0], [0.28, 0.62, 0]], 0.08, 0.08, soft, 6, 6)
      } else if (kind === 6) k.ball('#eab93c', [0, -0.12, 0], 0.42, [1, 0.5, 1], soft, 0.8 * fine)
      else if (kind === 8 && c) {
        k.box('#fff1d8', [0, 0.25, 0], [0.5, 0.5, 0.5], 0.02)
        k.add(new T.ConeGeometry(0.46, 0.4, 4), ['#d9543f', '#4f7fc9'][c - 1], [0, 0.68, 0], [0, Math.PI / 4, 0])
        k.box('#ffd95c', [0, 0.25, 0.26], [0.16, 0.18, 0.02], 0, [0, 0, 0], { glow: 0.7 })
      } else if (kind === 3 || c === 0) {
        k.tube('#8a5a3c', [0, 0.12, 0], 0.07, 0.3, 0.06, [0, 0, 0], {}, 6)
        const leaf = kind === 3 ? '#5fa08a' : '#3f9f52'
        k.cone(leaf, [0, 0.45, 0], 0.33, 0.6, [0, 0, 0], soft, 9)
        k.cone(kind === 3 ? '#ffffff' : leaf, [0, 0.78, 0], 0.24, 0.5, [0, 0, 0], soft, 9)
      } else {
        k.tube('#8a5a3c', [0, 0.16, 0], 0.06, 0.4, 0.05, [0, 0, 0], {}, 6)
        k.ball(kind === 4 ? '#ffe0ec' : ['#5fc04c', '#8ad45a', '#ffab3a'][(i + j) % 3], [0, 0.58, 0], 0.31, [1, 1.05, 1], soft, 0.6 * fine)
      }
    })
  }
  if (kind === 2 || kind === 7)
    for (const [r, t, c] of [[1.5, 0.05, '#ffe9b0'], [1.66, 0.075, '#ffae62'], [1.83, 0.035, '#fff0cf']] as const)
      k.add(new T.TorusGeometry(r, t, 8, near ? 120 : 48).scale(1, 1, 0.24), c, [0, 0, 0], [Math.PI / 2 - 0.32, 0.18, 0], { soft: 0.5 })

  yield
  // A face. There is always a face.
  const tag = (g: T.BufferGeometry, c: XYZ, how: number) => {
    const f = g.getAttribute('aFace')
    for (let q = 0; q < f.count; q++) f.setXYZW(q, ...c, how)
  }
  const spot = (x: number, y: number, draw: (c: XYZ) => void) => {
    const z = Math.sqrt(1 - x * x - y * y)
    k.push([x, y, z], [-Math.asin(y), Math.atan2(x, z), 0])
    draw([x, y, z])
    k.pop()
  }
  for (const s of [-1, 1]) {
    spot(s * 0.3, 0.12, (c) => {
      tag(k.ball('#fffdf5', [0, 0, 0.02], 0.2, [0.92, 1.1, 0.42], { gloss: 0.5 }, near ? 2.4 : 1.1), c, 1)
      tag(k.ball('#241a30', [-s * 0.02, -0.01, 0.085], 0.108, [1, 1.1, 0.36], { gloss: 0.9 }, near ? 2 : 0.9), c, 1)
      tag(k.ball('#ffffff', [-s * 0.02 - 0.035, 0.045, 0.12], 0.032, [1, 1, 0.4], { glow: 0.4 }, near ? 1 : 0.5), c, 1)
      tag(k.rope('#3a2440', [[-0.15, 0.03, 0.0], [-0.08, -0.045, 0.022], [0, -0.07, 0.028], [0.08, -0.045, 0.022], [0.15, 0.03, 0.0]], 0.022, 0.022, { soft: 0.4 }, near ? 18 : 8, 6), c, 5)
    })
    spot(s * 0.52, -0.14, () => k.ball(kind === 4 ? '#ff5f8f' : '#ff9a94', [0, 0, 0], 0.09, [1.2, 0.8, 0.3], { soft: 1 }, near ? 1.4 : 0.7))
  }
  spot(0, -0.2, (c) => tag(k.ball('#7a2030', [0, 0, 0], 0.075, [1.2, 1, 0.4], { gloss: 0.2 }, near ? 1.6 : 0.8), c, 2))

  yield
  // Somebody.
  k.at([0, 0.975, 0], [0, 0.25 * (hash(i) - 0.5), 0], TALL, () => {
    drawPilot(k, coat, { detail: near ? 1 : 0.5, arms: false })
    k.rope(coat, [[-0.2, 0.42, 0.02], [-0.36, 0.3, 0.06], [-0.33, 0.17, 0.16]], 0.085, 0.07, soft, 6, 8)
    k.ball('#ffe9cf', [-0.325, 0.135, 0.19], 0.066, [1, 1, 1], soft, 0.6)
    k.rope(coat, [[0.2, 0.42, 0.02], [0.44, 0.62, 0.1], [0.5, 1.2, 0.24]], 0.085, 0.07, soft, 8, 8)
    k.ball('#ffe9cf', [0.51, 1.27, 0.26], 0.078, [1.2, 0.8, 1.2], soft, 0.7)
  })
  yield
  // And this is what everybody has got.
  k.ball('#ffb04a', [LAMP[0], LAMP[1] - 0.085, LAMP[2]], 0.05, [1, 1, 1], { glow: 1 }, 0.9)
  for (let j = 0; j < 6; j++) {
    const a = (j / 6) * TAU + i
    k.ball(['#7fd46a', '#59b4f0', '#f0a04a', '#ffffff', '#ff7fa8', '#d9d0c8'][j], [LAMP[0] + Math.cos(a) * 0.105, LAMP[1] - 0.085 + Math.sin(a) * 0.028, LAMP[2] + Math.sin(a) * 0.105], 0.017, [1, 1, 1], { glow: 0.35 }, 0.5)
  }
  yield
  return k.geometry()
} // prettier-ignore

export interface Spot {
  at: T.Vector3
  r: number
  spin: number
  lean: number
}
/** Everybody else, as far as anybody can see. */
export class Neighbours {
  readonly group = new T.Group()
  readonly spots: Spot[]
  private readonly from: T.Vector3
  private materials: ReturnType<typeof bigMaterial>[] = []
  readonly lamps: T.Points<T.BufferGeometry, T.ShaderMaterial>

  constructor(light: ReturnType<typeof createBigLight>, spots: Spot[], from: T.Vector3) {
    this.spots = spots
    this.from = from
    const m = bigMaterial(light, { haze: 620000, pale: 0.9 })
    m.uniforms.uObj.value.y = -1
    this.materials.push(m)
    const at = new Float32Array(spots.length * 3),
      seed = new Float32Array(spots.length * 2)
    for (const [i, s] of spots.entries()) {
      va.set(...LAMP)
        .applyMatrix4(this.matrix(s))
        .toArray(at, i * 3)
      seed[i * 2] = hash(i + 0.5)
      seed[i * 2 + 1] = s.r
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(at, 3))
    g.setAttribute('seed', new T.BufferAttribute(seed, 2))
    this.lamps = new T.Points(
      g,
      new T.ShaderMaterial({
        name: 'Lamps',
        uniforms: { uTime: light.uTime, uPx: { value: 1000 }, uOn: { value: 1 }, uRing: { value: -1e9 } },
        vertexShader: /* glsl */ `
          attribute vec2 seed; uniform float uTime, uPx, uOn, uRing; varying float vA;
          void main() {
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            gl_Position = projectionMatrix * mv;
            float want = seed.y * 0.95 * uPx / -mv.z;
            gl_PointSize = clamp(want, 0.02 * uPx, 0.5 * uPx);
            vA = 2.2 * uOn * (0.8 + 0.2 * sin(uTime * (1.5 + seed.x) + seed.x * 60.0)) * mix(0.55, 1.0, smoothstep(2.0, 24.0, want)) * smoothstep(620000.0, 90000.0, -mv.z);
            // It goes round like a song.
            float ring = length(position) - uRing;
            float hit = exp(-ring * ring / 5.0e8);
            vA *= 1.0 + 2.6 * hit;
            gl_PointSize *= 1.0 + 0.7 * hit;
          }`,
        fragmentShader: /* glsl */ `
          varying float vA;
          void main() {
            vec2 q = gl_PointCoord * 2.0 - 1.0; float r = length(q);
            if (r > 1.0) discard;
            float star = exp(-abs(q.x) * 14.0) * exp(-abs(q.y) * 3.0) + exp(-abs(q.y) * 14.0) * exp(-abs(q.x) * 3.0);
            float a = (0.55 / (0.07 + r * r * 9.0) * 0.14 + star * 0.8 + exp(-r * r * 90.0) * 3.0) * (1.0 - r) * vA;
            gl_FragColor = vec4(vec3(1.0, 0.70, 0.30) * a * 1.5, a * 0.5);
          }`,
        transparent: true,
        depthWrite: false,
        blending: T.CustomBlending,
        blendSrc: T.OneFactor,
        blendDst: T.OneMinusSrcAlphaFactor,
      }),
    )
    this.lamps.frustumCulled = false
    this.group.add(this.lamps)
  }
  *build(): Generator<void> {
    const { spots, from } = this,
      kinds = 10
    // The closest are looked at the hardest.
    const order = spots.map((s, i) => ({ s, i, d: s.at.distanceTo(from) / s.r })).sort((a, b) => a.d - b.d)
    const close = Math.min(40, Math.round(spots.length * 0.12))
    for (const near of [true, false])
      for (let kind = 0; kind < kinds; kind++) {
        const mine = order.filter((o, j) => j < close === near && o.i % kinds === kind)
        if (!mine.length) continue
        const g = yield* neighbour(kind, near)
        const mesh = new T.InstancedMesh(g, this.materials[0], mine.length)
        const wake = new Float32Array(mine.length)
        for (const [j, o] of mine.entries()) {
          mesh.setMatrixAt(j, this.matrix(o.s))
          wake[j] = o.s.at.distanceTo(from) / 260000 + 0.12 * hash(o.i)
        }
        g.setAttribute('aWake', new T.InstancedBufferAttribute(wake, 1))
        mesh.frustumCulled = false
        this.group.add(mesh)
        yield
      }
  }
  private matrix(s: Spot) {
    qa.setFromAxisAngle(vb.set(0, 0, 1), s.lean)
    qb.setFromAxisAngle(Y, s.spin)
    return m4.compose(s.at, qa.multiply(qb), vb.setScalar(s.r))
  }
  /** Below nought everybody is asleep; it goes outwards from us. */
  set wake(k: number) {
    for (const m of this.materials) m.uniforms.uObj.value.y = k
  }
  /** Mouths open, 0..1. */
  get sing() {
    return this.materials[0].uniforms.uObj.value.x
  }
  set sing(k: number) {
    for (const m of this.materials) m.uniforms.uObj.value.x = k
  }
}

// ---------------------------------------------------------------- all of it

/** How big the ground is that the giant stands on. */
export const HOME = 5200
/** Where on it the giant stands: a step away from the nose. */
const FEET = new T.Vector3(-0.3, -0.06, 0.95).normalize()

export class Outside {
  readonly group = new T.Group()
  readonly light = createBigLight()
  /** Towards the big sun. */
  readonly sun = new T.Vector3(-0.62, 0.5, 0.42).normalize()
  readonly morning: Morning
  readonly giant: Giant
  home!: Living
  parked!: Saucer
  readonly drill = new T.Group()
  others!: Neighbours
  /** The ground, as opposed to the giant. */
  readonly ground = new T.Group()

  constructor(readonly tier: Tier) {
    const L = this.light
    this.morning = new Morning(this.sun, L.uBright)
    L.uSun.value.set(1.1, 420)
    L.uSunTint.value.setRGB(1, 0.72, 0.42)
    L.uKey.value.copy(this.sun)
    this.dusk = 0
    this.giant = new Giant(L)
    this.group.add(this.morning.mesh, this.giant.group, this.ground)
    this.ground.visible = false
  }

  /** A great deal of work, a little at a time. It needs nobody in it yet. */
  *build(data: WorldData): Generator<void> {
    const L = this.light,
      { tier } = this

    // Somebody we know. One size up.
    const h = (this.home = new Living(data, tier))
    h.mag = HOME / h.who.scale
    h.sunny = this.sun
    const forehead = new T.Vector3(0, 1, 0).addScaledVector(FEET, -FEET.y).normalize(),
      right = new T.Vector3().crossVectors(forehead, FEET)
    h.pose = new T.Quaternion().setFromRotationMatrix(
      new T.Matrix4().makeBasis(right, FEET, forehead.clone().negate()).transpose(),
    )
    h.face.snap('asleep')
    h.face.asleep = true
    h.view.root.visible = false
    yield

    const toy = bigMaterial(L, { pale: 0.7 })
    this.drill.add(new T.Mesh(geometryOf('drill'), toy))
    this.drill.scale.setScalar(860)
    const crate = new T.Mesh(geometryOf('crate'), toy)
    crate.scale.setScalar(620)
    yield
    this.parked = new Saucer(tier.defines)
    yield
    this.parked.pilot.group.visible = false
    this.parked.group.scale.setScalar(GIANT / 0.72)
    this.put(this.drill, NOSE, -30)
    this.upright.copy(this.drill.quaternion)
    this.put(crate, BOX, 0, 0.5)
    this.put(this.parked.group, PARKED, 390, 2.6)
    this.ground.add(this.drill, crate, this.parked.group)
    // Things that stand somewhere have to look as if they do.
    const blob = (d: T.Vector3, r: number) =>
      h.ground.add(
        decal(this, d, r, (c, n) => {
          const g = c.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2)
          g.addColorStop(0, 'rgba(10,20,30,.62)')
          g.addColorStop(0.45, 'rgba(10,20,30,.4)')
          g.addColorStop(1, 'rgba(10,20,30,0)')
          c.fillStyle = g
          c.fillRect(0, 0, n, n)
        }),
      )
    blob(FEET, 0.075)
    yield
    blob(BOX, 0.1)
    yield
    blob(PARKED, 0.19)
    yield
    const spots = this.places(tier)
    yield
    this.others = new Neighbours(L, spots, new T.Vector3(0, 0, 9000))
    this.others.group.visible = false
    this.group.add(this.others.group)
    yield* this.others.build()
  }
  /** And whoever it all belongs to, in the right colour. */
  *dress(colour: string): Generator<void> {
    this.parked.paint(colour)
    yield
    yield* this.giant.build(colour)
    this.ready = true
  }
  ready = false
  /** The giant is going for a walk, so the ground had better stay where it is. */
  loose = false
  /** How far the drill has fallen over, 0..1. */
  topple = 0
  private readonly upright = new T.Quaternion()
  /** The ground at this spot, in the world, and which way is up there. */
  floor(x: number, z: number, o: T.Vector3, up?: T.Vector3) {
    const h = this.home
    qb.copy(h.pose!).invert()
    o.set(x, h.position.y + HOME, z)
    for (let i = 0; i < 3; i++) {
      va.copy(o).sub(h.position).normalize()
      up?.copy(va)
      const r = h.topAt(vb.copy(va).applyQuaternion(qb)) * HOME
      o.y = h.position.y + Math.sqrt(Math.max(0, r * r - (x - h.position.x) ** 2 - (z - h.position.z) ** 2))
    }
    return o
  }
  get living() {
    return this.home
  }

  /** Stand something on the ground. */
  private put(o: T.Object3D, dir: T.Vector3, lift = 0, turn = 0) {
    const d = dir.clone().normalize()
    const h = this.home
    o.position
      .copy(d)
      .applyQuaternion(h.pose!)
      .multiplyScalar(h.topAt(d) * HOME + lift)
    vb.copy(d).applyQuaternion(h.pose!)
    o.quaternion.setFromUnitVectors(Y, vb).multiply(qb.setFromAxisAngle(Y, turn))
  }

  /** Where everybody lives: round and round, like cream in coffee. */
  private places(tier: Tier) {
    const n = { A: 280, AA: 420, AAA: 700, AAAA: 1050, AAAAA: 1500 }[tier.name]
    const list: Spot[] = []
    for (let i = 0; list.length < n && i < n * 40; i++) {
      const u = hash(i + 0.13),
        out = 17000 + 185000 * u ** 1.25
      const arm = Math.floor(hash(i + 0.7) * 3)
      const a = arm * (TAU / 3) + Math.log(out / 9000) * 1.55 + (hash(i + 0.31) - 0.5) * (0.5 + 0.9 * u)
      const r = 2600 + 3800 * hash(i + 0.9) ** 2
      const at = new T.Vector3(
        Math.sin(a) * out,
        (hash(i + 0.57) - 0.5) * (9000 + out * 0.24),
        Math.cos(a) * out,
      )
      if (list.some((s) => s.at.distanceTo(at) < (s.r + r) * 1.35 + 900)) continue
      list.push({
        at,
        r,
        spin: (hash(i + 0.21) - 0.5) * 1.5 - a * 0 + Math.PI * 0,
        lean: (hash(i + 0.44) - 0.5) * 0.5,
      })
    }
    return list
  }

  show(on: boolean, o: { ground?: boolean; others?: boolean } = {}) {
    this.morning.mesh.visible = on
    this.giant.group.visible = on
    if (!this.ready) return
    this.ground.visible = this.home.view.root.visible = on && o.ground !== false
    this.others.group.visible = on && o.others !== false
  }

  /** 0: broad daylight. 1: the lamps are on. */
  set dusk(k: number) {
    const L = this.light
    L.uBright.value = 1 - 0.8 * k
    L.uKeyTint.value.setRGB(1.02, 0.86, 0.66).multiplyScalar(1 - 0.84 * k)
    L.uSkyTint.value.setRGB(0.42, 0.55, 0.8).multiplyScalar(1 - 0.72 * k)
    L.uFloorTint.value.setRGB(0.46, 0.3, 0.3).multiplyScalar(1 - 0.6 * k)
    this.dark = k
    if (this.ready) this.home.dim = 0.72 * k
  }
  private dark = 0
  /** The giant has moved; so has what it stands on. */
  update(dt: number, time: number, px: number) {
    if (!this.morning.mesh.visible) return
    this.light.uTime.value = time
    this.morning.u.uTime.value = time
    this.giant.update(dt, time)
    if (!this.ground.visible) return
    const h = this.home
    const feet = this.giant.group.position
    if (!this.loose)
      h.position.copy(feet).addScaledVector(vb.copy(FEET).applyQuaternion(h.pose!), -h.topAt(FEET) * HOME)
    h.update(time, dt)
    this.ground.position.copy(h.position)
    // Nobody is touching it.
    this.drill.quaternion
      .setFromAxisAngle(vb.set(0.5, 0, -0.86).normalize(), this.topple * 1.5)
      .multiply(this.upright)
    this.parked.daylight(h.view.uniforms)
    this.others.lamps.material.uniforms.uPx.value = px
    this.others.lamps.material.uniforms.uOn.value = 1 + 3.6 * this.dark
  }
}
/** X. */
const NOSE = new T.Vector3(0, 0, 1),
  BOX = new T.Vector3(-0.52, -0.12, 0.84).normalize(),
  PARKED = new T.Vector3(-0.594, -0.41, 0.689).normalize()

/** What comes in when somebody opens the top. */
export class Rays {
  readonly mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  constructor() {
    const N = 96,
      M = 14
    const pos: number[] = [],
      uv: number[] = [],
      ix: number[] = []
    // A few of them, one inside the other, so that it has some body.
    for (let s = 0; s < 5; s++) {
      const base = pos.length / 3,
        q = 1 - s * 0.18
      for (let j = 0; j <= M; j++)
        for (let i = 0; i <= N; i++) {
          const a = (i / N) * TAU,
            k = j / M
          const x = (68 + 70 * k) * q,
            z = (47 + 66 * k) * q
          pos.push(Math.cos(a) * x + k * 10, 183 - 262 * k, Math.sin(a) * z - 14 * k)
          uv.push(i / N, k, s)
          if (i && j) {
            const p = base + j * (N + 1) + i
            ix.push(p, p - 1, p - N - 2, p, p - N - 2, p - N - 1)
          }
        }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setAttribute('at', new T.Float32BufferAttribute(uv, 3))
    g.setIndex(ix)
    g.computeVertexNormals()
    this.mesh = new T.Mesh(
      g,
      new T.ShaderMaterial({
        name: 'Rays',
        uniforms: { uTime: { value: 0 }, uOn: { value: 0 } },
        vertexShader:
          'attribute vec3 at; varying vec3 vAt; varying vec3 vN; varying vec3 vP; void main() { vAt = at; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: /* glsl */ `
          uniform float uTime, uOn; varying vec3 vAt; varying vec3 vN; varying vec3 vP;
          float band(float x, float n, float s) { return 0.5 + 0.5 * sin(x * 6.28318 * n + s); }
          void main() {
            vec3 V = normalize(cameraPosition - vP);
            float face = pow(abs(dot(normalize(vN), V)), 1.7);
            float t = uTime * 0.05 + vAt.z * 2.1;
            float r = band(vAt.x, 5.0, t) * 0.5 + band(vAt.x, 11.0, -t * 1.7 + 1.0) * 0.32 + band(vAt.x, 23.0, t * 2.3) * 0.18;
            r = smoothstep(0.38, 0.86, r);
            float fall = smoothstep(0.0, 0.05, vAt.y) * pow(1.0 - vAt.y, 1.35);
            gl_FragColor = vec4(vec3(1.0, 0.86, 0.62) * r * fall * face * uOn * 0.30, 1.0);
          }`,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        side: T.DoubleSide,
      }),
    )
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 8
    this.mesh.visible = false
  }
  set on(k: number) {
    this.mesh.material.uniforms.uOn.value = k
    this.mesh.visible = k > 0.002
  }
}
