/** Hundreds of thousands of blades. Lit per blade, parted by the face, flattened by the saucer. */
import * as T from 'three'
import { COMMON_GLSL } from '../tinyplanet/render/shaders/common'
import { NOISE_GLSL } from '../tinyplanet/render/shaders/noise'
import { MOUTH_GLSL, WARP_GLSL } from '../tinyplanet/render/materials/terrain'
import type { PlanetView } from '../tinyplanet/render/PlanetView'
import type { QualityDefines } from '../tinyplanet/render/quality'
import type { Turf } from '../world/turf'

const VERT = /* glsl */ `
#define VERTEX_STAGE
${NOISE_GLSL}
${COMMON_GLSL}
${MOUTH_GLSL}
${WARP_GLSL}
attribute vec3 aPos;
attribute vec4 aNor;
attribute vec4 aCol;
uniform vec2 uBlade;      // width, height
uniform vec4 uPress;      // where the saucer hovers (planet space), how hard
uniform vec4 uGust;       // where the air is going, how fast
uniform sampler2D uRain;
uniform float uRainOn, uDry;
centroid varying vec3 vCol;
centroid varying float vTip;

void main() {
  vec3 n = normalize(aNor.xyz);
  float rnd = aNor.w;
  vec3 root = warpFace(aPos);
  vec3 dir = normalize(root);
  float tall = aCol.a;
  if (uRainOn > 0.5) {
    vec3 d0 = normalize(aPos);
    float rain = texture2D(uRain, vec2(atan(d0.x, d0.z) / (2.0 * PI) + 0.5, asin(clamp(d0.y, -1.0, 1.0)) / PI + 0.5)).r;
    tall *= mix(1.0 - uDry, 1.0, smoothstep(0.25, 0.7, rain + rnd * 0.12));
  }
  if (uMouth2.y > 0.5 && aPos.z > 0.0) {
    float lon = atan(dir.x, dir.z), lat = asin(clamp(dir.y, -1.0, 1.0));
    vec2 e = mouthEdges(lon);
    if (abs(mouthT(lon)) < 1.0 && lat > e.x - 0.004 && lat < e.y + 0.004) tall = 0.0;
  }
  vec3 wroot = (modelMatrix * vec4(root, 1.0)).xyz;
  float scale = length(modelMatrix[0].xyz);
  // Far away blades get wider and fewer pixels are wasted on them.
  float dist = distance(cameraPosition, wroot);
  float a = rnd * 6.2832 * 7.0;
  vec3 t1 = normalize(cross(n, abs(n.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
  vec3 t2 = cross(n, t1);
  // Three blades to a tuft: position.z says which.
  float b = a + position.z * 2.1;
  vec3 side = t1 * cos(b) + t2 * sin(b);
  vec3 lean = t1 * cos(b + 1.57) + t2 * sin(b + 1.57);
  float hgt = uBlade.y * tall * (0.75 + 0.5 * fract(rnd * 17.3 + position.z * 0.37));
  float y = position.y;
  // Wind travels over the hills in long waves.
  float gust = sin(dot(root, vec3(7.0, 3.0, 9.0)) - uTime * 1.9) * 0.6 + sin(dot(root, vec3(-13.0, 11.0, 5.0)) - uTime * 2.7) * 0.4;
  vec3 bend = lean * (0.22 + 0.25 * fract(rnd * 5.7)) + (t1 * 0.8 + t2 * 0.6) * gust * 0.22;
  vec3 rel = root - uPress.xyz;
  float pd = length(rel - n * dot(rel, n));
  float press = uPress.w * exp(-pd * pd * 240.0);
  bend += normalize(rel + 1e-4) * press * (1.6 + 0.5 * sin(uTime * 23.0 + pd * 90.0));
  if (uGust.w != 0.0) {
    vec3 gd = uGust.xyz - root;
    bend += normalize(gd - n * dot(gd, n) + 1e-5) * uGust.w * exp(-dot(gd, gd) * 1.1) * (1.5 + 0.3 * sin(uTime * 41.0 + rnd * 40.0));
  }
  float w = uBlade.x * (1.0 - y * y * 0.85) * step(0.001, tall) * clamp(dist * 0.42, 0.75, 3.0);
  vec3 p = root + side * position.x * w + (n * y + bend * y * y) * hgt / (1.0 + press * 0.9) - n * 0.002;
  vec4 wp = modelMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * viewMatrix * wp;
  vTip = y;

  // Light for the whole blade.
  vec3 N = normalize(mat3(modelMatrix) * n);
  vec3 up = normalize(wroot - uPlanetCenter);
  float sunDot = dot(up, uSunDir);
  float dayMask = smoothstep(-0.07, 0.12, sunDot);
  vec3 probe = wroot + N * uBlade.y * scale * 0.2;
  // Asked with "up", not with the slope: slopes turned away from the sun skip the shadow map, and blades
  // on them would catch light that the ground between them does not.
  vec3 sun = uSunColor * sunTransmittance(probe) * dayMask * sunShadowMap(probe, up) * moonShadow(probe);
  vec3 V = normalize(cameraPosition - wroot);
  float diff = 0.75 * max(dot(N, uSunDir), 0.0) + 0.25 * smoothstep(-0.5, 0.6, dot(N, uSunDir));
  float through = pow(max(dot(-V, uSunDir), 0.0), 3.0) * 0.7;
  vec3 base = pow(aCol.rgb, vec3(2.2));
  float shade = mix(0.55, 1.18, y);
  vCol = base * (sun * (diff * shade + through * y) + (skyLight(N, up, sunDot) + uAmbient * (0.15 + 0.85 * smoothstep(-0.25, 0.5, sunDot))) * mix(0.6, 1.1, y));
  vCol += sun * pow(max(dot(N, normalize(uSunDir + V)), 0.0), 12.0) * 0.05 * y;
  vCol += dawnLine(up, sunDot) * (0.25 + base) * (0.4 + 0.8 * y);
  if (uStaff > 0.001) vCol += vec3(1.0, 0.8, 0.42) * uStaff * 0.03;
}`

const FRAG = /* glsl */ `
// Blades are thinner than pixels: without this their edges are guesswork, and guess black.
centroid varying vec3 vCol; centroid varying float vTip;
void main() { gl_FragColor = vec4(max(vCol, vec3(0.0)), 1.0); }`

let blade: T.BufferGeometry | null = null
function bladeGeometry() {
  if (blade) return blade
  // Three curved blades of three triangles each.
  const v: number[] = []
  for (let k = 0; k < 3; k++)
    v.push(
      -0.5,
      0,
      k,
      0.5,
      0,
      k,
      0.42,
      0.55,
      k,
      -0.5,
      0,
      k,
      0.42,
      0.55,
      k,
      -0.42,
      0.55,
      k,
      -0.42,
      0.55,
      k,
      0.42,
      0.55,
      k,
      0,
      1,
      k,
    )
  blade = new T.BufferGeometry()
  blade.setAttribute('position', new T.Float32BufferAttribute(v, 3))
  return blade
}

export type Grass = T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>

export function grassMesh(turf: Turf, view: PlanetView, quality: QualityDefines, dry = false): Grass {
  const g = new T.InstancedBufferGeometry()
  g.setAttribute('position', bladeGeometry().getAttribute('position'))
  g.setAttribute('aPos', new T.InstancedBufferAttribute(turf.position, 3))
  g.setAttribute('aNor', new T.InstancedBufferAttribute(turf.normal, 4, true))
  g.setAttribute('aCol', new T.InstancedBufferAttribute(turf.colour, 4, true))
  g.instanceCount = turf.count
  const tu = view.terrainMat.uniforms
  const m = new T.ShaderMaterial({
    name: 'Grass',
    defines: { ...quality },
    uniforms: {
      ...view.uniforms,
      uMouth: tu.uMouth,
      uMouth2: tu.uMouth2,
      uNose: tu.uNose,
      uRain: tu.uRain,
      uRainOn: tu.uRainOn,
      uDry: { value: dry ? 1 : 0 },
      uBlade: { value: new T.Vector2(0.0042, 0.021) },
      uPress: { value: new T.Vector4(0, 0, 0, 0) },
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
    side: T.DoubleSide,
  })
  const mesh = new T.Mesh(g, m)
  mesh.frustumCulled = false
  mesh.name = 'Grass'
  return mesh
}
