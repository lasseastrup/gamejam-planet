/** What is round the outside of everything. */
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { clamp, ease, hash, lerp, smooth, TAU } from '../core/util'
import { NOISE_GLSL } from '../tinyplanet/render/shaders/noise'
import { bigMaterial, createBigLight, LIT_GLSL, WEAVE_GLSL, type Big } from './big'
import { Kit, type XYZ } from './kit'
import { coinArt, inks, labelArt, noteArt } from './print'
import { seamPole } from './sky'
import type { Tier } from './tiers'

// ---------------------------------------------------------------- the shape of it

const LOW = -112,
  MID = 14,
  TOP = 182
/** One thread of the lining. */
const THREAD = 1.2
const va = new T.Vector3(),
  vb = new T.Vector3(),
  vc = new T.Vector3()

const height = (t: number) =>
  t < 0.44 ? lerp(MID, LOW, Math.cos(((t / 0.44) * Math.PI) / 2)) : lerp(MID, TOP, (t - 0.44) / 0.56)
const level = (y: number) =>
  y < MID
    ? (Math.acos(clamp((y - MID) / (LOW - MID))) / Math.PI) * 2 * 0.44
    : 0.44 + ((y - MID) / (TOP - MID)) * 0.56
/** Gathers and creases, in units towards the middle. */
const folds = (u: number, t: number) => {
  const top = smooth(0.5, 1, t),
    low = smooth(0.5, 0.1, t)
  let f = 0
  f += top * 5.2 * Math.sin(u * 11 + 1.3 * Math.sin(u * 2) + t * 2)
  f += top * 2.6 * Math.sin(u * 23 + 2.1 + 3 * t)
  f += low * 5 * Math.sin(u * 7 + 2.4 * Math.sin(t * 9))
  f += 4.2 * Math.sin(u * 3 + t * 7 + 0.6) * Math.sin(t * 5 + u)
  f += 1.7 * Math.sin(u * 9 - t * 26) * (0.3 + low)
  return f * smooth(0, 0.12, t)
}
/** How far out the edge of a hole in it is, all the way round: not exactly a circle. */
export const worn = (a: number) =>
  1 +
  0.1 * Math.sin(a * 2 + 0.7) +
  0.055 * Math.sin(a * 3 + 2) +
  0.035 * Math.sin(a * 7 + 1) +
  0.02 * Math.sin(a * 17)
/** A point on the lining: `u` round it, `t` from the bottom to the hem, `open` how far somebody has pulled it apart. */
function lining(u: number, t: number, open: number, o: T.Vector3) {
  const round = t < 0.44 ? Math.sin(((t / 0.44) * Math.PI) / 2) ** 0.72 : 1
  const taper = smooth(0.56, 1, t)
  const wx = 166 * round * (1 - 0.12 * taper)
  const wz = round * lerp(lerp(150, 3.2, taper ** 0.8), lerp(150, 104, taper), open)
  // The hem is folded over once, so it is thicker.
  const hem = t > 0.93 ? Math.sin(((t - 0.93) / 0.07) * Math.PI) * 3.4 : 0
  const f = folds(u, t) * lerp(1 - 0.55 * taper, 1, open) + hem
  const c = Math.cos(u),
    s = Math.sin(u)
  const x = c * wx,
    z = s * wz
  // Inwards is across the cloth, not towards the middle.
  const nx = c / Math.max(wx, 1),
    nz = s / Math.max(wz, 1),
    l = Math.hypot(nx, nz) || 1
  return o.set(x - (nx / l) * f, height(t) - 7 * open * taper * Math.sin(u) ** 2, z - (nz / l) * f)
}
/** How far away the lining is in some direction from the sun. */
export function wall(dir: T.Vector3) {
  let a = 20,
    b = 400
  for (let i = 0; i < 26; i++) {
    const r = (a + b) / 2
    const x = dir.x * r,
      y = dir.y * r,
      z = dir.z * r
    let inside = y > LOW && y < TOP
    if (inside) {
      const t = level(y)
      const round = t < 0.44 ? Math.sin(((t / 0.44) * Math.PI) / 2) ** 0.72 : 1
      const taper = smooth(0.56, 1, t)
      const wx = 166 * round * (1 - 0.12 * taper),
        wz = round * lerp(150, 3.2, taper ** 0.8)
      const u = Math.atan2(z / wz, x / wx)
      lining(u, t, 0, vc)
      inside = Math.hypot(x, z) < Math.hypot(vc.x, vc.z)
    }
    if (inside) a = r
    else b = r
  }
  return (a + b) / 2
}

function* clothGeometry(around: number, up: number): Generator<void, T.BufferGeometry> {
  const n = (around + 1) * (up + 1)
  const g = new T.BufferGeometry()
  const pos = new Float32Array(n * 3),
    nor = new Float32Array(n * 3),
    pos2 = new Float32Array(n * 3),
    nor2 = new Float32Array(n * 3),
    uv = new Float32Array(n * 3)
  const e = 1e-3
  let k = 0
  for (let j = 0; j <= up; j++) {
    yield
    for (let i = 0; i <= around; i++, k++) {
      const t = (j / up) ** 0.9,
        u = (i / around) * TAU
      for (const [open, P, N] of [
        [0, pos, nor],
        [1, pos2, nor2],
      ] as [number, Float32Array, Float32Array][]) {
        lining(u, t, open, va).toArray(P, k * 3)
        const q = Math.max(t, 0.004)
        lining(u + e, q, open, vb).sub(lining(u - e, q, open, vc))
        const du = vb.clone()
        const dt = lining(u, Math.min(1, q + e), open, vb)
          .clone()
          .sub(lining(u, q - e, open, vc))
        vb.crossVectors(du, dt).normalize()
        // Facing in.
        if (vb.dot(va.lengthSq() > 1 ? va.clone().setY(va.y - MID) : va) > 0) vb.negate()
        vb.toArray(N, k * 3)
      }
      uv[k * 3] = (u / TAU) * 940
      uv[k * 3 + 1] = t
      uv[k * 3 + 2] = folds(u, t) / 9
    }
  }
  const ix: number[] = []
  for (let j = 0; j < up; j++)
    for (let i = 0; i < around; i++) {
      const a = j * (around + 1) + i,
        b = a + 1,
        c = a + around + 1,
        d = c + 1
      ix.push(a, b, c, b, d, c)
    }
  g.setAttribute('position', new T.BufferAttribute(pos, 3))
  g.setAttribute('normal', new T.BufferAttribute(nor, 3))
  g.setAttribute('aPos2', new T.BufferAttribute(pos2, 3))
  g.setAttribute('aNor2', new T.BufferAttribute(nor2, 3))
  g.setAttribute('aUv', new T.BufferAttribute(uv, 3))
  g.setIndex(ix)
  return g
}

// ---------------------------------------------------------------- things people keep in pockets

/** A biscuit. Somebody has had a bite. */
function* biscuitGeometry(R: number, H: number): Generator<void, T.BufferGeometry> {
  const bite = new T.Vector2(R * 1.1, R * 0.12),
    bitten = R * 0.56
  const edge = (a: number) => {
    const c = Math.cos(a),
      s = Math.sin(a)
    let r = R * (1 + 0.018 * Math.sin(a * 5 + 1) + 0.012 * Math.sin(a * 13))
    // Where a mouth with quite small teeth has been.
    const b = c * bite.x + s * bite.y
    const wide = bitten * (1 + 0.045 * Math.abs(Math.sin(a * 24)))
    const q = b * b - bite.lengthSq() + wide * wide
    if (b > 0 && q > 0) r = Math.min(r, b - Math.sqrt(q))
    return r
  }
  // Profile, from the middle of the top, over the edge, to the middle of the bottom.
  const line: [number, number][] = []
  for (let i = 0; i <= 14; i++) line.push([(i / 14) * 0.9, 0.5 + 0.03 * Math.sin((i / 14) * 3)])
  for (let i = 1; i <= 7; i++)
    line.push([0.9 + 0.1 * Math.sin((i / 8) * Math.PI), 0.5 * Math.cos((i / 8) * Math.PI)])
  for (let i = 14; i >= 0; i--) line.push([(i / 14) * 0.9, -0.5])
  const N = 220
  const pos: number[] = [],
    col: number[] = [],
    ix: number[] = []
  const dough = new T.Color('#d79a52'),
    brown = new T.Color('#9a5a26'),
    c = new T.Color()
  for (const [i, [x, y]] of line.entries()) {
    if (i % 6 === 0) yield
    for (let j = 0; j <= N; j++) {
      const a = (j / N) * TAU,
        r = edge(a) * x
      const bump = 0.05 * Math.sin(r * 0.7 + a * 3) * Math.sin(a * 7 + r * 0.4)
      pos.push(Math.cos(a) * r, Math.sin(a) * r, (y + (Math.abs(y) > 0.4 ? bump : 0)) * H)
      c.copy(dough).lerp(brown, smooth(0.72, 1, x) * (edge(a) < R * 0.93 ? 0.1 : 0.85))
      col.push(c.r, c.g, c.b)
      if (i && j) {
        const p = i * (N + 1) + j
        ix.push(p, p - 1, p - N - 2, p, p - N - 2, p - N - 1)
      }
    }
  }
  yield
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3))
  g.setIndex(ix)
  g.computeVertexNormals()
  plain(g, { soft: 0.3 })
  const k = new Kit(12)
  for (let i = 0; i < 38; i++) {
    if (i % 4 === 0) yield
    const a = hash(i) * TAU,
      r = Math.sqrt(hash(i + 50)) * R * 0.86
    if (r > edge(a) * 0.93) continue
    const s = i % 2 ? 1 : -1
    k.lump(
      '#3a1d12',
      [Math.cos(a) * r, Math.sin(a) * r, s * H * 0.51],
      R * (0.045 + 0.05 * hash(i + 99)),
      [1, 1, 0.62],
      0.035,
      { gloss: 0.5 },
      3,
    )
  }
  return mergeGeometries([g.toNonIndexed(), k.geometry()])!
}
/** Give home-made geometry the same attributes as the kit's. */
function plain(g: T.BufferGeometry, l: { glow?: number; gloss?: number; sway?: number; soft?: number }) {
  const n = g.getAttribute('position').count
  const fx = new Float32Array(n * 4)
  for (let i = 0; i < n; i++) fx.set([l.glow ?? 0, l.gloss ?? 0, l.sway ?? 0, l.soft ?? 0], i * 4)
  g.setAttribute('aFx', new T.BufferAttribute(fx, 4))
  g.setAttribute('aFace', new T.BufferAttribute(new Float32Array(n * 4), 4))
  return g
}
/** A sheet with thickness enough to have two sides, bent by whoever asks. */
export function sheetGeometry(
  w: number,
  h: number,
  nx: number,
  ny: number,
  bend: (x: number, y: number, o: T.Vector3) => void,
  colour: string,
  look: Parameters<typeof plain>[1],
) {
  const g = new T.PlaneGeometry(w, h, nx, ny)
  const flat = g.getAttribute('position').clone()
  const p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    bend(flat.getX(i), flat.getY(i), va)
    p.setXYZ(i, va.x, va.y, va.z)
  }
  g.computeVertexNormals()
  const c = new T.Color(colour)
  const col = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) c.toArray(col, i * 3)
  g.setAttribute('color', new T.BufferAttribute(col, 3))
  g.deleteAttribute('uv')
  return plain(g, look)
}

function* sweetGeometry(): Generator<void, T.BufferGeometry> {
  const k = new Kit(8)
  const pink = '#ff5c93',
    cream = '#fff1dc'
  // The stripes go round the way the paper was twisted.
  const ball = (colour: string, odd: number) => {
    const pos: number[] = []
    const N = 144,
      M = 44
    const point = (i: number, j: number) => {
      const b = (i / M) * Math.PI,
        a = (j / N) * TAU + Math.cos(b) * 0.9
      pos.push(-Math.cos(b) * 8.9, Math.sin(b) * Math.sin(a) * 7.4, Math.sin(b) * Math.cos(a) * 7.4)
    }
    for (let i = 0; i < M; i++)
      for (let j = 0; j < N; j++) {
        if (Math.floor((j / N) * 12) % 2 !== odd) continue
        for (const [p, q] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) point(i + p, j + q) // prettier-ignore
      }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    const n = new Float32Array(pos.length)
    for (let i = 0; i < pos.length; i += 3)
      va.set(pos[i] / 8.9 ** 2, pos[i + 1] / 7.4 ** 2, pos[i + 2] / 7.4 ** 2)
        .normalize()
        .toArray(n, i)
    g.setAttribute('normal', new T.BufferAttribute(n, 3))
    k.add(g, colour, [0, 0, 0], [0, 0, 0], { gloss: 0.78, soft: 0.3 })
  }
  ball(pink, 0)
  yield
  ball(cream, 1)
  yield
  // Both ends, twisted.
  for (const s of [-1, 1]) {
    const pos: number[] = [],
      cols: number[] = [],
      ix: number[] = []
    const N = 120,
      M = 12
    for (let i = 0; i <= M; i++)
      for (let j = 0; j <= N; j++) {
        const q = i / M,
          b = (j / N) * TAU
        const r = (1.1 + 6.2 * q ** 1.15) * (1 + (0.1 + 0.16 * q) * Math.sin(b * 11 + q * 1.4))
        pos.push(
          s * (8.3 + 6.4 * q + 0.5 * Math.sin(b * 11 + 1.5) * q),
          Math.sin(b + q * 0.5) * r,
          Math.cos(b + q * 0.5) * r,
        )
        const c = new T.Color(Math.sin(b * 6) > 0 ? pink : cream)
        cols.push(c.r, c.g, c.b)
        if (i && j) {
          const v = i * (N + 1) + j
          ix.push(v, v - 1, v - N - 2, v, v - N - 2, v - N - 1)
        }
      }
    const e = new T.BufferGeometry()
    e.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    e.setIndex(ix)
    e.computeVertexNormals()
    e.setAttribute('color', new T.Float32BufferAttribute(cols, 3))
    const made = k.add(e, cream, [0, 0, 0], [0, 0, 0], { gloss: 0.72, soft: 0.5 })
    const paint = made.getAttribute('color'),
      from = e.toNonIndexed().getAttribute('color')
    ;(paint.array as Float32Array).set(from.array as Float32Array)
  }
  return k.geometry()
}

function fluffGeometry() {
  // One curly hair.
  const k = new Kit(4)
  const line: XYZ[] = []
  for (let i = 0; i <= 9; i++) {
    const a = i * 0.72
    line.push([
      i * 0.17 - 0.76 + 0.32 * Math.cos(a),
      0.42 * Math.sin(a),
      0.3 * Math.sin(a * 0.6 + 1) + 0.1 * Math.cos(a * 1.7),
    ])
  }
  k.rope('#ffffff', line, 0.011, 0.007, { soft: 1 }, 30, 4)
  return k.geometry()
}

/** Two strands twisted together, strung between two places and drooping in the middle. */
export class Yarn {
  readonly mesh: T.Mesh<T.BufferGeometry, Big>
  private readonly n: number
  private readonly m = 10
  /** Extra sideways wobble, when somebody has just let go. */
  shiver = 0
  constructor(
    light: Pocket['light'],
    colour: string,
    readonly thick: number,
    segments = 160,
    /** Bright enough to be seen by itself. */
    glow = 0,
  ) {
    this.n = segments
    const count = (segments + 1) * (this.m + 1)
    const g = new T.BufferGeometry()
    g.setAttribute(
      'position',
      new T.BufferAttribute(new Float32Array(count * 3), 3).setUsage(T.DynamicDrawUsage),
    )
    g.setAttribute(
      'normal',
      new T.BufferAttribute(new Float32Array(count * 3), 3).setUsage(T.DynamicDrawUsage),
    )
    const col = new Float32Array(count * 3)
    const c = new T.Color(colour)
    for (let i = 0; i < count; i++) c.toArray(col, i * 3)
    g.setAttribute('color', new T.BufferAttribute(col, 3))
    plain(g, { soft: 0.8, glow })
    const ix: number[] = []
    for (let i = 0; i < segments; i++)
      for (let j = 0; j < this.m; j++) {
        const a = i * (this.m + 1) + j,
          b = a + this.m + 1
        ix.push(a, a + 1, b, a + 1, b + 1, b)
      }
    g.setIndex(ix)
    this.mesh = new T.Mesh(g, bigMaterial(light, {}))
    this.mesh.frustumCulled = false
  }
  /** From one end to the other through a couple of points in between. */
  lay(points: T.Vector3[], time: number) {
    const curve = new T.CatmullRomCurve3(points, false, 'centripetal')
    const p = this.mesh.geometry.getAttribute('position') as T.BufferAttribute,
      q = this.mesh.geometry.getAttribute('normal') as T.BufferAttribute
    const t0 = new T.Vector3(),
      side = new T.Vector3(1, 0, 0),
      up = new T.Vector3()
    const len = curve.getLength()
    for (let i = 0; i <= this.n; i++) {
      const k = i / this.n
      curve.getPoint(k, va)
      curve.getTangent(k, t0)
      side.addScaledVector(t0, -side.dot(t0)).normalize()
      if (side.lengthSq() < 0.5) side.set(0, 0, 1).addScaledVector(t0, -t0.z).normalize()
      up.crossVectors(t0, side)
      const hum =
        Math.sin(k * Math.PI) *
        (this.shiver * Math.sin(time * 34 + k * 9) + 0.25 * Math.sin(time * 0.7 + k * 5))
      va.addScaledVector(side, hum)
      const twist = (k * len) / (this.thick * 5.5)
      for (let j = 0; j <= this.m; j++) {
        const a = (j / this.m) * TAU
        const two = Math.abs(Math.cos(a - twist * TAU * 0.5))
        const r = this.thick * (0.62 + 0.42 * two)
        vb.copy(side).multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a))
        const at = i * (this.m + 1) + j
        p.setXYZ(at, va.x + vb.x * r, va.y + vb.y * r, va.z + vb.z * r)
        q.setXYZ(at, vb.x, vb.y, vb.z)
      }
    }
    p.needsUpdate = q.needsUpdate = true
  }
}

// ---------------------------------------------------------------- all of it

/** Where the label is sewn in. */
export const labelDir = new T.Vector3(0.25, (0.3 + 0.42 * 0.25) / 0.86, -1).normalize()

export class Pocket {
  readonly group = new T.Group()
  readonly light = createBigLight()
  cloth!: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  readonly label = new T.Group()
  coin!: T.Mesh
  biscuit!: T.Mesh
  crumbs!: T.InstancedMesh
  sweet!: T.Mesh
  note!: T.Mesh
  fluff!: T.InstancedMesh
  readonly seam = new T.Group()
  /** Sewn on, once. */
  yarn!: Yarn
  private motes!: T.Points<T.BufferGeometry, T.ShaderMaterial>
  private wave = 0
  /** How far out the light may go, and how fast. */
  waveTo = 0
  /** Pulled apart by somebody. */
  open = 0
  openTo = 0

  constructor(readonly stars: T.Points<T.BufferGeometry, T.ShaderMaterial>) {}

  /** This takes a while, so it can be done in pieces. Nothing in here is any use before the last one. */
  *build(sky: T.CubeTexture, tier: Tier): Generator<void> {
    const L = this.light
    const rich = { A: 0.45, AA: 0.7, AAA: 1, AAAA: 1.4, AAAAA: 2 }[tier.name]
    this.cloth = new T.Mesh(
      yield* clothGeometry(Math.round(260 * Math.sqrt(rich)), Math.round(150 * Math.sqrt(rich))),
      new T.ShaderMaterial({
        name: 'Lining',
        uniforms: {
          ...L,
          uSky: { value: sky },
          uOpen: { value: 0 },
          uPrint: { value: 1 },
          uHole: { value: new T.Vector4(0, 0, 0, 0) },
          uHoleX: { value: new T.Vector3() },
          uHoleY: { value: new T.Vector3() },
        },
        vertexShader: /* glsl */ `
          attribute vec3 aPos2, aNor2, aUv; uniform float uOpen; varying vec3 vW, vN, vU;
          void main() {
            vec4 w = modelMatrix * vec4(mix(position, aPos2, uOpen), 1.0);
            vW = w.xyz; vU = aUv; vN = normalize(mix(normal, aNor2, uOpen));
            gl_Position = projectionMatrix * viewMatrix * w;
          }`,
        fragmentShader: /* glsl */ `
          ${NOISE_GLSL}
          ${WEAVE_GLSL}
          ${LIT_GLSL}
          uniform samplerCube uSky; uniform float uTime, uPrint; varying vec3 vW, vN, vU;
          uniform vec4 uHole; uniform vec3 uHoleX, uHoleY;
          bool worn(vec3 p) {
            vec3 q = p - uHole.xyz;
            if (dot(q, q) > uHole.w * uHole.w * 1.6) return false;
            vec2 at = vec2(dot(q, uHoleX), dot(q, uHoleY));
            float a = atan(at.y, at.x);
            return length(at) < uHole.w * (1.0 + 0.1 * sin(a * 2.0 + 0.7) + 0.055 * sin(a * 3.0 + 2.0) + 0.035 * sin(a * 7.0 + 1.0) + 0.02 * sin(a * 17.0));
          }
          const float GRAIN = ${THREAD.toFixed(2)};
          void main() {
            if (uHole.w > 0.0 && worn(vW)) discard;
            vec3 V = normalize(cameraPosition - vW);
            float d = length(vW);
            float got = smoothstep(uWave, uWave - 42.0, d);
            // First the sky is where you see it. Then it is where the threads are.
            vec3 dir = normalize(mix(-V, vW / d, smoothstep(0.0, 1.0, got)));
            vec3 night = textureCube(uSky, dir).rgb;
            vec3 N = normalize(vN);
            vec3 an = pow(abs(N), vec3(7.0)); an /= an.x + an.y + an.z;
            float px = coarse(vW) / GRAIN;
            float fine = 1.0 - smoothstep(0.3, 0.95, px);
            vec3 T_ = normalize(cross(vec3(0.0, 1.0, 0.0), N) + vec3(1e-4)), B_ = cross(N, T_);
            float h = 0.6;
            if (fine > 0.001) {
              vec3 a = weave(vW.zy / GRAIN, px), b = weave(vW.xz / GRAIN, px), c = weave(vW.xy / GRAIN, px);
              h = a.z * an.x + b.z * an.y + c.z * an.z;
              vec3 slope = vec3(0.0, a.y, a.x) * an.x + vec3(b.x, 0.0, b.y) * an.y + vec3(c.x, c.y, 0.0) * an.z;
              N = normalize(N + (slope - N * dot(slope, N)) * 0.5 * fine);
            }
            // Midnight blue, printed with something rather beautiful.
            vec3 dye = vec3(0.040, 0.070, 0.270);
            vec3 print = night / (0.10 + dot(night, vec3(0.45)));
            print = max(mix(vec3(dot(print, vec3(0.3333))), print, 1.45), 0.0);
            vec3 base = mix(dye, print * 0.75, clamp(dot(night, vec3(1.6)) * 1.9, 0.0, 0.88) * uPrint);
            float fleck = hash21(floor(vW.xy / GRAIN) + floor(vW.z / GRAIN) * 17.0);
            base *= (0.92 + 0.16 * fleck * fine) * mix(1.0, 0.44 + 0.72 * h, fine);
            float shade = clamp(0.86 - vU.z * 0.75, 0.32, 1.15) * mix(1.0, 0.36, smoothstep(70.0, 235.0, d));
            // A row of stitches along the hem, and the piping.
            float t = vU.y;
            float dash = smoothstep(0.16, 0.22, abs(fract(vU.x / 7.0) - 0.5)) ;
            float row = max(smoothstep(0.0040, 0.0028, abs(t - 0.918)), smoothstep(0.0040, 0.0028, abs(t - 0.900)));
            vec3 gold = vec3(0.95, 0.62, 0.24);
            base = mix(base, gold, row * dash);
            shade *= 1.0 - 0.5 * smoothstep(0.012, 0.0, abs(t - 0.931));
            vec3 cloth = lit(vW, N, V, base, 0.85, 0.0, shade);
            float edge = exp(-max(uWave - d, 0.0) * 0.085) * smoothstep(-2.0, 0.0, uWave - d) * smoothstep(420.0, 250.0, uWave);
            vec3 col = mix(night, cloth, got) + vec3(1.0, 0.70, 0.34) * edge * (0.25 + 0.9 * h) * (0.2 + night * 3.0 + base);
            gl_FragColor = vec4(col, 1.0);
          }`,
        side: T.DoubleSide,
        transparent: true,
        depthWrite: false,
      }),
    )
    this.cloth.renderOrder = -20
    this.cloth.frustumCulled = false
    this.cloth.visible = false

    // Where the two halves of the night are sewn together.
    const ribbon = bigMaterial(L, { kind: 'cloth', grain: 1.1, reveal: true, both: true, pale: 0.8 })
    yield
    const band = yield* this.band()
    this.seam.add(
      new T.Mesh(band.cloth, ribbon),
      new T.Mesh(band.thread, bigMaterial(L, { reveal: true, pale: 0.5 })),
    )
    yield* this.hangLabel()

    // Pins and needles: every star is a hole, and the holes are in the cloth.
    const { stars } = this
    const at = stars.geometry.getAttribute('position'),
      cloth = new Float32Array(at.count * 3)
    for (let i = 0; i < at.count; i++) {
      if (i % 200 === 0) yield
      va.fromBufferAttribute(at as T.BufferAttribute, i).normalize()
      va.multiplyScalar(wall(va) * 0.985).toArray(cloth, i * 3)
    }
    stars.geometry.setAttribute('cloth', new T.BufferAttribute(cloth, 3))

    this.coin = new T.Mesh(new T.BufferGeometry(), undefined as unknown as T.Material)
    this.note = new T.Mesh(new T.BufferGeometry(), undefined as unknown as T.Material)
    yield* this.printed()
    const baked = bigMaterial(L, { kind: 'biscuit', grain: 1.5 })
    this.biscuit = new T.Mesh(yield* biscuitGeometry(17, 5.4), baked)
    yield
    this.biscuit.position.set(2, -37, -112)
    this.biscuit.rotation.set(-1.02, 0.32, 2.4)
    const crumb = new Kit(9)
    crumb.lump('#d79a52', [0, 0, 0], 1, [1, 0.8, 0.9], 0.24, {}, 2)
    this.crumbs = new T.InstancedMesh(crumb.geometry(), baked, Math.round(150 * rich))
    this.crumbs.frustumCulled = false
    yield
    this.sweet = new T.Mesh(yield* sweetGeometry(), bigMaterial(L, { both: true, pale: 0.45 }))
    this.sweet.position.set(38, -14, -122)
    this.sweet.rotation.set(0.4, 0.5, 0.35)
    yield
    this.fluff = new T.InstancedMesh(fluffGeometry(), bigMaterial(L, { pale: 0.5 }), Math.round(2400 * rich))
    this.fluff.position.set(-31, -9, -117)
    const m = new T.Matrix4(),
      q = new T.Quaternion(),
      c = new T.Color()
    for (let i = 0; i < this.fluff.count; i++) {
      if (i % 200 === 0) yield
      va.randomDirection().multiplyScalar(11 * Math.random() ** 0.8)
      q.random()
      m.compose(va, q, vb.setScalar(3 + Math.random() * 4.5))
      this.fluff.setMatrixAt(i, m)
      c.set(['#7f8fd0', '#b9a6dd', '#e7dff2', '#5d6fb8', '#d98fb5'][Math.floor(Math.random() * 5)])
      this.fluff.setColorAt(i, c)
    }

    yield
    this.yarn = new Yarn(L, '#fff0c9', 0.34)
    this.yarn.mesh.visible = false
    yield
    this.motes = dust(L, Math.round(2600 * rich))
    this.group.add(
      this.cloth,
      this.seam,
      this.label,
      this.coin,
      this.biscuit,
      this.crumbs,
      this.sweet,
      this.note,
      this.fluff,
      this.yarn.mesh,
      this.motes,
    )
    this.far(false)
  }

  /** Everything that is too big to be a planet, there or not there. */
  far(on: boolean) {
    for (const o of [this.coin, this.biscuit, this.crumbs, this.sweet, this.note, this.fluff]) o.visible = on
  }

  private *band() {
    // Round the sky, square to its pole.
    const n = 360
    const a = new T.Vector3(1, 0, 0).addScaledVector(seamPole, -seamPole.x).normalize(),
      b = new T.Vector3().crossVectors(seamPole, a)
    const mid: T.Vector3[] = []
    for (let i = 0; i <= n; i++) {
      if (i % 20 === 0) yield
      const u = (i / n) * TAU
      va.copy(a).multiplyScalar(Math.cos(u)).addScaledVector(b, Math.sin(u))
      const r = wall(va)
      mid.push(va.clone().multiplyScalar(r * 0.985))
    }
    // Knock the wobble off.
    for (let pass = 0; pass < 5; pass++)
      for (let i = 1; i < n; i++)
        mid[i].lerp(
          va
            .copy(mid[i - 1])
            .add(mid[i + 1])
            .multiplyScalar(0.5),
          0.5,
        )
    const across = [-6, -5.4, -3.2, 0, 3.2, 5.4, 6],
      lift = [0, 1.1, 1.5, 0.9, 1.5, 1.1, 0]
    const pos: number[] = [],
      ix: number[] = [],
      col: number[] = []
    const c = new T.Color('#3b4a96')
    const k = new Kit(31)
    let since = 0
    for (let i = 0; i <= n; i++) {
      if (i % 20 === 0) yield
      const p = mid[i],
        t = va
          .copy(mid[Math.min(n, i + 1)])
          .sub(mid[Math.max(0, i - 1)])
          .normalize()
          .clone()
      const inward = p.clone().normalize().negate()
      inward.addScaledVector(t, -inward.dot(t)).normalize()
      const side = new T.Vector3().crossVectors(t, inward)
      for (const [j, x] of across.entries()) {
        vb.copy(p).addScaledVector(side, x).addScaledVector(inward, lift[j])
        pos.push(vb.x, vb.y, vb.z)
        col.push(c.r, c.g, c.b)
        if (i && j) {
          const v = i * across.length + j
          ix.push(v, v - 1, v - across.length - 1, v, v - across.length - 1, v - across.length)
        }
      }
      if (!i) continue
      since += p.distanceTo(mid[i - 1])
      if (since < 5.2) continue
      since = 0
      const basis = new T.Matrix4().makeBasis(t, side, inward)
      const e = new T.Euler().setFromRotationMatrix(basis)
      for (const s of [-1, 1]) {
        const at = p
          .clone()
          .addScaledVector(side, s * 3.1)
          .addScaledVector(inward, 1.75)
        k.at(at.toArray() as XYZ, [e.x, e.y, e.z], 1, () =>
          k.ball('#f6b651', [0, 0, 0], 0.9, [2.5, 0.8, 0.8], { soft: 0.6, gloss: 0.15 }, 0.7),
        )
      }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(col, 3))
    g.setIndex(ix)
    g.computeVertexNormals()
    return { cloth: plain(g, { soft: 0.9 }), thread: k.geometry() }
  }

  private *hangLabel() {
    const W = 66,
      H = W * (1280 / 2048)
    yield
    const art = yield* labelArt()
    yield
    const mat = bigMaterial(this.light, {
      kind: 'paper',
      grain: 2.2,
      art,
      at: [0, -H / 2, W, H],
      reveal: true,
      both: true,
      pale: 0.4,
    })
    const g = sheetGeometry(W, H, 40, 24, (x, y, o) => {
      // Held along the top, free along the bottom.
      const k = 0.5 - y / H
      o.set(x, y - H / 2, 5.5 * k * k + 1.4 * k * Math.sin(x * 0.13 + 0.4) + 0.5)
    }, '#fbf3df', { soft: 0.6 }) // prettier-ignore
    const k = new Kit(6)
    for (let i = 0; i < 25; i++) {
      const x = (i / 24 - 0.5) * (W - 3)
      k.at([x, -1.7, 0.85], [0, 0, 0.5 + 0.1 * Math.sin(i * 3)], 1, () =>
        k.ball('#d5402f', [0, 0, 0], 0.5, [0.8, 3, 0.8], { soft: 0.6 }, 0.6),
      )
    }
    this.label.add(
      new T.Mesh(g, mat),
      new T.Mesh(k.geometry(), bigMaterial(this.light, { reveal: true, pale: 0.5 })),
    )
    const at = labelDir.clone().multiplyScalar(wall(labelDir) * 0.965)
    this.label.position.copy(at)
    // Square to whoever is standing in the middle, near enough.
    this.label.lookAt(at.x * 0.1, at.y * 0.35, 0)
    this.label.rotateZ(-0.05)
  }

  /** These have writing on them, and the writing takes a moment to arrive. */
  private *printed() {
    yield
    const L = this.light
    const k = new Kit(2)
    const R = 15
    k.lathe('#e9a13b', [0, 0, 0], [[0, -0.9], [R * 0.9, -0.9], [R * 0.935, -1.35], [R * 0.985, -1.35], [R, -1.1], [R, 1.1], [R * 0.985, 1.35], [R * 0.935, 1.35], [R * 0.9, 0.9], [0, 0.9]], [Math.PI / 2, 0, 0], { gloss: 0.9 }, 160) // prettier-ignore
    for (let i = 0; i < 90; i++) {
      if (i % 30 === 0) yield
      const a = (i / 90) * TAU
      k.box('#e9a13b', [Math.cos(a) * R, Math.sin(a) * R, 0], [0.36, 0.5, 2.1], 0.1, [0, 0, a], {
        gloss: 0.9,
      })
    }
    this.coin.geometry = k.geometry()
    this.coin.position.set(-55, 1, -92)
    this.coin.rotation.set(0.12, 0.74, 0.3)
    const W = 50,
      H = W * (1800 / 1400)
    yield
    this.note.geometry = sheetGeometry(W, H, 48, 60, (x, y, o) => {
      const crease = (q: number) => 1.6 * (1 - Math.min(1, Math.abs(q) / 9))
      o.set(x, y, 7 * ((x / W) * 2) ** 2 * 0.55 + 3.4 * Math.sin(y * 0.07 + 0.5) - crease(x) - crease(y) + 5 * smooth(0.2, 0.5, x / W) * smooth(0.2, 0.5, y / H))
    }, '#fffbe9', { soft: 0.7 }) // prettier-ignore
    // Right behind somebody who has been wondering for ten thousand years.
    this.note.position.set(86, 4, -104)
    this.note.lookAt(10, 10, 0)
    this.note.rotateZ(0.12)
    void inks().then(async () => {
      const face = coinArt()
      await new Promise((r) => setTimeout(r, 30))
      this.coin.material = bigMaterial(L, {
        kind: 'metal',
        grain: 1.1,
        art: face,
        at: [0, 0, R * 1.86, R * 1.86],
        back: true,
        pale: 0.42,
      })
      const n = (this.note.material = bigMaterial(L, {
        kind: 'paper',
        grain: 1.2,
        art: noteArt(),
        at: [0, 0, W, H],
        both: true,
        pale: 0.34,
      }))
      ;(n.uniforms as Record<string, T.IUniform>).uLamp = { value: new T.Vector4() }
      ;(n.uniforms as Record<string, T.IUniform>).uPinged = { value: 0 }
      n.uniforms.uHush.value = 0
      this.ready = true
    })
    this.coin.material = bigMaterial(L, { kind: 'metal', grain: 1.1 })
    this.note.material = bigMaterial(L, { kind: 'paper', grain: 1.2, both: true, pale: 0.01 })
  }
  ready = false

  /** Let the morning out. */
  dawn(fast = 78) {
    this.cloth.visible = true
    this.speed = fast
    this.waveTo = 460
  }
  private speed = 78
  /** It has been morning for a while. */
  lit() {
    this.cloth.visible = true
    this.wave = this.waveTo = 460
    this.far(true)
  }
  get reach() {
    return this.wave
  }
  motesSize(px: number) {
    this.motes.material.uniforms.uPx.value = px * 1.3
  }

  update(dt: number, time: number) {
    const L = this.light
    L.uTime.value = time
    this.wave = Math.min(this.waveTo, this.wave + dt * this.speed * (0.35 + 0.65 * smooth(0, 60, this.wave)))
    L.uWave.value = this.wave
    this.open = lerp(this.open, this.openTo, ease(1.1, dt))
    this.cloth.material.uniforms.uOpen.value = smooth(0, 1, this.open)
    this.stars.material.uniforms.uStick.value = smooth(20, 200, this.wave)
    this.stars.material.uniforms.uOpen.value = smooth(0, 1, this.open)
    this.seam.visible = this.label.visible = this.wave > 60
    if (this.crumbs.visible) {
      const n = this.crumbs.count
      for (let i = 0; i < n; i++) {
        const r = 17 + hash(i) * 21,
          a = hash(i + 0.3) * TAU + time * (0.012 + 0.02 * hash(i + 7))
        va.set(Math.cos(a) * r, (hash(i + 3) - 0.5) * (4 + 15 * hash(i + 11)), Math.sin(a) * r)
          .applyAxisAngle(tiltAxis, 0.5)
          .add(this.biscuit.position)
        qa.setFromAxisAngle(
          vb.set(hash(i + 21) - 0.5, hash(i + 22) - 0.5, hash(i + 23) - 0.5).normalize(),
          time * (0.2 + hash(i + 5)) + i,
        )
        m4.compose(va, qa, vc.setScalar(0.16 + 0.95 * hash(i + 31) ** 3))
        this.crumbs.setMatrixAt(i, m4)
      }
      this.crumbs.instanceMatrix.needsUpdate = true
      this.sweet.rotation.x = 0.4 + time * 0.03
      this.coin.rotation.z = 0.3 + 0.05 * Math.sin(time * 0.2)
      this.fluff.rotation.set(0, time * 0.02, 0.1 * Math.sin(time * 0.1))
    }
    this.motes.visible = this.wave > 1
  }
}
const tiltAxis = new T.Vector3(1, 0, 0.4).normalize(),
  qa = new T.Quaternion(),
  m4 = new T.Matrix4()

/** Dust. You only ever see it when the light comes in. */
function dust(light: Pocket['light'], n: number) {
  const g = new T.BufferGeometry()
  const pos = new Float32Array(n * 3),
    seed = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    va.randomDirection().multiplyScalar(14 + 118 * Math.random() ** 0.6)
    va.y = va.y * 0.8 + 8
    va.toArray(pos, i * 3)
    seed[i] = Math.random()
  }
  g.setAttribute('position', new T.BufferAttribute(pos, 3))
  g.setAttribute('seed', new T.BufferAttribute(seed, 1))
  const p = new T.Points(
    g,
    new T.ShaderMaterial({
      name: 'Dust',
      uniforms: { ...light, uPx: { value: 1000 } },
      vertexShader: /* glsl */ `
        attribute float seed; uniform float uTime, uWave, uPx; varying float vA;
        void main() {
          vec3 p = position;
          float t = uTime * (0.05 + 0.08 * seed) + seed * 40.0;
          p += vec3(sin(t * 1.3 + seed * 9.0), sin(t + seed * 30.0), cos(t * 0.9)) * 5.0;
          float d = length(p);
          // Blown about as the light goes by.
          float push = exp(-abs(uWave - d) * 0.05);
          p *= 1.0 + push * 0.10;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float twinkle = 0.45 + 0.55 * pow(0.5 + 0.5 * sin(uTime * (0.7 + seed * 2.0) + seed * 60.0), 3.0);
          vA = smoothstep(uWave, uWave - 14.0, d) * twinkle * (0.5 + 2.4 * push) * smoothstep(1.5, 9.0, -mv.z);
          gl_PointSize = clamp((0.10 + 0.22 * seed * seed) * uPx / -mv.z, 1.0, 26.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uSunTint; varying float vA;
        void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float d = dot(q, q); if (d > 1.0) discard; gl_FragColor = vec4(mix(uSunTint, vec3(1.0), 0.4) * vA * (1.0 - d) * 0.75, 1.0); }`,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  )
  p.frustumCulled = false
  p.renderOrder = 3
  return p
}
