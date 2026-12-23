/** You: a very small employee in a very small saucer, and the beam underneath it. */
import * as T from 'three'
import { clamp, ease, lerp, Spring, TAU } from '../core/util'
import { Sparks } from '../render/fx'
import { createSharedUniforms, type SharedUniforms } from '../tinyplanet/render/PlanetView'
import type { QualityDefines } from '../tinyplanet/render/quality'
import { Kit, type XYZ } from '../render/kit'
import { MIRROR_GLSL, toyMaterial, type Toy } from '../render/toy'
import { geometryOf } from './models'
import type { PlanetId } from '../world/cast'
import { Pilot } from './pilot'

const ink = '#1d2747',
  cream = '#fff3cf'

const cache = new Map<string, T.BufferGeometry>()
/** A few corners, rounded off. */
const turned = (corners: [number, number][], n = 7) =>
  new T.SplineCurve(corners.map(([x, y]) => new T.Vector2(x, y)))
    .getPoints((corners.length - 1) * n)
    .map((p): [number, number] => [Math.max(0, p.x), p.y])
const LAMPS = 12
/** Where everything inside is, in halves of a saucer. */
const HELM = { x: 0.2, y: 0.125, z: 0.325, long: 0.2 }
const SEAT = { y: 0.1, size: 0.8 }
const GLASS = { r: 0.62, y: 0.535, rim: 0.249 }
/** What everybody looks like from a long way off, or in something shiny. */
const grounds: Record<PlanetId, string> = {
  bram: '#6fb53f',
  lagoon: '#3a9fd2',
  honey: '#dba04c',
  frost: '#c9dcec',
  rose: '#dc8b9c',
  mo: '#b7a58e',
}
/** Company property. */
export function saucerGeometry(colour: string) {
  let g = cache.get('s' + colour)
  if (g) return g
  const k = new Kit(5)
  const paint = { gloss: 0.72 },
    metal = { gloss: 0.85 }
  // Underneath: a dish, a step, and where the beam comes out.
  k.lathe(ink, [0, 0, 0], turned([[0.27, -0.325], [0.4, -0.3], [0.56, -0.225], [0.76, -0.15], [0.93, -0.095]]), [0, 0, 0], paint, 96) // prettier-ignore
  k.lathe('#31406c', [0, 0, 0], turned([[0.24, -0.34], [0.275, -0.352], [0.3, -0.335], [0.292, -0.31]], 5), [0, 0, 0], metal, 72) // prettier-ignore
  k.lathe('#6bf3ff', [0, 0, 0], turned([[0, -0.322], [0.12, -0.326], [0.245, -0.345]], 4), [0, 0, 0], { glow: 0.9 }, 48) // prettier-ignore
  // A bumper all the way round. There have been incidents.
  k.lathe(colour, [0, 0, 0], turned([[0.9, -0.125], [0.985, -0.095], [1.03, -0.02], [1.005, 0.045], [0.93, 0.078], [0.9, 0.07]]), [0, 0, 0], paint, 120) // prettier-ignore
  k.lathe(
    ink,
    [0, 0, 0],
    [
      [0.925, 0.072],
      [0.92, 0.083],
      [0.905, 0.086],
    ],
    [0, 0, 0],
    {},
    96,
  )
  k.lathe(cream, [0, 0, 0], turned([[0.912, 0.078], [0.86, 0.118], [0.7, 0.172], [0.585, 0.2], [0.54, 0.2]]), [0, 0, 0], paint, 120) // prettier-ignore
  // Two seams, and something to hold them together.
  for (const [r, y] of [
    [0.885, 0.1035],
    [0.655, 0.1865],
  ] as const)
    // prettier-ignore
    k.add(new T.TorusGeometry(r, 0.0035, 6, 120), '#c9b98d', [0, y, 0], [Math.PI / 2, 0, 0], { gloss: 0.2 })
  for (let i = 0; i < 24; i++) {
    const a = ((i + 0.5) / 24) * TAU
    k.ball('#e9d9a8', [Math.sin(a) * 0.688, 0.178, Math.cos(a) * 0.688], 0.0105, [1, 0.6, 1], metal, 0.55)
  }
  // Round the hatch, where the glass sits.
  k.add(new T.TorusGeometry(0.545, 0.052, 20, 96), colour, [0, 0.2, 0], [Math.PI / 2, 0, 0], paint)
  k.add(new T.TorusGeometry(0.556, 0.013, 10, 96), '#cfd8e6', [0, 0.249, 0], [Math.PI / 2, 0, 0], metal)
  for (let i = 0; i < LAMPS; i++) {
    const a = (i / LAMPS) * TAU,
      at = (y: number): XYZ => [Math.sin(a) * 0.785, y, Math.cos(a) * 0.785]
    k.at(at(0.142), [0, a, 0], 1, () =>
      k.at([0, 0, 0], [0.33, 0, 0], 1, () => {
        k.add(new T.TorusGeometry(0.07, 0.017, 12, 32), ink, [0, 0.004, 0], [Math.PI / 2, 0, 0], metal)
        const q = k.ball(i % 3 ? '#7ffcff' : '#ffd95c', [0, 0.004, 0], 0.064, [1, 0.8, 1], { glow: 0.85, gloss: 0.8 }, 1.5) // prettier-ignore
        const f = q.getAttribute('aFace')
        for (let j = 0; j < f.count; j++) f.setXYZW(j, 0, 0, 0, 6 + i / LAMPS)
      }),
    )
  }
  for (const s of [-1, 1]) {
    k.box(colour, [s * 0.5, 0.1, -0.72], [0.2, 0.3, 0.5], 0.09, [0.12, 0, 0], paint)
    k.lathe('#31406c', [s * 0.5, 0.06, -0.93], turned([[0, 0], [0.1, 0], [0.125, 0.04], [0.13, 0.1], [0.11, 0.115], [0.09, 0.09]], 4), [-Math.PI / 2, 0, 0], metal, 32) // prettier-ignore
    k.tube('#8ff6ff', [s * 0.5, 0.06, -1.018], 0.092, 0.02, 0.092, [Math.PI / 2, 0, 0], { glow: 0.9 }, 26)
  }
  // Employee four million and seventeen, in case anybody asks.
  k.at([0, -0.022, 1.026], [0.1, 0, 0], 1, () => {
    k.box('#cfd8e6', [0, 0, 0], [0.37, 0.115, 0.03], 0.014, [0, 0, 0], metal)
    k.box(cream, [0, 0, 0.007], [0.345, 0.092, 0.03], 0.01, [0, 0, 0], { gloss: 0.4 })
    for (const x of [-1, 1]) k.ball('#8a93a8', [x * 0.157, 0, 0.0225], 0.007, [1, 1, 0.6], metal, 0.6)
    ;[...'4000017'].forEach((c, i) =>
      k.at([(i - 3) * 0.0385, 0, 0.0245], [0, 0, 0], 0.026, () => {
        for (const line of digits[c]) k.rope(ink, line.map(([x, y]): XYZ => [x, y, 0]), 0.21, 0.21, { gloss: 0.2 }, line.length > 3 ? 20 : 4, 6) // prettier-ignore
      }),
    )
  })

  // ---- inside
  k.lathe('#141b38', [0, 0, 0], turned([[0, 0.085], [0.4, 0.085], [0.5, 0.12], [0.53, 0.2]], 4), [0, 0, 0], {}, 64) // prettier-ignore
  // Something to lean back on.
  k.add(new T.TorusGeometry(0.335, 0.08, 18, 48, Math.PI * 0.86), '#8c3b3f', [0, 0.262, 0], [Math.PI / 2, 0, Math.PI * 1.07], { soft: 0.6, gloss: 0.1 }) // prettier-ignore
  for (const s of [-1, 1]) k.ball('#8c3b3f', [s * 0.335 * Math.cos(0.07 * Math.PI), 0.262, -0.335 * Math.sin(0.07 * Math.PI)], 0.08, [1, 1, 1], { soft: 0.6, gloss: 0.1 }, 1.6) // prettier-ignore
  for (let i = -2; i <= 2; i++) {
    const a = Math.PI + i * 0.5
    k.ball('#e8b05c', [Math.sin(a) * 0.262, 0.285, Math.cos(a) * 0.262], 0.014, [1, 1, 1], metal, 0.7)
  }
  // Everything anybody needs to fly it.
  k.at([0, 0.225, 0.43], [-0.62, 0, 0], 1, () => {
    k.box('#31406c', [0, 0, 0], [0.36, 0.05, 0.13], 0.022, [0, 0, 0], { gloss: 0.5 })
    for (const [i, x] of [-0.115, -0.035].entries()) {
      k.tube('#cfd8e6', [x, 0.026, 0.004], 0.036, 0.012, 0.036, [0, 0, 0], metal, 28)
      k.tube(cream, [x, 0.0325, 0.004], 0.03, 0.004, 0.03, [0, 0, 0], { gloss: 0.5, glow: 0.1 }, 28)
      k.box(cottonRed, [x, 0.0365, -0.006], [0.005, 0.003, 0.03], 0, [0, i ? 0.8 : -0.5, 0])
    }
    for (const [i, c] of ['#ffd95c', '#8dff9a', '#ff8fb5'].entries())
      k.ball(c, [0.035 + i * 0.026, 0.027, 0.03], 0.0085, [1, 0.8, 1], { glow: 0.8 }, 0.7)
    // Nobody has ever said what this one does.
    k.tube('#ffd95c', [0.13, 0.026, 0.0], 0.034, 0.008, 0.034, [0, 0, 0], {}, 24)
    k.tube(cottonRed, [0.13, 0.038, 0.0], 0.024, 0.022, 0.022, [0, 0, 0], { gloss: 0.7 }, 24)
  })
  cache.set('s' + colour, (g = k.geometry()))
  return g
}
const cottonRed = '#e0341f'
/** How to write numbers, if you have only got wire. */
const digits: Record<string, [number, number][][]> = {
  0: [[[0, 1], [0.5, 0.62], [0.56, 0], [0.5, -0.62], [0, -1], [-0.5, -0.62], [-0.56, 0], [-0.5, 0.62], [0, 1]]], // prettier-ignore
  1: [[[-0.3, 0.62], [0.05, 1], [0.05, 0.96]], [[0.05, 1], [0.05, 0], [0.05, -1]]], // prettier-ignore
  4: [[[0.25, -1], [0.25, 0], [0.25, 1]], [[0.25, 1], [-0.18, 0.3], [-0.6, -0.4]], [[-0.6, -0.4], [0, -0.4], [0.6, -0.4]]], // prettier-ignore
  7: [[[-0.55, 0.95], [0, 0.95], [0.55, 0.95]], [[0.55, 0.95], [0.12, 0], [-0.15, -1]]], // prettier-ignore
}

export const GOLD = '#ffc21a'
const flakes = ['#ffd76a', '#fff0b8', '#ffb52e']
const up = new T.Vector3(0, 1, 0),
  va = new T.Vector3(),
  vb = new T.Vector3(),
  m4 = new T.Matrix4(),
  qa = new T.Quaternion()

export class Saucer {
  readonly group = new T.Group()
  readonly light: SharedUniforms = createSharedUniforms()
  /** What comes off it, if it is gold. */
  readonly dust = new Sparks(420, 0)
  readonly toy: Toy
  /** What is on the end of the beam: 0 nothing much, 1 something, 2 somebody. */
  load = 0
  readonly hull: T.Mesh
  readonly pilot: Pilot
  private readonly dome: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  private readonly stick = new T.Group()
  private readonly lever = new T.Group()
  /** Came with the saucer. Nobody remembers asking for it. */
  private readonly mascot = new T.Group()
  private readonly nod = [new Spring(0, 210, 0.07), new Spring(0, 210, 0.07)]
  readonly beam: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  readonly velocity = new T.Vector3()
  readonly position = new T.Vector3()
  /** World size of half its width. */
  radius = 0.07
  private bank = new Spring(0, 70, 0.5)
  private nose = new Spring(0, 70, 0.5)
  readonly jolt = new Spring(0, 160, 0.3)
  /** 0..1 how hard the beam is pulling. */
  pull = 0
  pullTo = 0
  private sing = 0
  singing = 0
  colour = '#ff5a3c'
  tumbling = 0
  /** Busy elsewhere; do not follow the pointer. */
  away = false
  /** Be wherever it should be, without flying there. */
  snap = false
  private roll = new T.Vector3()

  constructor(quality: QualityDefines) {
    this.toy = toyMaterial(
      this.light,
      { ...quality, SUN_SHADOWS: 0 },
      { doubleSide: true, gilt: true, mirror: true, lamps: true, name: 'Saucer' },
    )
    this.toy.uniforms.uLift.value = 0.35
    this.hull = new T.Mesh(saucerGeometry(this.colour), this.toy)
    const bit = (draw: (k: Kit) => void, to: T.Object3D) => {
      const k = new Kit(9)
      draw(k)
      to.add(new T.Mesh(k.geometry(), this.toy))
    }
    // One to steer with, and one for the beam.
    for (const [g, s, grip] of [
      [this.stick, -1, cottonRed],
      [this.lever, 1, cream],
    ] as const) {
      g.position.set(s * HELM.x, HELM.y, HELM.z)
      bit((k) => {
        k.lathe(ink, [0, 0, 0], [[0.05, -0.02], [0.046, 0.012], [0.03, 0.02], [0.034, 0.032], [0.016, 0.045], [0, 0.05]], [0, 0, 0], { soft: 0.5 }, 24) // prettier-ignore
        k.tube('#cfd8e6', [0, HELM.long / 2, 0], 0.0115, HELM.long, 0.0095, [0, 0, 0], { gloss: 0.85 }, 14)
        if (s < 0) k.ball(grip, [0, HELM.long, 0], 0.036, [1, 1.1, 1], { gloss: 0.75 }, 1.3)
        else k.rope(grip, [[-0.05, HELM.long, 0], [0, HELM.long, 0], [0.05, HELM.long, 0]], 0.022, 0.022, { gloss: 0.6 }, 6, 14) // prettier-ignore
      }, g)
    }
    const sheep = geometryOf('sheep')
    sheep.computeBoundingBox()
    const box = sheep.boundingBox!,
      tall = box.max.y - box.min.y
    bit((k) => {
      const coil: XYZ[] = []
      for (let i = 0; i <= 24; i++)
        coil.push([Math.cos(i * 0.9) * 0.013, i * 0.0011, Math.sin(i * 0.9) * 0.013])
      k.rope('#cfd8e6', coil, 0.0028, 0.0028, { gloss: 0.8 }, 70, 5)
    }, this.mascot)
    const woolly = new T.Mesh(sheep, this.toy)
    woolly.scale.setScalar(0.105 / tall)
    woolly.position.y = 0.026 - (box.min.y * 0.105) / tall
    this.mascot.add(woolly)
    this.mascot.position.set(0, 0.262, 0.452)
    this.hull.add(this.stick, this.lever, this.mascot)

    this.pilot = new Pilot(this.light, quality, this.colour)
    this.pilot.group.position.y = SEAT.y
    this.pilot.group.scale.setScalar(SEAT.size)
    const glass = this.light
    this.dome = new T.Mesh(
      new T.SphereGeometry(GLASS.r, 72, 48, 0, TAU, 0, Math.acos((GLASS.rim - GLASS.y) / GLASS.r)),
      new T.ShaderMaterial({
        name: 'Dome',
        uniforms: {
          uSunDir: glass.uSunDir,
          uSunColor: glass.uSunColor,
          uSkyLight: glass.uSkyLight,
          uAmbient: glass.uAmbient,
          uPlanetCenter: glass.uPlanetCenter,
          uPlanetRadius: glass.uPlanetRadius,
          uGround: this.toy.uniforms.uGround,
        },
        vertexShader:
          'varying vec3 vN; varying vec3 vP; void main(){ vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: /* glsl */ `
          uniform vec3 uSunDir, uSunColor, uSkyLight, uAmbient, uPlanetCenter, uGround; uniform float uPlanetRadius;
          varying vec3 vN; varying vec3 vP;
          ${MIRROR_GLSL}
          void main() {
            vec3 N = normalize(vN), V = normalize(cameraPosition - vP);
            float f = 0.03 + 0.97 * pow(1.0 - max(dot(N, V), 0.0), 3.6);
            vec3 R = reflect(-V, N);
            vec3 rv = (viewMatrix * vec4(R, 0.0)).xyz;
            // A little blue from nowhere in particular, so that there is always an edge to it.
            vec3 around = mirrored(vP, R, vec3(0.07, 0.17, 0.26) * (0.5 + 0.5 * rv.y), uGround);
            float h = max(dot(N, normalize(uSunDir + V)), 0.0);
            // A pinprick, so that it does not cover anybody's face; from far away it is as wide as a pixel.
            float wide = length(fwidth(N));
            float tight = 1.0 / (1.0 / 40000.0 + 0.5 * wide * wide);
            vec3 sun = uSunColor * (pow(h, tight) * min(12.0, tight / 740.0) + pow(h, 1400.0) * 0.12 + pow(h, 90.0) * 0.03);
            // Two panes of a window that is not there.
            vec2 w = abs(rv.xy - vec2(-0.47, 0.58)) - vec2(0.12, 0.085);
            float win = (1.0 - smoothstep(0.0, 0.03, max(w.x, w.y))) * smoothstep(0.006, 0.014, abs(rv.x + 0.47)) * step(0.0, rv.z + 0.6);
            vec3 col = around * (f * 1.25 + 0.02) + vec3(0.35, 0.8, 1.0) * f * 0.16 + win * 0.2 + sun;
            gl_FragColor = vec4(col, clamp(0.03 + f * 0.5 + win * 0.12, 0.0, 1.0));
          }`,
        transparent: true,
        depthWrite: false,
        blending: T.CustomBlending,
        blendSrc: T.OneFactor,
        blendDst: T.OneMinusSrcAlphaFactor,
      }),
    )
    this.dome.position.y = GLASS.y
    this.dome.renderOrder = 6
    this.group.add(this.hull, this.pilot.group, this.dome)

    const cone = new T.CylinderGeometry(0.26, 1, 1, 40, 12, true).translate(0, -0.5, 0)
    this.beam = new T.Mesh(
      cone,
      new T.ShaderMaterial({
        name: 'Beam',
        uniforms: { uTime: this.light.uTime, uOn: { value: 0 }, uTint: { value: new T.Color(this.colour) } },
        vertexShader:
          'varying vec3 vN; varying vec3 vP; varying float vY; varying float vA; void main(){ vY = -position.y; vA = uv.x * 6.2831853; vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: /* glsl */ `
          uniform float uTime, uOn; uniform vec3 uTint; varying vec3 vN; varying vec3 vP; varying float vY; varying float vA;
          void main() {
            vec3 V = normalize(cameraPosition - vP);
            float body = pow(abs(dot(normalize(vN), V)), 1.6);
            float rings = pow(0.5 + 0.5 * sin((vY * 5.0 + uTime * 2.6) * 6.2832), 5.0);
            float rays = 0.72 + 0.28 * sin(vA * 9.0 + uTime * 1.7) * sin(vA * 5.0 - uTime * 1.1);
            float ends = smoothstep(0.0, 0.05, vY) * mix(1.0, 0.35, vY);
            float a = (0.30 + 0.75 * rings) * body * rays * ends * uOn;
            gl_FragColor = vec4((mix(uTint, vec3(0.38, 0.92, 1.0), 0.8) * 1.6 + 0.06) * a, a * 0.42);
          }`,
        transparent: true,
        depthWrite: false,
        blending: T.CustomBlending,
        blendSrc: T.OneFactor,
        blendDst: T.OneMinusSrcAlphaFactor,
        side: T.DoubleSide,
      }),
    )
    this.beam.renderOrder = 7
    this.beam.frustumCulled = false
    this.beam.visible = false
  }

  /** Everybody on board, and everything they are holding on to. */
  private crew(dt: number, time: number) {
    const p = this.pilot,
      m = this.velocity
    // What it feels like in there: the opposite of whatever the saucer has just done.
    vb.copy(m).sub(this.before)
    this.before.copy(m)
    const jerk = vb.length() / Math.max(this.radius, 1e-3)
    if (dt > 0 && jerk < 60) {
      vb.divideScalar(this.radius).applyQuaternion(qa.copy(this.group.quaternion).invert())
      this.nod[0].kick(-vb.x * 0.55)
      this.nod[1].kick(vb.z * 0.55)
    }
    this.mascot.rotation.set(
      clamp(this.nod[1].step(dt), -0.7, 0.7),
      0,
      clamp(this.nod[0].step(dt), -0.7, 0.7),
    )
    this.stick.rotation.set(0.1 + this.nose.x * 0.9, 0, this.bank.x * 0.8)
    this.lever.rotation.x = lerp(0.42, -0.5, this.pull)
    for (const [i, g] of [this.lever, this.stick].entries())
      p.rest[i]
        .set(0, HELM.long + 0.035, -0.02)
        .applyEuler(g.rotation)
        .add(g.position)
        .setY(p.rest[i].y - SEAT.y)
        .divideScalar(SEAT.size)
    p.strain = lerp(p.strain, this.load * this.pull, ease(this.load ? 7 : 11, dt))
    p.update(dt, time, this.sing)
    const c = this.toy.uniforms.uChase.value
    c.x = (c.x + dt * lerp(0.12, 0.55 + 0.35 * this.load, this.pull)) % 1
    c.y = this.pull
    c.z = this.sing * 0.55
  }
  private readonly before = new T.Vector3()

  paint(colour: string) {
    this.colour = colour
    this.gold = 0
    this.toy.uniforms.uGilt.value = 0
    this.hull.geometry = saucerGeometry(colour)
    this.pilot.paint(colour)
    ;(this.beam.material.uniforms.uTint.value as T.Color).set(colour)
  }

  /** Solid gold, and it sheds. The coat stays the colour it is. */
  gild() {
    this.gold = 1
    this.toy.uniforms.uGilt.value = 1
    this.hull.geometry = saucerGeometry(GOLD)
    ;(this.beam.material.uniforms.uTint.value as T.Color).set(GOLD)
  }
  gold = 0
  private shed = 0

  /** Borrow the nearest world's sky, and its reflection. */
  daylight(from: SharedUniforms, who: PlanetId = 'bram') {
    for (const k of Object.keys(this.light)) this.light[k].value = from[k].value
    this.toy.uniforms.uGround.value.set(grounds[who])
  }

  /** A long way from anybody: no sky, and not much sun. */
  alone = false
  /** Somebody off to one side with a reflector. */
  fill = 0
  private own: SharedUniforms | null = null
  outside(awake: number) {
    const o = (this.own ??= createSharedUniforms())
    for (const k of Object.keys(this.light)) if (k !== 'uTime') this.light[k].value = o[k].value
    const d = this.position.length()
    o.uSunDir.value.copy(this.position).divideScalar(-Math.max(d, 1e-3))
    o.uPlanetCenter.value.copy(this.position).addScaledVector(o.uSunDir.value, -10)
    o.uPlanetRadius.value = 10
    o.uAtmoOn.value = 0
    o.uSunColor.value.setRGB(1, 0.72, 0.45).multiplyScalar((2.6 * awake) / (1 + (d * d) / 1500))
    o.uSkyLight.value.setRGB(0.1, 0.13, 0.22)
    o.uAmbient.value.setRGB(0.05 + 0.62 * this.fill, 0.06 + 0.56 * this.fill, 0.09 + 0.56 * this.fill)
    this.toy.uniforms.uGround.value.setScalar(0)
  }

  /** Fly towards a spot, leaning into it. `upright` is which way is up for the saucer. */
  update(
    dt: number,
    time: number,
    goal: T.Vector3,
    upright: T.Vector3,
    facing: T.Vector3,
    target: T.Vector3 | null,
    width: number,
    snappy = 16,
  ) {
    va.copy(this.position)
    if (this.tumbling > 0) {
      this.tumbling -= dt
      this.position.addScaledVector(this.velocity, dt)
      this.velocity.multiplyScalar(Math.exp(-dt * 0.9))
      this.roll.set(5.1, 3.7, 6.3).multiplyScalar(dt * Math.min(1, this.tumbling))
      this.group.rotateX(this.roll.x)
      this.group.rotateY(this.roll.y)
      this.group.rotateZ(this.roll.z)
    } else {
      const cut = this.snap
      this.position.lerp(goal, cut ? 1 : ease(snappy, dt))
      if (cut) va.copy(goal)
      this.snap = false
      this.velocity.copy(this.position).sub(va).divideScalar(Math.max(dt, 1e-3))
      vb.crossVectors(upright, facing).normalize()
      const k = 1 / Math.max(this.radius, 1e-3)
      this.bank.to = clamp(-this.velocity.dot(vb) * k * 0.018, -0.75, 0.75)
      this.nose.to = clamp(this.velocity.dot(facing) * k * 0.014, -0.5, 0.5)
      m4.makeBasis(vb, upright, va.crossVectors(vb, upright))
      qa.setFromRotationMatrix(m4)
      this.group.quaternion.slerp(qa, cut ? 1 : ease(12, dt))
      if (cut) {
        this.nose.set(0)
        this.bank.set(0)
      }
      this.hull.rotation.set(this.nose.step(dt), 0, this.bank.step(dt))
      this.pilot.group.rotation.set(this.nose.x * 0.6, 0, this.bank.x * 0.7)
      this.dome.rotation.copy(this.hull.rotation)
    }
    const j = this.jolt.step(dt)
    this.group.position
      .copy(this.position)
      .addScaledVector(upright, Math.sin(time * 2.1) * 0.05 * this.radius)
    this.group.scale.set(
      this.radius * (1 + j * 0.3),
      this.radius * (1 - j * 0.45),
      this.radius * (1 + j * 0.3),
    )
    // Bits of it come off, the faster the more.
    if (this.gold && this.group.visible) {
      this.shed += dt * (5 + clamp(this.velocity.length() / this.radius, 0, 40) * 3.2)
      for (; this.shed > 1; this.shed--) {
        const a = Math.random() * TAU
        va.set(Math.sin(a), -0.1, Math.cos(a))
          .applyQuaternion(this.group.quaternion)
          .multiplyScalar(this.radius * 0.95)
        vb.copy(va).multiplyScalar(0.5).addScaledVector(this.velocity, 0.12)
        va.add(this.position)
        this.dust.emit({ at: va, vel: vb, kind: 'sparkle', colour: flakes[Math.floor(Math.random() * 3)], size: this.radius * (0.16 + 0.34 * Math.random() ** 2), life: 0.7 + Math.random() * 0.9, drag: 2.4, weight: this.radius * 0.5, spin: 3, power: 3 }) // prettier-ignore
      }
    }
    this.dust.update(dt)
    this.singing = Math.max(0, this.singing - dt)
    this.sing = lerp(this.sing, this.singing > 0 ? 1 : 0, ease(20, dt))
    this.pull = lerp(this.pull, this.pullTo, ease(this.pullTo ? 14 : 9, dt))
    this.crew(dt, time)

    this.beam.visible = this.pull > 0.01 && !!target
    if (target && this.beam.visible) {
      this.beam.material.uniforms.uOn.value = this.pull
      vb.copy(this.group.position).sub(target)
      const len = vb.length()
      this.beam.position
        .copy(this.group.position)
        .addScaledVector(vb, (-0.25 * this.radius) / Math.max(len, 1e-3))
      this.beam.quaternion.setFromUnitVectors(up, vb.divideScalar(Math.max(len, 1e-4)))
      this.beam.scale.set(width, len + width * 0.4, width)
    }
  }
}
