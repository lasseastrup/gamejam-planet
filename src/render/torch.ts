/** What you can see by the light of one very small lamp. */
import * as T from 'three'
import type { BigLight } from './big'

const BOX = 9

export class Torch {
  readonly group = new T.Group()
  private grit: T.Points<T.BufferGeometry, T.ShaderMaterial>
  private cone: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  private on = { value: 0 }

  constructor(
    readonly light: BigLight,
    n = 1400,
  ) {
    const g = new T.BufferGeometry()
    const at = new Float32Array(n * 3),
      seed = new Float32Array(n)
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < 3; j++) at[i * 3 + j] = Math.random()
      seed[i] = Math.random()
    }
    g.setAttribute('position', new T.BufferAttribute(at, 3))
    g.setAttribute('seed', new T.BufferAttribute(seed, 1))
    const add = { transparent: true, depthWrite: false, blending: T.AdditiveBlending }
    this.grit = new T.Points(
      g,
      new T.ShaderMaterial({
        name: 'Grit',
        uniforms: { ...light, uPx: { value: 1000 }, uOn: this.on },
        vertexShader: /* glsl */ `
          attribute float seed; uniform float uTime, uPx, uLampReach; uniform vec4 uLamp, uPing; uniform vec3 uLampAim; uniform float uPinged; varying float vA;
          void main() {
            vec3 p = position + vec3(sin(uTime * 0.2 + seed * 40.0), cos(uTime * 0.17 + seed * 70.0), sin(uTime * 0.13 + seed * 90.0)) * 0.02;
            // The same dust, over and over, wherever the camera happens to be.
            vec3 w = cameraPosition + (fract(p - cameraPosition / ${BOX.toFixed(1)}) - 0.5) * ${BOX.toFixed(1)};
            vec4 mv = viewMatrix * vec4(w, 1.0);
            gl_Position = projectionMatrix * mv;
            vec3 d = w - uLamp.xyz; float r = length(d);
            float cone = smoothstep(0.35, 0.97, dot(d / r, uLampAim));
            float ring = exp(-pow((r - uPing.w) * 0.8, 2.0)) * uPinged;
            vA = (cone * 1.5 / (1.0 + r * r * 0.12) + 0.05 / (1.0 + r * r * 0.5) + ring * 0.9) * smoothstep(${(BOX * 0.5).toFixed(1)}, ${(BOX * 0.36).toFixed(1)}, length(w - cameraPosition)) * smoothstep(0.05, 0.4, -mv.z);
            gl_PointSize = clamp((0.006 + 0.014 * seed * seed) * uPx / -mv.z, 1.0, 14.0);
          }`,
        fragmentShader:
          'uniform float uOn; varying float vA; void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float d = dot(q, q); if (d > 1.0) discard; gl_FragColor = vec4(vec3(0.75, 0.9, 1.0) * vA * (1.0 - d) * uOn, 1.0); }',
        ...add,
      }),
    )
    this.grit.frustumCulled = false
    this.grit.renderOrder = 4
    const cone = new T.CylinderGeometry(0.02, 1, 1, 40, 1, true).translate(0, -0.5, 0).rotateX(-Math.PI / 2)
    this.cone = new T.Mesh(
      cone,
      new T.ShaderMaterial({
        name: 'Torch',
        uniforms: { uOn: this.on },
        vertexShader:
          'varying vec3 vN, vP; varying float vZ; void main() { vZ = position.z; vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader:
          'uniform float uOn; varying vec3 vN, vP; varying float vZ; void main() { float e = pow(abs(dot(normalize(vN), normalize(cameraPosition - vP))), 1.4); gl_FragColor = vec4(vec3(0.7, 0.88, 1.0) * e * pow(1.0 - vZ, 2.2) * smoothstep(0.0, 0.03, vZ) * 0.16 * uOn, 1.0); }',
        side: T.DoubleSide,
        ...add,
      }),
    )
    this.cone.frustumCulled = false
    this.cone.renderOrder = 5
    this.group.add(this.grit, this.cone)
  }
  /** Hold it here, and point it there. */
  aim(at: T.Vector3, dir: T.Vector3, size: number, on: number, px: number) {
    this.on.value = on
    this.group.visible = on > 0.002
    this.grit.material.uniforms.uPx.value = px * 1.3
    this.cone.position.copy(at).addScaledVector(dir, size * 0.9)
    this.cone.quaternion.setFromUnitVectors(forward, dir)
    this.cone.scale.set(size * 9, size * 9, size * 30)
    const l = this.light
    l.uLamp.value.set(at.x, at.y, at.z, l.uLamp.value.w)
    l.uLampAim.value.copy(dir)
  }
  dispose() {
    for (const o of [this.grit, this.cone]) {
      o.geometry.dispose()
      o.material.dispose()
    }
  }
}
const forward = new T.Vector3(0, 0, 1)
