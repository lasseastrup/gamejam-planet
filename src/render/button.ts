/** The reason it has been so dark. */
import * as T from 'three'
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { ease, lerp, smooth, Spring, TAU } from '../core/util'
import type { Aurora } from './aurora'
import type { BigLight } from './big'
import { Yarn } from './pocket'
import { NOISE_GLSL } from '../tinyplanet/render/shaders/noise'

/** Where the holes are, and how wide, when the button is one across the middle. */
export const HOLE = { at: 0.225, r: 0.15 }
/** How much bigger than her it is, and where the middle of it sits on her face, in her radii. */
export const FIT = { r: 1.1, y: -0.14, z: 1.12 }
const holes = [
  [-1, 1],
  [1, 1],
  [-1, -1],
  [1, -1],
] as const

function geometry() {
  const s = new T.Shape()
  s.absarc(0, 0, 1, 0, TAU, false)
  for (const [x, y] of holes) {
    const h = new T.Path()
    h.absarc(x * HOLE.at, y * HOLE.at, HOLE.r, 0, TAU, true)
    s.holes.push(h)
  }
  const disc = new T.ExtrudeGeometry(s, {
    depth: 0.13,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.035,
    bevelOffset: -0.035,
    bevelSegments: 5,
    curveSegments: 72,
  })
  disc.deleteAttribute('uv')
  // The raised edge that makes it a button and not a biscuit.
  const rim = new T.LatheGeometry(
    [
      [0.66, 0.15],
      [0.72, 0.17],
      [0.77, 0.225],
      [0.83, 0.265],
      [0.9, 0.262],
      [0.96, 0.22],
      [0.995, 0.15],
      [1.0, 0.07],
      [0.985, 0.0],
    ].map(([r, y]) => new T.Vector2(r, y)),
    144,
  )
    .rotateX(Math.PI / 2)
    .scale(1, 1, 1)
  rim.deleteAttribute('uv')
  const flat = rim.toNonIndexed()
  // Rotating a lathe turns it inside out, as far as the light is concerned.
  const n = flat.getAttribute('normal'),
    p = flat.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const out = n.getX(i) * p.getX(i) + n.getY(i) * p.getY(i) + n.getZ(i) * (p.getZ(i) - 0.05)
    if (out < 0 && Math.hypot(p.getX(i), p.getY(i)) > 0.8) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i))
  }
  const g = mergeGeometries([toCreasedNormals(disc, 0.6), flat])!
  return g
}

export class Button {
  /** Sits in her frame while it is on her, and in the world once it is not. */
  readonly group = new T.Group()
  readonly mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  readonly rays: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  readonly threads: Thread[]
  readonly u = {
    uTime: { value: 0 },
    /** What is coming through from behind. */
    uGlow: { value: 0 },
    /** Where the light is. */
    uHer: { value: new T.Vector3() },
    /** 0 on her face, 1 out in the open with the light on it. */
    uFree: { value: 0 },
    uRays: { value: 0 },
  }
  /** Pulled this far off her nose, in her radii, and sideways. */
  readonly pull = new T.Vector3()
  readonly tilt = new T.Vector2()
  readonly wobble = new Spring(0, 210, 0.22)
  /** Off, for good. */
  free = false

  constructor(light: BigLight) {
    this.mesh = new T.Mesh(
      geometry(),
      new T.ShaderMaterial({
        name: 'Button',
        uniforms: this.u,
        side: T.DoubleSide,
        vertexShader: /* glsl */ `
          varying vec3 vW, vN, vL, vM;
          void main() {
            vL = position; vM = normal;
            vec4 w = modelMatrix * vec4(position, 1.0);
            vW = w.xyz; vN = mat3(modelMatrix) * normal;
            gl_Position = projectionMatrix * viewMatrix * w;
          }`,
        fragmentShader: /* glsl */ `
          ${NOISE_GLSL}
          uniform float uGlow, uFree, uTime; uniform vec3 uHer; varying vec3 vW, vN, vL, vM;
          void main() {
            vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
            if (dot(N, V) < 0.0) N = -N;
            float r = length(vL.xy);
            // How much button there is in the way of the light.
            float hole = 9.0;
            for (int i = 0; i < 4; i++) {
              vec2 c = vec2(i < 2 ? -1.0 : 1.0, (i == 0 || i == 2) ? 1.0 : -1.0) * ${HOLE.at.toFixed(3)};
              hole = min(hole, length(vL.xy - c) - ${HOLE.r.toFixed(3)});
            }
            float swirl = snoise(vec3(vL.xy * 2.1, 1.0)) * 0.5 + snoise(vec3(vL.xy * 5.0 + 3.0, 2.0)) * 0.25;
            float thick = 1.0 + 0.9 * smoothstep(0.66, 0.84, r) * smoothstep(1.02, 0.92, r) + 0.25 * swirl;
            float deep = 1.0 - clamp(vL.z / 0.2, 0.0, 1.0);
            vec3 cream = vec3(1.0, 0.87, 0.60) * (0.93 + 0.07 * swirl);
            vec3 L = normalize(uHer - vW);
            float back = max(dot(N, L), 0.0);
            // From behind: through it, round it, and out of the holes.
            float through = exp(-thick * 1.55) * (0.62 + 0.38 * smoothstep(0.95, 0.1, r));
            float lip = exp(-max(hole, 0.0) * 15.0) * 0.55 + smoothstep(0.93, 1.0, r) * (0.25 + 0.75 * deep);
            vec3 lit = cream * vec3(1.0, 0.42, 0.10) * through * 1.35 * uGlow;
            lit += vec3(1.0, 0.56, 0.16) * lip * (0.35 + 0.85 * deep) * uGlow * 1.25;
            lit += cream * vec3(1.0, 0.72, 0.36) * back * (0.5 + 1.6 * deep) * uGlow * 1.5;
            // What little comes from everywhere else.
            vec3 R = reflect(-V, N);
            vec3 rv = (viewMatrix * vec4(R, 0.0)).xyz;
            vec3 nv = normalize((viewMatrix * vec4(N, 0.0)).xyz);
            float top = 0.5 + 0.5 * nv.y;
            lit += cream * mix(vec3(0.020, 0.022, 0.050), vec3(0.085, 0.095, 0.155), top) * (0.6 + 0.4 * nv.z);
            vec2 w = abs(rv.xy - vec2(-0.40, 0.55)) - vec2(0.16, 0.10);
            float win = 1.0 - smoothstep(0.0, 0.14, max(w.x, w.y));
            lit += vec3(0.75, 0.85, 1.0) * win * 0.10 * (0.4 + uFree);
            float fres = pow(1.0 - abs(dot(N, V)), 4.0);
            lit += vec3(0.30, 0.34, 0.60) * fres * 0.25;
            // Out in the morning, like anything else.
            float wrap_ = 0.35 + 0.65 * back;
            vec3 H = normalize(L + V);
            vec3 day = cream * (vec3(1.0, 0.86, 0.62) * wrap_ * 1.25 + vec3(0.16, 0.18, 0.28) * top) + vec3(1.0, 0.9, 0.7) * pow(max(dot(N, H), 0.0), 90.0) * 1.2 + vec3(0.8, 0.9, 1.0) * win * 0.35;
            day *= 0.55 + 0.45 * smoothstep(-0.01, 0.06, hole);
            gl_FragColor = vec4(mix(lit, day, uFree), 1.0);
          }`,
      }),
    )
    this.mesh.frustumCulled = false
    this.rays = this.beams()
    this.group.add(this.mesh, this.rays)
    this.threads = [0.62, 2.45, 3.92, 5.5].map((a, i) => new Thread(light, a, i))
  }

  /** Four ways out for the light. */
  private beams() {
    const parts = holes.map(([x, y], i) => {
      const g = new T.CylinderGeometry(HOLE.r * 0.94, 1, 1, 28, 1, true).translate(0, -0.5, 0)
      const p = g.getAttribute('position'),
        q = new Float32Array(p.count * 4),
        c = new Float32Array(p.count * 3)
      for (let j = 0; j < p.count; j++) {
        const t = -p.getY(j)
        // Spreading as it goes, a little away from the others.
        const a = Math.atan2(p.getX(j), p.getZ(j))
        const r = lerp(HOLE.r * 0.94, 0.92, t),
          z = 0.12 + t * 7
        const cx = x * HOLE.at * (1 + t * 5.6),
          cy = y * HOLE.at * (1 + t * 5.6)
        p.setXYZ(j, cx + Math.sin(a) * r, cy + Math.cos(a) * r, z)
        q.set([t, i, a, r], j * 4)
        c.set([Math.sin(a), Math.cos(a), -0.12], j * 3)
      }
      g.deleteAttribute('uv')
      g.setAttribute('normal', new T.BufferAttribute(c, 3))
      g.setAttribute('aBeam', new T.BufferAttribute(q, 4))
      return g
    })
    const m = new T.Mesh(
      mergeGeometries(parts)!,
      new T.ShaderMaterial({
        name: 'Light getting out',
        uniforms: this.u,
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        blending: T.AdditiveBlending,
        vertexShader: /* glsl */ `
          attribute vec4 aBeam; varying vec4 vB; varying vec3 vN, vW, vL; varying float vOut;
          void main() {
            vB = aBeam; vL = position; vN = mat3(modelMatrix) * normal;
            vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
            // From inside one of these there is nothing to see but the hole.
            vec3 e = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
            float t = (e.z - 0.12) / 7.0;
            vec2 c = vec2(aBeam.y < 0.5 || (aBeam.y > 1.5 && aBeam.y < 2.5) ? -1.0 : 1.0, aBeam.y < 1.5 ? 1.0 : -1.0) * ${HOLE.at.toFixed(3)} * (1.0 + max(t, 0.0) * 5.6);
            float wide = mix(${HOLE.r.toFixed(3)}, 0.92, clamp(t, 0.0, 1.4));
            vOut = t < 0.0 ? 1.0 : smoothstep(0.9, 2.1, length(e.xy - c) / wide);
            gl_Position = projectionMatrix * viewMatrix * w;
          }`,
        fragmentShader: /* glsl */ `
          ${NOISE_GLSL}
          uniform float uRays, uTime; varying vec4 vB; varying vec3 vN, vW, vL; varying float vOut;
          void main() {
            vec3 V = normalize(cameraPosition - vW);
            float body = pow(abs(dot(normalize(vN), V)), 1.8) * vOut;
            float t = vB.x;
            float dust = 0.72 + 0.28 * snoise(vec3(vL.xy * 1.3, vL.z * 0.5 - uTime * 0.25));
            float a = body * dust * exp(-t * 3.4) * smoothstep(1.0, 0.7, t) * uRays;
            // Not in the eyes of whoever is standing in it.
            a *= smoothstep(0.4, 4.0, distance(cameraPosition, vW));
            gl_FragColor = vec4(vec3(1.0, 0.66, 0.26) * a * 0.9, 1.0);
          }`,
      }),
    )
    m.frustumCulled = false
    m.renderOrder = 4
    return m
  }

  /** Where the middle of the back of it is, in her frame. */
  seat(o: T.Vector3) {
    return o
      .set(0, FIT.y, FIT.z)
      .add(this.pull)
      .setZ(FIT.z + this.pull.z + this.wobble.x * 0.12)
  }

  update(dt: number, time: number, her: Aurora) {
    this.u.uTime.value = time
    this.u.uHer.value.copy(her.position)
    this.wobble.step(dt)
    const R = her.radius
    if (!this.free) {
      this.seat(this.group.position)
      her.ground.updateWorldMatrix(true, false)
      this.group.position.applyMatrix4(her.view.root.matrixWorld)
      this.group.quaternion
        .copy(her.view.root.quaternion)
        .multiply(q.setFromEuler(e.set(-this.tilt.y + this.wobble.x * 0.05, this.tilt.x, 0.13)))
      this.group.scale.setScalar(FIT.r * R)
    }
    this.group.updateMatrixWorld()
    for (const t of this.threads) t.update(dt, time, this, her)
  }
  /** Everything that has to go into the scene. */
  get parts(): T.Object3D[] {
    return [this.group, ...this.threads.map((t) => t.yarn.mesh)]
  }
}
const q = new T.Quaternion(),
  e = new T.Euler()

/** Red cotton, tangled in her hair. */
export class Thread {
  readonly yarn: Yarn
  /** 0 holding on, 1 gone. */
  gone = 0
  snapped = false
  private slack = 0.4
  readonly end = new T.Vector3()
  constructor(
    light: BigLight,
    readonly a: number,
    readonly i: number,
  ) {
    this.yarn = new Yarn(light, '#e0341f', 0.2, 72, 0.16)
  }
  snap() {
    this.snapped = true
    this.yarn.shiver = 1.6
  }
  update(dt: number, time: number, b: Button, her: Aurora) {
    const m = this.yarn.mesh
    this.yarn.shiver *= Math.exp(-dt * 5)
    if (this.snapped) this.gone = Math.min(1, this.gone + dt / 0.34)
    m.visible = b.group.visible
    if (!m.visible) return
    const c = Math.cos(this.a),
      s = Math.sin(this.a)
    const on = (x: number, y: number, z: number, o: T.Vector3) =>
      o.set(x, y, z).applyMatrix4(b.group.matrixWorld)
    const at = (x: number, y: number, z: number, o: T.Vector3) =>
      o.set(x, y, z).applyMatrix4(her.view.root.matrixWorld)
    // Out of a hole, across the front, over the edge, and into her hair.
    const hx = Math.sign(c) * HOLE.at,
      hy = Math.sign(s) * HOLE.at
    on(hx + c * 0.06, hy + s * 0.06, 0.05, p0)
    on(hx + c * 0.2, hy + s * 0.2, 0.2, p1)
    on(c * 0.86, s * 0.86, 0.3, p2)
    on(c * 1.02, s * 1.02, 0.1, p3)
    at(c * 1.12, s * 1.12, 0.02, p4)
    at(c * 1.0, s * 1.0, -0.62, p5)
    if (this.gone > 0) {
      // Let go of at the far end: it comes back like elastic, and curls up.
      const k = 1 - (1 - this.gone) ** 3
      const wave = Math.sin(time * 5 + this.i * 2)
      on(c * 1.16 + s * 0.16, s * 1.16 - c * 0.16, 0.02 + 0.1 * wave, p6)
      p4.lerp(p6, k)
      on(c * 1.3 - s * 0.14 * wave, s * 1.3 + c * 0.14 * wave, -0.16, p6)
      p5.lerp(p6, k)
    } else {
      const tight = smooth(0.02, 0.25, b.pull.length())
      this.slack = lerp(this.slack, 1 - tight, ease(8, dt))
      p3.lerp(p6.copy(p3).add(p4).multiplyScalar(0.5), 0.12 * tight)
      p4.addScaledVector(p6.copy(p4).sub(her.position).normalize(), her.radius * 0.1 * this.slack)
    }
    this.end.copy(p4)
    this.yarn.lay([p0, p1, p2, p3, p4, p5], time)
  }
}
const p0 = new T.Vector3(),
  p1 = new T.Vector3(),
  p2 = new T.Vector3(),
  p3 = new T.Vector3(),
  p4 = new T.Vector3(),
  p5 = new T.Vector3(),
  p6 = new T.Vector3()
