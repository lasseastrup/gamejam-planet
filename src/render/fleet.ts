/** Four million and sixteen of them. A good few, anyway. */
import * as T from 'three'
import { hash, TAU } from '../core/util'
import { LIT_GLSL, type BigLight } from './big'
import { Kit } from './kit'
import type { Tier } from './tiers'

/** There is only room for so many in a formation. */
const RINGS = 2600
const coats = [
  '#ff5a3c',
  '#ffb02e',
  '#ffd84a',
  '#8bd450',
  '#35c79a',
  '#38b6e8',
  '#4d7bf3',
  '#8c62e8',
  '#e463c4',
  '#ff7fa1',
  '#f2efe6',
  '#8a93a8',
]

/** `glow` marks lamps, `sway` marks paint. */
function geometry() {
  const k = new Kit(77)
  const ink = '#1d2747'
  k.lathe(ink, [0, 0, 0], [[0, -0.3], [0.5, -0.24], [0.9, -0.1]], [0, 0, 0], { gloss: 0.5 }, 14) // prettier-ignore
  k.lathe('#ffffff', [0, 0, 0], [[0.9, -0.11], [1.02, 0], [0.9, 0.07]], [0, 0, 0], { gloss: 0.6, sway: 1 }, 14) // prettier-ignore
  k.lathe('#fff3cf', [0, 0, 0], [[0.93, 0.06], [0.7, 0.18], [0.5, 0.2], [0, 0.2]], [0, 0, 0], { gloss: 0.5 }, 14) // prettier-ignore
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU
    k.box(
      i % 3 ? '#7ffcff' : '#ffd95c',
      [Math.sin(a) * 0.79, 0.16, Math.cos(a) * 0.79],
      [0.13, 0.07, 0.13],
      0,
      [0, a, 0],
      { glow: 1 },
    )
  }
  k.cone('#ffffff', [0, 0.38, 0], 0.27, 0.5, [0, 0, 0], { soft: 0.7, sway: 1 }, 9)
  k.ball('#ffe9cf', [0, 0.66, 0.02], 0.2, [1, 0.95, 1], { soft: 0.7 }, 0.55)
  for (const s of [-1, 1]) k.box('#17131f', [s * 0.075, 0.68, 0.2], [0.045, 0.06, 0.03], 0)
  k.box('#ffffff', [0.03, 0.9, 0], [0.03, 0.16, 0.03], 0, [0, 0, -0.2], { sway: 1 })
  k.ball('#ffffff', [0.055, 0.99, 0], 0.05, [1, 1, 1], { sway: 1 }, 0.35)
  return k.geometry()
}

export class Fleet {
  readonly mesh: T.InstancedMesh<T.BufferGeometry, T.ShaderMaterial>
  readonly count: number
  readonly u = {
    /** 0 parked in rows, 1 everybody up and about. */
    uWake: { value: 0 },
    /** Lamps. */
    uLit: { value: 0 },
    /** Bigger, so they can be seen from the middle. */
    uBig: { value: 0.043 },
    /** What they fly round, and how widely. */
    uRing: { value: new T.Vector4(0, 2, 0, 30) },
  }

  /** Rows and rows, on a floor that starts at `at` and runs along `along`. */
  constructor(light: BigLight, tier: Tier, at: T.Vector3, along: T.Vector3) {
    const n = (this.count = { A: 900, AA: 2400, AAA: 6000, AAAA: 12000, AAAAA: 24000 }[tier.name])
    const g = geometry()
    const park = new Float32Array(n * 3),
      seed = new Float32Array(n * 4),
      tint = new Float32Array(n * 3),
      turn = new Float32Array(n)
    const z = along.clone().setY(0).normalize(),
      x = new T.Vector3(z.z, 0, -z.x)
    const wide = Math.round(Math.sqrt(n * 0.55))
    const v = new T.Vector3(),
      c = new T.Color()
    for (let i = 0; i < n; i++) {
      const col = (i % wide) - (wide - 1) / 2,
        row = Math.floor(i / wide)
      // An aisle down the middle, and one every ten.
      const aisle = Math.sign(col) * (0.13 + Math.floor((Math.abs(col) - 0.5) / 10) * 0.13)
      v.copy(at)
        .addScaledVector(x, col * 0.125 + aisle)
        .addScaledVector(z, row * 0.135 + Math.floor(row / 12) * 0.16)
      // A shallow bowl, like seats.
      v.y += (col * 0.125) ** 2 * 0.045 - row * 0.012
      v.toArray(park, i * 3)
      for (let j = 0; j < 4; j++) seed[i * 4 + j] = hash(i * 4.13 + j * 91.7)
      c.set(coats[Math.floor(hash(i + 0.5) * coats.length)]).toArray(tint, i * 3)
      // Lamps come on from the front, more or less.
      turn[i] = 0.06 + 0.72 * (row / (n / wide)) + 0.2 * hash(i + 3.3)
    }
    g.setAttribute('iPark', new T.InstancedBufferAttribute(park, 3))
    g.setAttribute('iSeed', new T.InstancedBufferAttribute(seed, 4))
    g.setAttribute('iTint', new T.InstancedBufferAttribute(tint, 3))
    g.setAttribute('iTurn', new T.InstancedBufferAttribute(turn, 1))
    const yaw = Math.atan2(-z.x, -z.z)
    const m = new T.ShaderMaterial({
      name: 'Fleet',
      uniforms: { ...light, ...this.u, uYaw: { value: yaw } },
      vertexColors: true,
      vertexShader: /* glsl */ `
        attribute vec4 aFx; attribute vec3 iPark, iTint; attribute vec4 iSeed; attribute float iTurn;
        uniform float uTime, uWake, uBig, uYaw; uniform vec4 uRing;
        varying vec3 vW, vN, vC; varying vec4 vF; varying float vUp, vId, vTurn, vTall;
        mat2 turn(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
        vec3 way(float t) {
          float R = uRing.w;
          // Most of them have rehearsed: three rings, tilted, waving as they go round.
          if (gl_InstanceID < ${RINGS} && iSeed.w < 0.9) {
            float k = floor(iSeed.w / 0.3), way_ = k == 1.0 ? -1.0 : 1.0;
            float a = iSeed.x * 6.28318 + way_ * t * (0.15 + 0.03 * k);
            float r = R * (1.0 + 0.17 * k + 0.06 * (iSeed.y - 0.5));
            vec3 p = vec3(cos(a) * r, R * (0.05 * (iSeed.z - 0.5) + 0.028 * sin(a * 9.0 + t * 2.2 * way_)), sin(a) * r);
            p.yz = turn((k - 1.0) * 0.3 - 0.16) * p.yz;
            p.xy = turn((k - 1.0) * 0.2) * p.xy;
            return p + uRing.xyz;
          }
          // The rest are simply very happy, all over the place.
          float far = gl_InstanceID < ${RINGS} ? 1.0 : 1.2 + 2.0 * fract(iSeed.y * 7.7);
          float r = R * far * (0.95 + 0.6 * iSeed.y);
          float a = iSeed.x * 6.28318 + t * (0.3 + 0.3 * iSeed.z) / far * (iSeed.w < 0.95 ? 1.0 : -1.0);
          vec3 p = vec3(cos(a) * r, 0.0, sin(a) * r);
          p.y = (iSeed.z - 0.5) * R * 1.1 * far + sin(a * 2.0 + iSeed.y * 20.0) * R * 0.12;
          p += vec3(sin(t * 1.7 + iSeed.x * 50.0), sin(t * 2.3 + iSeed.y * 50.0), cos(t * 1.9 + iSeed.z * 50.0)) * R * 0.035;
          return p + uRing.xyz;
        }
        void main() {
          float k = smoothstep(iSeed.w * 0.62, iSeed.w * 0.62 + 0.38, uWake);
          vec3 pos = position * uBig * mix(0.043 / uBig, 1.0, k);
          vec3 nor = normal;
          vec3 there = way(uTime), next = way(uTime + 0.08);
          vec3 go = normalize(next - there);
          float lean = clamp(dot(normalize(cross(normalize(there - way(uTime - 0.08)), go)), vec3(0.0, 1.0, 0.0)), -1.0, 1.0);
          mat2 y = turn(mix(uYaw, atan(go.x, go.z), k));
          pos.xy = turn(0.5 * k * lean) * pos.xy; nor.xy = turn(0.5 * k * lean) * nor.xy;
          pos.xz = y * pos.xz; nor.xz = y * nor.xz;
          vec3 up = iPark + vec3(0.0, 6.0 * k * (1.0 - k) * (1.0 + iSeed.y), 0.0);
          vec3 at = mix(up, there, k * k * (3.0 - 2.0 * k));
          // Fast asleep, breathing.
          at.y += 0.004 * sin(uTime * 1.3 + iSeed.x * 40.0) * (1.0 - k);
          vec4 w = modelMatrix * vec4(pos + at, 1.0);
          vW = w.xyz; vN = nor; vF = aFx; vC = mix(color, iTint, aFx.z); vUp = k; vId = iSeed.x; vTurn = iTurn; vTall = position.y;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        ${LIT_GLSL}
        uniform float uTime, uLit; varying vec3 vW, vN, vC; varying vec4 vF; varying float vUp, vId, vTurn, vTall;
        void main() {
          vec3 V = normalize(cameraPosition - vW);
          vec3 col = lit(vW, normalize(vN), V, vC * 0.8, vF.w, vF.y, 1.0);
          float on = max(smoothstep(vTurn, vTurn + 0.012, uLit) * (1.0 + 5.0 * exp(-max(uLit - vTurn, 0.0) * 38.0)), vUp);
          // They hear it, in their sleep.
          on += exp(-pow((distance(uPing.xyz, vW) - uPing.w) * 0.5, 2.0)) * uPinged * 0.6;
          col += vC * vF.x * (on * (3.2 + 1.6 * sin(uTime * 3.0 + vId * 60.0)) + 0.012);
          // Lit up by their own lamps, from below, like anybody telling a story.
          vec3 n = normalize(vN);
          col += vC * (1.0 - vF.x) * (vec3(0.045, 0.055, 0.085) * (0.6 + 0.4 * n.y) + on * vec3(0.62, 0.80, 0.78) * (0.2 + 0.5 * smoothstep(1.1, 0.2, vTall)) * (0.75 - 0.25 * n.y) * step(0.12, vTall) * (1.0 - 0.75 * vUp));
          gl_FragColor = vec4(col, 1.0);
        }`,
    })
    this.mesh = new T.InstancedMesh(g, m, n)
    const one = new T.Matrix4()
    for (let i = 0; i < n; i++) this.mesh.setMatrixAt(i, one)
    this.mesh.frustumCulled = false
    this.home = park.slice(0, 6)
    this.due = [turn[0], turn[1]]
  }
  private readonly home: Float32Array
  private readonly due: number[]

  /** The first one ever sent, or the second, out and about with a lamp on; or back where it is parked. */
  send(i: 0 | 1, at: T.Vector3 | null) {
    const g = this.mesh.geometry
    const park = g.getAttribute('iPark') as T.InstancedBufferAttribute,
      turn = g.getAttribute('iTurn') as T.InstancedBufferAttribute
    if (at) at.toArray(park.array, i * 3)
    else park.array.set(this.home.subarray(i * 3, i * 3 + 3), i * 3)
    turn.setX(i, at ? -9 : this.due[i])
    park.needsUpdate = turn.needsUpdate = true
  }
}
