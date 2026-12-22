/** A glass marble. She has not said anything yet. */
import * as T from 'three'
import type { Trinket } from '../play/hand'

export class Marble implements Trinket {
  readonly id = 'marble'
  readonly title = 'Friend'
  readonly position = new T.Vector3()
  readonly living = { size: 3.5 }
  readonly mesh: T.Mesh<T.SphereGeometry, T.ShaderMaterial>
  /** Which way she has rolled. */
  readonly turn = new T.Quaternion()
  tap?: () => void
  private last = new T.Vector3(NaN, 0, 0)

  constructor(sky: T.CubeTexture) {
    this.mesh = new T.Mesh(
      new T.SphereGeometry(1, 96, 64),
      new T.ShaderMaterial({
        name: 'Marble',
        uniforms: {
          uSky: { value: sky },
          uCentre: { value: this.position },
          uR: { value: this.living.size },
          uIn: { value: new T.Matrix3() },
          uDay: { value: 1 },
        },
        vertexShader:
          'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: /* glsl */ `
          uniform samplerCube uSky; uniform vec3 uCentre; uniform float uR, uDay; uniform mat3 uIn; varying vec3 vW;
          vec3 room(vec3 d) { return textureCube(uSky, d).rgb * vec3(1.25, 1.2, 1.5) + vec3(0.02, 0.03, 0.09); }
          void main() {
            vec3 V = normalize(vW - cameraPosition), N = normalize(vW - uCentre);
            vec3 S = normalize(-uCentre), H = normalize(S - V);
            vec3 q = uIn * N, dir = uIn * refract(V, N, 1.0 / 1.48), sun = uIn * S;
            float far = max(-2.0 * dot(q, dir), 0.0);
            float jitter = fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584))));
            vec3 col = vec3(0.0);
            float seen = 1.0;
            const float STEPS = 40.0;
            for (float i = 0.0; i < STEPS; i++) {
              vec3 p = q + dir * far * (i + jitter) / STEPS;
              // Three ribbons, twisted once by somebody with very steady hands.
              float a = p.y * 2.5 + 0.35 * sin(p.y * 4.0);
              vec2 c = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.xz;
              float r = length(c), th = atan(c.y, c.x);
              float leaf = abs(sin(th * 1.5)) * r;
              float on = smoothstep(0.085, 0.02, leaf) * smoothstep(0.64, 0.50, r) * smoothstep(0.92, 0.66, abs(p.y));
              float side = mod(floor((th + 3.14159) / 2.0944 + 0.5), 3.0);
              vec3 ink = side < 0.5 ? vec3(1.0, 0.24, 0.10) : side < 1.5 ? vec3(0.10, 0.62, 0.95) : vec3(1.0, 0.72, 0.08);
              ink = mix(ink, vec3(1.0, 0.95, 0.86), smoothstep(0.38, 0.56, r) * 0.8);
              // Seeds: very small bubbles that were in a hurry.
              vec3 g = p * 4.3 + 7.0; vec3 id = floor(g), f = fract(g) - 0.5;
              float h = fract(sin(dot(id, vec3(12.9, 78.2, 37.7))) * 43758.5);
              float seed = step(0.86, h) * smoothstep(0.10 + 0.05 * h, 0.05, length(f - 0.28 * vec3(sin(h * 40.0), cos(h * 70.0), sin(h * 90.0))));
              float light = 0.35 + 0.85 * smoothstep(-0.6, 1.0, dot(p, sun) + 0.35);
              float k = clamp(on * 0.55 + seed * 0.22, 0.0, 1.0);
              col += seen * k * mix(ink, vec3(1.0), seed * 0.7) * light * uDay;
              seen *= 1.0 - k;
            }
            // What is behind her, upside down.
            vec3 end = normalize(q + dir * far);
            vec3 away = refract(dir, -end, 1.48);
            if (dot(away, away) < 0.01) away = reflect(dir, -end);
            col += seen * room(transpose(uIn) * away) * vec3(0.72, 0.94, 0.86);
            // The light goes in on one side and collects on the other.
            float focus = pow(max(dot(N, -S), 0.0), 5.0);
            col += vec3(1.0, 0.86, 0.55) * focus * 1.1 * (0.4 + 0.6 * seen) * uDay;
            float f = 0.04 + 0.96 * pow(1.0 - max(dot(-V, N), 0.0), 5.0);
            vec3 R = reflect(V, N);
            col = mix(col, room(R) * 1.4 + vec3(1.0, 0.72, 0.4) * pow(max(dot(R, S), 0.0), 24.0) * uDay, f);
            col += vec3(1.0, 0.93, 0.8) * (pow(max(dot(N, H), 0.0), 900.0) * 7.0 + pow(max(dot(N, H), 0.0), 60.0) * 0.22) * uDay;
            vec3 rv = (viewMatrix * vec4(R, 0.0)).xyz;
            vec2 w = abs(rv.xy - vec2(-0.42, 0.55)) - vec2(0.13, 0.09);
            col += vec3(0.8, 0.9, 1.0) * (1.0 - smoothstep(0.0, 0.05, max(w.x, w.y))) * step(0.0, rv.z + 0.5) * 0.4;
            gl_FragColor = vec4(col, 1.0);
          }`,
      }),
    )
    this.mesh.name = 'marble'
    this.mesh.scale.setScalar(this.living.size)
  }
  get hidden() {
    return !this.mesh.visible
  }

  /** Rolls, because that is what they do. */
  update(dt: number, time: number) {
    const p = this.position
    if (!Number.isNaN(this.last.x)) {
      step.copy(p).sub(this.last)
      const far = step.length()
      if (far > 1e-4 && far < 6)
        this.turn.premultiply(q.setFromAxisAngle(axis.set(step.z, 0, -step.x).normalize(), far / 3.5))
    }
    this.last.copy(p)
    this.turn.premultiply(q.setFromAxisAngle(axis.set(0.2, 1, 0.1).normalize(), dt * 0.12))
    this.mesh.position.copy(p)
    this.mesh.position.y += 0.25 * Math.sin(time * 0.8)
    m4.makeRotationFromQuaternion(q.copy(this.turn).invert())
    ;(this.mesh.material.uniforms.uIn.value as T.Matrix3).setFromMatrix4(m4)
  }
}
const step = new T.Vector3(),
  axis = new T.Vector3(),
  q = new T.Quaternion(),
  m4 = new T.Matrix4()
