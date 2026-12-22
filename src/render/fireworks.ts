/** Rockets, and what comes out of them. Most of it is lovely. Some of it is silly. */
import * as T from 'three'
import { hash, TAU } from '../core/util'
import type { BigLight } from './big'

export type Shape = 'ball' | 'ring' | 'willow' | 'heart' | 'star' | 'button' | 'smile' | 'sheep'
export interface Shell {
  at: T.Vector3
  ink: string
  second?: string
  shape?: Shape
  /** How far it gets, from the middle. */
  size?: number
  /** Seconds until it opens. There is a rocket first, if there is time for one. */
  wait?: number
  /** How much of its colour lands on everybody. */
  glow?: number
}

const SHELLS = 18,
  STARS = 330,
  SEGMENTS = 9,
  RISE = 0.85
/** Air resistance: they all stop, sooner or later, just where they were going. */
const DRAG = 2.3

type Dot = [x: number, y: number, second?: boolean]
const round = (n: number, x: number, y: number, r: number, second = false, tall = 1): Dot[] =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU
    return [x + r * Math.sin(a), y + r * tall * Math.cos(a), second]
  })
const line = (n: number, a: [number, number], b: [number, number], second = false): Dot[] =>
  Array.from({ length: n }, (_, i) => {
    const k = i / (n - 1)
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, second]
  })
const heart = (n: number, r: number, second = false): Dot[] =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU
    return [r * Math.sin(a) ** 3, (r * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) + 2.5 * r) / 16, second] // prettier-ignore
  })
const corner = (i: number): [number, number] => {
  const a = (i / 10) * TAU,
    r = i % 2 ? 0.46 : 1.08
  return [r * Math.sin(a), r * Math.cos(a)]
}
const flat: Partial<Record<Shape, Dot[]>> = {
  heart: [...heart(104, 1.04), ...heart(60, 0.72, true)],
  star: Array.from({ length: 10 }, (_, i) => line(15, corner(i), corner(i + 1))).flat(),
  // There is one that everybody here would know anywhere.
  button: [
    ...round(74, 0, 0, 1),
    ...round(50, 0, 0, 0.82),
    ...[-1, 1].flatMap((x) => [-1, 1].flatMap((y) => round(14, x * 0.29, y * 0.29, 0.14, true))),
  ],
  smile: [
    ...round(84, 0, 0, 1),
    ...round(18, -0.34, 0.27, 0.12, true, 1.5),
    ...round(18, 0.34, 0.27, 0.12, true, 1.5),
    ...Array.from({ length: 34 }, (_, i): Dot => {
      const a = (i / 33 - 0.5) * 2.3
      return [0.58 * Math.sin(a), 0.02 - 0.58 * Math.cos(a), true]
    }),
  ],
  // They get everywhere.
  sheep: [
    ...Array.from({ length: 104 }, (_, i): Dot => {
      const a = (i / 104) * TAU,
        r = 0.6 + 0.1 * Math.abs(Math.sin(a * 4.5))
      return [-0.18 + 1.08 * r * Math.sin(a), 0.12 + 0.82 * r * Math.cos(a)]
    }),
    ...round(28, 0.68, 0.3, 0.25, true, 0.86),
    [0.72, 0.36, true],
    [0.74, 0.34, true],
    [0.72, 0.32, true],
    ...[-0.52, -0.3, 0.02, 0.24].flatMap((x) => line(9, [x, -0.44], [x, -0.92], true)),
  ],
}
const side = new T.Vector3(),
  up = new T.Vector3(),
  back = new T.Vector3(),
  dir = new T.Vector3()

interface Live {
  shell: Shell
  at: number
  open: boolean
  ink: T.Color
  glow: number
}
/** Anybody with a face for it to land on. */
type Lit = { living: { view: { uniforms: Record<string, T.IUniform> } } }

export class Fireworks extends T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial> {
  private clock = 0
  private next = 0
  private readonly to: T.InstancedBufferAttribute
  private readonly live: Live[] = []
  private lit = false
  private seed = 1

  constructor(readonly light: BigLight) {
    const g = new T.InstancedBufferGeometry()
    // A ribbon: along it, across it, and a bit of cap at the front.
    const p: number[] = [0, -1, 1, 0, 1, 1],
      ix: number[] = []
    for (let i = 0; i <= SEGMENTS; i++) p.push(i / SEGMENTS, -1, 0, i / SEGMENTS, 1, 0)
    for (let i = 0; i <= SEGMENTS; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2)
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
    g.setIndex(ix)
    const to = new T.InstancedBufferAttribute(new Float32Array(SHELLS * STARS * 4), 4)
    to.setUsage(T.DynamicDrawUsage)
    const who = new Float32Array(SHELLS * STARS * 2)
    for (let i = 0; i < SHELLS * STARS; i++) {
      who[i * 2] = Math.floor(i / STARS)
      who[i * 2 + 1] = (i % STARS) / STARS
    }
    g.setAttribute('aTo', to)
    g.setAttribute('aWho', new T.InstancedBufferAttribute(who, 2))
    g.instanceCount = SHELLS * STARS
    const four = () => ({ value: Array.from({ length: SHELLS }, () => new T.Vector4()) })
    super(
      g,
      new T.ShaderMaterial({
        name: 'Fireworks',
        defines: { SHELLS, RISE: RISE.toFixed(2), DRAG: DRAG.toFixed(2) },
        uniforms: {
          uTime: { value: 0 },
          /** They have to try harder in broad daylight. */
          uDay: { value: 0 },
          uRes: { value: new T.Vector2(1920, 1080) },
          uAt: four(),
          uInk: four(),
          uSecond: four(),
          uWay: four(),
        },
        vertexShader: /* glsl */ `
          attribute vec4 aTo; attribute vec2 aWho;
          uniform float uTime, uDay; uniform vec2 uRes;
          uniform vec4 uAt[SHELLS], uInk[SHELLS], uSecond[SHELLS], uWay[SHELLS]; // weight, thickness, life, tail
          varying vec3 vC; varying vec2 vQ;
          float rnd(float a, float b) { return fract(sin(a * 91.7 + b * 47.3 + 3.1) * 43758.5453); }
          vec3 path(float t, vec4 at, vec4 way) {
            float run = 1.0 - exp(-DRAG * t);
            vec3 p = at.xyz + aTo.xyz * run;
            p.y -= way.x * (t - run / DRAG);
            return p;
          }
          vec3 climb(float t, vec4 at) {
            float k = -t / RISE, w = 0.35 * (0.2 + aWho.y * 90.0 * 0.12);
            vec3 p = at.xyz - vec3(0.0, 34.0 * pow(max(k, 0.0), 1.35), 0.0);
            return p + vec3(sin(t * 34.0 + aWho.y * 700.0), 0.0, cos(t * 27.0 + aWho.y * 500.0)) * w * smoothstep(0.0, 0.3, k);
          }
          void main() {
            int i = int(aWho.x + 0.5);
            vec4 at = uAt[i], way = uWay[i];
            float t = uTime - at.w, dice = fract(aTo.w), life = way.z * (0.7 + 0.3 * dice), k = t / max(life, 0.01);
            bool rocket = t < 0.0;
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vC = vec3(0.0); vQ = vec2(0.0);
            if (way.z <= 0.0 || k > 1.0 || t < -RISE || (rocket ? aWho.y > 0.04 : aTo.w < 0.0)) return;
            float s = t - position.x * (rocket ? 0.3 : way.w);
            if (!rocket) s = max(s, 0.0);
            vec3 p = rocket ? climb(s, at) : path(s, at, way), q = rocket ? climb(s + 0.012, at) : path(s + 0.012, at, way);
            mat4 pv = projectionMatrix * viewMatrix;
            vec4 a = pv * vec4(p, 1.0), b = pv * vec4(q, 1.0);
            if (a.w < 0.2 || b.w < 0.2) return;
            vec2 d = (b.xy / b.w - a.xy / a.w) * uRes;
            float l = length(d);
            d = l > 1e-4 ? d / l : vec2(0.0, 1.0);
            float head = 1.0 - position.x;
            // Never thinner than a pixel, however far away it is, but fainter instead.
            float want = way.y * projectionMatrix[1][1] * uRes.y * 0.5 / a.w * (0.35 + 0.65 * head), px = max(want, 0.0011 * uRes.y);
            a.xy += (vec2(-d.y, d.x) * position.y + d * position.z) * px / uRes * 2.0 * a.w;
            gl_Position = a;
            vQ = position.yz;
            vec3 ink = aTo.w >= 2.0 ? uSecond[i].rgb : uInk[i].rgb;
            vec3 c = mix(ink * mix(vec3(1.0, 0.55, 0.3), vec3(1.0), head), mix(ink, vec3(1.0), 0.5 * exp(-t * 1.6) + 0.12) * 1.7, pow(head, 9.0));
            float fade = rocket ? smoothstep(-RISE, -RISE + 0.2, t) * 0.55 : 1.0 - smoothstep(0.5, 1.0, k);
            // Towards the end they crackle.
            float tw = rnd(aWho.y + aWho.x, floor(uTime * 24.0 + dice * 24.0));
            if (!rocket) fade *= mix(1.0, step(0.52, tw) * 2.4, smoothstep(0.42, 0.7, k) * uInk[i].w);
            if (rocket) c = vec3(1.0, 0.72, 0.36) * (0.4 + tw);
            vC = c * pow(head, 1.5) * fade * min(1.0, want / px + 0.25) * uSecond[i].w * (1.0 + 1.6 * uDay);
          }`,
        fragmentShader: /* glsl */ `
          varying vec3 vC; varying vec2 vQ;
          void main() {
            float a = exp(-dot(vQ, vQ) * 2.6) - 0.07;
            if (a <= 0.0) discard;
            gl_FragColor = vec4(vC * a, 0.0);
          }`,
        transparent: true,
        depthWrite: false,
        blending: T.CustomBlending,
        blendSrc: T.OneFactor,
        blendDst: T.OneMinusSrcAlphaFactor,
        side: T.DoubleSide,
      }),
    )
    this.to = to
    this.frustumCulled = false
    this.renderOrder = 9
    this.visible = false
  }

  launch(o: Shell) {
    const slot = this.next,
      u = this.material.uniforms
    this.next = (this.next + 1) % SHELLS
    const shape = o.shape ?? 'ball',
      size = o.size ?? 13,
      drawn = !!flat[shape]
    const at = this.clock + (o.wait ?? 0)
    ;(u.uAt.value[slot] as T.Vector4).set(o.at.x, o.at.y, o.at.z, at)
    const ink = new T.Color(o.ink),
      second = new T.Color(o.second ?? '#fff1c4')
    const willow = shape === 'willow'
    ;(u.uInk.value[slot] as T.Vector4).set(ink.r, ink.g, ink.b, drawn ? 0.35 : willow ? 1 : 0.8)
    ;(u.uSecond.value[slot] as T.Vector4).set(second.r, second.g, second.b, willow ? 2.7 : drawn ? 4.2 : 3)
    ;(u.uWay.value[slot] as T.Vector4).set(willow ? 9 : drawn ? 2.4 : 5, size * (drawn ? 0.021 : 0.0125), willow ? 4.2 : drawn ? 2.9 : 2.5, willow ? 0.95 : drawn ? 0.16 : 0.34) // prettier-ignore
    this.live[slot] = { shell: o, at, open: false, ink, glow: o.glow ?? 1 }
    this.scatter(slot, o)
    this.visible = true
  }
  /** Where every star of it is going. Pictures face whoever is looking when they open. */
  private scatter(slot: number, o: Shell, camera?: T.Camera) {
    const shape = o.shape ?? 'ball',
      size = o.size ?? 13,
      dots = flat[shape],
      a = this.to.array as Float32Array
    if (camera) {
      camera.matrixWorld.extractBasis(side, up, back)
      // Upright, more or less, whatever the camera is doing.
      up.lerp(dir.set(0, 1, 0), 0.35).normalize()
      side.crossVectors(up, back).normalize()
    } else {
      side.set(1, 0, 0)
      up.set(0, 1, 0)
      back.set(0, 0, 1)
    }
    const lean = (hash(this.seed++ * 3.7) - 0.5) * (shape === 'smile' || shape === 'sheep' ? 0.24 : 0.5)
    for (let i = 0; i < STARS; i++) {
      let second = false,
        far = size
      if (dots) {
        const [x, y, s] = dots[Math.min(i, dots.length - 1)]
        second = !!s
        const c = Math.cos(lean),
          n = Math.sin(lean)
        dir
          .set(0, 0, 0)
          .addScaledVector(side, x * c - y * n)
          .addScaledVector(up, x * n + y * c)
          .addScaledVector(back, (hash(i * 1.3 + slot) - 0.5) * 0.12)
      } else if (shape === 'ring') {
        const q = (i / 170) * TAU
        if (i < 170) dir.set(Math.sin(q), 0.28 * Math.cos(q) + lean * Math.sin(q), Math.cos(q)).normalize()
        else {
          dir.randomDirection()
          far = size * 0.42
          second = true
        }
      } else {
        const y = 1 - ((i + 0.5) / STARS) * 2,
          r = Math.sqrt(1 - y * y),
          q = i * 2.399963 + slot
        dir.set(r * Math.cos(q), y, r * Math.sin(q))
        second = i % 4 === 0
        far =
          size *
          (second ? 0.55 : 0.94 + 0.1 * hash(i + slot * 7)) *
          (shape === 'willow' ? 0.75 + 0.35 * hash(i * 2.1) : 1)
      }
      const j = (slot * STARS + i) * 4
      a[j] = dir.x * far
      a[j + 1] = dir.y * far
      a[j + 2] = dir.z * far
      a[j + 3] = dots && i >= dots.length ? -1 : hash(i * 5.3 + slot) * 0.98 + (second ? 2 : 0)
    }
    this.to.addUpdateRange(slot * STARS * 4, STARS * 4)
    this.to.needsUpdate = true
  }

  update(dt: number, camera: T.PerspectiveCamera, height: number, day: number, crowd: Iterable<Lit>) {
    if (!this.visible) return
    this.clock += dt
    const u = this.material.uniforms
    u.uTime.value = this.clock
    u.uDay.value = day
    u.uRes.value.set(height * camera.aspect, height)
    let busy = false,
      sum = 0
    for (const [i, l] of this.live.entries()) {
      busy ||= this.clock - l.at < 5
      if (l.open || this.clock < l.at) continue
      l.open = true
      this.scatter(i, l.shell, camera)
    }
    const ink = dir.set(0, 0, 0),
      where = side.set(0, 0, 0)
    const best: { k: number; s: Live }[] = []
    for (const l of this.live) {
      const age = this.clock - l.at
      if (age < 0 || age > 3) continue
      const k = l.glow * Math.exp(-age * 2.4) * (0.85 + 0.15 * Math.sin(age * 40))
      best.push({ k, s: l })
      sum += k
      ink.x += l.ink.r * k
      ink.y += l.ink.g * k
      ink.z += l.ink.b * k
      where.addScaledVector(l.shell.at, k)
    }
    best.sort((a, b) => b.k - a.k)
    const L = this.light
    for (let i = 0; i < 3; i++) {
      const b = best[i],
        f = L.uFlash.value[i]
      if (b) {
        f.set(b.s.shell.at.x, b.s.shell.at.y, b.s.shell.at.z, b.k)
        L.uFlashInk.value[i].set(b.s.ink.r, b.s.ink.g, b.s.ink.b)
      } else f.w = 0
    }
    if (sum > 0 || this.lit) {
      this.lit = sum > 0
      if (sum > 0) {
        ink.divideScalar(sum)
        where.divideScalar(sum)
      }
      const k = Math.min(sum, 1.6) * 5
      for (const p of crowd) {
        const { uLamp, uLampTint } = p.living.view.uniforms
        uLamp.value.set(where.x, where.y, where.z, k)
        if (k > 0) uLampTint.value.set(ink.x, ink.y, ink.z, 90)
      }
    }
    if (!busy) this.visible = false
  }
}
