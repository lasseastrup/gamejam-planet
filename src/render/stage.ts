/**
 * Renderer and film lab. The world is drawn in high dynamic range, given air, light shafts, a lens
 * and a grade, and only then squeezed onto the screen.
 */
import * as T from 'three'
import { clamp, smooth } from '../core/util'
import { COMMON_GLSL } from '../tinyplanet/render/shaders/common'
import { NOISE_GLSL } from '../tinyplanet/render/shaders/noise'
import type { PlanetView } from '../tinyplanet/render/PlanetView'
import type { Tier } from './tiers'

const TRI_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`

const DEPTH_GLSL = /* glsl */ `
uniform sampler2D uDepth;
uniform vec2 uClip; // near, far
float eyeDepth(vec2 uv) {
  float z = textureLod(uDepth, uv, 0.0).r;
  return uClip.x * uClip.y / (uClip.y - z * (uClip.y - uClip.x));
}`

/** Air around one world: single scattering, marched between the camera and whatever is behind. */
const AIR_VERT = /* glsl */ `
varying vec3 vWorldPos;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`
const AIR_FRAG = /* glsl */ `
${NOISE_GLSL}
${COMMON_GLSL}
${DEPTH_GLSL}
uniform vec2 uRes;
uniform vec3 uForward;
uniform float uStrength;
varying vec3 vWorldPos;
void main() {
  vec3 ro = cameraPosition;
  vec3 rd = normalize(vWorldPos - ro);
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 t = raySphere(ro, rd, uPlanetCenter, uAtmoOuter);
  if (t.y <= 0.0) discard;
  float t0 = max(t.x, 0.0);
  float t1 = min(t.y, eyeDepth(uv) / max(dot(rd, uForward), 1e-3));
  // The ground, in case the depth buffer has a seam.
  vec2 g = raySphere(ro, rd, uPlanetCenter, uAtmoInner * 0.985);
  if (g.x > 0.0) t1 = min(t1, g.x);
  if (t1 <= t0) discard;
  float dt = (t1 - t0) / float(AIR_STEPS);
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec3 sumR = vec3(0.0), sumM = vec3(0.0), glow = vec3(0.0);
  float odR = 0.0, odM = 0.0;
  for (int i = 0; i < AIR_STEPS; i++) {
    vec3 p = ro + rd * (t0 + dt * (float(i) + jitter * 0.7 + 0.15));
    vec3 rel = p - uPlanetCenter;
    float r = length(rel);
    float h = max(r - uAtmoInner, 0.0);
    // Thin out to nothing at the top, so the shell has no edge.
    float top = 1.0 - smoothstep(0.35, 1.0, h / (uAtmoOuter - uAtmoInner));
    float dr = exp(-h / uScaleR) * dt * top;
    float dm = exp(-h / uScaleM) * dt * top;
    odR += dr; odM += dm;
    vec3 view = exp(-(uBetaR * odR + uBetaM * 1.1 * odM));
    float sd = dot(rel / r, uSunDir);
    vec3 sun = sunTransmittance(p) * smoothstep(-0.32, 0.02, sd);
    sumR += view * sun * dr;
    sumM += view * sun * dm;
    // Moonlit air: never quite black on the far side.
    glow += view * dr * (0.35 + 0.65 * smoothstep(0.2, -0.6, sd));
  }
  float mu = dot(rd, uSunDir);
  float phR = 0.75 * (1.0 + mu * mu);
  float gM = 0.78;
  float phM = 0.5 * (1.0 - gM * gM) / pow(1.0 + gM * gM - 2.0 * gM * mu, 1.5);
  vec3 light = uSunColor * (uBetaR * sumR * phR * 0.62 + uBetaM * sumM * min(phM, 6.0) * 0.55);
  light += uBetaR * glow * vec3(0.10, 0.15, 0.30) * 0.42;
  vec3 through = exp(-(uBetaR * odR + uBetaM * 1.1 * odM));
  float a = 1.0 - dot(through, vec3(0.3333));
  gl_FragColor = vec4(light * uStrength, a * 0.8 * uStrength);
}`

const COPY = /* glsl */ `
uniform sampler2D uMap; varying vec2 vUv;
void main() { gl_FragColor = vec4(min(texture2D(uMap, vUv).rgb, vec3(60.0)), 1.0); }`

const DOWN = /* glsl */ `
uniform sampler2D uMap; uniform vec2 uTexel; uniform float uFirst, uPaper; varying vec2 vUv;
// Alpha carries how much of the picture is bright, whatever it is that is bright in it.
vec4 s(vec2 o) {
  vec4 c = texture2D(uMap, vUv + o * uTexel);
  if (uFirst > 0.5) {
    c = min(c, vec4(40.0));
    float l = max(c.r, max(c.g, c.b));
    // Only what is brighter than paper glows.
    float k = max(l - uPaper, 0.0);
    c.rgb *= k * k / (k * k + 0.35 * k + 0.02) * 0.96 + 0.012;
    c.a = min(max(c.r, max(c.g, c.b)), 1.0);
  }
  return c;
}
float w(vec4 c) { return uFirst > 0.5 ? 1.0 / (1.0 + max(c.r, max(c.g, c.b)) * 0.35) : 1.0; }
void main() {
  vec4 a = s(vec2(-2.0, 2.0)), b = s(vec2(0.0, 2.0)), c = s(vec2(2.0, 2.0));
  vec4 d = s(vec2(-2.0, 0.0)), e = s(vec2(0.0)), f = s(vec2(2.0, 0.0));
  vec4 g = s(vec2(-2.0, -2.0)), h = s(vec2(0.0, -2.0)), i = s(vec2(2.0, -2.0));
  vec4 j = s(vec2(-1.0, 1.0)), k = s(vec2(1.0, 1.0)), l = s(vec2(-1.0, -1.0)), m = s(vec2(1.0, -1.0));
  vec4 g0 = (j + k + l + m) * 0.25, g1 = (a + b + d + e) * 0.25, g2 = (b + c + e + f) * 0.25;
  vec4 g3 = (d + e + g + h) * 0.25, g4 = (e + f + h + i) * 0.25;
  float w0 = 0.5 * w(g0), w1 = 0.125 * w(g1), w2 = 0.125 * w(g2), w3 = 0.125 * w(g3), w4 = 0.125 * w(g4);
  gl_FragColor = (g0 * w0 + g1 * w1 + g2 * w2 + g3 * w3 + g4 * w4) / (w0 + w1 + w2 + w3 + w4);
}`
const UP = /* glsl */ `
uniform sampler2D uMap; uniform vec2 uTexel; uniform float uAmount; varying vec2 vUv;
void main() {
  vec3 c = vec3(0.0);
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) {
    float w = (x == 0 ? 2.0 : 1.0) * (y == 0 ? 2.0 : 1.0);
    c += textureLod(uMap, vUv + vec2(float(x), float(y)) * uTexel, 0.0).rgb * w;
  }
  gl_FragColor = vec4(c / 16.0 * uAmount, 1.0);
}`

/** How much of each size of glow is made of the next size up. */
const SPREAD = 0.82

/** Shafts of light: smear the unobstructed sky away from the sun. */
const SHAFT_MASK = /* glsl */ `
${DEPTH_GLSL}
uniform sampler2D uMap; uniform vec2 uSun; uniform float uAspect; varying vec2 vUv;
void main() {
  float z = eyeDepth(vUv);
  vec3 c = min(texture2D(uMap, vUv).rgb, vec3(6.0));
  vec2 d = (vUv - uSun) * vec2(uAspect, 1.0);
  float near = exp(-dot(d, d) * 5.0);
  float open = smoothstep(uClip.y * 0.02, uClip.y * 0.05, z);
  gl_FragColor = vec4(max(c - 0.35, 0.0) * near * open, 1.0);
}`
const SHAFT_BLUR = /* glsl */ `
uniform sampler2D uMap; uniform vec2 uSun; uniform float uSpan; varying vec2 vUv;
void main() {
  vec2 step_ = (uSun - vUv) * uSpan / 14.0;
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec3 c = vec3(0.0); float w = 0.0;
  for (int i = 0; i < 14; i++) {
    float k = 1.0 - float(i) / 18.0;
    vec2 p = vUv + step_ * (float(i) + j);
    // There is nothing to be seen past the edges. Reading there anyway gets the edge itself, over and over.
    vec2 in_ = smoothstep(vec2(0.0), vec2(0.03), p) * smoothstep(vec2(0.0), vec2(0.03), 1.0 - p);
    c += textureLod(uMap, p, 0.0).rgb * k * in_.x * in_.y; w += k;
  }
  gl_FragColor = vec4(c / w, 1.0);
}`

/** Contact shade from the depth buffer, for the places baked shade cannot know about. */
const AO = /* glsl */ `
${DEPTH_GLSL}
uniform vec2 uTexel; uniform vec4 uProj; uniform float uRadius; varying vec2 vUv;
vec3 pos(vec2 uv) { float z = eyeDepth(uv); return vec3((uv * 2.0 - 1.0) * uProj.xy * z, -z); }
void main() {
  vec3 p = pos(vUv);
  if (-p.z > uClip.y * 0.4) { gl_FragColor = vec4(1.0); return; }
  vec3 dx1 = pos(vUv + vec2(uTexel.x, 0.0)) - p, dx2 = p - pos(vUv - vec2(uTexel.x, 0.0));
  vec3 dy1 = pos(vUv + vec2(0.0, uTexel.y)) - p, dy2 = p - pos(vUv - vec2(0.0, uTexel.y));
  vec3 n = cross(abs(dx1.z) < abs(dx2.z) ? dx1 : dx2, abs(dy1.z) < abs(dy2.z) ? dy1 : dy2);
  float nl = length(n);
  if (!(nl > 1e-12)) { gl_FragColor = vec4(1.0); return; }
  n /= nl;
  float rot = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832;
  // Radius grows with distance so a small world seen from afar still gets some.
  float R = uRadius * clamp(-p.z * 0.5, 0.35, 6.0);
  float rs = R / (uProj.y * -p.z) * 0.5;
  float occ = 0.0;
  for (int i = 0; i < AO_TAPS; i++) {
    float a = (float(i) + 0.5) / float(AO_TAPS);
    float th = a * 6.2832 * 4.0 + rot;
    vec3 q = pos(vUv + vec2(cos(th) * uTexel.x / uTexel.y, sin(th)) * a * rs) - p;
    float d2 = dot(q, q);
    float f = max(1.0 - d2 / (R * R), 0.0);
    occ += f * f * max((dot(q, n) - 0.0012 * -p.z) / sqrt(d2 + 1e-6), 0.0);
  }
  float open = 1.0 - occ / float(AO_TAPS) * 2.3;
  gl_FragColor = vec4(vec3(open >= 0.0 ? min(open, 1.0) : 0.0), 1.0);
}`
const AO_BLUR = /* glsl */ `
${DEPTH_GLSL}
uniform sampler2D uMap; uniform vec2 uTexel; varying vec2 vUv;
void main() {
  float z = eyeDepth(vUv); float s = 0.0, w = 0.0;
  for (int x = -2; x <= 2; x++) for (int y = -2; y <= 2; y++) {
    vec2 uv = vUv + vec2(float(x), float(y)) * uTexel;
    float k = max(0.0, 1.0 - abs(eyeDepth(uv) - z) / (z * 0.02));
    s += textureLod(uMap, uv, 0.0).r * k; w += k;
  }
  gl_FragColor = vec4(vec3(w > 0.0 ? s / w : 1.0), 1.0);
}`

/**
 * Bokeh: a golden-angle spiral. Something blurred spreads over whatever is behind it, which shows through its edges, and
 * nothing sharp gets smeared. The alpha says how much of this to use instead of the sharp picture.
 */
const DOF = /* glsl */ `
${DEPTH_GLSL}
uniform sampler2D uMap; uniform vec2 uTexel; uniform vec3 uFocus; varying vec2 vUv;
float coc(float z) {
  float c = abs(1.0 / uFocus.x - 1.0 / z) * uFocus.x * uFocus.y;
  c = clamp((c - 0.06 * uFocus.y) * uFocus.z, 0.0, uFocus.z);
  // A star stays a point until it is well out of focus.
  return z > uClip.y * 0.9 ? max(c - 0.25 * uFocus.z, 0.0) / 0.75 : c;
}
void main() {
  float z = eyeDepth(vUv), size = coc(z);
  float a0 = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 0.8;
  // Its own circle is filled in closely, or one star comes out as three. Outside that, only something nearer counts.
  float most = uFocus.z * uFocus.z, own = size * size, taps = float(DOF_TAPS);
  float fine = clamp(own / (0.45 * taps), 0.2, most / taps);
  float wide = (most - own) / max(taps - own / fine, 1.0);
  float w = own > fine ? fine : wide, q = min(w, 1.0);
  vec4 sum = vec4(texture2D(uMap, vUv).rgb, 0.0) * w; float tot = w;
  for (int i = 0; i < DOF_TAPS; i++) {
    float r = sqrt(q), a = float(i) * 2.39996323 + a0;
    if (r > uFocus.z) break;
    w = q < own ? fine : wide;
    vec2 uv = vUv + vec2(cos(a), sin(a)) * uTexel * r;
    vec4 c = vec4(min(textureLod(uMap, uv, 0.0).rgb, vec3(16.0)), 0.0);
    float zs = eyeDepth(uv), s = coc(zs);
    if (zs > z) s = clamp(s, size, size * 2.0);
    else c.a = smoothstep(0.5, 2.0, s - size);
    sum += mix(sum / tot, c, smoothstep(r - 0.6, r + 0.6, s)) * w;
    tot += w; q += w;
  }
  sum /= tot;
  gl_FragColor = vec4(sum.rgb, max(size / uFocus.z, min(sum.a * 0.6, 0.2)));
}`

/**
 * Something small and bright glows. A whole screen of it does not: you get used to it, and see the rest again.
 * So here is the glow there would be all over, which is then left out.
 */
const FINAL_VERT = /* glsl */ `
uniform sampler2D uVeil; uniform float uPile;
varying vec2 vUv; varying vec3 vVeil;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
  vec4 s = vec4(0.0);
  for (int x = 0; x < 4; x++) for (int y = 0; y < 3; y++)
    s += texture2D(uVeil, vec2((float(x) + 0.5) / 4.0, (float(y) + 0.5) / 3.0));
  s /= 12.0;
  vVeil = s.rgb * min(1.0, s.a / max(max(s.r, max(s.g, s.b)), 1e-4)) * uPile * smoothstep(0.08, 0.4, s.a) * 0.88;
}`
const FINAL = /* glsl */ `
${DEPTH_GLSL}
uniform sampler2D uMap, uBloom, uShafts, uSoft, uAO;
uniform float uBloomAmount, uShaftAmount, uSoftOn, uAoOn, uTime, uExposure, uFlash, uFade, uIris, uAspect, uSat, uGrain, uWarmth, uDay;
uniform vec2 uIrisAt;
uniform vec3 uSunScreen, uFadeColor, uFlashColor;
uniform vec2 uShock; uniform vec2 uShockAt;
uniform sampler2D uLast; uniform float uMelt;
varying vec2 vUv; varying vec3 vVeil;

// A soft shoulder that keeps saturated paint saturated (after Khronos' neutral curve).
vec3 film(vec3 c) {
  c = max(c, 0.0);
  float lo = min(c.r, min(c.g, c.b));
  float off = lo < 0.08 ? lo - 6.25 * lo * lo : 0.04;
  c -= off * 0.75;
  float p = max(c.r, max(c.g, c.b));
  const float start = 0.70;
  if (p < start) return c;
  float d = 1.0 - start;
  float np = 1.0 - d * d / (p + d - start);
  c *= np / p;
  float g = 1.0 - 1.0 / (0.17 * (p - np) + 1.0);
  return mix(c, vec3(np), g);
}
float rnd(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }

vec3 scene(vec2 uv) {
  vec3 c = texture2D(uMap, uv).rgb;
  if (uAoOn > 0.0) c *= mix(1.0, texture2D(uAO, uv).r, uAoOn);
  if (uSoftOn > 0.5) { vec4 s = texture2D(uSoft, uv); c = mix(c, s.rgb, smoothstep(0.02, 0.16, s.a)); }
  return c;
}
void main() {
  vec2 uv = vUv;
  vec2 cc = uv - 0.5;
  // Shock wave: a ring of bent light.
  if (uShock.y > 0.0) {
    vec2 d = (uv - uShockAt) * vec2(uAspect, 1.0);
    float l = length(d);
    float ring = exp(-pow((l - uShock.x) / 0.055, 2.0)) * uShock.y;
    uv -= d / max(l, 1e-3) * ring * 0.045;
  }
  float r2 = dot(cc * vec2(uAspect, 1.0), cc * vec2(uAspect, 1.0));
  vec2 fr = cc * r2 * mix(0.0022, 0.0013, uDay);
  vec3 col = scene(uv);
  // Colours part a little towards the edges: of the finished picture, blur and all.
  if (r2 > 0.03) {
    col.r = mix(col.r, scene(uv + fr).r, 0.65);
    col.b = mix(col.b, scene(uv - fr).b, 0.65);
  }

  vec3 bloom = max(texture2D(uBloom, uv).rgb - vVeil, 0.0);
  col += bloom * uBloomAmount;
  col += texture2D(uShafts, uv).rgb * uShaftAmount;

  // Reflections inside the lens, only when the sun is really in shot.
  if (uSunScreen.z > 0.001) {
    vec2 s = uSunScreen.xy - 0.5, p = (uv - 0.5);
    vec3 flare = vec3(0.0);
    for (int i = 0; i < 6; i++) {
      float k = float(i);
      float at = -0.35 - k * 0.42 + mod(k, 2.0) * 1.35;
      float size = 0.025 + 0.03 * fract(k * 2.37) + 0.012 * k;
      vec2 d = (p - s * at) * vec2(uAspect, 1.0);
      float l = length(d) / size;
      float disc = (1.0 - smoothstep(0.82, 1.0, l)) * (0.18 + 0.7 * smoothstep(0.35, 0.95, l));
      flare += disc * (0.5 + 0.5 * cos(vec3(0.0, 2.1, 4.2) + k * 1.9)) * 0.055;
    }
    vec2 d = (p - s) * vec2(uAspect, 1.0);
    float ring = exp(-pow((length(d) - 0.36) / 0.018, 2.0));
    flare += ring * vec3(0.05, 0.035, 0.02) * smoothstep(0.6, 0.1, abs(length(d) - 0.36) * 10.0);
    flare += vec3(1.0, 0.72, 0.42) * exp(-abs(d.y) * 150.0) * exp(-abs(d.x) * 3.2) * 0.12;
    col += flare * uSunScreen.z * vec3(1.0, 0.8, 0.55);
  }

  col *= uExposure;
  // Too much light for the lens, rather than a white sheet over it.
  col = col * (1.0 + 7.0 * uFlash) + uFlashColor * uFlash * uFlash * uFlash;
  col = film(col);
  // Grade: warm light, cool shade, a little more colour than life.
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(l), col, uSat);
  col += (vec3(0.018, 0.004, -0.016) * smoothstep(0.35, 0.9, l) + vec3(-0.006, 0.0, 0.016) * (1.0 - smoothstep(0.0, 0.35, l))) * (0.6 + uWarmth);
  col = mix(col, col * vec3(1.06, 0.98, 0.88) + vec3(0.02, 0.008, 0.0), uWarmth);
  float vig = 1.0 - smoothstep(0.30, 1.25, r2 * 1.6) * mix(0.42, 0.13, uDay);
  col *= vig;
  if (uIris < 1.5) {
    float d = length((vUv - uIrisAt) * vec2(uAspect, 1.0));
    col = mix(uFadeColor, col, 1.0 - smoothstep(uIris - 0.004, uIris + 0.004, d));
  }
  col = mix(col, uFadeColor, clamp(uFade, 0.0, 1.0));
  col = pow(max(col, 0.0), vec3(1.0 / 2.2));
  if (uMelt > 0.0) col = mix(col, texture2D(uLast, vUv).rgb, uMelt);
  col += (rnd(gl_FragCoord.xy + fract(uTime) * 91.7) - 0.5) * (uGrain + 1.0 / 255.0);
  gl_FragColor = vec4(col, 1.0);
}`

interface Air {
  mesh: T.Mesh<T.SphereGeometry, T.ShaderMaterial>
  view: PlanetView
}

export class Stage {
  readonly renderer: T.WebGLRenderer
  readonly scene = new T.Scene()
  readonly camera = new T.PerspectiveCamera(42, 1, 0.02, 1600)
  tier: Tier
  /** Set by the world: where the sun is, and how strongly it shines into the lens. */
  readonly sun = new T.Vector3()
  sunVisible = 1
  exposure = 0.66
  saturation = 1.14
  warmth = 0
  /** Out in broad daylight: the corners of the picture stay bright. */
  day = 0
  bloom = 0.58
  /** How well lit everything is. Things glow in the dark; in a bright room they only haze it over. */
  bright = 0
  shafts = 0.5
  grain = 0.016
  flash = 0
  /** The same, but it fades by itself. */
  blink = 0
  readonly flashColor = new T.Color(1, 0.97, 0.9)
  /** For people who would rather nothing flashed. */
  calm = false
  fade = 0
  readonly fadeColor = new T.Color(0, 0, 0)
  /** Closing circle, 0 = shut, 2 = open. */
  iris = 2
  readonly irisAt = new T.Vector2(0.5, 0.5)
  /** Focus: distance, strength. */
  focus = 3
  aperture = 0
  /** 0..1: how much there is left of the last picture, while it melts into this one. */
  melting = 0
  private melted = 0.5
  private last: T.WebGLRenderTarget | null = null
  /** There is a picture that could be kept, and somebody would like to. */
  private drawn = false
  private keep = 0
  shock = 9
  shockPower = 0
  readonly shockAt = new T.Vector2(0.5, 0.5)
  /** Resolution scale chosen by the frame-rate governor. */
  resolution = 1
  width = 1
  height = 1

  private target!: T.WebGLRenderTarget
  private lit!: T.WebGLRenderTarget
  private mips: T.WebGLRenderTarget[] = []
  private shaftA!: T.WebGLRenderTarget
  private shaftB!: T.WebGLRenderTarget
  private aoA!: T.WebGLRenderTarget
  private aoB!: T.WebGLRenderTarget
  private soft!: T.WebGLRenderTarget
  private tri = new T.Mesh(new T.BufferGeometry(), undefined as unknown as T.Material)
  private flat = new T.Scene()
  private ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private airScene = new T.Scene()
  private airs: Air[] = []
  /** Whoever wants to know, just before a picture is taken, where from and how large. */
  readonly posing = new Set<(cam: T.PerspectiveCamera, height: number) => void>()
  private pass: Record<
    'copy' | 'down' | 'up' | 'mask' | 'smear' | 'ao' | 'aoBlur' | 'dof' | 'final',
    T.ShaderMaterial
  >
  private sunScreen = new T.Vector3()
  private cssW = 1
  private cssH = 1
  private flareNow = 0

  constructor(canvas: HTMLCanvasElement, tier: Tier) {
    this.tier = tier
    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
      stencil: false,
      depth: false,
    })
    this.renderer.toneMapping = T.NoToneMapping
    this.renderer.outputColorSpace = T.LinearSRGBColorSpace
    this.renderer.autoClear = false
    this.renderer.info.autoReset = false
    this.camera.layers.enable(0)
    this.tri.geometry.setAttribute(
      'position',
      new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
    )
    this.tri.frustumCulled = false
    this.flat.add(this.tri)
    const depth = { uDepth: { value: null }, uClip: { value: new T.Vector2() } }
    const mk = (
      fragmentShader: string,
      uniforms: Record<string, T.IUniform>,
      extra: Partial<T.ShaderMaterialParameters> = {},
    ) =>
      new T.ShaderMaterial({
        vertexShader: TRI_VERT,
        fragmentShader,
        uniforms,
        depthTest: false,
        depthWrite: false,
        ...extra,
      })
    const map = () => ({ uMap: { value: null }, uTexel: { value: new T.Vector2() } })
    this.pass = {
      copy: mk(COPY, map()),
      down: mk(DOWN, { ...map(), uFirst: { value: 0 }, uPaper: { value: 1.28 } }),
      up: mk(UP, { ...map(), uAmount: { value: 1 } }, { blending: T.AdditiveBlending, transparent: true }),
      mask: mk(SHAFT_MASK, { ...depth, ...map(), uSun: { value: new T.Vector2() }, uAspect: { value: 1 } }),
      smear: mk(SHAFT_BLUR, { ...map(), uSun: { value: new T.Vector2() }, uSpan: { value: 1 } }),
      ao: mk(AO, { ...depth, uTexel: { value: new T.Vector2() }, uProj: { value: new T.Vector4() }, uRadius: { value: 0.05 } }, { defines: { AO_TAPS: Math.max(4, tier.ao) } }),
      aoBlur: mk(AO_BLUR, { ...depth, ...map() }),
      dof: mk(DOF, { ...depth, ...map(), uFocus: { value: new T.Vector3(3, 0, 14) } }, { defines: { DOF_TAPS: Math.max(8, tier.dof) } }),
      final: mk(FINAL, {
        ...depth, uMap: { value: null }, uBloom: { value: null }, uShafts: { value: null }, uSoft: { value: null }, uAO: { value: null },
        uBloomAmount: { value: 0.6 }, uShaftAmount: { value: 0.5 }, uSoftOn: { value: 0 }, uAoOn: { value: 0 }, uTime: { value: 0 },
        uExposure: { value: 1 }, uFlash: { value: 0 }, uFade: { value: 0 }, uIris: { value: 2 }, uIrisAt: { value: this.irisAt }, uAspect: { value: 1 },
        uSat: { value: 1.1 }, uGrain: { value: 0.02 }, uWarmth: { value: 0 }, uDay: { value: 0 },
        uSunScreen: { value: new T.Vector3() }, uFadeColor: { value: this.fadeColor }, uFlashColor: { value: this.flashColor },
        uShock: { value: new T.Vector2(9, 0) }, uShockAt: { value: this.shockAt }, uVeil: { value: null }, uPile: { value: 1 }, uLast: { value: null }, uMelt: { value: 0 },
      }, { vertexShader: FINAL_VERT }),
    } // prettier-ignore
    // The sun may not come into the picture for a while. When it does, everything has to be there.
    const spare = [
      tier.ao ? [] : ['ao', 'aoBlur'],
      tier.dof ? [] : ['dof'],
      tier.shafts ? [] : ['mask', 'smear'],
    ].flat()
    for (const [k, m] of Object.entries(this.pass)) {
      if (spare.includes(k)) continue
      this.tri.material = m
      this.renderer.compile(this.flat, this.ortho)
    }
  }

  /** Give a world its air. */
  addAir(view: PlanetView) {
    const material = new T.ShaderMaterial({
      name: 'Air',
      defines: {
        ...this.tier.defines,
        SUN_SHADOWS: 0,
        SUN_STEPS: Math.min(4, this.tier.defines.SUN_STEPS),
        AIR_STEPS: this.tier.atmoSteps,
      },
      uniforms: {
        ...view.uniforms,
        uDepth: this.pass.final.uniforms.uDepth,
        uClip: this.pass.final.uniforms.uClip,
        uRes: { value: new T.Vector2() },
        uForward: { value: new T.Vector3() },
        uStrength: { value: 0.62 },
      },
      vertexShader: AIR_VERT,
      fragmentShader: AIR_FRAG,
      side: T.BackSide,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
    })
    const mesh = new T.Mesh(new T.SphereGeometry(1, 48, 32), material)
    this.airScene.add(mesh)
    this.airs.push({ mesh, view })
  }

  setTier(tier: Tier) {
    this.tier = tier
    this.pass.ao.defines.AO_TAPS = Math.max(4, tier.ao)
    this.pass.dof.defines.DOF_TAPS = Math.max(8, tier.dof)
    this.pass.ao.needsUpdate = this.pass.dof.needsUpdate = true
    for (const a of this.airs) {
      Object.assign(a.mesh.material.defines, tier.defines, {
        SUN_SHADOWS: 0,
        SUN_STEPS: Math.min(4, tier.defines.SUN_STEPS),
        AIR_STEPS: tier.atmoSteps,
      })
      a.mesh.material.needsUpdate = true
    }
    this.resize(this.cssW, this.cssH, true)
  }

  resize(w: number, h: number, force = false) {
    this.cssW = w
    this.cssH = h
    const ratio =
      Math.min(
        this.tier.pixelRatio,
        (globalThis.devicePixelRatio || 1) * (this.tier.name === 'AAAAA' ? 1.25 : 1),
        Math.sqrt((this.tier.most * 1e6) / (w * h)),
      ) * this.resolution
    const W = Math.max(2, Math.round(w * ratio)),
      H = Math.max(2, Math.round(h * ratio))
    if (!force && W === this.width && H === this.height) return
    this.width = W
    this.height = H
    this.last?.dispose()
    this.last = null
    this.melting = 0
    this.drawn = false
    this.keep = 0
    this.renderer.setPixelRatio(1)
    this.renderer.setSize(W, H, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    for (const t of [
      this.target,
      this.lit,
      this.shaftA,
      this.shaftB,
      this.aoA,
      this.aoB,
      this.soft,
      ...this.mips,
    ]) {
      t?.depthTexture?.dispose()
      t?.dispose()
    }
    const o = {
      type: T.HalfFloatType,
      minFilter: T.LinearFilter,
      magFilter: T.LinearFilter,
      depthBuffer: false,
      generateMipmaps: false,
    }
    const depthTexture = new T.DepthTexture(W, H, T.UnsignedIntType)
    depthTexture.minFilter = depthTexture.magFilter = T.NearestFilter
    this.target = new T.WebGLRenderTarget(W, H, {
      ...o,
      depthBuffer: true,
      depthTexture,
      samples: Math.min(this.tier.msaa, this.edges()),
    })
    this.lit = new T.WebGLRenderTarget(W, H, o)
    const half = (k: number) => new T.WebGLRenderTarget(Math.max(1, W >> k), Math.max(1, H >> k), o)
    this.mips = []
    for (let i = 1; i <= 7 && Math.min(W >> i, H >> i) >= 4; i++) this.mips.push(half(i))
    this.shaftA = half(2)
    this.shaftB = half(2)
    this.aoA = half(1)
    this.aoB = half(1)
    this.soft = half(1)
  }

  /** How often a card can smooth the edges of a picture this deep. Not always as often as it says. */
  private edges() {
    const gl = this.renderer.getContext() as WebGL2RenderingContext
    const can = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES) as Int32Array | null
    return can?.[0] ?? 0
  }

  private draw(m: T.ShaderMaterial, to: T.WebGLRenderTarget | null, clear = true) {
    this.tri.material = m
    this.renderer.setRenderTarget(to)
    if (clear) this.renderer.clear(true, false, false)
    this.renderer.render(this.flat, this.ortho)
  }

  /** Get the paint ready before anybody looks. */
  warm(o: T.Object3D) {
    return this.renderer.compileAsync(o, this.camera, this.scene)
  }
  /**
   * And then draw it once in a corner, whatever is hidden included, so that the card has all of it by the time there is
   * something to see: carrying a world over there takes longer than drawing it. One of each will do, and not all of
   * them at once.
   */
  async introduce(o: T.Object3D) {
    await this.warm(o)
    const all: T.Object3D[] = [],
      queue: { x: T.Object3D; heavy: number }[] = []
    o.traverse((x) => {
      all.push(x)
      const g = (x as T.Mesh).geometry
      if (!g) return
      let heavy = g.index?.array.byteLength ?? 0
      for (const a of Object.values(g.attributes)) heavy += a.array.byteLength
      queue.push({ x, heavy })
    })
    const corner = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: this.target.samples })
    while (queue.length) {
      const some = new Set<T.Object3D>()
      for (let sum = 0; queue.length && sum < 3e6;) {
        const { x, heavy } = queue.shift()!
        some.add(x)
        sum += heavy
      }
      const undo = all.map((x) => {
        const { visible, frustumCulled } = x,
          { mask } = x.layers,
          { count } = x as T.InstancedMesh
        x.visible = true
        x.frustumCulled = false
        x.layers.mask = some.has(x) ? this.camera.layers.mask : 0
        if (count !== undefined) (x as T.InstancedMesh).count = 1
        return () => {
          x.visible = visible
          x.frustumCulled = frustumCulled
          x.layers.mask = mask
          if (count !== undefined) (x as T.InstancedMesh).count = count
        }
      })
      this.renderer.setRenderTarget(corner)
      this.renderer.render(o, this.camera)
      this.renderer.setRenderTarget(null)
      for (const f of undo) f()
      await new Promise((r) => setTimeout(r, 30))
    }
    corner.dispose()
  }

  private known = new WeakSet<T.Material>()
  private looked = -9
  /** Whatever has been carried in since the last look gets its paint now, in the background, seen or not. */
  private prepare(time: number) {
    if (Math.abs(time - this.looked) < 0.4) return
    this.looked = time
    const fresh: T.Object3D[] = []
    this.scene.traverse((o) => {
      const m = (o as T.Mesh).material as T.Material | T.Material[] | undefined
      if (!m) return
      const all = [m].flat()
      if (all.every((x) => this.known.has(x))) return
      for (const x of all) this.known.add(x)
      fresh.push(o)
    })
    for (const o of fresh) this.renderer.compile(o, this.camera, this.scene)
  }

  /** Where a world position lands on screen, 0..1, z < 0 when behind the camera. */
  project(p: T.Vector3, target = new T.Vector3()) {
    target.copy(p).applyMatrix4(this.camera.matrixWorldInverse)
    const behind = target.z > 0
    target.applyMatrix4(this.camera.projectionMatrix)
    target.set(target.x * 0.5 + 0.5, target.y * 0.5 + 0.5, behind ? -1 : 1)
    return target
  }

  /**
   * The next picture is a different one, and this one melts into it. For when the camera or the clock has to be
   * somewhere else, and nobody should have to watch it go there.
   */
  melt(seconds = 0.5) {
    this.keep = 1
    this.melting = 1
    this.melted = seconds
  }
  /** Everything the last picture was made of is still lying about. Develop it once more, and keep it this time. */
  private remember() {
    this.keep = 0
    if (!this.drawn) return void (this.melting = 0)
    const u = this.pass.final.uniforms
    this.last ??= new T.WebGLRenderTarget(this.width, this.height, { depthBuffer: false })
    u.uLast.value = null
    u.uMelt.value = 0
    this.draw(this.pass.final, this.last)
  }

  render(time: number, dt: number) {
    const r = this.renderer,
      cam = this.camera,
      p = this.pass
    r.info.reset()
    if (this.keep) this.remember()
    this.prepare(time)
    cam.updateMatrixWorld()
    for (const f of this.posing) f(cam, this.height)
    r.setRenderTarget(this.target)
    r.setClearColor(0x000000, 1)
    r.clear()
    r.render(this.scene, cam)

    for (const m of Object.values(p)) {
      if (m.uniforms.uDepth) m.uniforms.uDepth.value = this.target.depthTexture
      if (m.uniforms.uClip) m.uniforms.uClip.value.set(cam.near, cam.far)
    }
    p.copy.uniforms.uMap.value = this.target.texture
    this.draw(p.copy, this.lit)

    // Air, furthest world first.
    const fwd = cam.getWorldDirection(new T.Vector3())
    let any = false
    for (const a of this.airs) {
      const u = a.view.uniforms
      const c = u.uPlanetCenter.value
      const on = a.view.root.visible && u.uAtmoOn.value > 0.5
      const d = c.distanceTo(cam.position)
      a.mesh.visible = on && d < 260 * Math.max(1, u.uAtmoInner.value / 4)
      if (!a.mesh.visible) continue
      any = true
      a.mesh.position.copy(c)
      a.mesh.scale.setScalar(u.uAtmoOuter.value * 1.004)
      a.mesh.renderOrder = -d
      a.mesh.material.uniforms.uRes.value.set(this.width, this.height)
      a.mesh.material.uniforms.uForward.value.copy(fwd)
    }
    if (any) {
      r.setRenderTarget(this.lit)
      r.render(this.airScene, cam)
    }
    let picture = this.lit

    // Contact shade.
    const ao = this.tier.ao > 0
    if (ao) {
      const th = Math.tan((cam.fov * Math.PI) / 360)
      p.ao.uniforms.uTexel.value.set(1 / this.aoA.width, 1 / this.aoA.height)
      p.ao.uniforms.uProj.value.set(th * cam.aspect, th, 0, 0)
      this.draw(p.ao, this.aoA)
      p.aoBlur.uniforms.uMap.value = this.aoA.texture
      p.aoBlur.uniforms.uTexel.value.set(1 / this.aoA.width, 1 / this.aoA.height)
      this.draw(p.aoBlur, this.aoB)
    }

    // Glow.
    let from = picture.texture,
      fw = this.width,
      fh = this.height
    this.mips.forEach((m, i) => {
      p.down.uniforms.uMap.value = from
      p.down.uniforms.uTexel.value.set(1 / fw, 1 / fh)
      p.down.uniforms.uFirst.value = i === 0 ? 1 : 0
      this.draw(p.down, m)
      from = m.texture
      fw = m.width
      fh = m.height
    })
    for (let i = this.mips.length - 1; i > 0; i--) {
      const m = this.mips[i]
      p.up.uniforms.uMap.value = m.texture
      p.up.uniforms.uTexel.value.set(1 / m.width, 1 / m.height)
      p.up.uniforms.uAmount.value = SPREAD
      this.draw(p.up, this.mips[i - 1], false)
    }

    // Sun in shot?
    const s = this.project(this.sun, this.sunScreen)
    const edge = Math.max(Math.abs(s.x - 0.5), Math.abs(s.y - 0.5))
    const inShot = s.z > 0 ? clamp((1.1 - edge) / 0.5) : 0
    let shaft = 0
    if (this.tier.shafts && inShot > 0 && this.shafts > 0) {
      shaft = inShot * this.shafts * this.sunVisible
      p.mask.uniforms.uMap.value = picture.texture
      p.mask.uniforms.uSun.value.set(s.x, s.y)
      p.mask.uniforms.uAspect.value = cam.aspect
      this.draw(p.mask, this.shaftA)
      p.smear.uniforms.uSun.value.set(s.x, s.y)
      p.smear.uniforms.uMap.value = this.shaftA.texture
      p.smear.uniforms.uSpan.value = 0.85
      this.draw(p.smear, this.shaftB)
      p.smear.uniforms.uMap.value = this.shaftB.texture
      p.smear.uniforms.uSpan.value = 0.32
      this.draw(p.smear, this.shaftA)
    }
    // How much of the disc is actually showing.
    const cut = cam.quaternion.angleTo(this.lastLook) > 0.35
    this.lastLook.copy(cam.quaternion)
    this.flareNow +=
      ((inShot > 0 && edge < 0.55 ? this.sunOpen(s) : 0) - this.flareNow) * (cut ? 1 : Math.min(1, dt * 9))

    const dof = this.tier.dof > 0 && this.aperture > 0.01
    if (dof) {
      p.dof.uniforms.uMap.value = picture.texture
      p.dof.uniforms.uTexel.value.set(1 / this.soft.width, 1 / this.soft.height)
      const most = clamp(this.soft.height / 54, 5, Math.sqrt(2.5 * this.tier.dof))
      p.dof.uniforms.uFocus.value.set(this.focus, this.aperture, most)
      this.draw(p.dof, this.soft)
    }

    const f = p.final.uniforms
    f.uMap.value = picture.texture
    f.uBloom.value = this.mips[0].texture
    f.uVeil.value = this.mips[this.mips.length - 1].texture
    f.uPile.value = (1 - SPREAD ** this.mips.length) / (1 - SPREAD)
    f.uBloomAmount.value = this.bloom * 0.34 * (1 - 0.76 * Math.max(this.bright, this.day))
    f.uShafts.value = this.shaftA.texture
    f.uShaftAmount.value = shaft
    f.uSoft.value = this.soft.texture
    f.uSoftOn.value = dof ? 1 : 0
    f.uAO.value = this.aoB.texture
    f.uAoOn.value = ao ? 0.75 : 0
    f.uTime.value = time
    f.uExposure.value = this.exposure
    f.uFlash.value = Math.max(this.flash, this.blink * (this.calm ? 0.2 : 1))
    f.uFade.value = this.fade
    f.uIris.value = this.iris
    f.uAspect.value = cam.aspect
    f.uSat.value = this.saturation
    f.uGrain.value = this.grain
    f.uWarmth.value = this.warmth
    f.uDay.value = this.day
    f.uSunScreen.value.set(s.x, s.y, this.flareNow * this.sunVisible)
    f.uShock.value.set(this.shock, this.shockPower)
    f.uLast.value = this.melting > 0 ? (this.last?.texture ?? null) : null
    f.uMelt.value = f.uLast.value ? smooth(0, 1, this.melting) : 0
    this.draw(p.final, null)
    this.drawn = true
  }

  private readonly lastLook = new T.Quaternion()

  /** A flash is over before you can say who blinked. */
  tick(dt: number) {
    this.blink = this.blink < 0.002 ? 0 : this.blink * Math.exp(-dt * 3.2)
    // Nobody has drawn anything since: then there is nothing to melt.
    if (this.keep && this.keep++ > 2) this.keep = this.melting = 0
    if (!this.keep) this.melting = Math.max(0, this.melting - dt / this.melted)
    if (this.melting || !this.last) return
    this.last.dispose()
    this.last = null
  }

  /** The worlds decide whether they are in front of the sun; no pixels need to be read back. */
  occluders: { center: T.Vector3; radius: number }[] = []
  private sunOpen(s: T.Vector3) {
    if (s.z < 0) return 0
    const o = this.camera.position
    const d = this.sun.clone().sub(o)
    const len = d.length()
    d.divideScalar(len)
    let open = 1
    for (const c of this.occluders) {
      const oc = c.center.clone().sub(o)
      const t = oc.dot(d)
      if (t < 0 || t > len) continue
      const miss = Math.sqrt(Math.max(0, oc.lengthSq() - t * t))
      open *= clamp((miss - c.radius * 0.96) / (c.radius * 0.12 + 0.02))
    }
    return open
  }
}
