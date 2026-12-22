/**
 * The material almost everything made by hand is made of: soft painted toy plastic, wool and wood,
 * lit by exactly the same sun, sky, shadows and dawn as the ground it stands on.
 *
 * Vertex attributes: position, normal, color (linear) and
 *   aFx = (glow, gloss, sway, softness). glow: 0..1 always lit, 1..2 lit at night only.
 *   aFace = centre xyz and what it is: 0 body, 1 eye, 2 mouth, 3 turns like a sail, 4 turns like a carousel,
 *           6..7 a lamp, one of a ring of them.
 */
import * as T from 'three'
import { COMMON_GLSL } from '../tinyplanet/render/shaders/common'
import { NOISE_GLSL } from '../tinyplanet/render/shaders/noise'
import type { QualityDefines } from '../tinyplanet/render/quality'
import { WEAVE_GLSL } from './big'

/** Whoever is in the neighbourhood, seen in something shiny: a small round world with its own morning and evening. */
export const MIRROR_GLSL = /* glsl */ `
vec3 mirrored(vec3 P, vec3 R, vec3 air, vec3 ground) {
  vec3 o = P - uPlanetCenter;
  float r2 = uPlanetRadius * uPlanetRadius;
  float b = dot(o, R), h = b * b - dot(o, o) + r2;
  float hit = smoothstep(-0.015 * r2, 0.03 * r2, h) * smoothstep(0.05, -0.05, b / uPlanetRadius);
  vec3 n = normalize(o + R * (-b - sqrt(max(h, 0.0))));
  float day = dot(n, uSunDir);
  vec3 land = ground * (uSunColor * max(day, 0.0) * 0.36 + uSkyLight * smoothstep(-0.3, 0.6, day) * 0.8 + uAmbient);
  // The air round the edge of it.
  float edge = exp(-abs(h) / r2 * 9.0) * smoothstep(0.2, -0.2, b / uPlanetRadius);
  return mix(air, land, hit) + uSkyLight * edge * 1.3 * smoothstep(-0.3, 0.5, dot(normalize(o + R * -b), uSunDir));
}`

const VERT = /* glsl */ `
attribute vec4 aFx;
attribute vec4 aFace;
uniform float uTime;
uniform vec4 uObj;   // sing 0..1, blink 0..1, warmth 0..1, phase
varying vec3 vWorldPos;
varying vec3 vNormal;
varying vec3 vColor2;
varying vec3 vLocal;
varying vec4 vFx;
#ifdef LAMPS
varying float vLamp;
#endif

void main() {
  vec3 pos = position;
  vec3 nor = normal;
  if (aFace.w > 2.5 && aFace.w < 4.5) {
    float a = (uTime + uObj.x * 0.4) * (aFace.w < 3.5 ? 0.9 : 1.2) + uObj.w * 6.0;
    float c = cos(a), s = sin(a);
    vec3 d = pos - aFace.xyz;
    if (aFace.w < 3.5) { d.xy = mat2(c, s, -s, c) * d.xy; nor.xy = mat2(c, s, -s, c) * nor.xy; }
    else { d.xz = mat2(c, s, -s, c) * d.xz; nor.xz = mat2(c, s, -s, c) * nor.xz; }
    pos = aFace.xyz + d;
  } else if (aFace.w > 0.5 && aFace.w < 2.5) {
    // aFace.xyz is the centre of this eye or mouth.
    vec3 d = pos - aFace.xyz;
    // Less than nothing is wide open.
    if (aFace.w < 1.5) d.xy *= vec2(1.0 - 0.6 * min(uObj.y, 0.0), 1.0 - 0.93 * uObj.y);
    else d *= vec3(1.0 - 0.18 * uObj.x, 0.32 + 1.5 * uObj.x, 1.0);
    pos = aFace.xyz + d;
  }
  float t = uTime + uObj.w * 9.0;
  pos.x += aFx.z * (sin(t * 1.7) + 0.4 * sin(t * 3.3 + 1.0)) * 0.05;
  pos.z += aFx.z * cos(t * 1.3) * 0.04;
#ifdef USE_INSTANCING
  mat4 m = modelMatrix * instanceMatrix;
#else
  mat4 m = modelMatrix;
#endif
  vec4 wp = m * vec4(pos, 1.0);
  vWorldPos = wp.xyz;
  vLocal = position;
#ifdef LAMPS
  vLamp = aFace.w > 5.5 ? aFace.w - 6.0 : -1.0;
#endif
#ifdef WOVEN
  // Sleeves remember where they were cut from.
  if (aFace.w < 0.5 && aFace.y > 0.5) vLocal = aFace.xyz;
#endif
  vNormal = normalize(mat3(m) * nor);
  vColor2 = color;
#ifdef USE_INSTANCING_COLOR
  vColor2 *= instanceColor;
#endif
  vFx = aFx;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`

const FRAG = /* glsl */ `
${NOISE_GLSL}
${COMMON_GLSL}
uniform vec4 uObj;
uniform vec4 uObj2;   // ice, electric, rose, ghost
uniform vec3 uTint;
uniform float uInside; // 1 = no shadow map (inside a mouth)
uniform float uLift;   // extra fill light, for close-ups
#ifdef GILT
uniform float uGilt;   // solid gold
#endif
#ifdef MIRROR
uniform vec3 uGround;  // the colour of whoever is below
#endif
#ifdef LAMPS
uniform vec4 uChase;   // how far round it has got, how much of a hurry it is in, all of them at once
varying float vLamp;
#endif
#ifdef WOVEN
uniform float uGrain;  // the size of one thread
uniform float uScale;  // and of whoever is wearing it
${WEAVE_GLSL}
vec3 bent(vec3 P, vec3 N, float h, float k) {
  vec3 px = dFdx(P), py = dFdy(P);
  vec3 r1 = cross(py, N), r2 = cross(N, px);
  float det = dot(px, r1);
  vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  return normalize(abs(det) * N - k * g);
}
#endif
varying vec3 vWorldPos;
varying vec3 vNormal;
varying vec3 vColor2;
varying vec3 vLocal;
varying vec4 vFx;

#ifdef MIRROR
${MIRROR_GLSL}
#endif

void main() {
  vec3 N = normalize(vNormal);
  if (!gl_FrontFacing) N = -N;
  vec3 rel = vWorldPos - uPlanetCenter;
  float dist = length(rel);
  vec3 up = rel / max(dist, 1e-4);
  vec3 L = uSunDir;
  vec3 V = normalize(cameraPosition - vWorldPos);
  float sunDot = dot(up, L);
  // The horizon drops away with height, so things in orbit see the sun for longer.
  float q = min(uPlanetRadius / max(dist, 1e-4), 1.0);
  float dip = sqrt(max(0.0, 1.0 - q * q)) * 0.92;
  float dayMask = smoothstep(-0.07 - dip, 0.12 - dip, sunDot);
  float shadow = moonShadow(vWorldPos);
  if (uInside < 0.5) shadow *= sunShadowMap(vWorldPos, N) * cloudShadow(vWorldPos);
  else shadow *= 0.35;
  vec3 sun = uSunColor * sunTransmittance(vWorldPos) * dayMask * shadow;
  vec3 ambient = uAmbient * (0.15 + 0.85 * smoothstep(-0.25, 0.5, sunDot));
  vec3 sky = skyLight(N, up, sunDot);

  vec3 base = vColor2 * uTint;
  float soft = vFx.w;
  float gloss = vFx.y;
#ifdef WOVEN
  if (soft > 0.3) {
    float fine = 1.0 - smoothstep(0.28, 0.85, length(fwidth(vLocal)) / uGrain);
    vec3 an = abs(normalize(cross(dFdx(vLocal), dFdy(vLocal))));
    vec2 q = an.z > max(an.x, an.y) ? vLocal.xy : an.x > an.y ? vLocal.zy : vLocal.xz;
    if (fine > 0.0) {
      vec3 k = weave(q / uGrain);
      // Wool shows its threads. Linen only just.
      float rough = smoothstep(0.7, 0.75, soft) * 0.55 + 0.45;
      N = bent(vWorldPos, N, k.z * uGrain * uScale, 0.55 * fine * rough);
      base *= mix(1.0, 0.72 + 0.42 * k.z, fine * rough);
    }
    base *= 0.95 + 0.1 * snoise(vLocal * 5.0);
  }
#endif
  float NdotL = dot(N, L);
  float diff = max(NdotL, 0.0);
  diff = mix(diff, 0.72 * diff + 0.28 * smoothstep(-0.7, 0.8, NdotL), 0.35 + 0.65 * soft);
  float ice = uObj2.x;
  if (ice > 0.0) {
    base = mix(base, base * 0.55 + vec3(0.25, 0.42, 0.52), ice * 0.5);
    gloss = max(gloss, ice * 0.9);
  }
  vec3 col = base * (sun * diff + sky * (1.0 + uLift) + ambient);
  // Bounce: the ground lights things from below in its own colour.
  col += base * sun * 0.10 * max(0.0, -dot(N, up)) ;
  // Velvet: soft things catch light round their edges.
  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  col += (sky * 0.5 + sun * 0.12 * (0.4 + 0.6 * max(dot(-V, L) * 0.5 + 0.5, 0.0))) * rim * (0.25 + 0.75 * soft) * (0.4 + base);
  if (gloss > 0.0) {
    vec3 H = normalize(L + V);
    float p = mix(18.0, 260.0, gloss * gloss);
    col += sun * pow(max(dot(N, H), 0.0), p) * gloss * (0.4 + gloss * 1.1);
    vec3 R = reflect(-V, N);
    float horizon = smoothstep(-0.2, 0.55, dot(R, up));
    float fres = 0.04 + 0.96 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
    vec3 around = (sky * 1.5 + ambient) * horizon;
#ifdef MIRROR
    around = mirrored(vWorldPos, R, around, uGround);
    fres = 0.10 + 0.90 * pow(1.0 - max(dot(N, V), 0.0), 4.0);
#endif
    col += around * fres * gloss;
    // A soft window of studio light keeps glossy things alive from any side.
    vec3 rv = (viewMatrix * vec4(R, 0.0)).xyz;
    vec2 w = abs(rv.xy - vec2(-0.42, 0.52)) - vec2(0.12, 0.10);
    float win = 1.0 - smoothstep(0.0, 0.09, max(w.x, w.y));
    col += vec3(1.0, 0.98, 0.94) * win * gloss * gloss * 0.35 * step(0.0, rv.z + 0.9);
  }
#ifdef GILT
  if (uGilt > 0.0 && vFx.y > 0.5 && vFx.x <= 0.0) {
    // Gold is mostly whatever is around it: something dark below, something warm above, and a row of lamps.
    vec3 rv = (viewMatrix * vec4(reflect(-V, N), 0.0)).xyz;
    vec3 env = mix(vec3(0.16, 0.055, 0.012), vec3(1.25, 0.74, 0.20), smoothstep(-0.62, 0.06, rv.y));
    env = mix(env, vec3(0.36, 0.15, 0.03), smoothstep(0.10, 0.24, rv.y) * (1.0 - smoothstep(0.30, 0.55, rv.y)));
    env += vec3(1.5, 1.12, 0.52) * smoothstep(0.66, 0.92, rv.y);
    float lamp = exp(-pow((rv.x * 0.8 + rv.y * 0.55 - 0.18 - 0.5 * sin(uTime * 0.5)) * 8.0, 2.0));
    env += vec3(2.6, 2.1, 1.2) * lamp * smoothstep(-0.3, 0.2, rv.y);
    env *= mix(0.42, 1.0, smoothstep(0.03, 0.4, dot(base, vec3(0.333)))) * (0.42 + 0.58 * dayMask);
    col = mix(col, env + sun * pow(max(dot(N, normalize(L + V)), 0.0), 90.0) * 0.8, uGilt);
  }
#endif
  float night = 1.0 - smoothstep(-0.18, 0.06, sunDot);
  float glow = vFx.x > 1.0 ? (vFx.x - 1.0) * (0.06 + night) : vFx.x;
#ifdef LAMPS
  if (vLamp >= 0.0) {
    // Round and round, with a tail, and faster the harder it is working.
    float tail = exp(-5.0 * fract(2.0 * (uChase.x - vLamp)));
    glow *= mix(0.62, 0.16 + 1.9 * tail, uChase.y) + uChase.z;
  }
#endif
  col += base * glow * 3.2;
  // Warmth: a flush of gold as the dawn line passes through and the thing sings.
  float warm = uObj.z;
  col += vec3(1.0, 0.62, 0.22) * warm * (0.10 + 0.75 * rim + 0.25 * base);
  col += dawnLine(up, sunDot) * (0.2 + base) * 0.8;
  if (uObj2.y > 0.0) {
    float n = snoise(vLocal * 7.0 + vec3(0.0, uTime * 3.0, floor(uTime * 11.0)));
    float arc = smoothstep(0.93, 1.0, 1.0 - abs(n));
    col += vec3(0.55, 0.75, 1.0) * (arc * 3.5 + rim * 0.9) * uObj2.y;
  }
  if (uObj2.z > 0.0) col += vec3(1.0, 0.25, 0.5) * rim * 0.9 * uObj2.z;
  float alpha = 1.0;
#ifdef GHOST
  alpha = uObj2.w;
  col += vec3(0.4, 0.9, 1.0) * rim;
#endif
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

export interface ToyOptions {
  inside?: boolean
  doubleSide?: boolean
  ghost?: boolean
  /** Might turn out to be solid gold. */
  gilt?: boolean
  /** So well polished that everybody can see themselves in it. */
  mirror?: boolean
  /** Has a ring of lamps. */
  lamps?: boolean
  /** Cloth, with threads this size. */
  woven?: number
  name?: string
}

export type Toy = T.ShaderMaterial & {
  uniforms: {
    uObj: T.IUniform<T.Vector4>
    uObj2: T.IUniform<T.Vector4>
    uTint: T.IUniform<T.Color>
    uInside: T.IUniform<number>
    uLift: T.IUniform<number>
    /** Only for things that shine. */
    uGround: T.IUniform<T.Color>
    /** Only for things with lamps. */
    uChase: T.IUniform<T.Vector4>
    /** Only for cloth. */
    uScale: T.IUniform<number>
  }
}

export function toyMaterial(
  shared: Record<string, T.IUniform>,
  quality: QualityDefines,
  o: ToyOptions = {},
): Toy {
  return new T.ShaderMaterial({
    name: o.name ?? 'Toy',
    defines: {
      ...quality,
      ...(o.ghost ? { GHOST: '' } : {}),
      ...(o.gilt ? { GILT: '' } : {}),
      ...(o.mirror ? { MIRROR: '' } : {}),
      ...(o.lamps ? { LAMPS: '' } : {}),
      ...(o.woven ? { WOVEN: '' } : {}),
    },
    uniforms: {
      ...shared,
      uObj: { value: new T.Vector4(0, 0, 0, 0) },
      uObj2: { value: new T.Vector4(0, 0, 0, 0) },
      uTint: { value: new T.Color(1, 1, 1) },
      uInside: { value: o.inside ? 1 : 0 },
      uLift: { value: 0 },
      ...(o.gilt ? { uGilt: { value: 0 } } : {}),
      ...(o.mirror ? { uGround: { value: new T.Color('#6fae45') } } : {}),
      ...(o.lamps ? { uChase: { value: new T.Vector4(0, 0, 0, 0) } } : {}),
      ...(o.woven ? { uGrain: { value: o.woven }, uScale: { value: 1 } } : {}),
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
    vertexColors: true,
    side: o.doubleSide ? T.DoubleSide : T.FrontSide,
    transparent: !!o.ghost,
  }) as unknown as Toy
}
