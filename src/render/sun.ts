/** Aurora. She is asleep, and something is wrong with the light. */
import * as T from 'three'
import { NOISE_GLSL } from '../tinyplanet/render/shaders/noise'

export const SUN_RADIUS = 4.6

const VERT = /* glsl */ `
varying vec3 vP; varying vec3 vW;
void main() { vP = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`

export class Sun extends T.Group {
  readonly u = {
    uTime: { value: 0 },
    /** 0 = as dim as we found her, 1 = full morning. */
    uAwake: { value: 0 },
    uEyes: { value: 0 },
    uSmile: { value: 0.35 },
    uSing: { value: 0 },
    /** Her face looks this way. */
    uFaceInv: { value: new T.Matrix3() },
    uFaceOn: { value: 0 },
  }
  readonly core: T.Mesh
  private corona: T.Mesh
  /** Holds her face and whatever has landed on it. */
  readonly face = new T.Group()

  constructor() {
    super()
    this.core = new T.Mesh(
      new T.SphereGeometry(SUN_RADIUS, 96, 64),
      new T.ShaderMaterial({
        uniforms: this.u,
        vertexShader: VERT,
        fragmentShader: /* glsl */ `
          ${NOISE_GLSL}
          varying vec3 vP; varying vec3 vW;
          uniform float uTime, uAwake, uEyes, uSmile, uSing, uFaceOn; uniform mat3 uFaceInv;
          float line(float d, float w) { float a = fwidth(d); return 1.0 - smoothstep(w - a, w + a, abs(d)); }
          void main() {
            vec3 n = normalize(vP);
            vec3 V = normalize(cameraPosition - vW);
            float mu = max(dot(normalize(vW), V), 0.0);
            vec3 q = n * 3.2;
            float t = uTime * 0.05;
            float w1 = snoise(q * 0.9 + vec3(t, 0.0, -t));
            float cells = snoise(q * 2.6 + w1 * 0.9 + vec3(0.0, t * 1.7, 0.0));
            float fine = snoise(q * 7.5 + cells * 0.7 - t * 2.0);
            float fil = pow(1.0 - abs(snoise(q * 1.7 + w1 * 1.4 + t)), 4.0);
            float hot = 0.52 + 0.22 * cells + 0.12 * fine + 0.32 * fil;
            float limb = pow(mu, 0.55);
            vec3 low = mix(vec3(0.95, 0.20, 0.03), vec3(1.0, 0.42, 0.06), uAwake);
            vec3 high = mix(vec3(1.0, 0.62, 0.16), vec3(1.0, 0.90, 0.52), uAwake);
            vec3 col = mix(low, high, clamp(hot * (0.45 + 0.75 * limb), 0.0, 1.2));
            col *= mix(1.45, 5.2, uAwake) * (0.35 + 0.75 * limb);
            col += vec3(1.0, 0.35, 0.08) * pow(1.0 - mu, 3.0) * mix(1.2, 3.0, uAwake);
            if (uFaceOn > 0.0) {
              vec3 f = uFaceInv * n;
              if (f.z > 0.0) {
                vec2 p = vec2(f.x, f.y) / (0.35 + 0.65 * f.z);
                float ink = 0.0;
                vec2 e = vec2(abs(p.x) - 0.40, p.y - 0.10);
                // Shut: a downward curve with lashes. Open: warm discs.
                float shut = line(e.y + e.x * e.x * 1.6 - 0.02, 0.020) * step(abs(e.x), 0.17);
                for (int i = -2; i <= 2; i++) {
                  float x = float(i) * 0.072; vec2 b = e - vec2(x, 0.02 - x * x * 1.6);
                  vec2 dir = normalize(vec2(x * 3.0, -1.0)); float al = dot(b, dir);
                  shut = max(shut, line(dot(b, vec2(-dir.y, dir.x)), 0.012) * step(0.0, al) * step(al, 0.075));
                }
                float r = length(e * vec2(1.0, 0.92));
                float open = 1.0 - smoothstep(0.125, 0.140, r);
                float shine = 1.0 - smoothstep(0.035, 0.045, length(e - vec2(-0.035, 0.045)));
                ink = mix(shut, open * (1.0 - shine), smoothstep(0.35, 0.65, uEyes));
                float my = p.y + 0.20 + uSmile * (0.09 - p.x * p.x * 1.1);
                float mouth = line(my, 0.020) * step(abs(p.x), 0.24);
                float sing = 1.0 - smoothstep(0.98, 1.05, length(vec2(p.x / (0.10 + 0.04 * uSing), (p.y + 0.25) / max(0.02, 0.15 * uSing))));
                ink = max(ink, mix(mouth, sing, smoothstep(0.05, 0.25, uSing)));
                vec2 ck = vec2(abs(p.x) - 0.58, p.y + 0.12);
                col = mix(col, col * vec3(1.0, 0.45, 0.30), exp(-dot(ck, ck) * 60.0) * 0.6 * uFaceOn);
                col = mix(col, vec3(0.36, 0.06, 0.01) * mix(1.0, 1.6, uAwake), ink * uFaceOn);
              }
            }
            gl_FragColor = vec4(col, 1.0);
          }`,
      }),
    )
    this.corona = new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        uniforms: this.u,
        vertexShader: /* glsl */ `
          varying vec2 vQ;
          uniform float uAwake;
          void main() {
            vQ = position.xy;
            float R = ${SUN_RADIUS.toFixed(2)} * mix(5.0, 9.0, uAwake);
            vec4 mv = viewMatrix * vec4(modelMatrix[3].xyz, 1.0);
            // Face the camera and sit just behind the disc.
            vec3 c = mv.xyz; vec3 f = normalize(-c);
            vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0), f)); vec3 u = cross(f, r);
            gl_Position = projectionMatrix * vec4(c + (r * position.x + u * position.y) * R, 1.0);
            vQ *= R / ${SUN_RADIUS.toFixed(2)};
          }`,
        fragmentShader: /* glsl */ `
          ${NOISE_GLSL}
          varying vec2 vQ; uniform float uTime, uAwake;
          void main() {
            float r = length(vQ);
            if (r < 0.96) discard;
            vec2 d = vQ / r;
            float h = r - 1.0;
            float t = uTime * 0.12;
            float s = snoise(vec3(d * 2.2, t * 0.7 - h * 0.5)) * 0.5 + 0.5;
            float fine = snoise(vec3(d * 9.0, t - h * 1.3)) * 0.5 + 0.5;
            float ray = pow(s, 2.0) * (0.55 + 0.9 * pow(fine, 2.0));
            float flame = exp(-h * mix(9.0, 4.4, ray)) * (0.5 + 0.9 * fine);
            float halo = exp(-h * 2.1) * 0.34 + exp(-h * 0.75) * 0.085;
            float streams = ray * exp(-h * 0.95) * 0.42;
            float edge = 1.0 - smoothstep(0.55, 1.0, r / mix(5.0, 9.0, uAwake));
            vec3 c = mix(vec3(1.0, 0.36, 0.08), vec3(1.0, 0.66, 0.26), uAwake);
            vec3 col = (vec3(1.0, 0.62, 0.26) * flame * 1.7 + c * (halo + streams)) * edge * mix(0.62, 1.9, uAwake);
            gl_FragColor = vec4(col, 1.0);
          }`,
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
        side: T.DoubleSide,
      }),
    )
    this.corona.frustumCulled = false
    this.corona.renderOrder = -5
    this.add(this.core, this.corona, this.face)
  }

  update(time: number) {
    this.u.uTime.value = time
    this.face.updateWorldMatrix(true, false)
    this.u.uFaceInv.value.setFromMatrix4(this.face.matrixWorld).transpose()
  }
}
