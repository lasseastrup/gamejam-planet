/** A ring of stitches, where somebody used to hang. */
import * as T from 'three'

export class Mark extends T.Mesh<T.PlaneGeometry, T.ShaderMaterial> {
  readonly u: {
    uOn: { value: number }
    uFull: { value: number }
    uPulse: { value: number }
    uNo: { value: number }
    uTime: { value: number }
    uR: { value: number }
    uN: { value: number }
    uThick: { value: number }
  }
  constructor(readonly r: number) {
    const u = {
      uOn: { value: 0 },
      /** Somebody is home. */
      uFull: { value: 0 },
      /** A note goes by. */
      uPulse: { value: 0 },
      uNo: { value: 0 },
      uTime: { value: 0 },
      uR: { value: r },
      uN: { value: Math.round(r * 4.4) },
      uThick: { value: 0.085 + r * 0.016 },
    }
    super(
      new T.PlaneGeometry(r * 3.4, r * 3.4).rotateX(-Math.PI / 2),
      new T.ShaderMaterial({
        name: 'Mark',
        uniforms: u,
        vertexShader:
          'varying vec2 vQ; void main() { vQ = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: /* glsl */ `
          uniform float uOn, uFull, uPulse, uNo, uTime, uR, uN, uThick; varying vec2 vQ;
          void main() {
            float r = length(vQ), a = atan(vQ.y, vQ.x) + uTime * 0.05 * (1.0 + uFull * 2.0);
            float step_ = 6.28318 / uN;
            float along = (fract(a / step_) - 0.5) * step_ * uR;
            float off = r - uR - 0.12 * uNo * sin(a * 6.0 + uTime * 40.0);
            float len = step_ * uR * 0.27;
            float d = length(vec2(max(abs(along) - len, 0.0), off));
            float w = fwidth(r) * 1.1;
            float thread = smoothstep(uThick + w, uThick - w, d);
            // Two plies, twisted.
            float ply = 0.62 + 0.38 * sin((along * 1.0 + off * 1.7) * 5.0 / uThick * 0.3);
            float glow = exp(-abs(off) * 2.2 / (0.3 + 0.1 * uR)) * (0.10 + 0.5 * uFull + 1.4 * uPulse);
            // Gone before the edge of the paper.
            glow *= smoothstep(uR * 1.68, uR * 1.2, r);
            float dent = smoothstep(uR, uR * 0.55, r) * (0.035 + 0.05 * uFull + 0.1 * uPulse) + smoothstep(uR * 0.72, uR, r) * step(r, uR) * 0.05;
            vec3 cold = vec3(0.80, 0.78, 1.0), gold = vec3(1.0, 0.76, 0.32), red = vec3(1.0, 0.36, 0.26);
            vec3 col = mix(mix(cold, gold, max(uFull, uPulse * 0.8)), red, uNo);
            float k = thread * ply * (0.85 + 0.9 * uFull + 1.2 * uPulse) + glow + dent;
            float al = max(thread * 0.85, dent) * uOn;
            gl_FragColor = vec4(col * k * uOn, al);
          }`,
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        blending: T.CustomBlending,
        blendSrc: T.OneFactor,
        blendDst: T.OneMinusSrcAlphaFactor,
      }),
    )
    this.u = u
    this.renderOrder = 1
  }
  dispose() {
    this.geometry.dispose()
    this.material.dispose()
  }
}

/** A light a long way off, blinking. Always the same size on the screen. */
export class Beacon extends T.Mesh<T.PlaneGeometry, T.ShaderMaterial> {
  readonly u: {
    uOn: { value: number }
    uBlink: { value: number }
    uRing: { value: number }
    uAspect: { value: number }
  }
  constructor() {
    const u = { uOn: { value: 0 }, uBlink: { value: 0 }, uRing: { value: 9 }, uAspect: { value: 1.7 } }
    super(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        name: 'Beacon',
        uniforms: u,
        vertexShader:
          'uniform float uAspect; varying vec2 vQ; void main() { vQ = position.xy; vec4 c = projectionMatrix * modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); c.xy += position.xy * vec2(0.13 / uAspect, 0.13) * c.w; gl_Position = c; }',
        fragmentShader: /* glsl */ `
          uniform float uOn, uBlink, uRing; varying vec2 vQ;
          void main() {
            float r = length(vQ);
            float dot_ = exp(-r * r * 900.0) * (0.35 + 2.6 * uBlink) + exp(-r * 11.0) * uBlink * 0.7;
            float ring = exp(-pow((r - uRing) * 46.0, 2.0)) * smoothstep(1.0, 0.1, uRing) * 0.8;
            gl_FragColor = vec4(vec3(1.0, 0.70, 0.38) * (dot_ + ring) * uOn * smoothstep(1.0, 0.85, r), 1.0);
          }`,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: T.AdditiveBlending,
      }),
    )
    this.u = u
    this.frustumCulled = false
    this.renderOrder = 8
  }
  dispose() {
    this.geometry.dispose()
    this.material.dispose()
  }
}
