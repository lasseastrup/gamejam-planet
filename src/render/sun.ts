/** Aurora. She is asleep, and something is wrong with the light. */
import * as T from 'three'
import { lerp, smooth } from '../core/util'
import { NOISE_GLSL } from '../tinyplanet/render/shaders/noise'
import type { Aurora } from './aurora'
import type { Button } from './button'

export const SUN_RADIUS = 4.6

const VERT = /* glsl */ `
varying vec3 vP; varying vec3 vW;
void main() { vP = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`

export class Sun extends T.Group {
  readonly u = {
    uTime: { value: 0 },
    /** 0 = as dim as we found her, 1 = full morning. */
    uAwake: { value: 0 },
    uBlaze: { value: 1 },
  }
  readonly core: T.Mesh
  private corona: T.Mesh
  /** All of her, once there is any chance of seeing her from the front. */
  her: Aurora | null = null
  button: Button | null = null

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
          uniform float uTime, uAwake;
          void main() {
            vec3 n = normalize(vP);
            vec3 V = normalize(cameraPosition - vW);
            float mu = max(dot(normalize(vW), V), 0.0);
            float t = uTime * 0.05;
            float wake = smoothstep(0.24, 1.0, uAwake);
            // Stirred, not shaken: the pattern is pushed about by a slower one.
            vec3 q = n * 2.3;
            vec3 w = vec3(snoise(q + vec3(0.0, t, 3.1)), snoise(q * 1.1 + vec3(5.2, -t, 1.3)), snoise(q * 0.9 + vec3(1.7, 9.2, t)));
            float drift = snoise(q * 0.8 + w * 0.6 + t * 0.6);
            float vein = 1.0 - abs(snoise(q * 1.7 + w * 1.1 - t));
            float thread = 1.0 - abs(snoise(q * 4.6 + w * 1.9 + t * 1.6));
            float grain = snoise(q * 13.0 + w * 2.0 - t * 5.0);
            // She breathes, very slowly, and glows a little brighter when she does.
            float breath = 0.5 + 0.5 * sin(uTime * 0.85 + drift * 0.9);
            float hot = 0.30 + 0.20 * drift + 0.34 * pow(vein, 3.0) + 0.26 * pow(thread, 4.0) + 0.05 * grain;
            hot += mix(0.10 * breath - 0.01, 0.20, wake);
            // The middle of her is nearer, and hotter.
            float limb = pow(mu, 0.62);
            hot *= 0.50 + 0.72 * limb;
            vec3 ember = mix(vec3(0.13, 0.008, 0.003), vec3(0.88, 0.120, 0.005), smoothstep(0.08, 0.46, hot));
            ember = mix(ember, vec3(1.75, 0.52, 0.045), smoothstep(0.40, 0.72, hot));
            ember = mix(ember, vec3(3.30, 1.75, 0.42), smoothstep(0.68, 1.0, hot));
            vec3 day = mix(vec3(2.5, 0.86, 0.02), vec3(4.7, 3.8, 0.50), smoothstep(0.15, 0.95, hot));
            vec3 col = mix(ember, day, wake);
            // Her edges are the part that is still on fire.
            col += vec3(2.1, 0.46, 0.03) * pow(1.0 - mu, 3.6) * mix(0.8, 1.6, wake);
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
          varying vec2 vQ; uniform float uTime, uAwake, uBlaze;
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
            vec3 col = (vec3(1.0, 0.62, 0.26) * flame * 1.7 + c * (halo + streams)) * edge * mix(0.62, 1.9, uAwake) * uBlaze;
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
    this.add(this.core, this.corona)
  }

  /** How much of her is too bright to look at. */
  blaze = 1
  /** From now on there is somebody in there. */
  rouse(her: Aurora, button: Button) {
    this.her = her
    this.button = button
  }
  update(time: number, dt: number, eye: T.Vector3) {
    this.u.uTime.value = time
    this.u.uBlaze.value = this.blaze
    const her = this.her
    this.core.visible = !her?.view.root.visible
    if (!her || this.core.visible) return
    her.radius = SUN_RADIUS * this.scale.x
    her.awake = this.u.uAwake.value
    // From further away than you could sensibly look at her, she is mostly light. Not in daylight, though.
    const far = her.glare < 1 ? 0 : smooth(4.2, 7.5, eye.distanceTo(this.position) / her.radius)
    her.u.uGlare.value = Math.max(her.glare, lerp(1, 1 + (0.55 + 1.1 * her.awake) * this.blaze, far))
    her.update(time, dt)
    this.button?.update(dt, time, her)
  }
}
