/**
 * Every pocket has one: a hole in the lining, just big enough for things to go missing through.
 * What can be seen on the other side is another pocket, where nobody ever looked up from their work.
 */
import * as T from 'three'
import { clamp, hash, lerp, smooth, TAU } from '../core/util'
import { NOISE_GLSL } from '../tinyplanet/render/shaders/noise'
import type { Trinket } from '../play/hand'
import { PLANET, seat } from '../doorway/seat'
import { bigMaterial, type BigLight } from './big'
import { Kit, type XYZ } from './kit'
import { wall, worn, type Pocket } from './pocket'

/** How far it is from edge to edge, more or less, halved. */
const R = 11.5
/** How far down the other world is, and how big. */
const DEEP = 27
const WORLD = 6
/** And how far off to one side, so that there is something to see from where you usually are. */
const OFF = 8.2
/** Worn, not cut. The lining needs to know as well. */
const edge = (a: number) => R * worn(a)

const va = new T.Vector3(),
  vb = new T.Vector3(),
  vc = new T.Vector3()

export class Hole implements Trinket {
  readonly id = 'hole'
  readonly title = 'A hole in the lining'
  readonly note = 'Something is clanking'
  readonly fixed = true
  readonly living = { size: R }
  readonly group = new T.Group()
  readonly position = this.group.position
  /** Straight up out of it. */
  readonly up = new T.Vector3()
  tap?: () => void
  /** Somebody is looking at it. */
  readonly near = { value: 0 }
  private readonly time = { value: 0 }
  private readonly threads: T.Mesh

  constructor(pocket: Pocket, toward: T.Vector3) {
    const light = pocket.light
    this.group.name = 'hole'
    const dir = toward.clone().normalize()
    const at = (x: number, y: number, o: T.Vector3) => {
      // Two steps along the cloth from here.
      o.copy(dir).addScaledVector(side, x).addScaledVector(along, y).normalize()
      return o.multiplyScalar(wall(o))
    }
    const side = new T.Vector3(0, 1, 0).cross(dir).normalize(),
      along = new T.Vector3().crossVectors(dir, side)
    at(0, 0, this.position)
    at(0.05, 0, va).sub(at(-0.05, 0, vc))
    at(0, 0.05, vb).sub(at(0, -0.05, vc))
    this.up.crossVectors(va, vb).normalize()
    if (this.up.dot(dir) > 0) this.up.negate()
    // Up is up for somebody looking straight down it, too.
    vb.set(0, 1, 0).addScaledVector(this.up, -this.up.y).normalize()
    va.crossVectors(vb, this.up)
    this.group.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(va, vb, this.up))
    this.position.addScaledVector(this.up, 0.6)
    const cut = pocket.cloth.material.uniforms
    cut.uHole.value.set(...this.position.toArray(), R)
    cut.uHoleX.value.copy(va)
    cut.uHoleY.value.copy(vb)

    const picture = new T.TextureLoader().load(import.meta.env.BASE_URL + 'art/through.webp')
    picture.colorSpace = T.SRGBColorSpace
    picture.anisotropy = 8
    const through = new T.Mesh(
      windowGeometry(),
      new T.ShaderMaterial({
        name: 'Other pocket',
        uniforms: {
          uTime: this.time,
          uNear: this.near,
          uWorld: { value: picture },
          uWave: light.uWave,
        },
        vertexShader: /* glsl */ `
          attribute float aIn; varying vec3 vP, vEye; varying float vIn;
          void main() {
            vP = position; vIn = aIn;
            vEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          ${NOISE_GLSL}
          uniform sampler2D uWorld; uniform float uTime, uNear, uWave; varying vec3 vP, vEye; varying float vIn;
          float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
          void main() {
            vec3 rd = normalize(vP - vEye);
            // Somebody else's night, a long way down.
            vec2 far = vP.xy + rd.xy * (120.0 / max(-rd.z, 0.05));
            float n = snoise(vec3(far * 0.012, 3.0)), m = snoise(vec3(far * 0.03 + 9.0, 1.0));
            vec3 col = mix(vec3(0.008, 0.016, 0.060), vec3(0.060, 0.022, 0.150), smoothstep(-0.3, 0.8, n + 0.4 * m));
            col += vec3(0.015, 0.06, 0.13) * smoothstep(0.1, 0.9, -n + 0.3 * m);
            vec2 g = far * 0.22, id = floor(g);
            float s = h21(id);
            col += step(0.9, s) * smoothstep(0.10, 0.0, length(fract(g) - 0.3 - 0.4 * vec2(h21(id + 3.0), h21(id + 7.0)))) * (0.6 + 0.4 * sin(uTime * 2.0 + s * 90.0)) * 0.8;
            // And somebody else's world, turning over in its sleep.
            vec2 at = vP.xy + rd.xy * ((${DEEP.toFixed(1)} + vP.z) / max(-rd.z, 0.05));
            at.y -= ${OFF.toFixed(1)};
            vec2 uv = at / ${((WORLD * 2) / PLANET).toFixed(3)} + 0.5;
            vec4 w = texture2D(uWorld, uv);
            col = mix(col, w.rgb * 1.5, w.a * step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0));
            // The cloth has a thickness, and throws a shadow.
            col *= mix(0.2, 1.0, smoothstep(0.0, 0.2, vIn)) * (1.0 + 0.35 * uNear);
            gl_FragColor = vec4(col * smoothstep(0.0, 60.0, uWave), 1.0);
          }`,
      }),
    )
    const cloth = new T.Mesh(
      rimGeometry(),
      bigMaterial(light, { kind: 'cloth', grain: 1.1, reveal: true, both: true, pale: 0.62 }),
    )
    this.threads = new T.Mesh(threadGeometry(), bigMaterial(light, { reveal: true, both: true, pale: 0.6 }))
    this.group.add(through, cloth, this.threads, this.shine(light))
  }

  /** It is brighter in there than you would think. */
  private shine(light: BigLight) {
    const g = new T.CylinderGeometry(R * 1.5, R * 0.86, 30, 48, 1, true)
    g.rotateX(Math.PI / 2)
    g.translate(0, 0, 15)
    const m = new T.Mesh(
      g,
      new T.ShaderMaterial({
        name: 'Glow from below',
        uniforms: { uTime: this.time, uNear: this.near, uWave: light.uWave },
        vertexShader: /* glsl */ `
          varying vec2 vUv; varying float vFace;
          void main() {
            vUv = uv;
            vec4 w = modelMatrix * vec4(position, 1.0);
            vFace = abs(dot(normalize(cameraPosition - w.xyz), normalize(mat3(modelMatrix) * normal)));
            gl_Position = projectionMatrix * viewMatrix * w;
          }`,
        fragmentShader: /* glsl */ `
          uniform float uTime, uNear, uWave; varying vec2 vUv; varying float vFace;
          void main() {
            float rays = 0.75 + 0.25 * sin(vUv.x * 37.7 + uTime * 0.4) * sin(vUv.x * 94.2 - uTime * 0.3);
            float a = pow(1.0 - vUv.y, 2.2) * smoothstep(0.0, 0.22, vUv.y) * pow(vFace, 1.6) * rays * (0.10 + 0.14 * uNear) * smoothstep(0.0, 200.0, uWave);
            gl_FragColor = vec4(vec3(0.35, 0.62, 1.0) * a, 1.0);
          }`,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        side: T.DoubleSide,
      }),
    )
    m.renderOrder = 4
    return m
  }

  /** Every so often, something goes clank. */
  onClank?: () => void
  private clank = 0

  update(dt: number, time: number, near: boolean) {
    this.time.value = time
    if (near && (this.clank -= dt) < 0) {
      this.clank = 0.6
      this.onClank?.()
    }
    this.near.value = lerp(this.near.value, near ? 1 : 0, 1 - Math.exp(-dt * 6))
    // There is a draught.
    const s = this.threads.scale
    s.z = 1 + 0.07 * Math.sin(time * 1.7) + 0.05 * Math.sin(time * 4.3) + 0.25 * this.near.value
    this.threads.rotation.z = 0.02 * Math.sin(time * 1.1)
  }
  /** Right in front of the other world, and the middle of it. */
  get end() {
    // Exactly as it will be on the next page.
    const { r, y } = seat(innerWidth, innerHeight),
      near = 1.2
    const half = ((WORLD / (DEEP + near)) * innerHeight) / 2 / r
    const drop = (1 - (2 * y) / innerHeight) * half * (DEEP + near)
    return {
      at: this.above(near, -OFF),
      to: this.above(-DEEP, drop - OFF),
      fov: (Math.atan(half) * 360) / Math.PI,
    }
  }
  /** `out` this far above the middle of it, and `aside` this far down the picture. */
  above(out: number, aside = 0) {
    return this.position
      .clone()
      .addScaledVector(this.up, out)
      .addScaledVector(va.set(0, 1, 0).applyQuaternion(this.group.quaternion), -aside)
  }
}

function windowGeometry() {
  const g = new T.BufferGeometry()
  const n = 160,
    pos: number[] = [0, 0, 0.2],
    inn: number[] = [1],
    ix: number[] = []
  for (let k = 1; k <= 2; k++)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU,
        r = edge(a) * (k === 1 ? 0.55 : 1.04)
      pos.push(Math.cos(a) * r, Math.sin(a) * r, 0.2)
      inn.push(k === 1 ? 0.45 : 0)
    }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    ix.push(0, 1 + i, 1 + j, 1 + i, 1 + n + i, 1 + n + j, 1 + i, 1 + n + j, 1 + j)
  }
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('aIn', new T.Float32BufferAttribute(inn, 1))
  g.setIndex(ix)
  return g
}

/** The edge has curled up and gone soft. */
function rimGeometry() {
  const g = new T.BufferGeometry()
  const around = 220
  // Out along the lining, over the top, and down inside.
  const cross: [number, number][] = [
    [1.36, -0.9],
    [1.27, 0.1],
    [1.18, 0.7],
    [1.09, 1.3],
    [1.02, 1.5],
    [0.96, 1.25],
    [0.955, 0.7],
    [0.985, 0],
  ]
  const pos: number[] = [],
    col: number[] = [],
    ix: number[] = []
  const a0 = new T.Color('#3f53ab'),
    b0 = new T.Color('#7084d6'),
    c = new T.Color()
  for (let i = 0; i <= around; i++) {
    const a = (i / around) * TAU,
      e = edge(a)
    const curl = 0.75 + 0.45 * Math.sin(a * 5 + 1) + 0.3 * Math.sin(a * 9)
    for (const [j, [r, z]] of cross.entries()) {
      const q = lerp(e, R * 1.02, 0.4 * smooth(1.1, 1.36, r)) * r
      pos.push(Math.cos(a) * q, Math.sin(a) * q, z > 0.2 ? z * clamp(curl, 0.55, 1.5) : z)
      c.copy(a0).lerp(b0, smooth(1.24, 1, r) * (0.55 + 0.45 * hash(i * 7 + j)))
      col.push(c.r, c.g, c.b)
      if (i && j) {
        const v = i * cross.length + j
        ix.push(v, v - cross.length, v - cross.length - 1, v, v - cross.length - 1, v - 1)
      }
    }
  }
  const n = pos.length / 3
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3))
  g.setAttribute('aFx', new T.Float32BufferAttribute(new Float32Array(n * 4).map((_, i) => (i % 4 === 3 ? 0.9 : 0)), 4)) // prettier-ignore
  g.setAttribute('aFace', new T.Float32BufferAttribute(new Float32Array(n * 4), 4))
  g.setIndex(ix)
  g.computeVertexNormals()
  return g
}

/** Frayed, and once upon a time half mended. */
function threadGeometry() {
  const k = new Kit(41)
  const blues = ['#5d72cc', '#7488dc', '#4458b0', '#8c9ce6']
  for (let i = 0; i < 64; i++) {
    const a = ((i + hash(i) * 0.8) / 64) * TAU,
      e = edge(a),
      long = 1.4 + 3.4 * hash(i + 11) ** 2,
      swing = (hash(i + 23) - 0.5) * 0.5
    const p = (r: number, b: number, z: number): XYZ => [Math.cos(b) * r, Math.sin(b) * r, z]
    k.rope(
      blues[i % 4],
      [
        p(e * 1.03, a, 1.3),
        p(e - long * 0.35, a + swing * 0.2, 1.75 + hash(i + 5)),
        p(e - long, a + swing * 0.45, 1.5 + 1.8 * hash(i + 7)),
      ],
      0.13,
      0.05,
      { soft: 0.8 },
      8,
      5,
    )
  }
  // Somebody made a start on it.
  for (const [i, b] of [-0.62, -0.44, -0.27, -0.12].entries()) {
    const from = Math.PI * 0.5 + b * 1.5 + 0.5,
      to = Math.PI * 0.5 + b * 1.5 - 0.42
    const p = (a: number, r: number, z: number): XYZ => [Math.cos(a) * r, Math.sin(a) * r, z]
    const e0 = edge(from) * 1.2,
      e1 = edge(to) * 1.2
    // The last one was never finished.
    const last = i === 3
    k.rope(
      '#f2a93b',
      last
        ? [p(from, e0, 0.2), p(from - 0.04, e0 * 0.9, 1.9), p(from - 0.2, e0 * 0.72, 2.6), p(from - 0.3, e0 * 0.66, 4.2)]
        : [p(from, e0, 0.2), p(from, e0 * 0.93, 1.8), p((from + to) / 2, edge((from + to) / 2) * 0.86, 1.9), p(to, e1 * 0.93, 1.8), p(to, e1, 0.2)],
      0.27,
      last ? 0.16 : 0.27,
      { soft: 0.6, gloss: 0.15 },
      22,
      7,
    ) // prettier-ignore
  }
  return k.geometry()
}
