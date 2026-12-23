/**
 * Things far too large for anybody here to have made, and the light they are seen by.
 * They live further out than the ground, the air and the shadows know about, so they have a plain, warm light of their own.
 */
import * as T from 'three'
import { NOISE_GLSL } from '../tinyplanet/render/shaders/noise'

export const createBigLight = () => ({
  uTime: { value: 0 },
  /** The sun in the middle: strength, and how far she can be felt. */
  uSun: { value: new T.Vector2(0.1, 60) },
  uSunTint: { value: new T.Color(1, 0.76, 0.46) },
  /** How far out the morning has got. */
  uWave: { value: 0 },
  /** How bright the morning outside is. */
  uBright: { value: 1 },
  /** The little light on the front of a saucer. */
  uLamp: { value: new T.Vector4(0, 0, 0, 0) },
  uLampAim: { value: new T.Vector3(0, 0, -1) },
  uLampReach: { value: 14 },
  /** Somebody said "beep?" in the dark: where, and how far it has got by now. */
  uPing: { value: new T.Vector4(0, 0, 0, 0) },
  uPinged: { value: 0 },
  /** Up to three rockets at once: where, how bright, and what colour. */
  uFlash: { value: [new T.Vector4(), new T.Vector4(), new T.Vector4()] },
  uFlashInk: { value: [new T.Vector3(), new T.Vector3(), new T.Vector3()] },
  /** Whatever comes in from outside. */
  uKey: { value: new T.Vector3(0, 1, 0) },
  uKeyTint: { value: new T.Color(0, 0, 0) },
  uSkyTint: { value: new T.Color(0.02, 0.025, 0.06) },
  uFloorTint: { value: new T.Color(0.03, 0.015, 0.03) },
})
export type BigLight = ReturnType<typeof createBigLight>

/**
 * Cloth. `w` is how many threads fit in a pixel, so that the gaps between them never get finer than the picture is.
 */
export const WEAVE_GLSL = /* glsl */ `
float hash21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// Over two, under two, one along each time: a twill. p is measured in threads. Returns the slope across and up, and the height.
vec3 weave(vec2 p, float w) {
  vec2 c = floor(p), f = fract(p) - 0.5;
  float k = mod(c.x + c.y, 4.0);
  bool warp = k < 1.5;
  // Across whichever thread is on top here, and along it: -1 to 1 over the two squares that it is on top for.
  vec2 a = warp ? f : f.yx;
  float along = a.y + (mod(k, 2.0) < 0.5 ? -0.5 : 0.5), e = abs(along);
  // A wide gap is not as dark as a narrow one, so it is just as bright from any distance.
  float wide = max(0.13, 1.2 * w);
  float gap = (1.0 - smoothstep(-0.3 * w, wide, min(0.5 - abs(a.x), 1.0 - e))) * 0.13 / wide;
  float ply = sin((a.y * 1.3 + a.x * 1.9 + k) * 9.0) * 0.12 * clamp(1.6 - 4.0 * w, 0.0, 1.0);
  vec2 s = vec2(a.x * 2.5 + ply, sign(along) * e * e * 1.2) * (1.0 - 0.6 * gap);
  return vec3(warp ? s : s.yx, sqrt(max(0.0, 1.0 - 3.2 * a.x * a.x)) * (1.0 - 0.5 * e * e * e) * (1.0 - 0.8 * gap));
}
// The same round something that is not flat: from the front, the side and above, and a narrow seam where they meet.
// n is which way it faces there. Returns which way the thread leans, and the height.
vec4 cloth(vec3 p, vec3 n, float w) {
  vec3 an = pow(abs(n), vec3(16.0));
  an /= max(an.x + an.y + an.z, 1e-9);
  vec4 r = vec4(0.0);
  if (an.x > 0.01) { vec3 k = weave(p.zy, w); r += vec4(0.0, k.y, k.x, k.z) * an.x; }
  if (an.y > 0.01) { vec3 k = weave(p.xz, w); r += vec4(k.x, 0.0, k.y, k.z) * an.y; }
  if (an.z > 0.01) { vec3 k = weave(p.xy, w); r += vec4(k.x, k.y, 0.0, k.z) * an.z; }
  return r;
}
// From the roll it was cut from (q) to where it is being worn (P).
vec3 worn(vec3 s, vec3 q, vec3 P) {
  vec3 qx = dFdx(q), qy = dFdy(q), Px = dFdx(P), Py = dFdy(P);
  float a = dot(qx, qx), b = dot(qx, qy), c = dot(qy, qy);
  vec2 k = vec2(dot(s, qx), dot(s, qy));
  vec3 r = (Px * (c * k.x - b * k.y) + Py * (a * k.y - b * k.x)) / max(a * c - b * b, 1e-30);
  float l = length(r);
  return l > 0.0 ? r / l * min(length(s), 2.0) : vec3(0.0);
}
float coarse(vec3 q) { return max(length(dFdx(q)), length(dFdy(q))); }`

/** Light, shared by the lining and everything in it. */
export const LIT_GLSL = /* glsl */ `
uniform vec2 uSun; uniform vec3 uSunTint; uniform vec4 uLamp; uniform vec3 uLampAim; uniform float uLampReach;
uniform vec3 uKey, uKeyTint, uSkyTint, uFloorTint; uniform float uWave;
uniform vec4 uPing; uniform float uPinged; uniform vec4 uFlash[3]; uniform vec3 uFlashInk[3];
vec3 lit(vec3 P, vec3 N, vec3 V, vec3 base, float soft, float gloss, float shade) {
  float d = length(P);
  vec3 S = -P / max(d, 1e-3);
  vec3 sun = uSunTint * uSun.x / (1.0 + (d * d) / (uSun.y * uSun.y));
  // The morning gets here when it gets here, and is brightest when it is new.
  if (uWave > 0.0) sun *= mix(0.05, 1.0, smoothstep(uWave + 1.0, uWave - 9.0, d)) + 1.3 * exp(-max(uWave - d, 0.0) * 0.09) * step(d, uWave) * smoothstep(420.0, 250.0, uWave);
  vec3 toLamp = uLamp.xyz - P;
  float dl = length(toLamp);
  toLamp /= max(dl, 1e-3);
  float cone = smoothstep(-0.2, 0.9, dot(-toLamp, uLampAim));
  vec3 lamp = vec3(0.80, 0.93, 1.0) * uLamp.w * (0.15 + 0.85 * cone) / (1.0 + (dl * dl) / (uLampReach * uLampReach));
  vec3 col = vec3(0.0);
  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  vec3 dirs[3]; vec3 inks[3];
  dirs[0] = S; inks[0] = sun; dirs[1] = toLamp; inks[1] = lamp; dirs[2] = uKey; inks[2] = uKeyTint;
  for (int i = 0; i < 3; i++) {
    float n = dot(N, dirs[i]);
    float diff = mix(max(n, 0.0), 0.7 * max(n, 0.0) + 0.3 * smoothstep(-0.75, 0.85, n), 0.25 + 0.75 * soft);
    col += base * inks[i] * diff * shade;
    if (gloss > 0.0) {
      float p = mix(14.0, 220.0, gloss * gloss);
      col += inks[i] * pow(max(dot(N, normalize(dirs[i] + V)), 0.0), p) * gloss * (0.35 + gloss) * shade;
    }
    col += inks[i] * base * rim * soft * 0.28 * smoothstep(-0.6, 0.6, dot(-V, dirs[i]) + n * 0.6);
  }
  vec3 around = mix(uFloorTint, uSkyTint, N.y * 0.5 + 0.5);
  col += base * around * mix(0.45, 1.0, shade);
  for (int i = 0; i < 3; i++) if (uFlash[i].w > 0.0) {
    vec3 f = uFlash[i].xyz - P; float r = length(f);
    f /= max(r, 1e-3);
    vec3 ink = uFlashInk[i] * uFlash[i].w * 2.4 / (1.0 + r * r / 2600.0);
    col += ink * (base * (0.3 + 0.7 * max(dot(N, f), 0.0)) * shade + pow(max(dot(N, normalize(f + V)), 0.0), 40.0) * gloss * 0.6);
  }
  if (uPinged > 0.0) {
    vec3 e = uPing.xyz - P; float r = length(e);
    float ring = exp(-pow((r - uPing.w) * 0.42, 2.0)) + 0.35 * smoothstep(uPing.w, uPing.w - 14.0, r) * smoothstep(0.0, 10.0, uPing.w);
    col += base * vec3(0.55, 0.92, 1.0) * ring * uPinged * (0.25 + 0.75 * max(dot(N, e / r), 0.0)) * (1.0 + gloss);
  }
  if (gloss > 0.0) {
    vec3 R = reflect(-V, N);
    float f = 0.04 + 0.96 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
    col += mix(uFloorTint, uSkyTint, R.y * 0.5 + 0.5) * f * gloss * 1.6;
  }
  return col;
}`

/** What there is instead of night, further out. */
export const MORNING_GLSL = /* glsl */ `
vec3 morning(vec3 d, vec3 sunAt) {
  float s = max(dot(d, sunAt), 0.0), y = d.y;
  vec3 zenith = vec3(0.055, 0.27, 0.80), blue = vec3(0.22, 0.60, 0.98), peach = vec3(1.0, 0.70, 0.46), rose = vec3(0.94, 0.42, 0.50), deep = vec3(0.11, 0.17, 0.62);
  vec3 col = mix(blue, zenith, smoothstep(0.12, 0.85, y));
  col = mix(col, mix(peach, vec3(1.0, 0.84, 0.56), pow(s, 3.0)), smoothstep(0.34, 0.02, y) * smoothstep(-0.30, 0.0, y));
  col = mix(col, rose, smoothstep(0.0, -0.24, y));
  col = mix(col, deep, smoothstep(-0.12, -0.70, y));
  return col + vec3(1.0, 0.76, 0.42) * (pow(s, 6.0) * 0.38 + pow(s, 60.0) * 0.7);
}
// The same place with the light going: darker, and bluer.
vec3 evening(vec3 d, vec3 sunAt, vec3 col, float bright) {
  float l = dot(col, vec3(0.3, 0.5, 0.2)), y = d.y;
  vec3 night = mix(vec3(0.050, 0.022, 0.150), vec3(0.008, 0.012, 0.062), smoothstep(-0.15, 0.5, y));
  night += vec3(0.30, 0.085, 0.12) * exp(-pow((y + 0.10) * 5.0, 2.0)) * (0.22 + 0.78 * pow(max(dot(d, sunAt), 0.0), 1.5));
  return mix(night * (0.45 + 1.1 * l * l), col, smoothstep(0.1, 1.0, bright));
}`

const VERT = /* glsl */ `
attribute vec4 aFx; attribute vec4 aFace;
uniform float uTime; uniform vec4 uObj;
varying vec3 vW, vN, vC, vL; varying vec4 vF;
#if KIND == 1
varying vec4 vOwn;
#endif
#ifdef CROWD
attribute float aWake;
#endif
void main() {
  vec3 pos = position;
  float shut = uObj.y;
#ifdef CROWD
  // Everybody in their own time.
  shut = 1.0 - smoothstep(aWake, aWake + 0.02, uObj.y);
#endif
  if (aFace.w > 0.5) {
    vec3 d = pos - aFace.xyz;
#ifdef CROWD
    // Eyes are either there or a line.
    if (aFace.w < 1.5) d *= max(1.0 - shut, 0.001);
    else if (aFace.w > 4.5) d *= max(shut, 0.001);
#else
    if (aFace.w < 1.5) d.y *= 1.0 - 0.93 * shut;
#endif
    if (aFace.w > 1.5 && aFace.w < 2.5) d *= vec3(1.0 - 0.18 * uObj.x + 0.5 * uObj.z, 0.32 + 1.5 * uObj.x, 1.0);
    pos = aFace.xyz + d;
  }
  pos.x += aFx.z * sin(uTime * 0.9 + uObj.w) * 0.05;
#ifdef USE_INSTANCING
  mat4 m = modelMatrix * instanceMatrix;
#else
  mat4 m = modelMatrix;
#endif
  vec4 w = m * vec4(pos, 1.0);
  vW = w.xyz; vL = position; vC = color; vF = aFx;
#ifdef USE_INSTANCING_COLOR
  vC *= instanceColor;
#endif
  vN = normalize(mat3(m) * normal);
#if KIND == 1
  vOwn = vec4(normal, 0.0);
  // Sleeves remember where they were cut from, so that the threads stay put when an arm bends.
  if (aFace.w < 0.5 && aFace.y > 0.5) { vL = aFace.xyz; vOwn = vec4(aFace.x, 0.0, aFace.z, 1.0); }
#endif
  gl_Position = projectionMatrix * viewMatrix * w;
}`

const FRAG = /* glsl */ `
${NOISE_GLSL}
${WEAVE_GLSL}
${LIT_GLSL}
#ifdef FLOOR
uniform float uFloor;
#endif
#ifdef CROWD
uniform float uHaze, uBright;
${MORNING_GLSL}
#endif
uniform float uTime, uGrain, uHush; uniform mat4 modelMatrix; uniform vec4 uArtAt; uniform sampler2D uArt; uniform vec4 uTint;
varying vec3 vW, vN, vC, vL; varying vec4 vF;
#if KIND == 1
varying vec4 vOwn;
#endif
vec3 bent(vec3 N, float h, float k) {
  vec3 px = dFdx(vW), py = dFdy(vW);
  vec3 r1 = cross(py, N), r2 = cross(N, px);
  float det = dot(px, r1);
  vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  return normalize(abs(det) * N - k * g);
}
void main() {
#ifdef REVEAL
  if (length(vW) > uWave) discard;
#endif
#ifdef FLOOR
  if (vW.y < uFloor) discard;
#endif
  vec3 N = normalize(vN);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(cameraPosition - vW);
  vec3 base = vC * uTint.rgb;
  float soft = vF.w, gloss = vF.y, shade = 1.0;
  float px = length(fwidth(vL)) / max(uGrain, 1e-4);
  float fine = 1.0 - smoothstep(0.28, 0.85, px);
#if KIND == 1
  // Cloth, seen from close enough to count the threads.
  px = coarse(vL) / uGrain;
  fine = 1.0 - smoothstep(0.24, 0.62, px);
  if (fine > 0.0 && soft > 0.3) {
    vec4 k = cloth(vL / uGrain, normalize(vOwn.xyz), px);
    vec3 lean = vOwn.w > 0.5 ? worn(k.xyz, vL, vW) : mat3(modelMatrix) * k.xyz / length(modelMatrix[0].xyz);
    N = normalize(N + (lean - N * dot(lean, N)) * 0.7 * fine);
    base *= mix(1.0, 0.57 + 0.58 * k.w, fine);
  }
  base *= 0.965 + 0.07 * snoise(vL * 0.35 / uGrain * 0.12);
#elif KIND == 2
  // Baked: bumpy, browner at the edges. Crumbs too small to see are only a colour.
  vec3 see = 1.0 - smoothstep(vec3(0.1), vec3(0.36), px * vec3(1.0, 3.1, 9.0));
  float n0 = snoise(vL / uGrain * 0.27 + 9.0), n1 = snoise(vL / uGrain) * see.x, n2 = snoise(vL / uGrain * 3.1 + 4.0) * see.y, n3 = snoise(vL / uGrain * 9.0) * see.z;
  float h = n0 * 0.9 * (1.0 - see.x) + n1 * 0.6 + n2 * 0.28 + n3 * 0.12;
  if (gloss < 0.3) { N = bent(N, h * uGrain * mix(1.1, 0.5, see.x), 0.8); base *= 0.86 + 0.24 * h + 0.10 * n3; shade = 0.8 + 0.2 * smoothstep(-0.7, 0.2, h); }
#elif KIND == 3
  // Struck metal that has been in a pocket for years.
  float wear = snoise(vL / uGrain * 0.35);
  float scratch = snoise(vec3(vL.xy * mat2(0.8, 0.6, -0.6, 0.8) / uGrain * vec2(0.12, 9.0), 1.0));
  base *= 0.9 + 0.18 * wear;
  gloss = clamp(0.78 + 0.2 * wear, 0.0, 1.0);
  N = bent(N, scratch * 0.012 * uGrain, 0.9 * fine);
#elif KIND == 4
  // Paper.
  float fibre = snoise(vL / uGrain * vec3(3.0, 1.0, 1.0)) * 0.5 + snoise(vL / uGrain * 5.0) * 0.5;
  base *= 0.97 + 0.05 * fibre * fine;
#endif
#ifdef ART
  vec2 uv = (vL.xy - uArtAt.xy) / uArtAt.zw + 0.5;
  if (vL.z < 0.0 && uTint.w > 0.5) uv.x = 1.0 - uv.x;
  if (all(greaterThan(uv, vec2(0.002))) && all(lessThan(uv, vec2(0.998)))) {
    vec4 art = texture2D(uArt, uv);
  #if KIND == 3
    N = bent(N, art.r * uGrain * 0.55, 1.0);
    base *= 0.62 + 0.5 * art.r;
  #else
    base = mix(base, art.rgb * uTint.rgb, art.a);
  #endif
  }
#endif
  vec3 col = lit(vW, N, V, base, soft, gloss, shade);
#if KIND == 3
  // Something to reflect: a warm stripe and a cool one.
  vec3 R = reflect(-V, N);
  float all_ = uSun.x * 0.55 / (1.0 + dot(vW, vW) / (uSun.y * uSun.y)) + uLamp.w * 0.25 / (1.0 + dot(uLamp.xyz - vW, uLamp.xyz - vW) / (uLampReach * uLampReach)) + dot(uKeyTint, vec3(0.2));
  col += base * (smoothstep(0.1, 0.5, R.y) * vec3(0.6, 0.75, 1.0) + smoothstep(0.35, 0.0, abs(R.x * 0.7 + R.y * 0.4 - 0.2)) * vec3(1.6, 1.2, 0.7)) * all_;
#endif
  col += base * vF.x * 2.6;
#ifdef REVEAL
  // The morning, just as it gets here.
  col += vec3(1.0, 0.72, 0.36) * exp(-(uWave - length(vW)) * 0.16) * 1.6 * smoothstep(0.0, 1.0, uWave);
#endif
#ifdef CROWD
  // The further, the more morning in between, until that is all there is.
  float off = length(cameraPosition - vW) / uHaze;
  col = mix(col, evening(-V, uKey, morning(-V, uKey), uBright), 1.0 - exp(-off - 2.2 * off * off * off));
#endif
  gl_FragColor = vec4(mix(vec3(0.0035, 0.004, 0.011), col, uHush), 1.0);
}`

export type BigKind = 'toy' | 'cloth' | 'biscuit' | 'metal' | 'paper'
const kinds: BigKind[] = ['toy', 'cloth', 'biscuit', 'metal', 'paper']
export type Big = T.ShaderMaterial & {
  uniforms: {
    uObj: T.IUniform<T.Vector4>
    uTint: T.IUniform<T.Vector4>
    uArt: T.IUniform<T.Texture | null>
    uArtAt: T.IUniform<T.Vector4>
    uHush: T.IUniform<number>
  }
}
/** `grain` is the size of one thread, one crumb or one scratch, in the model's own units. */
export function bigMaterial(
  light: BigLight,
  o: {
    kind?: BigKind
    grain?: number
    art?: T.Texture
    at?: [number, number, number, number]
    back?: boolean
    reveal?: boolean
    both?: boolean
    pale?: number
    /** Nothing below this height, wherever it is at the moment. */
    floor?: T.IUniform<number>
    /** One of very many, seen through this much air. */
    haze?: number
  } = {},
): Big {
  return new T.ShaderMaterial({
    name: 'Big ' + (o.kind ?? 'toy'),
    defines: {
      KIND: kinds.indexOf(o.kind ?? 'toy'),
      ...(o.art ? { ART: '' } : {}),
      ...(o.reveal ? { REVEAL: '' } : {}),
      ...(o.floor ? { FLOOR: '' } : {}),
      ...(o.haze ? { CROWD: '' } : {}),
    },
    uniforms: {
      ...light,
      uGrain: { value: o.grain ?? 1 },
      /** 0 for something nobody has noticed yet. */
      uHush: { value: 1 },
      uObj: { value: new T.Vector4(0, 0, 0, 0) },
      // Pale things would burn out next to dark blue ones.
      uTint: { value: new T.Vector4(o.pale ?? 1, o.pale ?? 1, o.pale ?? 1, o.back ? 1 : 0) },
      ...(o.floor ? { uFloor: o.floor } : {}),
      ...(o.haze ? { uHaze: { value: o.haze } } : {}),
      uArt: { value: o.art ?? null },
      uArtAt: { value: new T.Vector4(...(o.at ?? [0, 0, 1, 1])) },
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
    vertexColors: true,
    side: o.both ? T.DoubleSide : T.FrontSide,
  }) as unknown as Big
}
