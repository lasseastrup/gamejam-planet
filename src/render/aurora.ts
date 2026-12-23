/** Aurora. Everybody has only ever seen the back of her head. */
import * as T from 'three'
import { clamp, hash, lerp, smooth, Spring, wrap } from '../core/util'
import { NOISE_GLSL } from '../tinyplanet/render/shaders/noise'
import { MOUTH_GLSL } from '../tinyplanet/render/materials/terrain'
import type { PlanetView } from '../tinyplanet/render/PlanetView'
import type { WorldData } from '../world/generate'
import { flameGeometry } from './face'
import { Living } from './living'
import type { Tier } from './tiers'

/** Gold with weather in it. `n` is a direction, `t` slow time. Returns colour; `h` comes back as how hot it is here. */
export const MELT_GLSL = /* glsl */ `
vec3 melt(vec3 n, float t, out float h) {
  vec3 q = n * 1.9;
  vec3 w = vec3(snoise(q + vec3(0.0, t, 3.1)), snoise(q * 1.1 + vec3(5.2, -t, 1.3)), snoise(q * 0.9 + vec3(1.7, 9.2, t)));
  float patch_ = snoise(q * 1.1 + w * 0.7 + t * 0.6);
  float vein = 1.0 - abs(snoise(q * 1.9 + w * 0.9 - t));
  vein = smoothstep(0.55, 1.0, vein);
  float cell = snoise(q * 5.2 + w * 1.3 + t * 2.0);
  h = 0.40 + 0.24 * patch_ + 0.20 * vein + 0.10 * cell;
  vec3 c = mix(vec3(0.92, 0.165, 0.010), vec3(1.10, 0.42, 0.028), smoothstep(0.05, 0.55, h));
  return mix(c, vec3(1.38, 0.86, 0.17), smoothstep(0.42, 0.95, h));
}`

const own = () => ({
  /** 0 as we found her, 1 good morning. */
  uAwake: { value: 0 },
  /** How far her hair stands up: 0 slept on, 1 the whole thing. */
  uMane: { value: 0 },
  uPuff: { value: 0 },
  /** Further away she is simply bright. */
  uGlare: { value: 1 },
})
type Own = ReturnType<typeof own>

/** Too much light is not a brighter orange. It is the colour of the inside of a lemon. */
const GLARE_GLSL = /* glsl */ `
vec3 glare(vec3 c, float g) {
  float l = dot(c, vec3(0.42, 0.46, 0.12));
  return mix(c, vec3(1.50, 1.16, 0.46) * (0.30 + 0.85 * l), smoothstep(1.2, 4.2, g) * 0.78) * mix(g, 1.0 + (g - 1.0) * 0.62, smoothstep(1.2, 4.0, g));
}`

const SKIN_FRAG = /* glsl */ `
${NOISE_GLSL}
${MELT_GLSL}
${GLARE_GLSL}
uniform float uTime, uAwake, uGlare; uniform vec4 uBlush;
#ifndef SKIN
varying vec3 vSkinPos;
${MOUTH_GLSL}
#endif
varying vec3 vWorldPos; varying vec3 vWorldNormal; varying vec3 vLocalPos; varying vec4 vData; varying float vAO;
void main() {
  vec3 dir = normalize(vLocalPos);
#ifndef SKIN
  if (vSkinPos.z > 0.0) {
    vec3 f = normalize(vSkinPos);
    float lon = atan(f.x, f.z), lat = asin(clamp(f.y, -1.0, 1.0));
    vec2 edge = mouthEdges(lon);
    if (abs(mouthT(lon)) < 0.995 && lat > edge.x && lat < edge.y) discard;
  }
#endif
  vec3 N = normalize(vWorldNormal), V = normalize(cameraPosition - vWorldPos);
  float mu = max(dot(N, V), 0.0);
  float h;
#ifdef SKIN
  vec3 col = melt(vLocalPos * 1.4 + 4.0, uTime * 0.045, h);
#else
  vec3 col = melt(dir, uTime * 0.045, h);
#endif
  // Enough form to have a nose with.
  vec3 v = normalize((viewMatrix * vec4(N, 0.0)).xyz);
  float form = 0.46 + 0.78 * smoothstep(-0.25, 0.98, dot(v, normalize(vec3(-0.42, 0.78, 0.62))));
  // Gold goes red in the shade, never green.
  col *= form * mix(0.35, 1.0, vAO);
  col *= mix(vec3(1.22, 0.66, 0.45), vec3(1.0), smoothstep(0.5, 1.02, form));
#ifndef SKIN
  if (vLocalPos.z > 0.0) {
    vec2 ll = vec2(atan(dir.x, dir.z), asin(clamp(dir.y, -1.0, 1.0)));
    vec2 ck = vec2(abs(ll.x) - uBlush.y, ll.y - uBlush.z) / uBlush.w;
    col = mix(col, vec3(1.7, 0.17, 0.05) * form, exp(-dot(ck, ck) * 1.5) * (0.14 + 0.62 * uBlush.x));
  }
#endif
  // Her edges are the part that is still on fire.
  col += vec3(1.9, 0.62, 0.09) * pow(1.0 - mu, 2.8) * 0.9;
  col *= mix(vec3(0.66, 0.50, 0.42), vec3(1.16), uAwake);
  gl_FragColor = vec4(glare(col, uGlare), 1.0);
}`

const BLAZE = /* glsl */ `
${GLARE_GLSL}
uniform float uAwake, uGlare;
varying vec3 vW, vN; varying float vT, vS;
void main() {
  vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
  if (!gl_FrontFacing) N = -N;
  float mu = abs(dot(N, V));
  float k = vT + 0.22 * (vS - 0.5);
  vec3 col = mix(vec3(1.62, 0.86, 0.12), vec3(1.34, 0.36, 0.022), smoothstep(0.05, 0.55, k));
  col = mix(col, vec3(0.92, 0.070, 0.012), smoothstep(0.42, 1.0, k));
  vec3 v = normalize((viewMatrix * vec4(N, 0.0)).xyz);
  float form = smoothstep(-0.5, 0.95, dot(v, normalize(vec3(-0.42, 0.78, 0.62))));
  col *= (0.50 + 0.72 * form) * mix(vec3(1.2, 0.68, 0.5), vec3(1.0), smoothstep(0.1, 0.75, form));
  // Fire is brightest where you look through the most of it.
  col += vec3(1.25, 0.50, 0.07) * pow(1.0 - mu, 2.0) * (1.0 - 0.6 * vT) * 0.8;
  col *= mix(vec3(0.64, 0.46, 0.40), vec3(1.2), uAwake);
  gl_FragColor = vec4(glare(col, uGlare), 1.0);
}`

/** Lashes and eyebrows: small flames that stay where they are put. */
const tuft = (shared: Record<string, T.IUniform>, u: Own) =>
  new T.ShaderMaterial({
    name: 'Blaze',
    uniforms: { ...shared, ...u },
    vertexShader: /* glsl */ `
      uniform float uTime; varying vec3 vW, vN; varying float vT, vS;
      void main() {
        vec3 p = position;
        float t = p.y;
        vec4 at = instanceMatrix[3];
        float s = fract(dot(at.xyz, vec3(17.1, 31.7, 9.3)));
        p.x += t * t * (0.10 * sin(uTime * 2.1 + s * 40.0 - t * 3.0) + 0.05 * sin(uTime * 4.3 + s * 91.0));
        p.z += t * t * 0.08 * cos(uTime * 1.7 + s * 23.0 - t * 2.0);
        mat4 m = modelMatrix * instanceMatrix;
        vec4 w = m * vec4(p, 1.0);
        vW = w.xyz; vN = normalize(mat3(m) * normal); vT = 0.18 + 0.82 * t; vS = s;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: BLAZE,
    side: T.DoubleSide,
  })

/** All that hair. It lies down when she does. */
function maneOf(tier: Tier, shared: Record<string, T.IUniform>, u: Own) {
  const wish = { A: 320, AA: 560, AAA: 900, AAAA: 1400, AAAAA: 2000 }[tier.crowd]
  const rich = Math.sqrt(900 / wish)
  const at: number[] = [],
    lie: number[] = [],
    look: number[] = []
  const n = new T.Vector3(),
    l = new T.Vector3(),
    face = new T.Vector3(0, -0.05, 1).normalize()
  for (let i = 0; i < wish; i++) {
    const y = 1 - ((i + 0.5) / wish) * 2,
      a = i * 2.399963
    const r = Math.sqrt(1 - y * y)
    n.set(Math.cos(a) * r, y, Math.sin(a) * r)
    n.x += (hash(i) - 0.5) * 0.09 * rich
    n.y += (hash(i + 0.3) - 0.5) * 0.09 * rich
    n.normalize()
    const lon = Math.atan2(n.x, n.z),
      lat = Math.asin(n.y)
    const m = n.z > 0 ? Math.hypot(lon / 0.79, (lat + 0.05) / 0.78) : 9
    if (m < 1) continue
    // Combed back from her face, with a bit of a curl.
    l.copy(n)
      .multiplyScalar(n.dot(face))
      .sub(face)
      .normalize()
      .applyAxisAngle(n, 0.75 * Math.sin(lat * 3.1 + lon * 1.4) + (hash(i + 0.7) - 0.5) * 0.7)
    const crown = smooth(0.1, 0.9, lat),
      chin = smooth(-0.35, -0.95, lat),
      fringe = 1 - smooth(1, 1.35, m)
    const long =
      (0.36 + 0.2 * crown - 0.08 * chin + 0.1 * (1 - fringe)) *
      (0.72 + 0.56 * hash(i + 11.1)) *
      (0.8 + 0.2 * rich)
    at.push(n.x, n.y, n.z)
    lie.push(l.x, l.y, l.z)
    look.push(long, (0.3 + 0.18 * hash(i + 4.4)) * rich, hash(i + 7.7), fringe)
  }
  const g = new T.InstancedBufferGeometry()
  const one = flameGeometry(14, 8)
  g.setIndex(one.getIndex())
  g.setAttribute('position', one.getAttribute('position'))
  g.setAttribute('normal', one.getAttribute('normal'))
  g.setAttribute('iAt', new T.InstancedBufferAttribute(new Float32Array(at), 3))
  g.setAttribute('iLie', new T.InstancedBufferAttribute(new Float32Array(lie), 3))
  g.setAttribute('iLook', new T.InstancedBufferAttribute(new Float32Array(look), 4))
  g.instanceCount = at.length / 3
  const mane = new T.Mesh(
    g,
    new T.ShaderMaterial({
      name: 'Mane',
      uniforms: { ...shared, ...u },
      vertexShader: /* glsl */ `
        attribute vec3 iAt, iLie; attribute vec4 iLook;
        uniform float uTime, uMane, uPuff; varying vec3 vW, vN; varying float vT, vS;
        void main() {
          float t = position.y, s = iLook.z;
          vec3 n = iAt, l = iLie, c = cross(n, l);
          float up = clamp(uMane * 1.25 - 0.25 * s, 0.0, 1.5);
          float w = uTime * (1.0 + 0.6 * s) + s * 43.0;
          // How steeply it leaves her head, and how it changes its mind on the way.
          float a0 = mix(0.16, 0.98 + 0.34 * s, up) + (0.05 + 0.09 * up) * sin(w) + uPuff * (0.35 + 0.3 * s);
          float curl = mix(0.30, 1.15, up) * (0.55 + 0.9 * fract(s * 7.31));
          float L = iLook.x * mix(0.5, 1.0, up) * (1.0 + 0.35 * uPuff);
          vec2 p = vec2(0.0);
          float a = a0, dt = t / 5.0;
          for (int i = 0; i < 5; i++) {
            float q = (float(i) + 0.5) * dt;
            a = a0 - curl * q + (0.35 + 0.5 * up) * q * sin(q * 4.6 - w * 1.5);
            p += vec2(cos(a), sin(a)) * dt;
          }
          float sway = t * t * (0.10 + 0.12 * up) * sin(w * 1.3 - t * 3.4 + s * 20.0);
          vec3 along = l * cos(a) + n * sin(a), over = n * cos(a) - l * sin(a);
          float wide = iLook.y * mix(0.9, 1.0, up);
          vec3 pos = n * 0.985 + (l * p.x + n * p.y + c * sway) * L + (c * position.x + over * position.z * 0.72) * wide;
          vec4 wp = modelMatrix * vec4(pos, 1.0);
          vW = wp.xyz; vT = t; vS = s;
          vN = normalize(mat3(modelMatrix) * (c * normal.x + over * normal.z * 1.2 + along * normal.y));
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: BLAZE,
      side: T.DoubleSide,
    }),
  )
  mane.frustumCulled = false
  return mane
}

export class Aurora extends Living {
  readonly u: Own
  readonly mane: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>
  /** Which way her face is turned. `pitch` is up; a long way down is flat on her face. */
  readonly yaw = new Spring(0, 7, 0.8)
  readonly pitch = new Spring(0, 7, 0.8)
  readonly roll = new Spring(0, 9, 0.6)
  /** How awake: set by whoever is in charge of the light. */
  awake = 0
  readonly hair = new Spring(0, 26, 0.36)
  /** Her size in the world. */
  radius = 4.6
  /** More than 1: too bright to look at, for one reason or another. Less: seen in broad daylight. */
  glare = 1

  constructor(data: WorldData, tier: Tier) {
    const u = own()
    super(data, tier, (view: PlanetView) => {
      const skin = (from: T.ShaderMaterial, lid: boolean) =>
        new T.ShaderMaterial({
          name: lid ? 'Molten lid' : 'Molten',
          defines: lid ? { SKIN: '' } : {},
          uniforms: { ...from.uniforms, ...u },
          vertexShader: from.vertexShader,
          fragmentShader: SKIN_FRAG,
        })
      const v = view as { skinMat: T.ShaderMaterial; propMat: T.ShaderMaterial }
      view.terrain.material = skin(view.terrainMat, false)
      v.skinMat = skin(view.skinMat, true)
      v.propMat = tuft(view.propMat.uniforms, u)
    })
    this.u = u
    this.mane = maneOf(tier, this.view.uniforms, u)
    this.ground.add(this.mane)
    this.view.root.visible = false
    this.face.snap('asleep')
    this.face.asleep = true
  }

  override get size() {
    return this.radius
  }
  /** Turn her face towards somewhere. */
  facing(at: T.Vector3, now = false) {
    ahead.copy(at).sub(this.position)
    const yaw = Math.atan2(ahead.x, ahead.z),
      pitch = Math.atan2(ahead.y, Math.hypot(ahead.x, ahead.z))
    this.yaw.to = this.yaw.x + wrap(yaw - this.yaw.x)
    this.pitch.to = pitch
    if (now) {
      this.yaw.set(yaw)
      this.pitch.set(pitch)
    }
  }

  override turn() {
    if (Math.abs(this.view.scale - this.radius) > 1e-4) this.view.setScale(this.radius)
    this.view.root.position.copy(this.position)
    this.view.root.quaternion.setFromEuler(euler.set(-this.pitch.x, this.yaw.x, this.roll.x, 'YXZ'))
  }

  override update(time: number, dt: number) {
    this.yaw.step(dt)
    this.pitch.step(dt)
    this.roll.step(dt)
    this.turn()
    const q = this.squash.step(dt),
      h = this.hop.step(dt)
    const k = 1 + 0.008 * Math.sin(time * (this.face.asleep ? 1 : 1.6)) + h * 0.05
    this.ground.scale.set(k * (1 + q * 0.5), k * (1 - q), k * (1 + q * 0.5))
    this.u.uAwake.value = this.awake
    this.u.uMane.value = clamp(this.hair.step(dt), -0.1, 1.6)
    this.u.uPuff.value *= Math.exp(-dt * 2.2)
    this.view.update(time, dt)
    const s = this.view.uniforms
    ahead.set(-0.25, 0.42, 1).normalize().transformDirection(this.view.root.matrixWorld)
    s.uSunDir.value.copy(ahead)
    s.uSunColor.value.setRGB(1, 0.86, 0.66).multiplyScalar(lerp(0.9, 2.1, this.awake))
    s.uDawn.value.w = 0
    // She is lit by herself, from about where she is looking.
    s.uNight.value = 1
    s.uAmbient.value.setRGB(0.42, 0.24, 0.12)
    s.uSkyLight.value.setRGB(1.1, 0.72, 0.42)
    this.face.update(dt, time)
  }
}
const ahead = new T.Vector3(),
  euler = new T.Euler()
