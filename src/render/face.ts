/**
 * A face made of landscape. Eyeballs sit in sockets the generator dug, eyelids are living turf,
 * brows and moustaches are hedges and pines, and the mouth is a real opening in the ground.
 */
import * as T from 'three'
import type { CastMember, Shrub } from '../world/cast'
import { fromLonLat } from '../world/sculpt'
import { clamp, ease, lerp, smooth, Spring, wander } from '../core/util'
import { NOISE_GLSL } from '../tinyplanet/render/shaders/noise'
import { COMMON_GLSL } from '../tinyplanet/render/shaders/common'
import { Builder, PART, propGeometry, type V3 } from '../tinyplanet/render/propGeometry'
import type { PlanetView } from '../tinyplanet/render/PlanetView'
import type { QualityDefines } from '../tinyplanet/render/quality'
import { sampleSurface, type SurfaceHit } from '../tinyplanet/planet/props'
import { SHADOW_LAYER } from '../tinyplanet/render/SunShadow'
import { toyMaterial, type Toy } from './toy'

export interface Expression {
  /** Upper lids: 0 shut, 1 wide open. */
  lid: number
  /** Extra lid opening per eye. */
  lidL: number
  lidR: number
  /** Lower lids pushed up by a smile. */
  low: number
  /** Lid slant: + sad, - cross. */
  tilt: number
  brow: number
  browL: number
  browR: number
  /** + worried, - cross. */
  browTilt: number
  smile: number
  open: number
  wide: number
  skew: number
  blush: number
  pupil: number
  nose: number
  tash: number
}
type Key = keyof Expression

const zero: Expression = {
  lid: 0, lidL: 0, lidR: 0, low: 0, tilt: 0, brow: 0, browL: 0, browR: 0, browTilt: 0,
  smile: 0.12, open: 0, wide: 0, skew: 0, blush: 0.25, pupil: 0, nose: 0, tash: 0,
} // prettier-ignore
const features = Object.keys(zero) as Key[]

/** Named moods. `lid` is relative to the character's own resting openness. */
export const moods = {
  calm: {},
  happy: { smile: 0.42, low: 0.3, brow: 0.2, blush: 0.5, wide: 0.15 },
  delight: { smile: 0.7, low: 0.42, brow: 0.55, blush: 0.75, wide: 0.35, open: 0.16, pupil: 0.4, lid: 0.06 },
  tender: {
    smile: 0.3,
    low: 0.22,
    lid: -0.14,
    brow: 0.15,
    browTilt: 0.45,
    tilt: 0.25,
    blush: 0.5,
    pupil: 0.45,
  },
  worried: { smile: -0.22, brow: 0.35, browTilt: 0.85, tilt: 0.4, blush: 0.15, pupil: -0.1 },
  sad: { smile: -0.38, lid: -0.28, brow: 0.05, browTilt: 1, tilt: 0.6, blush: 0.15, pupil: 0.3 },
  shy: { smile: 0.25, lid: -0.24, brow: 0.2, browTilt: 0.6, tilt: 0.3, blush: 1, wide: -0.2, skew: 0.02 },
  cross: { smile: -0.34, lid: -0.24, brow: -0.6, browTilt: -0.9, tilt: -0.5, blush: 0.4, pupil: -0.25 },
  smug: { smile: 0.35, lid: -0.3, low: 0.2, brow: 0.2, browR: 0.5, skew: 0.03, blush: 0.4 },
  curious: { brow: 0.35, browR: 0.6, lid: 0.03, smile: 0.12, skew: -0.015, wide: -0.1, pupil: 0.15 },
  surprise: { lid: 0.2, brow: 1, open: 0.34, wide: -0.45, smile: 0, pupil: -0.35 },
  shock: { lid: 0.26, brow: 1.1, open: 0.16, wide: -0.7, smile: -0.1, pupil: -0.6 },
  sleepy: { lid: -0.46, brow: 0.1, smile: 0.08, tilt: 0.15 },
  asleep: { lid: -1.2, low: 0.1, brow: -0.15, smile: 0.12, open: 0.05, wide: -0.35 },
  sneeze: {
    lid: -0.36,
    low: 0.55,
    brow: 0.9,
    browTilt: 0.7,
    open: 0.55,
    wide: -0.1,
    smile: -0.2,
    nose: 1,
    blush: 0.9,
  },
  choo: {
    lid: -1.2,
    low: 0.9,
    brow: -0.9,
    browTilt: -0.4,
    open: 1.3,
    wide: 0.1,
    smile: -0.1,
    nose: 0.5,
    blush: 1,
  },
  wince: { lid: -0.75, low: 0.8, brow: -0.6, browTilt: 0.5, smile: -0.35, wide: 0.3, open: 0.1 },
  sing: { smile: 0.22, brow: 0.45, browTilt: 0.3, lid: -0.1, low: 0.15, blush: 0.6, pupil: 0.2 },
  bliss: { lid: -1.2, low: 0.35, smile: 0.55, brow: 0.4, browTilt: 0.4, blush: 0.9 },
} satisfies Record<string, Partial<Expression>>
export type Mood = keyof typeof moods

/** Mouth shapes over time: [seconds, open, wide]. */
export type LipTrack = readonly (readonly [number, number, number])[]

const EYE_VERT = /* glsl */ `
varying vec3 vLocal;
varying vec3 vWorldPos;
varying vec3 vNormal;
void main() {
  vLocal = normalize(position);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`

const EYE_FRAG = /* glsl */ `
${NOISE_GLSL}
${COMMON_GLSL}
uniform vec3 uGaze;
uniform vec3 uIris;
uniform vec3 uIris2;
uniform float uIrisSize;
uniform float uPupil;
uniform vec4 uLid;   // upper edge angle, lower edge angle, slant, night glow
uniform mat3 uEyeInv;
uniform float uStar; // starry-eyed 0..1
varying vec3 vLocal;
varying vec3 vWorldPos;
varying vec3 vNormal;

// Five points, by Inigo Quilez' folding.
float star5(vec2 p, float r, float rf) {
  const vec2 k1 = vec2(0.809017, -0.587785);
  const vec2 k2 = vec2(-0.809017, -0.587785);
  p.x = abs(p.x);
  p -= 2.0 * max(dot(k1, p), 0.0) * k1;
  p -= 2.0 * max(dot(k2, p), 0.0) * k2;
  p.x = abs(p.x);
  p.y -= r;
  vec2 ba = rf * vec2(-k1.y, k1.x) - vec2(0.0, 1.0);
  float h = clamp(dot(p, ba) / dot(ba, ba), 0.0, r);
  return length(p - ba * h) * sign(p.y * ba.x - p.x * ba.y);
}

void main() {
  vec3 p = normalize(vLocal);
  vec3 g = normalize(uGaze);
  vec3 N = normalize(vNormal);
  vec3 up = normalize(vWorldPos - uPlanetCenter);
  vec3 L = uSunDir;
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 v = normalize(uEyeInv * V);

  vec3 ex = normalize(cross(vec3(0.0, 1.0, 0.0), g));
  vec3 ey = cross(g, ex);
  float side = dot(p, g);
  vec2 q = vec2(dot(p, ex), dot(p, ey)) / sin(uIrisSize);
  float rho = side > 0.0 ? length(q) : 9.0;
  float aa = fwidth(rho) * 1.2 + 0.004;

  // White of the eye: warm, a touch darker towards the corners.
  vec3 white = mix(vec3(0.98, 0.955, 0.93), vec3(0.90, 0.80, 0.78), smoothstep(0.75, 0.2, p.z));
  // Iris, seen through the lens: the far side leans towards you.
  vec2 vt = vec2(dot(v, ex), dot(v, ey));
  vec2 qi = q - vt * 0.24 * (1.0 - min(rho * rho, 1.0));
  float r = length(qi);
  float a = atan(qi.y, qi.x);
  float streak = snoise(vec3(cos(a) * 5.0, sin(a) * 5.0, r * 1.4)) * 0.5 + snoise(vec3(cos(a) * 13.0, sin(a) * 13.0, r * 2.0 + 4.0)) * 0.35;
  vec3 iris = mix(uIris2, uIris, smoothstep(0.42, 1.0, r + streak * 0.16));
  iris *= 0.82 + 0.3 * streak;
  // Light pools at the bottom of the iris.
  iris += uIris2 * 0.55 * smoothstep(0.1, -0.85, q.y) * (1.0 - smoothstep(0.75, 1.0, rho));
  iris *= mix(1.0, 0.25, smoothstep(0.80, 0.99, rho));
  float pr = clamp(0.47 + uPupil * 0.2, 0.2, 0.78);
  float pa = fwidth(r) * 1.2 + 0.01;
  iris = mix(vec3(0.012, 0.01, 0.018), iris, smoothstep(pr - pa, pr + pa + 0.03, r));
  float st = 0.0;
  if (uStar > 0.01) {
    float sd = star5(qi, 0.74 * uStar, 0.46) - 0.05;
    st = 1.0 - smoothstep(-0.03, 0.03, sd);
    iris = mix(iris, vec3(1.0, 0.82, 0.42), st);
  }
  float inIris = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, rho);
  vec3 base = mix(white, iris, inIris);

  // Cornea bulge.
  vec3 gw = normalize(vNormal + (transpose(uEyeInv) * g) * 0.0);
  vec3 Nc = normalize(mix(N, normalize(N + (transpose(uEyeInv) * g) * 0.35), inIris));

  float sunDot = dot(up, L);
  float dayMask = smoothstep(-0.07, 0.12, sunDot);
  float shadow = moonShadow(vWorldPos) * sunShadowMap(vWorldPos, N);
  vec3 sun = uSunColor * sunTransmittance(vWorldPos) * dayMask * shadow;
  vec3 sky = skyLight(N, up, sunDot) + uAmbient;
  float diff = 0.62 * max(dot(N, L), 0.0) + 0.38 * smoothstep(-0.6, 0.9, dot(N, L));

  // Shade under the lids.
  float phi = atan(p.y + p.x * uLid.z, p.z);
  float ao = mix(0.30, 1.0, smoothstep(-0.02, 0.42, uLid.x - phi)) * mix(0.55, 1.0, smoothstep(-0.02, 0.26, phi - uLid.y));
  float edge = mix(0.55, 1.0, smoothstep(0.28, 0.62, p.z));
  vec3 col = base * (sun * diff * mix(0.55, 1.0, ao) + sky * 1.15 * ao) * edge;
  // Eyes are never quite dark.
  col += base * uLid.w * ao * edge * mix(1.0, 1.7, inIris);

  // Wet highlights.
  vec3 H = normalize(L + V);
  col += sun * pow(max(dot(Nc, H), 0.0), 320.0) * 3.0 * ao;
  vec3 R = reflect(-V, Nc);
  vec3 rv = (viewMatrix * vec4(R, 0.0)).xyz;
  vec2 w = abs(rv.xy - vec2(-0.36, 0.50)) - vec2(0.055, 0.05);
  float win = 1.0 - smoothstep(0.0, 0.07, length(max(w, 0.0)) - 0.06);
  float win2 = 1.0 - smoothstep(0.05, 0.09, length(rv.xy - vec2(0.42, -0.40)));
  float lit = 0.42 + 0.58 * smoothstep(-0.3, 0.3, sunDot);
  col += vec3(1.0, 0.99, 0.96) * (win * 1.15 + win2 * 0.35) * lit * mix(0.35, 1.0, ao);
  col += vec3(1.5, 0.95, 0.3) * st * inIris * ao * 0.75;
  float fres = pow(1.0 - max(dot(N, V), 0.0), 4.0);
  col += sky * fres * 0.8 * ao;
  col += dawnLine(up, sunDot) * 0.4;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

/** Half a shell round the eyeball, with a rounded rim. Its edge starts level with the pupil. */
function lidGeometry(r: number, sign: 1 | -1, data: readonly [number, number, number, number]) {
  const ri = r * 1.012,
    ro = r * 1.1
  const rm = (ri + ro) / 2,
    b = (ro - ri) / 2
  const cols = 40
  const rows: [number, number, number][] = [] // radius, tangential offset, phi
  for (let j = 0; j <= 6; j++) {
    const a = -Math.PI / 2 + (Math.PI * j) / 6
    rows.push([rm + b * Math.sin(a), -b * Math.cos(a), 0])
  }
  for (let j = 1; j <= 22; j++) rows.push([ro, 0, (j / 22) * Math.PI])
  const pos: number[] = [],
    dat: number[] = [],
    ao: number[] = [],
    idx: number[] = []
  rows.forEach(([rad, off, phi], j) => {
    for (let i = 0; i <= cols; i++) {
      const th = (i / cols) * Math.PI
      const s = Math.sin(th)
      const f = sign * (phi + (off * s) / rad)
      const taper = 1 - 0.05 * (1 - s) ** 4
      pos.push(rad * taper * Math.cos(th), rad * taper * s * Math.sin(f), rad * taper * s * Math.cos(f))
      dat.push(...data)
      ao.push(j < 3 ? 0.6 : j < 6 ? 0.82 : 1)
      if (j && i) {
        const k = j * (cols + 1) + i
        const q = [k - cols - 2, k - cols - 1, k, k - 1]
        if (sign > 0) idx.push(q[0], q[1], q[2], q[0], q[2], q[3])
        else idx.push(q[0], q[2], q[1], q[0], q[3], q[2])
      }
    }
  })
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('aData', new T.Float32BufferAttribute(dat, 4))
  g.setAttribute('aAO', new T.Float32BufferAttribute(ao, 1))
  g.setIndex(idx)
  g.computeVertexNormals()
  // Make sure it faces outwards whichever way the grid was wound.
  const n = g.getAttribute('normal'),
    p = g.getAttribute('position')
  const mid = 12 * (cols + 1) + (cols >> 1)
  const outward = n.getX(mid) * p.getX(mid) + n.getY(mid) * p.getY(mid) + n.getZ(mid) * p.getZ(mid)
  if (outward < 0) {
    const order = g.getIndex()!
    for (let i = 0; i < order.count; i += 3) {
      const t = order.getX(i)
      order.setX(i, order.getX(i + 1))
      order.setX(i + 1, t)
    }
    g.computeVertexNormals()
  }
  return g
}

/** Small plants that only grow on faces. */
function shrub(kind: Shrub): T.BufferGeometry {
  if (kind === 'icicle') {
    const b = new Builder(4)
    b.facet = 0.1
    b.ao = (p) => 0.75 + 0.4 * p[1]
    b.frustum([0, 0, 0], [0.02, 0.55, 0], 0.17, 0.1, 6, PART.tint, 0.2)
    b.frustum([0.02, 0.55, 0], [0, 1.15, 0.03], 0.1, 0, 6, PART.tint, 0.2)
    return b.build()
  }
  if (kind === 'blossom') {
    const b = new Builder(9)
    b.facet = 0.06
    b.sway = (p) => 0.4 * p[1]
    b.frustum([0, 0, 0], [0, 0.5, 0], 0.05, 0.04, 5, PART.trunk)
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2
      const c: V3 = [Math.cos(a) * 0.3, 0.62, Math.sin(a) * 0.3]
      b.blob(c, 0.27, [1, 0.55, 1], 0.08, i, PART.tint)
    }
    b.blob([0, 0.72, 0], 0.17, [1, 0.7, 1], 0.05, 3, PART.window)
    return b.build()
  }
  if (kind === 'kelp') {
    const b = new Builder(12)
    b.sway = (p) => 2.4 * p[1] * p[1]
    for (let i = 0; i < 4; i++) {
      const a = i * 1.7,
        lean = 0.1 + 0.07 * i
      b.frond(
        [Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05],
        a,
        lean * 2.2,
        0.09,
        -0.1,
        0.9 + 0.12 * i,
        5,
        PART.tint,
      )
    }
    return b.build()
  }
  if (kind === 'flame') return flameGeometry()
  return propGeometry(kind, 0)
}

/** One tongue of fire, a unit tall: `y` runs from the root to the tip. */
export function flameGeometry(rows = 12, sides = 9) {
  const g = new T.CylinderGeometry(1, 1, 1, sides, rows, true).translate(0, 0.5, 0)
  const p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i)
    const r = 0.19 * (1 - t) ** 0.7 * (0.62 + 1.5 * t)
    p.setXYZ(i, p.getX(i) * r, t, p.getZ(i) * r)
  }
  g.computeVertexNormals()
  g.deleteAttribute('uv')
  return g
}

const up = new T.Vector3(0, 1, 0)
const tmpM = new T.Matrix4(),
  tmpV = new T.Vector3(),
  tmpS = new T.Vector3(),
  tmpQ = new T.Quaternion(),
  tmpQ2 = new T.Quaternion(),
  tmpA = new T.Vector3(),
  tmpB = new T.Vector3(),
  tmpC = new T.Vector3(),
  lean_ = new T.Vector3()
/** Straight out from the middle, there. */
const towards = (v: T.Vector3, lon: number, lat: number) => {
  const c = Math.cos(lat)
  return v.set(Math.sin(lon) * c, Math.sin(lat), Math.cos(lon) * c)
}
// ---------------------------------------------------------------- how a mouth is made
/** Points along each lip, round it, and down behind it. */
const SEG = 40,
  SIDES = 10,
  RINGS = 7
/** The mouth, once round: x, y, z, and how thick the lip is there. */
const rim = new Float64Array(SEG * 2 * 4)
const round = Float64Array.from({ length: (SIDES + 1) * 2 }, (_, i) => {
  const a = ((i >> 1) / SIDES) * Math.PI * 2
  return i % 2 ? Math.sin(a) : Math.cos(a)
})
/** On the way in: how far, how much closer together, how deep, and how much of that already counts. */
const inwards = Array.from({ length: RINGS + 1 }, (_, j) => {
  const s = j / RINGS
  return [s, 1 - 0.96 * s ** 2.6, 0.17 * Math.sin((Math.min(1, s * 1.05) * Math.PI) / 2), smooth(0, 0.15, s)]
})
/** Whether any of these is different from last time; and remember them. */
const moved = (was: number[], ...now: number[]) => {
  if (now.every((x, i) => Math.abs(x - was[i]) < 1e-6)) return false
  now.forEach((x, i) => (was[i] = x))
  return true
}

class Eye {
  readonly root = new T.Group()
  readonly ball: T.Mesh<T.SphereGeometry, T.ShaderMaterial>
  readonly upper = new T.Group()
  readonly lower = new T.Group()
  readonly gaze = new T.Vector3(0, 0, 1)
  readonly side: 1 | -1
  constructor(side: 1 | -1) {
    this.side = side
    this.ball = undefined as never
  }
}

export class Face {
  readonly group = new T.Group()
  readonly eyes: Eye[] = []
  readonly who: CastMember
  private view: PlanetView
  private springs = {} as Record<Key, Spring>
  private target: Expression = { ...zero }
  private brows!: T.InstancedMesh
  private tash: T.InstancedMesh | null = null
  private beard: T.InstancedMesh | null = null
  private lips!: T.Mesh<T.BufferGeometry, T.Material>
  private cave!: T.Mesh<T.BufferGeometry, Toy>
  private tongue!: T.Mesh<T.BufferGeometry, Toy>
  private teeth: T.Mesh[] = []
  private inside!: Toy
  private ground: (lon: number, lat: number) => number
  /** Distance of the skin from the centre at the face's middle. */
  readonly skin: number

  /** Lips: speech shapes on top of the mood. */
  private track: LipTrack | null = null
  private trackClock: () => number = () => 0
  private talkOpen = new Spring(0, 900, 0.9)
  private talkWide = new Spring(0, 500, 0.9)
  /** Where to look, in world space. */
  readonly lookAt = new T.Vector3()
  looking = false
  /** 0 = stare, 1 = normal little eye movements. */
  liveliness = 1
  asleep = false
  star = new Spring(0, 60, 0.9)
  private blinkIn = 2
  private blinkT = 9
  private seed: number
  private saccade = new T.Vector2()
  private saccadeIn = 0
  mood: Mood = 'calm'
  /** How far the mouth is open right now. */
  open = 0
  /** Extra expression on top of the mood, e.g. a wink. */
  extra: Partial<Expression> = {}
  /** Something standing on it, whatever the mood. */
  private load: Partial<Expression> = {}
  /** What all of it comes to at the moment. */
  private readonly now: Expression = { ...zero }
  /** What the mouth and the brows were last shaped by. Most of the time nobody moves a muscle. */
  private readonly mouthed = [NaN]
  private readonly browed = [NaN]

  constructor(
    who: CastMember,
    view: PlanetView,
    mesh: { positions: Float32Array; normals: Float32Array; data: Float32Array; frequency?: number },
    heightScale: number,
    sea: number,
    climate: { temp: number; moist: number },
    quality: QualityDefines,
  ) {
    this.who = who
    this.view = view
    this.seed = who.home[0] * 0.37 + who.scale * 11
    for (const k of features) this.springs[k] = new Spring(zero[k], 150, 0.72)
    this.skin = 1 + (sea + who.face.land) * heightScale
    this.ground = groundMap(mesh, this.skin)
    this.group.name = 'Face'
    view.terrainMat.uniforms.uMouth2.value.set(0, 1, 0, 0.36)
    view.terrainMat.uniforms.uBlushColor.value.set(who.face.blush)
    const c = who.face.cheek
    view.terrainMat.uniforms.uBlush.value.set(0, c.x, c.y, c.r)
    view.terrainMat.uniforms.uNose.value.set(who.face.nose.y, who.face.nose.r, 0, 0)
    view.terrainMat.uniforms.uSkinBump.value = who.skin.bump ?? 1
    view.terrainMat.uniforms.uFreckles.value = who.skin.freckles ?? 0
    if (who.skin.tint) {
      const t = new T.Color(who.skin.tint)
      view.terrainMat.uniforms.uSkinTint.value.set(t.r, t.g, t.b, 0.88)
    }

    const data: [number, number, number, number] = [
      sea + Math.max(who.face.land, 0.12),
      climate.temp,
      climate.moist,
      0,
    ]
    this.buildEyes(data, quality)
    this.buildBrows()
    this.buildMouth(data, quality)
    this.snap('calm')
  }

  private buildEyes(data: [number, number, number, number], quality: QualityDefines) {
    const f = this.who.face.eye
    for (const side of [-1, 1] as const) {
      const eye = new Eye(side)
      const dir = new T.Vector3(...fromLonLat(side * f.x, f.y))
      const base = this.skin
      eye.root.position.copy(dir).multiplyScalar(base - f.r * f.sink)
      const fwd = dir
        .clone()
        .lerp(new T.Vector3(0, 0.02, 1), 0.55)
        .normalize()
      const right = new T.Vector3().crossVectors(up, fwd).normalize()
      eye.root.quaternion.setFromRotationMatrix(
        tmpM.makeBasis(right, new T.Vector3().crossVectors(fwd, right), fwd),
      )
      const mat = new T.ShaderMaterial({
        name: 'Eye',
        defines: { ...quality },
        uniforms: {
          ...this.view.uniforms,
          uGaze: { value: eye.gaze },
          uIris: { value: new T.Color(f.iris) },
          uIris2: { value: new T.Color(f.iris2) },
          uIrisSize: { value: f.size * 1.08 },
          uPupil: { value: 0 },
          uLid: { value: new T.Vector4(1, -1, 0, 0.1) },
          uEyeInv: { value: new T.Matrix3() },
          uStar: { value: 0 },
        },
        vertexShader: EYE_VERT,
        fragmentShader: EYE_FRAG,
      })
      const ball = new T.Mesh(new T.SphereGeometry(f.r, 48, 32), mat)
      ball.layers.enable(SHADOW_LAYER)
      ;(eye as { ball: unknown }).ball = ball
      const hi = new T.Mesh(lidGeometry(f.r, 1, data), this.view.skinMat)
      const lo = new T.Mesh(lidGeometry(f.r, -1, data), this.view.skinMat)
      hi.layers.enable(SHADOW_LAYER)
      lo.layers.enable(SHADOW_LAYER)
      eye.upper.add(hi)
      eye.lower.add(lo)
      if (f.lash) this.addLashes(eye, f.lash)
      eye.root.add(ball, eye.upper, eye.lower)
      this.group.add(eye.root)
      this.eyes.push(eye)
    }
  }

  private addLashes(eye: Eye, kind: Shrub) {
    const f = this.who.face
    const n = kind === 'palm' ? 7 : 9
    const g = shrub(kind)
    const mesh = this.instances(
      g,
      n,
      kind === 'palm' ? '#3f9a46' : f.brow.tint,
      kind === 'palm' ? '#8a6238' : '#5a3a4a',
    )
    const r = f.eye.r * 1.08
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1)
      const th = Math.PI * (0.12 + 0.76 * u)
      const dir = tmpV.set(-Math.cos(th), 0.1, Math.sin(th)).normalize()
      // Lashes fan outwards, longest at the outer corner.
      const outer = eye.side > 0 ? u : 1 - u
      const lean = tmpA
        .copy(dir)
        .multiplyScalar(0.75)
        .add(tmpB.set((u - 0.5) * 1.1, 0.75, 0.15))
        .normalize()
      tmpQ.setFromUnitVectors(up, lean)
      const s = f.eye.r * (kind === 'palm' ? 0.42 : kind === 'flame' ? 0.6 : 0.34) * (0.7 + 0.6 * outer)
      mesh.setMatrixAt(i, tmpM.compose(tmpC.copy(dir).multiplyScalar(r), tmpQ, tmpS.setScalar(s)))
    }
    eye.upper.add(mesh)
  }

  private instances(geometry: T.BufferGeometry, n: number, tint: string, tint2: string) {
    geometry.setAttribute('aTint2', new T.InstancedBufferAttribute(new Float32Array(n * 3), 3))
    const mesh = new T.InstancedMesh(geometry, this.view.propMat, n)
    mesh.layers.enable(SHADOW_LAYER)
    mesh.frustumCulled = false
    const a = new T.Color(tint),
      b = new T.Color(tint2),
      c = new T.Color()
    const t2 = geometry.getAttribute('aTint2') as T.InstancedBufferAttribute
    for (let i = 0; i < n; i++) {
      const k = 0.86 + 0.28 * (Math.sin(i * 127.1) * 0.5 + 0.5)
      mesh.setColorAt(i, c.copy(a).multiplyScalar(k))
      t2.setXYZ(i, b.r, b.g, b.b)
    }
    return mesh
  }

  private buildBrows() {
    const f = this.who.face
    this.brows = this.instances(shrub(f.brow.kind), f.brow.n * 2, f.brow.tint, '#5b4030')
    this.group.add(this.brows)
    if (f.tash) {
      this.tash = this.instances(shrub(f.tash.kind), f.tash.n * f.tash.rows, f.tash.tint, '#4a3326')
      this.group.add(this.tash)
    }
    if (f.beard) {
      this.beard = this.instances(shrub(f.beard.kind), f.beard.n, f.beard.tint, '#ffffff')
      this.group.add(this.beard)
    }
  }

  private buildMouth(data: [number, number, number, number], quality: QualityDefines) {
    const f = this.who.face.mouth
    const seg = SEG * 2,
      sides = SIDES
    const n = (seg + 1) * (sides + 1)
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3))
    g.setAttribute('normal', new T.BufferAttribute(new Float32Array(n * 3), 3))
    const idx: number[] = []
    for (let i = 0; i < seg; i++)
      for (let j = 0; j < sides; j++) {
        const a = i * (sides + 1) + j,
          b = a + sides + 1
        idx.push(a, b, a + 1, b, b + 1, a + 1)
      }
    g.setIndex(idx)
    const flat = (color: T.Color, gloss: number) => {
      const col = new Float32Array(n * 3),
        fx = new Float32Array(n * 4)
      for (let i = 0; i < n; i++) {
        color.toArray(col, i * 3)
        fx[i * 4 + 1] = gloss
        fx[i * 4 + 3] = 0.6
      }
      g.setAttribute('color', new T.BufferAttribute(col, 3))
      g.setAttribute('aFx', new T.BufferAttribute(fx, 4))
      g.setAttribute('aFace', new T.BufferAttribute(new Float32Array(n * 4), 4))
    }
    let material: T.Material
    if (f.tint) {
      flat(new T.Color(f.tint), this.who.id === 'bram' ? 0.22 : 0.72)
      material = toyMaterial(this.view.uniforms, quality, { name: 'Lips' })
    } else {
      const d = new Float32Array(n * 4),
        ao = new Float32Array(n).fill(0.92)
      for (let i = 0; i < n; i++) d.set([data[0], data[1], data[2] + 0.1, 0], i * 4)
      g.setAttribute('aData', new T.BufferAttribute(d, 4))
      g.setAttribute('aAO', new T.BufferAttribute(ao, 1))
      material = this.view.skinMat
    }
    this.lips = new T.Mesh(g, material)
    this.lips.frustumCulled = false
    this.lips.layers.enable(SHADOW_LAYER)

    this.inside = toyMaterial(this.view.uniforms, quality, { inside: true, doubleSide: true, name: 'Mouth' })
    this.inside.uniforms.uLift.value = 0.9
    // The cave behind the lips.
    const rings = RINGS
    const cn = (seg + 1) * (rings + 1)
    const cg = new T.BufferGeometry()
    cg.setAttribute('position', new T.BufferAttribute(new Float32Array(cn * 3), 3))
    cg.setAttribute('normal', new T.BufferAttribute(new Float32Array(cn * 3), 3))
    const col = new Float32Array(cn * 3),
      fx = new Float32Array(cn * 4)
    const lit = new T.Color('#8f2a3a'),
      deep = new T.Color('#16040a'),
      c = new T.Color()
    for (let i = 0; i <= seg; i++)
      for (let j = 0; j <= rings; j++) {
        const k = i * (rings + 1) + j
        c.copy(lit).lerp(deep, Math.min(1, (j / rings) * 1.5))
        c.toArray(col, k * 3)
        fx[k * 4 + 1] = 0.3
      }
    cg.setAttribute('color', new T.BufferAttribute(col, 3))
    cg.setAttribute('aFx', new T.BufferAttribute(fx, 4))
    cg.setAttribute('aFace', new T.BufferAttribute(new Float32Array(cn * 4), 4))
    const ci: number[] = []
    for (let i = 0; i < seg; i++)
      for (let j = 0; j < rings; j++) {
        const a = i * (rings + 1) + j,
          b = a + rings + 1
        ci.push(a, a + 1, b, b, a + 1, b + 1)
      }
    cg.setIndex(ci)
    this.cave = new T.Mesh(cg, this.inside)
    this.cave.frustumCulled = false

    const paint = (geo: T.BufferGeometry, color: string, gloss: number) => {
      const m = geo.getAttribute('position').count
      const cc = new T.Color(color)
      const a = new Float32Array(m * 3),
        b = new Float32Array(m * 4)
      for (let i = 0; i < m; i++) {
        cc.toArray(a, i * 3)
        b[i * 4 + 1] = gloss
      }
      geo.setAttribute('color', new T.BufferAttribute(a, 3))
      geo.setAttribute('aFx', new T.BufferAttribute(b, 4))
      geo.setAttribute('aFace', new T.BufferAttribute(new Float32Array(m * 4), 4))
      return geo
    }
    this.tongue = new T.Mesh(paint(new T.SphereGeometry(1, 24, 16), f.tongue, 0.55), this.inside)
    this.group.add(this.lips, this.cave, this.tongue)
    const icy = this.who.id === 'frost'
    for (let i = 0; i < f.teeth; i++) {
      const s = new T.SphereGeometry(1, 14, 10)
      // Square the pebbles off a little.
      const p = s.getAttribute('position')
      for (let k = 0; k < p.count; k++) {
        const q = [p.getX(k), p.getY(k), p.getZ(k)].map((v) => Math.sign(v) * Math.abs(v) ** 0.62)
        p.setXYZ(k, q[0], q[1], q[2])
      }
      s.computeVertexNormals()
      const tooth = new T.Mesh(paint(s, icy ? '#c8ecff' : '#fff6e4', icy ? 0.95 : 0.6), this.inside)
      this.teeth.push(tooth)
      this.group.add(tooth)
    }
  }

  /** Change mood, easing into it. */
  express(mood: Mood, extra: Partial<Expression> = {}) {
    this.mood = mood
    this.extra = extra
    this.asleep = mood === 'asleep'
    this.retarget()
  }
  snap(mood: Mood) {
    this.express(mood)
    for (const k of features) this.springs[k].set(this.target[k])
  }
  /** How far open her mouth is just now. */
  get mouth() {
    return clamp(this.springs.open.x)
  }
  burden(load: Partial<Expression>) {
    this.load = load
    this.retarget()
  }
  private retarget() {
    const m: Partial<Expression> = moods[this.mood]
    for (const k of features) {
      let v = (m[k] ?? zero[k]) + (this.extra[k] ?? 0) + (this.load[k] ?? 0)
      if (k === 'lid') v += this.who.face.eye.rest
      this.target[k] = v
      this.springs[k].to = v
    }
  }

  /** Move the lips to a recording. `clock` returns seconds since it began. */
  speak(track: LipTrack | null, clock: () => number = () => 0) {
    this.track = track
    this.trackClock = clock
  }
  get speaking() {
    return !!this.track
  }

  blink() {
    if (this.blinkT > 0.3) this.blinkT = 0
  }
  /** Give one feature a shove: it springs back. */
  jolt(k: Key, v: number) {
    this.springs[k].kick(v)
  }

  private lipShape(): [number, number] {
    const tr = this.track
    if (!tr || !tr.length) return [0, 0]
    const t = this.trackClock()
    if (t < tr[0][0]) return [0, 0]
    if (t > tr[tr.length - 1][0] + 0.1) {
      this.track = null
      return [0, 0]
    }
    let lo = 0,
      hi = tr.length - 1
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1
      if (tr[m][0] <= t) lo = m
      else hi = m
    }
    const a = tr[lo],
      b = tr[hi]
    const f = clamp((t - a[0]) / Math.max(1e-3, b[0] - a[0]))
    return [lerp(a[1], b[1], f), lerp(a[2], b[2], f)]
  }

  /** Warp a face position the way the ground shader does. */
  private warp(lon: number, lat: number): [number, number] {
    const m = this.view.terrainMat.uniforms.uMouth.value as T.Vector4
    const m2 = this.view.terrainMat.uniforms.uMouth2.value as T.Vector4
    const t = (lon - m2.z) / m.y
    const v = lat - m.x
    const fall = (1 - smooth(0, m2.w, Math.abs(v))) * (1 - smooth(0.95, 1.9, Math.abs(t)))
    if (fall <= 0) return [lat, 0]
    const tc = clamp(t, -1, 1)
    const gape = Math.max(1 - tc * tc, 0) ** 0.62
    const dv = m2.x * (tc * tc - 0.3) + (v >= 0 ? m.z : -m.w) * gape
    const swell =
      (0.01 * smooth(0, 0.2, m.z + m.w) + 0.05 * Math.max(m2.x, 0) * smooth(0.7, 1.25, Math.abs(t))) * fall
    return [lat + dv * fall, swell]
  }

  /** `pov`: world position of whatever is looking at the face (for the lens effect). */
  update(dt: number, time: number) {
    const s = this.springs
    const e = this.now
    for (const k of features) e[k] = s[k].step(dt)
    this.star.step(dt)
    const [o, w] = this.lipShape()
    this.talkOpen.to = o
    this.talkWide.to = w
    const talk = Math.max(0, this.talkOpen.step(dt)),
      wide = this.talkWide.step(dt)

    // Blinking.
    this.blinkIn -= dt
    if (this.blinkIn < 0 && !this.asleep) {
      this.blinkT = 0
      this.blinkIn = 1.6 + Math.abs(wander(time * 3.1, this.seed)) * 6
      if (wander(time * 7.7, this.seed + 3) > 0.7) this.blinkIn = 0.32
    }
    this.blinkT += dt
    const shut =
      this.blinkT < 0.07
        ? this.blinkT / 0.07
        : this.blinkT < 0.1
          ? 1
          : Math.max(0, 1 - (this.blinkT - 0.1) / 0.14)

    // Little jumps of attention.
    this.saccadeIn -= dt
    if (this.saccadeIn < 0) {
      this.saccadeIn = 0.5 + Math.abs(wander(time * 5, this.seed + 9)) * 2.4
      const far = this.looking ? 0.05 : 0.2
      this.saccade
        .set(wander(time * 9.1, this.seed + 1) * far, wander(time * 8.3, this.seed + 2) * far * 0.6)
        .multiplyScalar(this.liveliness)
    }

    this.updateEyes(e, shut, dt, time)
    this.updateHair(e, talk, time, this.updateMouth(e, talk, wide))
    const tu = this.view.terrainMat.uniforms
    tu.uBlush.value.x = clamp(e.blush) * 0.75
    tu.uNose.value.z = e.nose
    tu.uNose.value.w = e.nose > 0.25 ? Math.sin(time * 34) * 0.02 * clamp(e.nose) : 0
  }

  private updateEyes(e: Expression, shut: number, dt: number, time: number) {
    const sunDot = tmpV
      .copy(this.view.uniforms.uSunDir.value)
      .dot(tmpA.set(0, 0, 1).transformDirection(this.group.matrixWorld))
    const night = 1 - smooth(-0.3, 0.15, sunDot)
    for (const eye of this.eyes) {
      const openness = clamp((e.lid + (eye.side < 0 ? e.lidL : e.lidR)) * (1 - shut), 0, 1.18)
      const hi = lerp(-0.16, 1.02, openness)
      const low = lerp(-1.02, -0.17, clamp(Math.max(e.low * 0.8, 1 - smooth(0, 0.3, openness) * 1), 0, 1))
      eye.upper.rotation.set(-hi, 0, 0)
      eye.lower.rotation.set(-Math.min(low, hi - 0.01), 0, 0)
      const roll = e.tilt * 0.3 * -eye.side
      eye.upper.rotation.order = eye.lower.rotation.order = 'ZXY'
      eye.upper.rotation.z = roll
      eye.lower.rotation.z = roll * 0.3
      // Gaze.
      eye.root.updateWorldMatrix(true, false)
      if (this.looking) {
        tmpV.copy(this.lookAt)
        eye.root.worldToLocal(tmpV).normalize()
      } else tmpV.set(-eye.side * 0.05, 0, 1).normalize()
      tmpV.x += this.saccade.x
      tmpV.y += this.saccade.y
      const far = Math.acos(clamp(tmpV.z / tmpV.length(), -1, 1))
      const max = 0.56
      if (far > max) {
        // Something behind her head: glance that way, but not all the way round.
        const k = Math.sin(max) / Math.max(1e-3, Math.hypot(tmpV.x, tmpV.y))
        tmpV.set(tmpV.x * k, tmpV.y * k, Math.cos(max))
      }
      if (this.asleep) tmpV.set(0, -0.4, 1)
      tmpV.normalize()
      eye.gaze.lerp(tmpV, ease(24, dt)).normalize()
      const u = eye.ball.material.uniforms
      u.uPupil.value = e.pupil + night * 0.3 + 0.05 * Math.sin(time * 0.7 + this.seed)
      u.uLid.value.set(hi, low, -Math.tan(roll), 0.035 + 0.16 * night)
      u.uStar.value = clamp(this.star.x)
      ;(u.uEyeInv.value as T.Matrix3).setFromMatrix4(eye.root.matrixWorld)
      // Orthonormal part only: the world may be scaled.
      const m = u.uEyeInv.value as T.Matrix3
      const k = 1 / Math.cbrt(Math.abs(m.determinant()) || 1)
      m.multiplyScalar(k).transpose()
      eye.ball.visible = true
    }
  }

  /** Shape it, unless it already is. */
  private updateMouth(e: Expression, talk: number, wide: number) {
    const f = this.who.face.mouth
    const m = this.view.terrainMat.uniforms.uMouth.value as T.Vector4
    const m2 = this.view.terrainMat.uniforms.uMouth2.value as T.Vector4
    const open = Math.max(0, e.open + talk)
    this.open = open
    const w = clamp(e.wide * 0.7 + wide, -1, 1)
    const half = f.w * (1 + 0.24 * w + 0.12 * Math.max(0, e.smile)) * (1 - 0.12 * clamp(open - 0.5))
    const gape = Math.min(0.36, open * f.w * 0.92)
    m.set(f.y, half, gape * 0.36, gape * 0.64)
    m2.set(clamp(e.smile, -1, 1) * 0.095, 1, e.skew, 0.36)
    if (!moved(this.mouthed, half, gape, m2.x, m2.z, open)) return false

    const seg = SEG,
      total = seg * 2
    const pos = this.lips.geometry.getAttribute('position') as T.BufferAttribute
    const nor = this.lips.geometry.getAttribute('normal') as T.BufferAttribute
    const cp = this.cave.geometry.getAttribute('position') as T.BufferAttribute
    const cn = this.cave.geometry.getAttribute('normal') as T.BufferAttribute
    const edge = (t: number, upper: boolean) => {
      const g = Math.max(1 - t * t, 0) ** 0.62
      return m.x + m2.x * (t * t - 0.3) + (upper ? m.z : -m.w) * g
    }
    const plump = f.tint ? 1.25 : 1
    // Once round: 0..seg along the top from left to right, then back along the bottom.
    for (let i = 0; i < total; i++) {
      const top = i <= seg
      const u = top ? i / seg : 2 - i / seg
      // Bunch points up at the corners.
      const t = -Math.cos(u * Math.PI)
      const th = Math.max(0, 1 - t * t) ** 0.42
      const bow =
        f.tint && top
          ? 0.22 * Math.exp(-((t / 0.13) ** 2)) * -1 + 0.2 * Math.exp(-(((Math.abs(t) - 0.3) / 0.2) ** 2))
          : 0
      const thick = f.lip * plump * (0.34 + 0.66 * th) * (top ? 0.92 + bow : 1.06)
      const lon = m2.z + t * half
      const lat = edge(t, top) + (top ? 1 : -1) * thick * 0.62 * (0.25 + 0.75 * th)
      const r = this.ground(lon, lat) + 0.003
      const c = Math.cos(lat)
      rim[i * 4] = Math.sin(lon) * c * r
      rim[i * 4 + 1] = Math.sin(lat) * r
      rim[i * 4 + 2] = Math.cos(lon) * c * r
      rim[i * 4 + 3] = thick
    }
    const mid = tmpC.set(0, 0, 0)
    const cLat = (edge(0, true) + edge(0, false)) / 2
    {
      const r = this.skin - 0.15
      mid.set(Math.sin(m2.z) * Math.cos(cLat) * r, Math.sin(cLat) * r, Math.cos(m2.z) * Math.cos(cLat) * r)
    }
    const pa = pos.array,
      na = nor.array,
      ca = cp.array,
      ia = cn.array
    for (let i = 0, q = 0, o = 0; i <= total; i++) {
      const k = (i % total) * 4,
        before = ((i + total - 1) % total) * 4,
        after = ((i + 1) % total) * 4
      const x = rim[k],
        y = rim[k + 1],
        z = rim[k + 2],
        thick = rim[k + 3],
        h = thick * (f.tint ? 1.15 : 0.95)
      const tan = tmpA
        .set(rim[after] - rim[before], rim[after + 1] - rim[before + 1], rim[after + 2] - rim[before + 2])
        .normalize()
      const nrm = tmpB.set(x, y, z).normalize()
      const side = tmpV.crossVectors(tan, nrm).normalize()
      for (let j = 0; j <= SIDES; j++, q += 3) {
        const c = round[j * 2],
          s = round[j * 2 + 1]
        pa[q] = x + side.x * c * thick + nrm.x * s * h
        pa[q + 1] = y + side.y * c * thick + nrm.y * s * h
        pa[q + 2] = z + side.z * c * thick + nrm.z * s * h
        na[q] = side.x * c + nrm.x * s
        na[q + 1] = side.y * c + nrm.y * s
        na[q + 2] = side.z * c + nrm.z * s
      }
      for (let j = 0; j <= RINGS; j++, o += 3) {
        const [s1, shrink, depth, sink] = inwards[j]
        // Sink towards the middle of the planet and close in.
        const px = lerp(mid.x, x, shrink),
          py = lerp(mid.y, y, shrink),
          pz = lerp(mid.z, z, shrink)
        const l = Math.sqrt(px * px + py * py + pz * pz)
        const g = lerp(l, this.skin - 0.012 - depth, sink) / l
        ca[o] = px * g
        ca[o + 1] = py * g
        ca[o + 2] = pz * g
        ia[o] = nrm.x * (1 - s1 * 0.2) + (mid.x - x) * 0.6
        ia[o + 1] = nrm.y + (mid.y - y) * 0.6
        ia[o + 2] = nrm.z + (mid.z - z) * 0.6
      }
    }
    pos.needsUpdate = nor.needsUpdate = cp.needsUpdate = cn.needsUpdate = true

    const show = gape > 0.012
    this.cave.visible = show
    this.tongue.visible = show
    if (show) {
      const low = edge(0, false),
        top = edge(0, true)
      const lat = low + 0.3 * gape * 0.5 + 0.004
      const r = this.skin - 0.062 + 0.012 * clamp(open)
      this.tongue.position.set(
        Math.sin(m2.z) * Math.cos(lat) * r,
        Math.sin(lat) * r,
        Math.cos(m2.z) * Math.cos(lat) * r,
      )
      this.tongue.scale.set(half * 0.62, Math.max(0.018, gape * 0.34), 0.055)
      this.tongue.rotation.set(-lat * 0.6, 0, 0)
      const n = this.teeth.length
      this.teeth.forEach((tooth, i) => {
        const span = n === 2 ? 0.17 : 0.62
        const t = n === 1 ? 0 : -span + (2 * span * i) / (n - 1)
        const tw = n === 2 ? half * 0.155 : (half * span * 0.98) / n
        const y = edge(t, true)
        const h = Math.min((edge(t, true) - edge(t, false)) * 0.62, tw * (n === 2 ? 1.35 : 1.2))
        const lon = m2.z + t * half
        const rr = this.skin - 0.02
        const la = y - h * 0.32
        tooth.position.set(
          Math.sin(lon) * Math.cos(la) * rr,
          Math.sin(la) * rr,
          Math.cos(lon) * Math.cos(la) * rr,
        )
        tooth.scale.set(tw * 0.96, h * 0.72, 0.016)
        tooth.rotation.set(-la, lon, 0, 'YXZ')
        tooth.visible = top - low > 0.02
      })
    } else for (const t of this.teeth) t.visible = false
    return true
  }

  private place(
    mesh: T.InstancedMesh,
    i: number,
    lon: number,
    lat: number,
    lift: number,
    lean: T.Vector3 | null,
    scale: number,
    spin: number,
  ) {
    const dir = towards(tmpV, lon, lat)
    const r = this.ground(lon, lat) + lift
    tmpC.copy(dir).multiplyScalar(r)
    const axis = lean ? tmpB.copy(lean).normalize() : dir
    tmpQ.setFromUnitVectors(up, axis)
    tmpQ2.setFromAxisAngle(up, spin)
    mesh.setMatrixAt(i, tmpM.compose(tmpC, tmpQ.multiply(tmpQ2), tmpS.setScalar(scale)))
  }

  private updateHair(e: Expression, talk: number, time: number, spoke: boolean) {
    const f = this.who.face
    const b = f.brow
    let k = 0
    if (moved(this.browed, e.brow, e.browL, e.browR, e.browTilt, talk)) {
      for (const side of [-1, 1]) {
        const raise = (e.brow + (side < 0 ? e.browL : e.browR)) * 0.075 + talk * 0.012
        for (let i = 0; i < b.n; i++) {
          const u = (i / (b.n - 1)) * 2 - 1 // -1 at the nose, 1 at the temple
          const lon = side * (f.eye.x + u * b.w)
          const lat = b.y + raise + b.arc * (1 - u * u) - u * e.browTilt * 0.062
          const s = b.size * (0.72 + 0.42 * Math.sqrt(Math.max(0, 1 - ((u + 0.15) / 1.25) ** 2)))
          const lean = towards(lean_, lon, lat).add(tmpB.set(side * 0.22 * (u + 0.2), 0.18, 0.12))
          this.place(this.brows, k, lon, lat, -s * 0.12, lean, s, k * 2.1)
          k++
        }
      }
      this.brows.instanceMatrix.needsUpdate = true
    }

    const m = f.tash
    if (m && this.tash) {
      k = 0
      const puff = e.tash + talk * 0.35 + Math.max(0, e.open) * 0.5
      for (let row = 0; row < m.rows; row++)
        for (let i = 0; i < m.n; i++) {
          const t = (i / (m.n - 1)) * 2 - 1 + (row ? 0.03 : 0)
          const at = Math.abs(t)
          const lon0 = t * m.w * (1 - row * 0.1)
          const lat0 =
            m.y -
            m.droop * at ** 1.6 +
            0.035 * row -
            0.016 * Math.exp(-((t / 0.1) ** 2)) +
            0.03 * smooth(0.8, 1, at)
          const [lat, swell] = this.warp(lon0, lat0)
          const lon = lon0 * (1 + 0.05 * e.wide)
          const s = m.size * (1.1 - 0.42 * at ** 2) * (row ? 0.86 : 1) * (1 + 0.06 * Math.sin(i * 7.7))
          // Combed: out and down from the middle, lifting when he laughs or sings.
          const flutter = 0.04 * Math.sin(time * 5 + i * 1.3) * (0.3 + talk)
          const lean = towards(lean_, lon, lat)
            .multiplyScalar(0.72 + row * 0.35)
            .add(
              tmpB.set(
                Math.sign(t) * (0.28 + 0.75 * at),
                -0.62 + 0.72 * at ** 1.5 + puff * 0.35 + flutter,
                0.1,
              ),
            )
          this.place(this.tash, k, lon, lat, swell - s * 0.05, lean, s, i * 1.9 + row)
          k++
        }
      this.tash.instanceMatrix.needsUpdate = true
    }
    const h = f.beard
    if (h && this.beard && spoke) {
      for (let i = 0; i < h.n; i++) {
        const t = (i / (h.n - 1)) * 2 - 1
        const at = Math.abs(t)
        const lon0 = t * 0.52
        const lat0 = f.mouth.y - 0.13 - 0.1 * (1 - at * at) + 0.22 * at ** 3
        const [lat, swell] = this.warp(lon0, lat0)
        const lean = towards(lean_, lon0, lat)
          .multiplyScalar(0.55)
          .add(tmpB.set(t * 0.2, -1, 0.1))
        const s = h.size * (1.25 - 0.75 * at ** 1.3) * (0.82 + 0.3 * Math.abs(Math.sin(i * 5.3)))
        this.place(this.beard, i, lon0, lat, swell, lean, s, i)
      }
      this.beard.instanceMatrix.needsUpdate = true
    }
  }

  /** World position of a point on the face, in front of the ground. */
  point(lon: number, lat: number, lift = 0, target = new T.Vector3()) {
    const [l, s] = this.warp(lon, lat)
    return this.group.localToWorld(
      target.set(...fromLonLat(lon, l)).multiplyScalar(this.ground(lon, lat) + s + lift),
    )
  }

  /** Somewhere to stand on an upper eyelid, in the world. */
  lid(side: -1 | 1, above = 0.55, target = new T.Vector3(), across = 0) {
    const eye = this.eyes[side < 0 ? 0 : 1]
    eye.upper.updateWorldMatrix(true, false)
    const c = Math.cos(above)
    return eye.upper.localToWorld(
      target
        .set(Math.sin(across) * c, Math.sin(above), Math.cos(across) * c)
        .multiplyScalar(this.who.face.eye.r * 1.075),
    )
  }

  dispose() {
    this.group.traverse((o) => {
      if (o instanceof T.Mesh) o.geometry.dispose()
    })
  }
}

/** Distance of the ground from the centre over the face, on a small grid. */
function groundMap(
  mesh: { positions: Float32Array; normals: Float32Array; data: Float32Array },
  fallback: number,
) {
  const W = 72,
    H = 72
  const lon0 = -1,
    lon1 = 1,
    lat0 = -1.05,
    lat1 = 0.75
  const grid = new Float32Array(W * H)
  const hit: SurfaceHit = { radius: 1, height: 0, nx: 0, ny: 0, nz: 1 }
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const [dx, dy, dz] = fromLonLat(lerp(lon0, lon1, x / (W - 1)), lerp(lat0, lat1, y / (H - 1)))
      grid[y * W + x] = sampleSurface(mesh as never, dx, dy, dz, hit) ? hit.radius : fallback
    }
  return (lon: number, lat: number) => {
    const x = clamp((lon - lon0) / (lon1 - lon0)) * (W - 1.001),
      y = clamp((lat - lat0) / (lat1 - lat0)) * (H - 1.001)
    const i = Math.floor(x),
      j = Math.floor(y)
    const fx = x - i,
      fy = y - j
    const k = j * W + i
    return lerp(lerp(grid[k], grid[k + 1], fx), lerp(grid[k + W], grid[k + W + 1], fx), fy)
  }
}
