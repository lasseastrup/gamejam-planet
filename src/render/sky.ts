/** Deep space, or something very like it. Painted once onto a cube at start-up. */
import * as T from 'three'
import { Rng } from '../tinyplanet/core/rng'
import { NOISE_GLSL } from '../tinyplanet/render/shaders/noise'

/** Pole of the bright band across the sky. */
export const seamPole = new T.Vector3(-0.42, 0.86, 0.3).normalize()

const PAINT = /* glsl */ `
${NOISE_GLSL}
uniform mat3 uFace;
uniform vec3 uPole;
varying vec2 vUv;
float gasNoise(vec3 p, int n) { float s = 0.0, a = 0.5; for (int i = 0; i < 8; i++) { if (i >= n) break; s += a * snoise(p); p = p * 2.03 + 11.7; a *= 0.52; } return s; }
float ridge(vec3 p, int n) { float s = 0.0, a = 0.5; for (int i = 0; i < 8; i++) { if (i >= n) break; float v = 1.0 - abs(snoise(p)); s += a * v * v; p = p * 2.1 + 5.3; a *= 0.5; } return s; }
float h13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
void main() {
  vec3 d = normalize(uFace * vec3(vUv * 2.0 - 1.0, 1.0));
  vec3 q = d * 1.6;
  vec3 warp = vec3(gasNoise(q + 3.1, 5), gasNoise(q + 17.7, 5), gasNoise(q - 9.2, 5));
  vec3 w = d * 1.9 + warp * 1.15;
  float band = dot(d, uPole) + warp.x * 0.13 + warp.y * 0.05;
  float river = exp(-band * band * 13.0);
  float core = exp(-band * band * 70.0);
  float gas = smoothstep(-0.25, 0.85, gasNoise(w * 1.3, 7));
  float gas2 = smoothstep(-0.15, 0.9, gasNoise(w * 1.05 + 21.0, 7));
  float wisps = ridge(w * 1.7 + 4.0, 6);
  float dust = smoothstep(0.44, 0.8, ridge(w * 2.3 - 7.0, 6)) * exp(-band * band * 36.0);

  vec3 col = mix(vec3(0.0035, 0.0065, 0.020), vec3(0.012, 0.007, 0.030), smoothstep(-0.7, 0.7, d.y + warp.z * 0.4));
  vec3 blue = vec3(0.025, 0.085, 0.26), teal = vec3(0.02, 0.19, 0.22), rose = vec3(0.30, 0.045, 0.17), gold = vec3(0.42, 0.21, 0.075), violet = vec3(0.12, 0.05, 0.30);
  float where = snoise(d * 1.1 + 2.0) * 0.5 + 0.5;
  vec3 cloud = mix(mix(blue, violet, smoothstep(0.25, 0.7, where)), rose, smoothstep(0.55, 0.95, where) * 0.85);
  cloud = mix(cloud, teal, smoothstep(0.45, 0.05, where) * 0.7);
  col += cloud * (river * 0.95 + 0.10) * gas * (0.55 + 0.9 * wisps);
  col += teal * pow(gas2, 3.0) * 0.55 * (0.25 + river);
  col += gold * core * (0.18 + 0.75 * gas) * (0.4 + wisps * 0.8) * 0.62;
  col += rose * pow(max(gas * gas2, 0.0), 3.0) * 1.3;
  col *= 1.0 - dust * 0.86;

  // Star dust, thickest along the band. Each speck may hang over into the boxes next door, or some would have a bite taken out.
  float crowd = 0.10 + river * 0.9;
  for (int i = 0; i < 3; i++) {
    float f = 90.0 + float(i) * 95.0;
    vec3 p = d * f, corner = floor(p - 0.5);
    for (int j = 0; j < 8; j++) {
      vec3 c = corner + vec3(j & 1, (j >> 1) & 1, j >> 2);
      float r = h13(c + float(i) * 13.0) - 1.0 + 0.12 * crowd;
      if (r < 0.0) continue;
      vec3 o = c + vec3(h13(c + 1.7), h13(c + 4.1), h13(c + 8.3));
      if (abs(length(o) - f) > 0.35) continue;
      float l = length(cross(p, normalize(o)));
      float m = pow(h13(c + 6.6), 5.0);
      col += mix(vec3(0.65, 0.78, 1.0), vec3(1.0, 0.86, 0.66), h13(c + 2.9)) * exp(-l * l * 78.0 / (1.0 + float(i)))
        * (0.10 + 1.1 * m) * (2.0 - 0.5 * float(i)) * (1.0 - dust * 0.8) * smoothstep(0.0, 0.004, r);
    }
  }
  gl_FragColor = vec4(col, 1.0);
}`

const FACES: [number[], number[], number[]][] = [
  // right, up, forward per cube face, in GL order
  [[0, 0, -1], [0, -1, 0], [1, 0, 0]],
  [[0, 0, 1], [0, -1, 0], [-1, 0, 0]],
  [[1, 0, 0], [0, 0, 1], [0, 1, 0]],
  [[1, 0, 0], [0, 0, -1], [0, -1, 0]],
  [[1, 0, 0], [0, -1, 0], [0, 0, 1]],
  [[-1, 0, 0], [0, -1, 0], [0, 0, -1]],
] // prettier-ignore

/** Paint the sky. Returns a cube texture in linear light. */
export function paintSky(renderer: T.WebGLRenderer, size: number): T.CubeTexture {
  const target = new T.WebGLCubeRenderTarget(Math.min(size, renderer.capabilities.maxCubemapSize), {
    type: T.HalfFloatType,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
    magFilter: T.LinearFilter,
    // Nothing is in front of anything. Without saying so, this costs half as much again.
    depthBuffer: false,
  })
  const material = new T.ShaderMaterial({
    vertexShader:
      'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: PAINT,
    uniforms: { uFace: { value: new T.Matrix3() }, uPole: { value: seamPole } },
    depthTest: false,
  })
  const tri = new T.Mesh(
    new T.BufferGeometry().setAttribute(
      'position',
      new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
    ),
    material,
  )
  tri.frustumCulled = false
  const scene = new T.Scene().add(tri)
  const cam = new T.Camera()
  const before = renderer.getRenderTarget()
  FACES.forEach(([r, u, f], i) => {
    material.uniforms.uFace.value.set(r[0], u[0], f[0], r[1], u[1], f[1], r[2], u[2], f[2])
    renderer.setRenderTarget(target, i)
    renderer.render(scene, cam)
  })
  renderer.setRenderTarget(before)
  material.dispose()
  tri.geometry.dispose()
  return target.texture
}

/** Bright stars: little holes that twinkle. */
export function starField(radius: number, count: number) {
  const rng = new Rng(4000017)
  const pos = new Float32Array(count * 3),
    mag = new Float32Array(count * 2),
    col = new Float32Array(count * 3)
  const c = new T.Color()
  const v = new T.Vector3()
  for (let i = 0; i < count; i++) {
    v.set(...rng.unitVector())
    // Crowd towards the seam.
    if (rng.next() < 0.45)
      v.addScaledVector(seamPole, -v.dot(seamPole) * (0.75 + rng.next() * 0.3)).normalize()
    v.multiplyScalar(radius).toArray(pos, i * 3)
    mag[i * 2] = Math.pow(rng.next(), 7)
    mag[i * 2 + 1] = rng.next() * 100
    const t = rng.next()
    c.setHSL(t < 0.55 ? 0.6 : t < 0.8 ? 0.11 : 0.04, 0.25 + rng.next() * 0.5, 0.82)
    c.toArray(col, i * 3)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(pos, 3))
  g.setAttribute('mag', new T.BufferAttribute(mag, 2))
  g.setAttribute('color', new T.BufferAttribute(col, 3))
  const m = new T.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPx: { value: 1 },
      uOn: { value: 1 },
      uStick: { value: 0 },
      uOpen: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute vec2 mag; attribute vec3 color; attribute vec3 cloth; uniform float uTime, uPx, uOn, uStick, uOpen; varying vec3 vC; varying float vM;
      void main() {
        vec4 mv = modelViewMatrix * vec4(mix(position, cloth, uStick), 1.0);
        gl_Position = projectionMatrix * mv;
        float tw = 0.75 + 0.25 * sin(uTime * (1.0 + 3.0 * fract(mag.y)) + mag.y);
        vM = mag.x;
        vC = color * (0.35 + 4.2 * mag.x) * tw * uOn;
        // There is no cloth where the way out is.
        vC *= 1.0 - uOpen * smoothstep(120.0, 158.0, cloth.y);
        gl_PointSize = uPx * (1.5 + 5.5 * mag.x);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vC; varying float vM;
      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float d = dot(p, p);
        float core = exp(-d * 7.0);
        float cross_ = (exp(-abs(p.x) * 16.0) + exp(-abs(p.y) * 16.0)) * exp(-d * 2.6) * smoothstep(0.25, 0.8, vM) * 0.35;
        gl_FragColor = vec4(vC * (core + cross_), 1.0);
      }`,
    blending: T.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  })
  const points = new T.Points(g, m)
  points.frustumCulled = false
  points.renderOrder = -8
  return points as T.Points<T.BufferGeometry, T.ShaderMaterial>
}
