/** For when it gets dark. */
import * as T from 'three'
import { hash, lerp, smooth } from '../core/util'
import type { BigLight } from './big'
import { wall } from './pocket'
import { seamPole } from './sky'

function starGeometry() {
  const s = new T.Shape()
  for (let i = 0; i <= 80; i++) {
    const a = (i / 80) * Math.PI * 2
    // Five points, all of them blunt: these are for children.
    const c = Math.cos(a * 5) * 0.5 + 0.5
    const r = lerp(0.52, 1, c ** 1.6)
    if (i) s.lineTo(Math.sin(a) * r, Math.cos(a) * r)
    else s.moveTo(Math.sin(a) * r, Math.cos(a) * r)
  }
  const g = new T.ExtrudeGeometry(s, {
    depth: 0.1,
    bevelEnabled: true,
    bevelThickness: 0.09,
    bevelSize: 0.09,
    bevelOffset: -0.09,
    bevelSegments: 4,
  })
  g.deleteAttribute('uv')
  return g
}

export class GlowStars {
  readonly mesh: T.InstancedMesh<T.BufferGeometry, T.ShaderMaterial>
  readonly at: T.Vector3[] = []
  /** When each of them was stuck on; less than nothing if it has not been yet. */
  private readonly born: Float32Array
  private readonly attribute: T.InstancedBufferAttribute
  time = 0

  constructor(light: BigLight) {
    const n = 64
    const g = starGeometry()
    this.born = new Float32Array(n).fill(1e6)
    this.attribute = new T.InstancedBufferAttribute(this.born, 1).setUsage(T.DynamicDrawUsage)
    g.setAttribute('aBorn', this.attribute)
    this.mesh = new T.InstancedMesh(
      g,
      new T.ShaderMaterial({
        name: 'Glow stars',
        uniforms: { ...light, uNow: { value: 0 }, uGlow: { value: 0 } },
        vertexShader: /* glsl */ `
          attribute float aBorn; uniform float uNow; varying vec3 vN, vW; varying float vNew;
          void main() {
            float t = uNow - aBorn;
            float k = t < 0.0 ? 0.0 : 1.0 + 0.7 * exp(-t * 7.0) * cos(t * 26.0);
            vNew = t < 0.0 ? 0.0 : exp(-t * 2.5);
            mat4 m = modelMatrix * instanceMatrix;
            vec4 w = m * vec4(position * k, 1.0);
            vW = w.xyz; vN = normalize(mat3(m) * normal);
            gl_Position = projectionMatrix * viewMatrix * w;
          }`,
        fragmentShader: /* glsl */ `
          uniform vec2 uSun; uniform vec3 uSunTint, uSkyTint, uKeyTint; uniform float uGlow; varying vec3 vN, vW; varying float vNew;
          void main() {
            vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
            float d = length(vW);
            vec3 S = -vW / d;
            vec3 sun = uSunTint * uSun.x / (1.0 + d * d / (uSun.y * uSun.y));
            vec3 base = vec3(0.62, 0.74, 0.46);
            float gloss = pow(max(dot(N, normalize(S + V)), 0.0), 60.0) * 0.5;
            vec3 col = base * (sun * (0.35 + 0.65 * max(dot(N, S), 0.0)) + uSkyTint * 0.8 + uKeyTint * 0.3) * 0.62 + sun * gloss;
            col += vec3(0.30, 1.0, 0.42) * (uGlow * (0.75 + 0.25 * N.z * N.z) + vNew * 0.5);
            gl_FragColor = vec4(col, 1.0);
          }`,
      }),
      n,
    )
    this.mesh.frustumCulled = false
    const m = new T.Matrix4(),
      z = new T.Vector3(),
      x = new T.Vector3(),
      y = new T.Vector3()
    // Up at the back, more or less evenly, by somebody who got a bit carried away.
    for (let i = 0, k = 0; k < n && i < 4000; i++) {
      const a = lerp(-1.25, 1.25, hash(i + 0.17)),
        up = lerp(0.12, 0.92, hash(i + 0.53) ** 0.9)
      const dir = new T.Vector3(Math.sin(a) * Math.cos(up), Math.sin(up), -Math.cos(a) * Math.cos(up))
      // They will not stick to a seam.
      if (Math.abs(dir.dot(seamPole)) < 0.08) continue
      const p = dir.clone().multiplyScalar(wall(dir) * 0.955)
      // Not on the label. It might be important.
      if (Math.abs(p.x - 38) < 46 && p.y > 8 && p.y < 82 && p.z < -100) continue
      if (Math.abs(p.x + 56) < 36 && p.y > 14 && p.y < 82) continue
      if (this.at.some((o) => o.distanceTo(p) < 15)) continue
      z.copy(p).multiplyScalar(-1).normalize()
      x.set(z.z, 0, -z.x).normalize()
      y.crossVectors(z, x)
      const t = (hash(i + 0.9) - 0.5) * 1.1,
        r = 2 + 2.6 * hash(i + 0.77) ** 1.5
      m.makeBasis(x, y, z)
        .multiply(new T.Matrix4().makeRotationZ(t))
        .scale(new T.Vector3(r, r, r))
        .setPosition(p)
      this.mesh.setMatrixAt(k++, m)
      this.at.push(p)
      this.mesh.count = k
    }
  }
  /** Stuck. */
  stick(i: number) {
    this.born[i] = this.time
    this.attribute.needsUpdate = true
  }
  /** They have been here a while. */
  all() {
    this.born.fill(-99)
    this.attribute.needsUpdate = true
  }
  /** `dark` is how much there is to glow in. */
  update(dt: number, dark: number) {
    this.time += dt
    const u = this.mesh.material.uniforms
    u.uNow.value = this.time
    u.uGlow.value = lerp(u.uGlow.value, 0.05 + 1.15 * smooth(0, 1, dark), 1 - Math.exp(-dt * 2))
  }
}
