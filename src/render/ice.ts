/** A very old, very thick coat of ice, that comes off all at once. */
import * as T from 'three'
import { COMMON_GLSL } from '../tinyplanet/render/shaders/common'
import { NOISE_GLSL } from '../tinyplanet/render/shaders/noise'
import type { PlanetView } from '../tinyplanet/render/PlanetView'
import type { QualityDefines } from '../tinyplanet/render/quality'

const VERT = /* glsl */ `
attribute vec3 aMid;    // middle of this lump
attribute vec4 aWay;    // axis it tumbles about, and a random number
attribute float aEdge;  // 1 along the cracks
uniform float uBreak;
uniform float uMelt;
varying vec3 vWorldPos;
varying vec3 vNormal;
varying vec3 vLocal;
varying float vEdge;
varying float vGone;
mat3 spin(vec3 a, float t) {
  float c = cos(t), s = sin(t), k = 1.0 - c;
  return mat3(k*a.x*a.x+c, k*a.x*a.y+s*a.z, k*a.x*a.z-s*a.y, k*a.x*a.y-s*a.z, k*a.y*a.y+c, k*a.y*a.z+s*a.x, k*a.x*a.z+s*a.y, k*a.y*a.z-s*a.x, k*a.z*a.z+c);
}
void main() {
  vec3 out3 = normalize(aMid);
  // The face lets go first.
  float t = max(0.0, uBreak - 0.22 * (1.0 - out3.z) * (0.6 + 0.4 * aWay.w));
  mat3 m = spin(aWay.xyz, t * (3.0 + 5.0 * aWay.w));
  vec3 p = aMid + m * (position - aMid) * (1.0 - 0.72 * smoothstep(0.7, 2.6, t));
  p += out3 * (t * (1.5 + 1.7 * aWay.w) + t * t * 0.3) + aWay.xyz * t * 0.35;
  p.y -= t * t * 0.35;
  p *= 1.0 - 0.045 * uMelt;
  // Shivering before it goes.
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vWorldPos = wp.xyz;
  vNormal = normalize(mat3(modelMatrix) * m * normal);
  vLocal = position;
  vEdge = aEdge;
  vGone = smoothstep(1.2, 2.8, t);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`

const FRAG = /* glsl */ `
${NOISE_GLSL}
${COMMON_GLSL}
uniform float uMelt;
uniform float uCrack;
varying vec3 vWorldPos;
varying vec3 vNormal;
varying vec3 vLocal;
varying float vEdge;
varying float vGone;
float speck(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(cameraPosition - vWorldPos);
  if (dot(N, V) < 0.0) N = -N;
  vec3 up = normalize(vWorldPos - uPlanetCenter);
  vec3 L = uSunDir;
  float sunDot = dot(up, L);
  float day = smoothstep(-0.12, 0.2, sunDot);
  vec3 sun = uSunColor * sunTransmittance(vWorldPos) * day;
  vec3 sky = skyLight(N, up, sunDot) + uAmbient;
  // Frost inside it: feathery planes at two depths.
  vec3 q = vLocal * 4.6;
  vec3 deep = vLocal * 0.93 - V * 0.0;
  float a = 1.0 - abs(snoise(q + 0.35 * snoise(q * 2.3)));
  float b = 1.0 - abs(snoise(deep * 9.0 + 4.0));
  float veins = pow(a, 9.0) * 0.8 + pow(b, 12.0) * 0.5;
  float cloud = 0.5 + 0.5 * snoise(vLocal * 2.1 + 8.0);
  float fres = pow(1.0 - max(dot(N, V), 0.0), 2.6);
  vec3 body = mix(vec3(0.30, 0.62, 0.95), vec3(0.80, 0.94, 1.0), cloud * 0.55 + veins * 0.6);
  float through = pow(max(dot(-V, L), 0.0), 3.0);
  vec3 col = body * (sun * (0.20 + 0.42 * max(dot(N, L), 0.0) + 0.6 * through) + sky * 1.1);
  col += (sky * 2.2 + sun * 0.12) * fres;
  vec3 H = normalize(L + V);
  col += sun * (pow(max(dot(N, H), 0.0), 220.0) * 3.2 + pow(max(dot(N, H), 0.0), 24.0) * 0.16);
  float glitter = step(0.9965, speck(floor(vLocal * 190.0)));
  col += sun * glitter * 1.8 * pow(max(dot(N, H), 0.0), 3.0);
  // Cracks run from the middle of the face outwards.
  float reach = smoothstep(0.0, 0.25, uCrack * 1.6 - (1.0 - normalize(vLocal).z) * 0.55);
  float crack = smoothstep(0.62, 0.96, vEdge) * reach;
  col = mix(col, vec3(0.96, 1.0, 1.0) * (sun * 0.6 + sky * 2.0), crack * 0.9);
  float alpha = mix(0.60, 0.92, clamp(fres * 1.3 + veins * 0.35 + cloud * 0.12, 0.0, 1.0));
  alpha = mix(alpha, alpha * 0.42, uMelt);
  alpha = max(alpha, crack);
  alpha *= 1.0 - vGone;
  gl_FragColor = vec4(col, alpha);
}`

/** `radius` in planet radii. */
export class Ice extends T.Mesh<T.BufferGeometry, T.ShaderMaterial> {
  readonly u
  constructor(view: PlanetView, quality: QualityDefines, radius = 1.15, lumps = 74) {
    const seeds: T.Vector3[] = []
    for (let i = 0; i < lumps; i++) {
      // Evenly spread, then nudged about.
      const y = 1 - ((i + 0.5) / lumps) * 2,
        r = Math.sqrt(1 - y * y),
        a = i * 2.39996
      const n = (k: number) => {
        const s = Math.sin(i * 91.7 + k * 47.3) * 43758.5
        return s - Math.floor(s) - 0.5
      }
      seeds.push(
        new T.Vector3(Math.cos(a) * r + n(1) * 0.2, y + n(2) * 0.2, Math.sin(a) * r + n(3) * 0.2).normalize(),
      )
    }
    const src = new T.IcosahedronGeometry(1, 15)
    const p = src.getAttribute('position')
    const pos: number[] = [],
      mid: number[] = [],
      way: number[] = [],
      edge: number[] = [],
      nor: number[] = []
    const v = new T.Vector3(),
      m = new T.Vector3()
    const near = (d: T.Vector3) => {
      let a = -9,
        b = -9,
        k = 0
      seeds.forEach((s, i) => {
        const c = s.dot(d)
        if (c > a) {
          b = a
          a = c
          k = i
        } else if (c > b) b = c
      })
      return [k, Math.acos(Math.min(1, b)) - Math.acos(Math.min(1, a))] as const
    }
    // Each lump is a shallow boulder: high in the middle, chamfered at the cracks.
    const height = (k: number, gap: number) =>
      radius * (0.985 + 0.05 * (((k * 37) % 11) / 11) - 0.05 * Math.max(0, 1 - gap / 0.1) ** 2)
    for (let i = 0; i < p.count; i += 3) {
      m.set(0, 0, 0)
      for (let j = 0; j < 3; j++) m.add(v.fromBufferAttribute(p, i + j))
      const [k] = near(m.normalize())
      const axis = new T.Vector3(Math.sin(k * 12.9), Math.sin(k * 78.2), Math.sin(k * 37.7)).normalize()
      const c = seeds[k]
      for (let j = 0; j < 3; j++) {
        v.fromBufferAttribute(p, i + j).normalize()
        const [, gap] = near(v)
        const h = height(k, gap)
        pos.push(v.x * h, v.y * h, v.z * h)
        // Flat-ish on top, so each one catches the light by itself.
        const n = v
          .clone()
          .lerp(c, 0.72 * Math.min(1, gap / 0.09))
          .normalize()
        nor.push(n.x, n.y, n.z)
        mid.push(c.x * radius, c.y * radius, c.z * radius)
        way.push(axis.x, axis.y, axis.z, ((k * 53) % 17) / 17)
        edge.push(Math.max(0, 1 - gap / 0.085))
      }
    }
    src.dispose()
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3))
    g.setAttribute('aMid', new T.Float32BufferAttribute(mid, 3))
    g.setAttribute('aWay', new T.Float32BufferAttribute(way, 4))
    g.setAttribute('aEdge', new T.Float32BufferAttribute(edge, 1))
    const u = { ...view.uniforms, uBreak: { value: 0 }, uMelt: { value: 0 }, uCrack: { value: 0 } }
    super(
      g,
      new T.ShaderMaterial({
        name: 'Ice',
        defines: { ...quality },
        uniforms: u,
        vertexShader: VERT,
        fragmentShader: FRAG,
        transparent: true,
        depthWrite: false,
        side: T.FrontSide,
      }),
    )
    this.u = u
    this.frustumCulled = false
    this.renderOrder = 3
  }
  dispose() {
    this.removeFromParent()
    this.geometry.dispose()
    this.material.dispose()
  }
}

/** Where it is neither too hot nor too cold: a ring of gold stitches round the sun. */
export class Cosy extends T.Mesh<T.RingGeometry, T.ShaderMaterial> {
  readonly on = { value: 0 }
  readonly right = { value: 0 }
  constructor(
    readonly inner: number,
    readonly outer: number,
  ) {
    const on = { value: 0 },
      right = { value: 0 },
      time = { value: 0 }
    super(
      new T.RingGeometry(inner, outer, 160, 1).rotateX(-Math.PI / 2),
      new T.ShaderMaterial({
        name: 'Cosy',
        uniforms: { uOn: on, uRight: right, uTime: time, uIn: { value: inner }, uOut: { value: outer } },
        vertexShader:
          'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: /* glsl */ `
          uniform float uOn; uniform float uRight; uniform float uTime; uniform float uIn; uniform float uOut; varying vec3 vP;
          void main() {
            float r = length(vP.xz), a = atan(vP.z, vP.x);
            float k = (r - uIn) / (uOut - uIn);
            float w = fwidth(r) * 1.2;
            float n = 90.0;
            float dash = smoothstep(0.34, 0.30, abs(fract(a / 6.28318 * n + uTime * 0.12) - 0.5));
            float e = 0.32;
            float stitch = (smoothstep(e + w, e, abs(r - uIn - 0.5)) + smoothstep(e + w, e, abs(r - uOut + 0.5))) * dash;
            float fill = 0.10 + 0.05 * sin(k * 3.14159) + 0.16 * uRight;
            vec3 col = mix(vec3(1.0, 0.72, 0.3), vec3(1.0, 0.9, 0.45), uRight);
            float alpha = (fill + stitch * (0.85 + 0.6 * uRight)) * uOn;
            gl_FragColor = vec4(col * alpha, alpha * 0.4);
          }`,
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        blending: T.CustomBlending,
        blendSrc: T.OneFactor,
        blendDst: T.OneMinusSrcAlphaFactor,
      }),
    )
    this.on = on
    this.right = right
    this.renderOrder = 2
    this.frustumCulled = false
    this.onBeforeRender = () => void (time.value += 1 / 60)
  }
}
