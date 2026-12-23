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
          // It gets dark a long way out.
          col = evening(d, uSunAt, col, uBright);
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

/** Somebody, asleep, with somebody on top of them, holding something up. From close by to very far off. */
function* neighbour(i: number, how: number): Generator<void, T.BufferGeometry> {
  const near = how === 0,
    speck = how === 3,
    pick = <V>(...of: [V, V, V, V]) => of[how]
  const k = new Kit(400 + i)
  const kind = i % 10
  const ground = ['#7fd04c', '#2f95ea', '#f3b45a', '#f4f8ff', '#ff8fb8', '#7a5fd0', '#ffe05a', '#53c9b0', '#ff8660', '#b6e06a'][kind]
  const other = ['#3fa0ea', '#9ce05a', '#d9853c', '#a9d2f4', '#e8558a', '#4a3aa0', '#eab93c', '#fff0c0', '#ffd34d', '#6fb04c'][kind]
  const coat = ['#ff5a3c', '#2fb3a3', '#ffb52e', '#7a5cf0', '#ff6f9f', '#3f8fe0', '#58b15a', '#e0483a', '#f08a2c', '#4f62c9'][(i * 7 + 3) % 10]
  const fine = pick(1, 0.5, 0.34, 0.25)
  const soft = { soft: 0.75, gloss: 0.03 }
  k.ball(ground, [0, 0, 0], 1, [1, 1, 1], soft, pick(4, 2, 1.4, 0.8))
  yield
  const dir = (j: number, clear: number) => {
    // Not in their face, and not where somebody is standing.
    for (let t = 0; t < 40; t++) {
      va.set(hash(i * 31 + j * 7.3 + t) - 0.5, hash(i * 17 + j * 3.1 + t + 40) - 0.5, hash(i * 13 + j * 5.7 + t + 80) - 0.5).normalize()
      if ((va.z < 0 || Math.hypot(va.x, va.y - 0.06) > clear) && va.y < 0.86) break
    }
    return va
  }
  // Seas and meadows: what sticks out of slightly smaller balls.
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
    // As far as the coast, and no further. The rougher the ground, the higher above it.
    const c = 1.03 - a,
      coast = Math.atan2(Math.sin(wide), Math.cos(wide) - c),
      up = pick(1.001, 1.004, 1.013, 1.04)
    const e = new T.Euler().setFromQuaternion(qa.setFromUnitVectors(Y, dir(j, 0.6)))
    k.add(
      new T.SphereGeometry(a * up, pick(48, 24, 16, 8), pick(8, 4, 3, 1), 0, TAU, 0, coast),
      other,
      va.multiplyScalar(c * up).toArray() as XYZ,
      [e.x, e.y, e.z],
      { soft: 0.7, gloss: kind < 2 ? 0.35 : 0.03 },
    )
    yield
  }
  const stand = (d: T.Vector3, scale: number, draw: () => void) => {
    qa.setFromUnitVectors(Y, d)
    const e = new T.Euler().setFromQuaternion(qa)
    k.at(d.clone().multiplyScalar(0.99).toArray() as XYZ, [e.x, e.y, e.z], scale, draw)
  }
  const sides = pick(9, 7, 5, 4)
  for (let j = 0; j < 44; j++) {
    if (j % 8 === 7) yield
    const s = 0.17 + 0.13 * hash(i + j * 1.7)
    stand(dir(j + 50, 0.78), s, () => {
      const c = (i + j) % 3
      if (speck) {
        // Something or other.
        const what = [c ? '#ffab3a' : '#3f9f52', c ? '#5fc04c' : '#3f9f52', '#57ad5c', '#ffffff', c ? '#ffe0ec' : '#3f9f52', ['#cbb8ff', '#7ff0ff', '#ff9de0'][c], '#eab93c', ['#3f9f52', '#8ad45a', '#ffab3a'][c], ['#3f9f52', '#fff1d8', '#d9543f'][c], ['#3f9f52', '#8ad45a', '#ffab3a'][c]][kind]
        if (kind !== 6) k.add(new T.ConeGeometry(0.3, 0.95, 3, 1, true), what, [0, 0.45, 0], [0, 0, 0], soft)
      } else if (kind === 5) k.cone(['#cbb8ff', '#7ff0ff', '#ff9de0'][c], [0, 0.4, 0], 0.22, 0.95, [0, 0, 0], { gloss: 0.8, glow: 0.2 }, pick(6, 6, 4, 4))
      else if (kind === 2) {
        k.tube('#57ad5c', [0, 0.35, 0], 0.13, 0.75, 0.13, [0, 0, 0], soft, pick(8, 6, 4, 4))
        k.ball('#57ad5c', [0, 0.73, 0], 0.13, [1, 1, 1], soft, 0.5 * fine)
        k.rope('#57ad5c', [[0, 0.3, 0], [0.26, 0.34, 0], [0.28, 0.62, 0]], 0.08, 0.08, soft, pick(6, 4, 2, 2), pick(6, 5, 3, 3))
      } else if (kind === 6) k.ball('#eab93c', [0, -0.12, 0], 0.42, [1, 0.5, 1], soft, 0.8 * fine)
      else if (kind === 8 && c) {
        k.box('#fff1d8', [0, 0.25, 0], [0.5, 0.5, 0.5], near ? 0.02 : 0)
        k.add(new T.ConeGeometry(0.46, 0.4, 4), ['#d9543f', '#4f7fc9'][c - 1], [0, 0.68, 0], [0, Math.PI / 4, 0])
        k.box('#ffd95c', [0, 0.25, 0.26], [0.16, 0.18, 0.02], 0, [0, 0, 0], { glow: 0.7 })
      } else if (kind === 3 || c === 0) {
        k.tube('#8a5a3c', [0, 0.12, 0], 0.07, 0.3, 0.06, [0, 0, 0], {}, pick(6, 5, 3, 3))
        const leaf = kind === 3 ? '#5fa08a' : '#3f9f52'
        k.cone(leaf, [0, 0.45, 0], 0.33, 0.6, [0, 0, 0], soft, sides)
        k.cone(kind === 3 ? '#ffffff' : leaf, [0, 0.78, 0], 0.24, 0.5, [0, 0, 0], soft, sides)
      } else {
        k.tube('#8a5a3c', [0, 0.16, 0], 0.06, 0.4, 0.05, [0, 0, 0], {}, pick(6, 5, 3, 3))
        k.ball(kind === 4 ? '#ffe0ec' : ['#5fc04c', '#8ad45a', '#ffab3a'][(i + j) % 3], [0, 0.58, 0], 0.31, [1, 1.05, 1], soft, 0.6 * fine)
      }
    })
  }
  if (kind === 2 || kind === 7)
    for (const [r, t, c] of [[1.5, 0.05, '#ffe9b0'], [1.66, 0.075, '#ffae62'], [1.83, 0.035, '#fff0cf']] as const)
      k.add(new T.TorusGeometry(r, t, pick(8, 6, 4, 3), pick(120, 64, 40, 24)).scale(1, 1, 0.24), c, [0, 0, 0], [Math.PI / 2 - 0.32, 0.18, 0], { soft: 0.5 })

  yield
  // A face. There is always a face.
  const tag = (g: T.BufferGeometry, c: XYZ, part: number) => {
    const f = g.getAttribute('aFace')
    for (let q = 0; q < f.count; q++) f.setXYZW(q, ...c, part)
  }
  const spot = (x: number, y: number, draw: (c: XYZ) => void) => {
    const z = Math.sqrt(1 - x * x - y * y)
    k.push([x, y, z], [-Math.asin(y), Math.atan2(x, z), 0])
    draw([x, y, z])
    k.pop()
  }
  for (const s of [-1, 1]) {
    spot(s * 0.3, 0.12, (c) => {
      tag(k.ball('#fffdf5', [0, 0, 0.02], 0.2, [0.92, 1.1, 0.42], { gloss: 0.5 }, pick(2.4, 1.1, 0.7, 0.4)), c, 1)
      tag(k.ball('#241a30', [-s * 0.02, -0.01, 0.085], 0.108, [1, 1.1, 0.36], { gloss: 0.9 }, pick(2, 0.9, 0.55, 0.35)), c, 1)
      if (!speck) tag(k.ball('#ffffff', [-s * 0.02 - 0.035, 0.045, 0.12], 0.032, [1, 1, 0.4], { glow: 0.4 }, pick(1, 0.5, 0.3, 0.3)), c, 1)
      tag(k.rope('#3a2440', [[-0.15, 0.03, 0.0], [-0.08, -0.045, 0.022], [0, -0.07, 0.028], [0.08, -0.045, 0.022], [0.15, 0.03, 0.0]], 0.022, 0.022, { soft: 0.4 }, pick(18, 8, 6, 4), pick(6, 6, 4, 3)), c, 5)
    })
    if (!speck) spot(s * 0.52, -0.14, () => k.ball(kind === 4 ? '#ff5f8f' : '#ff9a94', [0, 0, 0], 0.09, [1.2, 0.8, 0.3], { soft: 1 }, pick(1.4, 0.7, 0.45, 0.4)))
  }
  spot(0, -0.2, (c) => tag(k.ball('#7a2030', [0, 0, 0], 0.075, [1.2, 1, 0.4], { gloss: 0.2 }, pick(1.6, 0.8, 0.5, 0.35)), c, 2))

  yield
  // Somebody.
  k.at([0, 0.975, 0], [0, 0.25 * (hash(i) - 0.5), 0], TALL, () => {
    if (speck) {
      k.cone(coat, [0, 0.3, 0], 0.34, 0.75, [0, 0, 0], soft, 5)
      k.ball('#ffe9cf', [0, 0.73, 0.02], 0.255, [1, 1, 1], { soft: 0.7 }, 0.3)
      k.cone(coat, [0.44, 0.85, 0.16], 0.1, 0.95, [0.2, 0, -0.3], soft, 3)
      return
    }
    if (how < 2) drawPilot(k, coat, { detail: fine, arms: false })
    else {
      // All that is left of it, from over there.
      k.lathe(coat, [0, 0, 0], [[0, 0], [0.345, 0.03], [0.33, 0.2], [0.235, 0.47], [0, 0.54]], [0, 0, 0], soft, 9)
      k.add(new T.TorusGeometry(0.165, 0.055, 4, 9), coat, [0, 0.52, 0], [Math.PI / 2 - 0.1, 0, 0], soft)
      k.ball('#ffe9cf', [0, 0.73, 0.02], 0.255, [1.04, 0.96, 0.98], { soft: 0.7 }, 0.6)
      for (const s of [-1, 1]) k.ball('#17131f', [s * 0.1, 0.745, 0.262], 0.038, [1, 1.25, 0.65], {}, 0.3)
      k.rope('#1d2440', [[0, 0.94, 0], [0.01, 1.04, 0], [0.05, 1.12, 0.01]], 0.018, 0.016, {}, 2, 3)
      k.ball(coat, [0.055, 1.15, 0.01], 0.05, [1, 1, 1], { gloss: 0.7, glow: 0.15 }, 0.35)
    }
    k.rope(coat, [[-0.2, 0.42, 0.02], [-0.36, 0.3, 0.06], [-0.33, 0.17, 0.16]], 0.085, 0.07, soft, pick(6, 5, 3, 3), pick(8, 6, 4, 4))
    k.ball('#ffe9cf', [-0.325, 0.135, 0.19], 0.066, [1, 1, 1], soft, 0.6 * fine)
    k.rope(coat, [[0.2, 0.42, 0.02], [0.44, 0.62, 0.1], [0.5, 1.2, 0.24]], 0.085, 0.07, soft, pick(8, 6, 4, 4), pick(8, 6, 4, 4))
    k.ball('#ffe9cf', [0.51, 1.27, 0.26], 0.078, [1.2, 0.8, 1.2], soft, 0.7 * fine)
  })
  yield
  // And this is what everybody has got.
  k.ball('#ffb04a', [LAMP[0], LAMP[1] - 0.085, LAMP[2]], 0.05, [1, 1, 1], { glow: 1 }, pick(0.9, 0.7, 0.4, 0.3))
  for (let j = 0; j < 6 && !speck; j++) {
    const a = (j / 6) * TAU + i
    k.ball(['#7fd46a', '#59b4f0', '#f0a04a', '#ffffff', '#ff7fa8', '#d9d0c8'][j], [LAMP[0] + Math.cos(a) * 0.105, LAMP[1] - 0.085 + Math.sin(a) * 0.028, LAMP[2] + Math.sin(a) * 0.105], 0.017, [1, 1, 1], { glow: 0.35 }, pick(0.5, 0.4, 0.3, 0.3))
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
const KINDS = 10
/** How large anybody has to be, in pixels from the middle to the edge, before they are drawn any better. */
const SIZES = [130, 34, 13]
const seen = new T.Frustum()
/** Everybody else, as far as anybody can see. */
export class Neighbours {
  readonly group = new T.Group()
  readonly spots: Spot[]
  private materials: ReturnType<typeof bigMaterial>[] = []
  readonly lamps: T.Points<T.BufferGeometry, T.ShaderMaterial>
  /** Of every kind one crowd for each way of drawing them, and who that is at the moment. */
  private crowds: T.InstancedMesh[] = []
  private readonly where: Float32Array
  private readonly wakes: Float32Array

  constructor(light: ReturnType<typeof createBigLight>, spots: Spot[], from: T.Vector3) {
    this.spots = spots
    this.where = new Float32Array(spots.length * 16)
    this.wakes = new Float32Array(spots.length)
    const m = bigMaterial(light, { haze: 620000, pale: 0.9 })
    m.uniforms.uObj.value.y = -1
    this.materials.push(m)
    const at = new Float32Array(spots.length * 3),
      seed = new Float32Array(spots.length * 2)
    for (const [i, s] of spots.entries()) {
      va.set(...LAMP)
        .applyMatrix4(this.matrix(s))
        .toArray(at, i * 3)
      m4.toArray(this.where, i * 16)
      // It starts next door, and it gets faster.
      const d = s.at.distanceTo(from)
      this.wakes[i] = Math.min(d / 260000, 0.77 + Math.max(0, d - 200000) / 660000) + 0.12 * hash(i)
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
            float ring = (length(position) - uRing) / (22000.0 + 0.06 * max(uRing, 0.0));
            float hit = exp(-ring * ring);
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
            gl_FragColor = vec4(vec3(1.0, 0.70, 0.30) * a * 1.5, min(a * 0.5, 1.0));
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
    const most = Math.ceil(this.spots.length / KINDS)
    for (let how = 0; how <= SIZES.length; how++)
      for (let kind = 0; kind < KINDS; kind++) {
        const g = yield* neighbour(kind, how)
        const mesh = new T.InstancedMesh(g, this.materials[0], most)
        g.setAttribute('aWake', new T.InstancedBufferAttribute(new Float32Array(most), 1))
        for (const a of [mesh.instanceMatrix, g.getAttribute('aWake')])
          (a as T.BufferAttribute).setUsage(T.DynamicDrawUsage)
        mesh.count = 0
        mesh.frustumCulled = false
        this.crowds.push(mesh)
        this.group.add(mesh)
        yield
      }
  }
  /** Just before the picture is taken: who is in it, and how closely is anybody going to look at them? */
  readonly look = (cam: T.PerspectiveCamera, height: number) => {
    if (!this.group.visible) return
    const { where, wakes, crowds, spots } = this,
      { x, y, z } = cam.position
    const zoom = (cam.projectionMatrix.elements[5] * height) / 2
    seen.setFromProjectionMatrix(m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse))
    for (const m of crowds) m.count = 0
    everybody: for (let i = 0; i < spots.length; i++) {
      const { at, r } = spots[i]
      for (const { normal: n, constant } of seen.planes)
        if (n.x * at.x + n.y * at.y + n.z * at.z + constant < -1.95 * r) continue everybody
      const wide = (zoom * r) / Math.max(Math.hypot(at.x - x, at.y - y, at.z - z) - r, r * 0.2)
      let how = 0
      while (wide < SIZES[how]) how++
      const m = crowds[how * KINDS + (i % KINDS)],
        to = m.instanceMatrix.array,
        n = m.count++
      for (let q = 0; q < 16; q++) to[n * 16 + q] = where[i * 16 + q]
      m.geometry.attributes.aWake.array[n] = wakes[i]
    }
    for (const m of crowds) {
      m.visible = m.count > 0
      if (!m.visible) continue
      for (const a of [m.instanceMatrix, m.geometry.attributes.aWake as T.BufferAttribute]) {
        a.clearUpdateRanges()
        a.addUpdateRange(0, m.count * a.itemSize)
        a.needsUpdate = true
      }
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
    const spots = yield* this.places(tier)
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
  private *places(tier: Tier): Generator<void, Spot[]> {
    const near = { A: 280, AA: 420, AAA: 700, AAAA: 1050, AAAAA: 1500 }[tier.crowd],
      all = near + { A: 200, AA: 500, AAA: 1300, AAAA: 2600, AAAAA: 4500 }[tier.crowd]
    const list: Spot[] = []
    // Who else lives round here? Nobody wants to look round in the whole world for that.
    const block = 18200,
      blocks = new Map<string, Spot[]>()
    const round = (p: T.Vector3, f: (key: string) => boolean) => {
      const [x, y, z] = [p.x, p.y, p.z].map((q) => Math.floor(q / block))
      for (let i = 0; i < 27; i++)
        if (f([x + (i % 3) - 1, y + (Math.floor(i / 3) % 3) - 1, z + Math.floor(i / 9) - 1].join()))
          return true
      return false
    }
    for (let i = 0; list.length < all && i < all * 40; i++) {
      if (i % 200 === 199) yield
      const far = list.length >= near,
        u = hash(i + 0.13),
        out = far ? 200000 + 330000 * u : 17000 + 185000 * u ** 1.25
      const arm = Math.floor(hash(i + 0.7) * 3)
      const a =
        arm * (TAU / 3) + Math.log(out / 9000) * 1.55 + (hash(i + 0.31) - 0.5) * (far ? 1.7 : 0.5 + 0.9 * u)
      const r = 2600 + 3800 * hash(i + 0.9) ** 2
      const at = new T.Vector3(
        Math.sin(a) * out,
        (hash(i + 0.57) - 0.5) * (9000 + Math.min(out, 200000) * 0.24),
        Math.cos(a) * out,
      )
      if (round(at, (k) => !!blocks.get(k)?.some((s) => s.at.distanceTo(at) < (s.r + r) * 1.35 + 900)))
        continue
      const spot = { at, r, spin: (hash(i + 0.21) - 0.5) * 1.5, lean: (hash(i + 0.44) - 0.5) * 0.5 }
      list.push(spot)
      const key = [at.x, at.y, at.z].map((q) => Math.floor(q / block)).join()
      blocks.set(key, [...(blocks.get(key) ?? []), spot])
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
