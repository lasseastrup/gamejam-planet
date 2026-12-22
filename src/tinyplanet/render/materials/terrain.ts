import * as THREE from 'three';
import { COMMON_GLSL } from '../shaders/common';
import { NOISE_GLSL } from '../shaders/noise';
import type { QualityDefines } from '../quality';

/**
 * A mouth in the ground, facing +Z. Latitudes and longitudes in radians.
 * uMouth: centre latitude, half width, upper opening, lower opening.
 * uMouth2: smile (corner lift), on/off, sideways offset, how far the ground around it follows.
 */
export const MOUTH_GLSL = /* glsl */ `
uniform vec4 uMouth;
uniform vec4 uMouth2;
// Nose: latitude, radius, how swollen, wobble.
uniform vec4 uNose;
float mouthT(float lon) { return (lon - uMouth2.z) / max(uMouth.y, 1e-3); }
float mouthCurve(float t) { return uMouth2.x * (t * t - 0.3); }
float mouthGape(float t) { return pow(max(1.0 - t * t, 0.0), 0.62); }
// Latitudes of the lower and upper lip at a longitude.
vec2 mouthEdges(float lon) {
  float t = clamp(mouthT(lon), -1.0, 1.0);
  float c = uMouth.x + mouthCurve(t);
  float g = mouthGape(t);
  return vec2(c - uMouth.w * g, c + uMouth.z * g);
}
`;

/** Moves ground with the lips, the smile and the nose. Needs MOUTH_GLSL. */
export const WARP_GLSL = /* glsl */ `
// Lips part and corners lift, carrying the surrounding ground with them.
vec3 warpFace(vec3 p) {
  if (uMouth2.y < 0.5 || p.z <= 0.0) return p;
  float r = length(p);
  vec3 d = p / r;
  float lon = atan(d.x, d.z);
  float lat = asin(clamp(d.y, -1.0, 1.0));
  if (abs(uNose.z) > 0.001) {
    float n = length(vec2(lon, lat - uNose.x)) / uNose.y;
    float k = exp(-n * n * 0.9) * uNose.z;
    r += 0.045 * k;
    lon += (lon * 0.16 + uNose.w) * k;
    lat += (lat - uNose.x) * 0.16 * k;
    float cl0 = cos(lat);
    p = vec3(sin(lon) * cl0, sin(lat), cos(lon) * cl0) * r;
  }
  float t = mouthT(lon);
  float v = lat - uMouth.x;
  float reach = uMouth2.w;
  float side = 1.0 - smoothstep(0.95, 1.9, abs(t));
  float fall = (1.0 - smoothstep(0.0, reach, abs(v))) * side;
  if (fall <= 0.0) return p;
  float tc = clamp(t, -1.0, 1.0);
  float gape = mouthGape(tc);
  float dv = mouthCurve(tc) + (v >= 0.0 ? uMouth.z : -uMouth.w) * gape;
  lat += dv * fall;
  // A soft swelling around an open mouth or a grin.
  float swell = (0.010 * smoothstep(0.0, 0.2, uMouth.z + uMouth.w) + 0.05 * max(uMouth2.x, 0.0) * smoothstep(0.7, 1.25, abs(t))) * fall;
  float cl = cos(lat);
  return vec3(sin(lon) * cl, sin(lat), cos(lon) * cl) * (r + swell);
}
`;

const VERT = /* glsl */ `
attribute vec4 aData;
attribute float aAO;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec3 vLocalPos;
varying vec4 vData;
varying float vAO;
#if !defined(MOON) && !defined(SKIN)
varying vec3 vSkinPos;
${MOUTH_GLSL}
${WARP_GLSL}
#endif

void main() {
  vec3 pos = position;
#if !defined(MOON) && !defined(SKIN)
  pos = warpFace(pos);
  vSkinPos = pos;
#endif
  vec4 wp = modelMatrix * vec4(pos, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  vLocalPos = position;
  vData = aData;
  vAO = aAO;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const FRAG = /* glsl */ `
${NOISE_GLSL}
${COMMON_GLSL}

uniform sampler2D uBiomeLUT;
uniform float uLapse;
uniform vec3 uSnowColor;
uniform vec3 uRockColor;
uniform vec3 uSandColor;
uniform vec3 uSeabedColor;
uniform float uDetailBump;
// How coarse a face is, compared with the ground around it.
uniform float uSkinBump;
// A complexion of one's own, instead of what the climate would grow there: rgb, how much.
uniform vec4 uSkinTint;
uniform float uFreckles;
uniform float uDetailFreq;
uniform float uCityLights;
uniform vec3 uCityColor;
uniform float uLava;
uniform vec3 uLavaColor;
uniform vec3 uMoonColor;
uniform vec4 uVillages[16];
uniform int uVillageCount;
// Rain that has fallen: an equirectangular map that turns dry ground green and flowery.
uniform sampler2D uRain;
uniform float uRainOn;
// Rosy cheeks: strength, longitude, latitude, radius.
uniform vec4 uBlush;
uniform vec3 uBlushColor;

#if !defined(MOON) && !defined(SKIN)
varying vec3 vSkinPos;
${MOUTH_GLSL}
#endif
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec3 vLocalPos;
varying vec4 vData;
varying float vAO;

#ifndef MOON
float hash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}

// Village squares (packed earth) and the patchwork of fields around them.
// Returns the blend weight; ground receives the colour.
float villageGround(vec3 dir, vec3 grass, float nd, out vec3 ground) {
  float best = 0.0;
  ground = vec3(0.0);
  for (int i = 0; i < 16; i++) {
    if (i >= uVillageCount) break;
    vec4 v = uVillages[i];
    float R = v.w;
    float d = length(dir - v.xyz);
    if (d > R * 1.9) continue;
    vec3 t1 = normalize(cross(v.xyz, abs(v.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
    vec3 t2 = cross(v.xyz, t1);
    float a = float(i) * 1.7;
    vec2 uv = mat2(cos(a), -sin(a), sin(a), cos(a)) * vec2(dot(dir, t1), dot(dir, t2)) / R;
    float dn = d / R + nd * 0.25;
    float plaza = 1.0 - smoothstep(0.42, 0.62, dn);
    vec2 g = uv * vec2(2.3, 3.2);
    vec2 cell = floor(g);
    vec2 f = fract(g);
    float r = hash13(vec3(cell, float(i) * 7.3 + 1.0));
    float ring = smoothstep(0.85, 1.0, dn) * (1.0 - smoothstep(1.3 + r * 0.25, 1.5 + r * 0.25, dn));
    float field = ring * step(0.2, r);
    vec3 crop;
    if (r < 0.46) crop = mix(grass, vec3(0.62, 0.5, 0.17), 0.8);
    else if (r < 0.66) crop = mix(grass, vec3(0.3, 0.55, 0.12), 0.6);
    else if (r < 0.86) crop = vec3(0.3, 0.21, 0.13);
    else crop = vec3(0.78, 0.66, 0.08);
    // Furrows and hedgerows fade out before they get too small to see.
    vec2 fw = fwidth(g);
    float px = max(max(fw.x, fw.y), 1e-5);
    float furrow = sin((r > 0.55 ? f.x : f.y) * 42.0) * 0.09 * clamp(1.0 - px * 30.0, 0.0, 1.0);
    float edgeDist = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y));
    float hedge = (1.0 - smoothstep(0.025, 0.055, edgeDist)) * clamp(1.0 - px * 8.0, 0.0, 1.0);
    crop = mix(crop * (1.0 + furrow), grass * 0.55, hedge * 0.75);
    vec3 earth = vec3(0.42, 0.33, 0.22) * (0.92 + 0.16 * nd);
    float w = max(field, plaza);
    if (w > best) {
      best = w;
      ground = mix(crop, earth, plaza);
    }
  }
  return best;
}

// Warm light from the windows falling on the ground around each village (0..1).
float villageGlow(vec3 dir) {
  float g = 0.0;
  for (int i = 0; i < 16; i++) {
    if (i >= uVillageCount) break;
    float d = length(dir - uVillages[i].xyz) / uVillages[i].w;
    g = max(g, 1.0 - smoothstep(0.1, 0.75, d));
  }
  return g;
}
#endif

void main() {
  vec3 up = normalize(vWorldPos - uPlanetCenter);
  vec3 dir = normalize(vLocalPos);
#if !defined(MOON) && !defined(SKIN)
  if (uMouth2.y > 0.5 && vSkinPos.z > 0.0) {
    vec3 fd = normalize(vSkinPos);
    float flon = atan(fd.x, fd.z);
    float flat_ = asin(clamp(fd.y, -1.0, 1.0));
    vec2 edge = mouthEdges(flon);
    if (abs(mouthT(flon)) < 0.995 && flat_ > edge.x && flat_ < edge.y) discard;
  }
#endif

#ifdef FLAT_SHADED
  // Low-poly meshes carry per-face normals already.
  vec3 N = normalize(vWorldNormal);
  float n1 = 0.0;
  float n2 = 0.0;
#else
  vec3 N = normalize(vWorldNormal);
#ifdef MOON
  // Moons are small on screen: much lower detail frequency to avoid aliasing.
  vec3 np = vLocalPos * 5.0;
#else
  vec3 np = vLocalPos * uDetailFreq;
#endif
  float n1 = snoise(np);
  float n2 = snoise(np * 2.9 + 13.0);
  // Extra micro detail fades in as the camera gets close.
  float boost = clamp(uDetailBoost, 0.0, 1.0);
  if (boost > 0.0) n2 = mix(n2, n2 * 0.7 + snoise(np * 8.1 - 3.0) * 0.45, boost);
#endif
  float nd = n1 * 0.65 + n2 * 0.35;
  float slope = 1.0 - max(dot(N, up), 0.0);
#ifdef SKIN
  // Eyelids and the like: living ground on a moving part, so steepness means nothing.
  slope = 0.0;
#endif

  vec3 albedo;
  float snow = 0.0;
  float rockAmt = 0.0;
  bool underwater = false;
  float temp = 0.0;
  float moist = 0.0;
  float elev = 0.0;
  float wet = 0.0;
  float caustic = 0.0;

#ifdef MOON
  float mare = vData.z;
  albedo = uMoonColor * 0.62 * mix(1.0, 0.45, mare) * (0.85 + 0.3 * (n1 * 0.5 + 0.5));
  albedo *= 1.0 + vData.w * 0.4;
#else
  float h = vData.x;
#ifdef SKIN
  float sea = uSeaLevel;
#else
  float sea = seaAt(dir);
#endif
  elev = h - sea;
  underwater = uHasOcean > 0.5 && elev < 0.0;
  temp = vData.y + uTempOffset - max(elev, 0.0) * uLapse;
  moist = clamp(vData.z + uHumidOffset, 0.0, 1.0);
  float rain = 0.0;
  if (uRainOn > 0.5) {
    rain = texture2D(uRain, vec2(atan(dir.x, dir.z) / (2.0 * PI) + 0.5, asin(clamp(dir.y, -1.0, 1.0)) / PI + 0.5)).r;
    rain = smoothstep(0.12, 0.75, rain + nd * 0.16);
    // Cooler and wetter: out of the desert corner of the biome chart and into the meadows.
    moist = mix(moist, max(moist, 0.5 + 0.18 * n1), rain);
    temp = mix(temp, min(temp, 0.66), rain);
  }

  vec2 lutUV = vec2(clamp(moist + nd * 0.06, 0.01, 0.99), clamp(temp + nd * 0.04, 0.01, 0.99));
  albedo = texture2D(uBiomeLUT, lutUV).rgb;
#ifdef SKIN
  float skin = 1.0;
#else
  float skin = clamp(-vData.w * 1.4, 0.0, 1.0);
#endif
  albedo = mix(albedo, uSkinTint.rgb, skin * uSkinTint.w);
  albedo *= 0.9 + 0.2 * (n2 * 0.5 + 0.5);

#if !defined(FLAT_SHADED) && !defined(SKIN)
  // Freckles over the bridge of the nose and out along the cheeks.
  if (uFreckles > 0.0 && vLocalPos.z > 0.0) {
    vec2 q = vec2(atan(dir.x, dir.z), asin(clamp(dir.y, -1.0, 1.0)));
    vec2 fp = q * 27.0;
    vec2 cell = floor(fp);
    vec2 c = cell + 0.5 + (vec2(hash13(vec3(cell, 1.7)), hash13(vec3(cell, 8.3))) - 0.5) * 0.6;
    vec2 away = vec2(q.x / 0.36, (q.y - uNose.x + 0.035 * cos(q.x * 6.0) - 0.035) / 0.1);
    float likely = 0.85 * exp(-dot(away, away));
    float size = 0.13 + 0.1 * hash13(vec3(cell, 5.9));
    float spot = (1.0 - smoothstep(size * 0.55, size * 1.25, length(fp - c))) * step(hash13(vec3(cell, 4.1)), likely);
    albedo = mix(albedo, albedo * vec3(0.8, 0.52, 0.36), spot * uFreckles);
  }
#endif

#ifndef FLAT_SHADED
  // Flowers come up where the rain fell.
  if (rain > 0.2 && elev > 0.03) {
    vec3 fp = vLocalPos * 58.0;
    vec3 cell = floor(fp);
    float fr = hash13(cell + 3.7);
    float near = clamp(1.4 - length(fwidth(fp)) * 1.6, 0.0, 1.0);
    if (fr > 0.62) {
      vec3 c = cell + 0.5 + (vec3(hash13(cell + 1.1), hash13(cell + 5.3), hash13(cell + 9.7)) - 0.5) * 0.5;
      float dotv = 1.0 - smoothstep(0.18, 0.3, length(fp - c));
      vec3 petal = fr > 0.9 ? vec3(1.0, 0.86, 0.2) : fr > 0.76 ? vec3(1.0, 0.36, 0.5) : vec3(0.98, 0.94, 0.98);
      albedo = mix(albedo, petal, dotv * rain * mix(0.25, 1.0, near));
    }
  }
#endif

  // Bare rock on steep slopes and mountain ridges.
  // Negative rockiness is skin: grass that grows on any slope.
  rockAmt = max(smoothstep(0.09, 0.2, slope + nd * 0.03) * clamp(1.0 + vData.w * 2.0, 0.0, 1.0), smoothstep(0.35, 0.85, vData.w + nd * 0.12));

  if (uVillageCount > 0 && elev > 0.0) {
    vec3 ground;
    float vg = villageGround(dir, albedo, nd, ground);
    // Fields need farmland: not too dry, cold or steep.
    vg *= smoothstep(0.08, 0.16, moist) * smoothstep(0.2, 0.3, temp) * (1.0 - smoothstep(0.12, 0.22, slope));
    albedo = mix(albedo, ground, vg * (1.0 - rockAmt));
  }
  albedo = mix(albedo, uRockColor * (0.85 + 0.3 * (n1 * 0.5 + 0.5)), rockAmt);

  if (uHasOcean > 0.5) {
#ifdef FLAT_SHADED
    float beach = 1.0 - smoothstep(0.0, 0.02, elev);
#else
    float beach = 1.0 - smoothstep(0.012, 0.045, elev + nd * 0.012);
#endif
    albedo = mix(albedo, uSandColor, beach * (1.0 - rockAmt * 0.7));
    // Wet, darker sand just above the waterline.
    wet = (1.0 - smoothstep(0.0, 0.014, elev + nd * 0.004)) * step(0.0, elev) * (1.0 - rockAmt);
    albedo *= 1.0 - 0.3 * wet;
  }

  snow = 1.0 - smoothstep(uSnowLine - 0.025, uSnowLine + 0.025, temp + nd * 0.04);
  snow *= 1.0 - smoothstep(0.22, 0.5, slope) * 0.8;

  if (underwater) {
    albedo = mix(uSandColor * 0.9, uSeabedColor, smoothstep(0.0, 0.3, -elev));
    snow = 0.0;
#ifndef FLAT_SHADED
    // Caustics: sunlight focused by the waves dances over the shallow seabed.
    vec3 cp = vLocalPos * 70.0;
    float t = uTime * 0.5;
    float c1 = 1.0 - abs(snoise(cp + vec3(t * 0.31, -t * 0.22, t * 0.17)));
    float c2 = 1.0 - abs(snoise(cp * 1.31 + vec3(-t * 0.27, t * 0.33, -t * 0.12) + 7.1));
    float visible = clamp(2.0 - length(fwidth(cp)) * 2.5, 0.0, 1.0);
    caustic = pow(c1 * c2, 3.0) * exp(elev * 16.0) * visible;
#endif
  }
  albedo = mix(albedo, uSnowColor, snow);
  if (uBlush.x > 0.001 && vLocalPos.z > 0.0) {
    vec2 b = vec2(abs(atan(dir.x, dir.z)) - uBlush.y, asin(clamp(dir.y, -1.0, 1.0)) - uBlush.z);
    float blush = exp(-dot(b, b) / (uBlush.w * uBlush.w)) * uBlush.x;
    albedo = mix(albedo, uBlushColor * (0.5 + 0.5 * dot(albedo, vec3(0.4))), clamp(blush, 0.0, 0.85));
  }
#endif

#ifndef FLAT_SHADED
#ifdef MOON
  // Moons are small on screen: low-frequency bump only, to avoid aliasing.
  float bump = n1 * uDetailBump;
#else
  float bump = (n1 * 0.6 + n2 * 0.4) * uDetailBump * (underwater ? 0.3 : 1.0) * (1.0 - snow * 0.5);
  bump *= mix(1.0, uSkinBump, skin);
#endif
  N = perturbNormal(vWorldPos, N, bump);
#endif

  // --- lighting ---
  vec3 L = uSunDir;
  float sunDot = dot(up, L);
  float dayMask = smoothstep(-0.07, 0.12, sunDot);
  float shadow = ringShadow(vWorldPos) * moonShadow(vWorldPos);
#ifdef MOON
  shadow *= sphereShadow(vWorldPos, uPlanetCenter, uPlanetRadius, 0.01);
  dayMask = smoothstep(-0.02, 0.06, sunDot);
#else
  shadow *= sunShadowMap(vWorldPos, normalize(vWorldNormal));
#ifndef FLAT_SHADED
  shadow *= cloudShadow(vWorldPos);
#endif
#endif
  vec3 sunLight = uSunColor * sunTransmittance(vWorldPos) * dayMask * shadow;
  float diff = max(dot(N, L), 0.0);
  vec3 ambient = uAmbient * (0.12 + 0.88 * smoothstep(-0.25, 0.5, sunDot));
#ifdef MOON
  // Planetshine: faint light reflected from the planet onto the moon's night side.
  vec3 toPlanet = normalize(uPlanetCenter - vWorldPos);
  ambient = uAmbient * 0.25 + vec3(0.03, 0.045, 0.07) * max(dot(N, toPlanet), 0.0);
#endif
#ifdef MOON
  vec3 sky = vec3(0.0);
#else
  vec3 sky = skyLight(N, up, sunDot);
#endif
  // Baked cavity occlusion: darker valleys, slightly brighter ridges.
  vec3 col = albedo * (sunLight * diff * mix(1.0, vAO, 0.45) + (ambient + sky) * vAO);

  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), 40.0) * (0.22 * snow + 0.03) + pow(max(dot(N, H), 0.0), 90.0) * wet * 0.5;
  col += sunLight * spec;
  col += albedo * sunLight * caustic * 1.6;

#ifndef MOON
  // Snow glitters when you get close.
  if (snow > 0.5 && uDetailBoost > 0.0) {
    float g = step(0.9975, hash13(floor(vLocalPos * 1400.0)));
    col += sunLight * g * (snow - 0.5) * 2.0 * min(uDetailBoost, 1.0) * (0.5 + pow(max(dot(N, H), 0.0), 8.0) * 2.0);
  }
  // So does sand.
  if (skin * uSkinTint.w > 0.5 && uDetailBoost > 0.0) {
    float g = step(0.997, hash13(floor(vLocalPos * 900.0)));
    col += sunLight * vec3(1.0, 0.94, 0.8) * g * min(uDetailBoost, 1.0) * (0.1 + pow(max(dot(N, H), 0.0), 10.0));
  }
  float night = 1.0 - smoothstep(-0.16, 0.05, sunDot);
  if (uVillageCount > 0 && night > 0.001 && !underwater) {
    float glow = villageGlow(dir);
    col += albedo * vec3(1.0, 0.58, 0.26) * glow * glow * night * 0.09;
  }
  if (uCityLights > 0.001 && !underwater && night > 0.001) {
    float habit = smoothstep(0.3, 0.46, temp) * (1.0 - smoothstep(0.92, 1.05, temp))
      * smoothstep(0.14, 0.34, moist) * (1.0 - snow) * (1.0 - rockAmt * 0.85)
      * (1.0 - smoothstep(0.08, 0.5, elev));
    if (habit > 0.01) {
      float cluster = smoothstep(0.0, 0.6, snoise(dir * 4.5 + 3.7) * 0.6 + snoise(dir * 11.0 + 1.3) * 0.4 + uCityLights * 0.35 - 0.15);
      float dots = pow(max(snoise(dir * 90.0), 0.0), 2.2) + 0.6 * pow(max(snoise(dir * 230.0 + 5.0), 0.0), 2.5);
      col += uCityColor * habit * cluster * dots * night * uCityLights * 9.0;
    }
  }
  if (uLava > 0.001) {
    float nearLava = 1.0 - smoothstep(0.0, 0.22, elev);
    float crack = 1.0 - abs(snoise(dir * 34.0 + vec3(0.0, uTime * 0.01, 0.0)));
    float glow = smoothstep(0.9, 0.995, crack) * nearLava;
    col += uLavaColor * glow * uLava * 1.4;
  }
  col += dawnLine(up, sunDot) * (0.35 + albedo);
#ifndef SKIN
  if (uStaff > 0.001) col += vec3(1.0, 0.8, 0.42) * staffLines(dir) * uStaff * 0.55;
#endif
#endif

  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export function createTerrainMaterial(
  shared: Record<string, THREE.IUniform>,
  quality: QualityDefines,
  opts: { flat: boolean; moon: boolean; skin?: boolean },
): THREE.ShaderMaterial {
  const uniforms: Record<string, THREE.IUniform> = {
    ...shared,
    uBiomeLUT: { value: null },
    uLapse: { value: 0.45 },
    uSnowColor: { value: new THREE.Color() },
    uRockColor: { value: new THREE.Color() },
    uSandColor: { value: new THREE.Color() },
    uSeabedColor: { value: new THREE.Color() },
    uDetailBump: { value: 0.0025 },
    uSkinBump: { value: 1 },
    uSkinTint: { value: new THREE.Vector4(0, 0, 0, 0) },
    uFreckles: { value: 0 },
    uDetailFreq: { value: 21 },
    uCityLights: { value: 0 },
    uCityColor: { value: new THREE.Color() },
    uLava: { value: 0 },
    uLavaColor: { value: new THREE.Color() },
    uMoonColor: { value: new THREE.Color() },
    uVillages: { value: Array.from({ length: 16 }, () => new THREE.Vector4()) },
    uVillageCount: { value: 0 },
    uRain: { value: null },
    uRainOn: { value: 0 },
    uBlush: { value: new THREE.Vector4(0, 0.42, -0.14, 0.13) },
    uBlushColor: { value: new THREE.Color('#ff7d8e') },
    uMouth: { value: new THREE.Vector4(-0.36, 0.26, 0, 0) },
    uMouth2: { value: new THREE.Vector4(0, 0, 0, 0.36) },
    uNose: { value: new THREE.Vector4(0, 0.1, 0, 0) },
  };
  const defines: Record<string, string | number | boolean> = { ...quality };
  if (opts.flat) defines.FLAT_SHADED = '';
  if (opts.moon) defines.MOON = '';
  if (opts.skin) defines.SKIN = '';
  return new THREE.ShaderMaterial({
    name: opts.moon ? 'MoonMaterial' : opts.skin ? 'SkinMaterial' : 'TerrainMaterial',
    uniforms,
    defines,
    vertexShader: VERT,
    fragmentShader: FRAG,
  });
}
