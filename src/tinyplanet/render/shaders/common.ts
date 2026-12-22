/**
 * Shared GLSL: uniforms common to all planet materials plus helpers for atmospheric
 * transmittance, cloud density, and shadows from clouds, rings, moons and the planet.
 * Requires NOISE_GLSL to be included first.
 */
export const COMMON_GLSL = /* glsl */ `
#define PI 3.14159265359

uniform float uTime;
uniform float uDetailBoost;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uAmbient;
uniform vec3 uSkyLight;
uniform float uNight; // how readable the dark side is
uniform vec3 uNightTint; // moonlight, or whoever happens to be standing opposite
uniform vec3 uPlanetCenter;
uniform float uPlanetRadius;

// atmosphere
uniform float uAtmoOn;
uniform float uAtmoInner;
uniform float uAtmoOuter;
uniform vec3 uBetaR;
uniform vec3 uBetaM;
uniform float uScaleR;
uniform float uScaleM;

// climate
uniform float uSeaLevel;
uniform float uHasOcean;
uniform float uTempOffset;
uniform float uHumidOffset;
uniform float uSnowLine;

// clouds
uniform float uCloudRadius;
uniform mat4 uCloudInvMatrix;
uniform float uCloudCoverage;
uniform float uCloudScale;
uniform float uCloudTime;
uniform float uCloudOpacity;
uniform float uCloudShadow;
uniform vec3 uCloudOffset;
uniform vec4 uStorms[4];

// rings
uniform float uRingOn;
uniform vec3 uRingNormal;
uniform float uRingInner;
uniform float uRingOuter;
uniform float uRingOpacity;
uniform sampler2D uRingTex;

// moons (xyz = world position, w = radius)
uniform int uMoonCount;
uniform vec4 uMoons[4];

// Tide: the sea leans towards uTide.xyz (planet-local unit vector) by uTide.w (terrain units).
uniform vec4 uTide;
float seaAt(vec3 localDir) {
  return uSeaLevel + uTide.w * dot(localDir, uTide.xyz);
}

// The line of dawn. xyz = spin axis (world), w = brightness.
uniform vec4 uDawn;
vec3 dawnLine(vec3 up, float sunDot) {
  if (uDawn.w <= 0.001) return vec3(0.0);
  float rising = smoothstep(0.0, 0.25, dot(cross(uDawn.xyz, up), uSunDir));
  float core = exp(-pow((sunDot - 0.012) / 0.0085, 2.0));
  float glow = exp(-pow((sunDot - 0.012) / 0.07, 2.0));
  return vec3(1.0, 0.66, 0.24) * (core * 1.5 + glow * 0.22) * rising * uDawn.w;
}

// Musical staff wrapped around the world: 16 bars of 4 beats by longitude, pitches by latitude.
uniform float uStaff;
// Tangent of the sun's height at noon: dawn is a slanted line, so bar lines slant with it.
uniform float uSlant;
#ifndef VERTEX_STAGE
float staffLines(vec3 d) {
  float lat = asin(clamp(d.y, -1.0, 1.0));
  float lon = (atan(d.x, d.z) - asin(clamp(tan(lat) * uSlant, -1.0, 1.0))) / (2.0 * 3.14159265);
  float inside = 1.0 - smoothstep(1.02, 1.1, abs(lat));
  vec3 g = vec3(lon * 16.0, lon * 64.0, lat / 0.1);
  vec3 fw = fwidth(g);
  // The seam of atan() would otherwise draw a thick line down the back.
  fw.xy = min(fw.xy, vec2(0.12, 0.4));
  vec3 f = abs(fract(g - 0.5) - 0.5) / max(fw, 1e-5);
  float bar = 1.0 - clamp(f.x - 0.6, 0.0, 1.0);
  float beat = 1.0 - clamp(f.y - 0.2, 0.0, 1.0);
  float row = 1.0 - clamp(f.z - 0.3, 0.0, 1.0);
  return max(bar * 0.75, max(beat * 0.16, row * 0.34)) * inside;
}
#endif

vec2 raySphere(vec3 ro, vec3 rd, vec3 c, float r) {
  vec3 oc = ro - c;
  float b = dot(oc, rd);
  float cc = dot(oc, oc) - r * r;
  float h = b * b - cc;
  if (h < 0.0) return vec2(1e9, -1e9);
  h = sqrt(h);
  return vec2(-b - h, -b + h);
}

// Sunlight colour filter after travelling through the atmosphere to point p.
vec3 sunTransmittance(vec3 p) {
  if (uAtmoOn < 0.5) return vec3(1.0);
  vec2 t = raySphere(p, uSunDir, uPlanetCenter, uAtmoOuter);
  float t0 = max(t.x, 0.0);
  float t1 = t.y;
  if (t1 <= t0) return vec3(1.0);
  float stepLen = (t1 - t0) / float(SUN_STEPS);
  float odR = 0.0;
  float odM = 0.0;
  for (int i = 0; i < SUN_STEPS; i++) {
    vec3 s = p + uSunDir * (t0 + stepLen * (float(i) + 0.5));
    float h = max(length(s - uPlanetCenter) - uAtmoInner, 0.0);
    odR += exp(-h / uScaleR);
    odM += exp(-h / uScaleM);
  }
  return exp(-(uBetaR * odR + uBetaM * 1.1 * odM) * stepLen);
}

// Sun shadow map (terrain, props and puffy clouds), sampled with hardware PCF.
// n is the geometric normal of the receiving surface.
#if defined(SUN_SHADOWS) && SUN_SHADOWS > 0
uniform sampler2DShadow uShadowMap;
uniform mat4 uShadowMatrix;
// x: one texel in uv, y: one texel in world units
uniform vec2 uShadowTexel;
float sunShadowMap(vec3 p, vec3 n) {
  float ndl = dot(n, uSunDir);
  // Surfaces turned (almost) away from the sun get no direct light anyway, and there the depth
  // comparisons are unreliable: they would sparkle as the planet turns. Fade the map out.
  float use = smoothstep(0.0, 0.15, ndl);
  if (use <= 0.0) return 1.0;
  // Push the lookup off the surface, further at grazing angles.
  float offset = uShadowTexel.y * (1.0 + 2.5 * (1.0 - ndl));
  vec4 sc = uShadowMatrix * vec4(p + n * offset, 1.0);
  vec3 c = sc.xyz * 0.5 + 0.5;
  if (c.x <= 0.0 || c.x >= 1.0 || c.y <= 0.0 || c.y >= 1.0 || c.z >= 1.0) return 1.0;
  float z = c.z - 0.0004;
  float o = uShadowTexel.x;
  // 4×4 bilinear comparisons: a soft edge that stays steady while the planet turns.
  float s = 0.0;
  for (int i = 0; i < 4; i++) {
    for (int j = 0; j < 4; j++) s += texture(uShadowMap, vec3(c.xy + (vec2(float(i), float(j)) - 1.5) * o, z));
  }
  return mix(1.0, s / 16.0, use);
}
#else
float sunShadowMap(vec3 p, vec3 n) {
  return 1.0;
}
#endif

// One warm lamp close by. xyz = where, w = how strong; reach is in units of this world.
uniform vec4 uLamp;
uniform vec4 uLampTint; // rgb, reach
vec3 lampLight(vec3 N, vec3 up) {
  if (uLamp.w <= 0.0) return vec3(0.0);
  vec3 d = uLamp.xyz - (uPlanetCenter + up * uPlanetRadius);
  float r = length(d);
  float k = r / uLampTint.w;
  return uLampTint.rgb * uLamp.w * max(0.0, dot(N, d / r) * 0.82 + 0.18) / (1.0 + k * k * 4.0) * smoothstep(3.0, 1.0, k);
}

// Light from the sky dome: strongest on surfaces facing up, fading out through twilight.
vec3 skyLight(vec3 N, vec3 up, float sunDot) {
  float day = smoothstep(-0.18, 0.3, sunDot);
  // Pocket Industries also needs readable building sites on the night side.
  // Cool light from the opposite sky gives the clouds and forests relief.
  float moon = max(0.0, dot(N, -uSunDir));
  vec3 night = uNightTint * (0.6 + 1.15 * moon) * uNight;
  return mix(night, uSkyLight, day) * (0.55 + 0.45 * dot(N, up)) + lampLight(N, up);
}

// Soft shadow from a sphere (c, r) for a point p lit along uSunDir.
float sphereShadow(vec3 p, vec3 c, float r, float softness) {
  vec3 oc = c - p;
  float tca = dot(oc, uSunDir);
  if (tca <= 0.0) return 1.0;
  float d = sqrt(max(dot(oc, oc) - tca * tca, 0.0));
  float pen = softness + tca * 0.012;
  return smoothstep(r - pen, r + pen, d);
}

float moonShadow(vec3 p) {
  float s = 1.0;
  for (int i = 0; i < 4; i++) {
    if (i >= uMoonCount) break;
    // Points on the moon itself must not be shadowed by its own bounding sphere.
    if (distance(p, uMoons[i].xyz) < uMoons[i].w * 1.35) continue;
    s *= mix(0.08, 1.0, sphereShadow(p, uMoons[i].xyz, uMoons[i].w, 0.004));
  }
  return s;
}

float ringShadow(vec3 p) {
  if (uRingOn < 0.5) return 1.0;
  float denom = dot(uSunDir, uRingNormal);
  if (abs(denom) < 1e-4) return 1.0;
  float t = dot(uPlanetCenter - p, uRingNormal) / denom;
  if (t <= 0.0) return 1.0;
  vec3 hit = p + uSunDir * t;
  float u = (length(hit - uPlanetCenter) - uRingInner) / (uRingOuter - uRingInner);
  if (u < 0.0 || u > 1.0) return 1.0;
  return 1.0 - texture2D(uRingTex, vec2(u, 0.5)).a * uRingOpacity * 0.85;
}

vec3 rotateAxis(vec3 p, vec3 axis, float angle) {
  float c = cos(angle);
  float s = sin(angle);
  return p * c + cross(axis, p) * s + axis * dot(axis, p) * (1.0 - c);
}

// Cloud density in [0,1] for a unit direction in cloud-local space.
// x = full detail density, y = smooth (2-octave) density used for lighting normals.
// "extra" (0..2) fades in additional octaves continuously (used when zoomed in).
vec2 cloudFieldDual(vec3 p, int octaves, float extra) {
  float eye = 0.0;
  for (int i = 0; i < 4; i++) {
    vec4 st = uStorms[i];
    float d = 1.0 - dot(p, st.xyz);
    float k = exp(-d * 42.0);
    p = rotateAxis(p, st.xyz, st.w * k * 2.2);
    eye += abs(st.w) * (k - exp(-d * 900.0)) * 0.35;
  }
  vec3 q = p * uCloudScale + uCloudOffset;
  vec3 w = vec3(
    snoise(q * 0.6 + vec3(0.0, uCloudTime, 0.0)),
    snoise(q * 0.6 + vec3(19.1, -uCloudTime, 7.3)),
    snoise(q * 0.6 + vec3(-5.7, 3.1, uCloudTime + 11.0)));
  q += w * 0.33;
  // Large weather systems modulate where clouds can form.
  float systems = snoise(q * 0.42 + vec3(3.3, uCloudTime * 0.5, -1.7));
  // Un-normalised fBm: dropping octaves (e.g. for shadows) just removes detail, not coverage.
  vec3 fp = q * vec3(1.35, 2.0, 1.35);
  float n = 0.0;
  float nSmooth = 0.0;
  float amp = 0.5;
  int total = octaves + int(ceil(extra));
  for (int i = 0; i < 8; i++) {
    if (i >= total) break;
    float w = i < octaves ? 1.0 : clamp(extra - float(i - octaves), 0.0, 1.0);
    n += amp * w * snoise(fp);
    if (i == 1) nSmooth = n;
    fp = fp * 2.03 + vec3(17.3, -9.1, 4.7);
    amp *= 0.5;
  }
  if (octaves < 2) nSmooth = n;
  n /= 0.96875;
  nSmooth /= 0.96875;
  float lat = asin(clamp(p.y, -1.0, 1.0));
  float base = 0.5 + systems * 0.16 + 0.08 * cos(lat * 6.0) + eye + (uCloudCoverage - 0.5) * 0.85 - 0.045;
  return vec2(smoothstep(0.55, 0.67, n * 0.5 + base), smoothstep(0.5, 0.72, nSmooth * 0.5 + base));
}

float cloudField(vec3 p, int octaves) {
  return cloudFieldDual(p, octaves, 0.0).x;
}

#ifndef VERTEX_STAGE
// Face normal from screen-space derivatives, robust for (nearly) edge-on triangles.
vec3 faceNormal(vec3 worldPos, vec3 fallback) {
  vec3 c = cross(dFdx(worldPos), dFdy(worldPos));
  float len = length(c);
  if (len < 1e-12) return fallback;
  c /= len;
  return dot(c, fallback) < 0.0 ? -c : c;
}

#endif

float cloudShadow(vec3 p) {
#if CLOUD_SHADOWS == 0
  return 1.0;
#else
  if (uCloudShadow <= 0.001 || uCloudCoverage <= 0.001) return 1.0;
  vec2 t = raySphere(p, uSunDir, uPlanetCenter, uCloudRadius);
  if (t.y <= 0.0) return 1.0;
  vec3 hit = p + uSunDir * t.y;
  vec3 local = normalize((uCloudInvMatrix * vec4(hit, 1.0)).xyz);
  return 1.0 - cloudField(local, SHADOW_OCTAVES) * uCloudShadow * uCloudOpacity;
#endif
}

#ifndef VERTEX_STAGE
// Bump mapping without tangents (Mikkelsen 2010), height in world units.
vec3 perturbNormal(vec3 pos, vec3 n, float height) {
  vec3 dpdx = dFdx(pos);
  vec3 dpdy = dFdy(pos);
  vec3 r1 = cross(dpdy, n);
  vec3 r2 = cross(n, dpdx);
  float det = dot(dpdx, r1);
  float dhx = dFdx(height);
  float dhy = dFdy(height);
  vec3 grad = sign(det) * (dhx * r1 + dhy * r2);
  return normalize(abs(det) * n - grad);
}
#endif
`;
