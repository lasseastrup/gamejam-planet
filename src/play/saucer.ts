/** You: a very small employee in a very small saucer, and the beam underneath it. */
import * as T from 'three'
import { clamp, ease, lerp, Spring, TAU } from '../core/util'
import { Sparks } from '../render/fx'
import { createSharedUniforms, type SharedUniforms } from '../tinyplanet/render/PlanetView'
import type { QualityDefines } from '../tinyplanet/render/quality'
import { Kit, type XYZ } from '../render/kit'
import { toyMaterial, type Toy } from '../render/toy'

const ink = '#1d2747',
  cream = '#fff3cf',
  skin = '#ffe9cf'

/** The coat is the important part. One of its buttons is missing. */
export function drawPilot(k: Kit, colour: string, o: { detail?: number; arms?: boolean } = {}) {
  const d = o.detail ?? 1
  const coat = { soft: 0.75, gloss: 0.05 }
  k.lathe(colour, [0, 0, 0], [[0, 0], [0.3, 0], [0.345, 0.05], [0.33, 0.2], [0.27, 0.4], [0.19, 0.52], [0, 0.54]], [0, 0, 0], coat, Math.round(30 * d)) // prettier-ignore
  // Lapels, a collar, and somewhere for the buttons to go.
  for (const s of [-1, 1])
    k.at([s * 0.085, 0.4, 0.2], [-0.35, s * 0.25, s * 0.5], 1, () =>
      k.box(colour, [0, 0, 0], [0.12, 0.2, 0.035], 0.017, [0, 0, 0], coat),
    )
  k.ring(colour, [0, 0.52, 0], 0.165, 0.055, [Math.PI / 2 - 0.1, 0, 0], coat)
  k.box('#000000', [0, 0.18, 0.329], [0.008, 0.34, 0.01], 0)
  ;[0.3, 0.19, 0.08].forEach((y, i) => {
    const z = [0.293, 0.327, 0.342][i]
    if (i === 1) {
      // Only a thread.
      k.rope('#e0341f', [[0.06, y, z], [0.075, y - 0.02, z + 0.03], [0.065, y - 0.06, z + 0.035]], 0.004, 0.004, { sway: 0.2 }, 6, 5) // prettier-ignore
      return
    }
    drawButton(k, [0.06, y, z], 0.042, [-0.12, 0.18, 0])
  })
  if (o.arms !== false)
    for (const s of [-1, 1]) {
      k.rope(colour, [[s * 0.2, 0.42, 0.02], [s * 0.34, 0.3, 0.08], [s * 0.33, 0.17, 0.2]], 0.085, 0.07, coat, 9, Math.round(12 * d)) // prettier-ignore
      k.ball(skin, [s * 0.325, 0.135, 0.235], 0.062, [1, 1, 1], { soft: 0.7 }, 0.8 * d)
    }
  k.ball(skin, [0, 0.73, 0.02], 0.255, [1.04, 0.96, 0.98], { soft: 0.7 }, 1.2 * d)
  // Antenna, in the company colour.
  k.rope(ink, [[0, 0.94, 0], [0.01, 1.04, 0], [0.05, 1.12, 0.01]], 0.014, 0.012, { sway: 0.5 }, 8, 7) // prettier-ignore
  k.ball(colour, [0.055, 1.15, 0.01], 0.05, [1, 1, 1], { gloss: 0.7, sway: 0.5, glow: 0.15 }, 0.8 * d)
  k.face([0, 0.745, 0.262], 0.2)
}
export function drawButton(k: Kit, pos: XYZ, r: number, rot: XYZ = [0, 0, 0], tint: string = cream) {
  k.at(pos, rot, r, () => {
    k.tube(tint, [0, 0, 0], 1, 0.26, 1, [Math.PI / 2, 0, 0], { gloss: 0.6 }, 28)
    k.ring(tint, [0, 0, 0.13], 0.86, 0.13, [0, 0, 0], { gloss: 0.6 })
    for (const x of [-1, 1])
      for (const y of [-1, 1])
        k.tube('#4b3a35', [x * 0.27, y * 0.27, 0.125], 0.13, 0.03, 0.13, [Math.PI / 2, 0, 0], {}, 12)
  })
}

const cache = new Map<string, T.BufferGeometry>()
export function pilotGeometry(colour: string) {
  let g = cache.get('p' + colour)
  if (!g) {
    const k = new Kit(3)
    drawPilot(k, colour, { detail: 1.6 })
    cache.set('p' + colour, (g = k.geometry()))
  }
  return g
}
export function saucerGeometry(colour: string) {
  let g = cache.get('s' + colour)
  if (g) return g
  const k = new Kit(5)
  const paint = { gloss: 0.72 }
  k.lathe(ink, [0, 0, 0], [[0, -0.32], [0.3, -0.31], [0.5, -0.24], [0.9, -0.1], [0, -0.1]], [0, 0, 0], paint, 44) // prettier-ignore
  k.lathe(colour, [0, 0, 0], [[0.9, -0.12], [1.0, -0.06], [1.03, 0], [0.98, 0.055], [0.9, 0.07]], [0, 0, 0], paint, 48) // prettier-ignore
  k.lathe(cream, [0, 0, 0], [[0.95, 0.06], [0.86, 0.12], [0.7, 0.18], [0.55, 0.205], [0.5, 0.2]], [0, 0, 0], paint, 48) // prettier-ignore
  k.ring(colour, [0, 0.2, 0], 0.53, 0.055, [Math.PI / 2, 0, 0], paint)
  k.tube(ink, [0, 0.16, 0], 0.5, 0.06, 0.5, [0, 0, 0], {}, 32)
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    k.ball(ink, [Math.sin(a) * 0.78, 0.125, Math.cos(a) * 0.78], 0.085, [1, 0.6, 1], {}, 0.6)
    k.ball(
      i % 3 ? '#7ffcff' : '#ffd95c',
      [Math.sin(a) * 0.78, 0.155, Math.cos(a) * 0.78],
      0.062,
      [1, 0.75, 1],
      { glow: 0.85 },
      0.6,
    )
  }
  k.tube('#6bf3ff', [0, -0.33, 0], 0.24, 0.04, 0.27, [0, 0, 0], { glow: 0.9 }, 28)
  for (const s of [-1, 1]) {
    k.box(colour, [s * 0.5, 0.1, -0.72], [0.2, 0.3, 0.5], 0.09, [0.12, 0, 0], paint)
    k.tube(ink, [s * 0.5, 0.06, -0.98], 0.12, 0.12, 0.13, [Math.PI / 2, 0, 0], {}, 16)
    k.tube('#8ff6ff', [s * 0.5, 0.06, -1.045], 0.085, 0.02, 0.085, [Math.PI / 2, 0, 0], { glow: 0.9 }, 14)
  }
  // Four thousand and seventeen thousandths of a company.
  k.box(cream, [0, 0.02, 1.0], [0.34, 0.1, 0.05], 0.02, [0.1, 0, 0], { gloss: 0.4 })
  cache.set('s' + colour, (g = k.geometry()))
  return g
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
  readonly hull: T.Mesh
  readonly pilot: T.Mesh
  private dome: T.Mesh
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
      { doubleSide: true, gilt: true, name: 'Saucer' },
    )
    this.toy.uniforms.uLift.value = 0.35
    this.hull = new T.Mesh(saucerGeometry(this.colour), this.toy)
    const p = toyMaterial(this.light, { ...quality, SUN_SHADOWS: 0 }, { doubleSide: true, name: 'Pilot' })
    p.uniforms.uLift.value = 0.6
    this.pilot = new T.Mesh(pilotGeometry(this.colour), p)
    this.pilot.position.y = 0.1
    this.pilot.scale.setScalar(0.72)
    this.dome = new T.Mesh(
      new T.SphereGeometry(0.52, 40, 24, 0, Math.PI * 2, 0, Math.PI * 0.62),
      new T.ShaderMaterial({
        name: 'Dome',
        uniforms: { uSunDir: this.light.uSunDir },
        vertexShader:
          'varying vec3 vN; varying vec3 vP; void main(){ vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: /* glsl */ `
          uniform vec3 uSunDir; varying vec3 vN; varying vec3 vP;
          void main() {
            vec3 N = normalize(vN), V = normalize(cameraPosition - vP);
            float f = pow(1.0 - abs(dot(N, V)), 2.6);
            vec3 H = normalize(uSunDir + V);
            float s = pow(max(dot(N, H), 0.0), 240.0) * 5.0;
            vec3 rv = (viewMatrix * vec4(reflect(-V, N), 0.0)).xyz;
            vec2 w = abs(rv.xy - vec2(-0.42, 0.6)) - vec2(0.13, 0.09);
            float win = (1.0 - smoothstep(0.0, 0.05, max(w.x, w.y))) * step(0.0, rv.z + 0.6);
            gl_FragColor = vec4(vec3(0.35, 0.85, 1.0) * (0.05 + f * 0.8) + win * 0.5 + s, 0.08 + f * 0.4);
          }`,
        transparent: true,
        depthWrite: false,
        blending: T.CustomBlending,
        blendSrc: T.OneFactor,
        blendDst: T.OneMinusSrcAlphaFactor,
      }),
    )
    this.dome.position.y = 0.24
    this.dome.scale.y = 1.06
    this.dome.renderOrder = 6
    this.group.add(this.hull, this.pilot, this.dome)

    const cone = new T.CylinderGeometry(0.26, 1, 1, 40, 12, true).translate(0, -0.5, 0)
    this.beam = new T.Mesh(
      cone,
      new T.ShaderMaterial({
        name: 'Beam',
        uniforms: { uTime: this.light.uTime, uOn: { value: 0 }, uTint: { value: new T.Color(this.colour) } },
        vertexShader:
          'varying vec3 vN; varying vec3 vP; varying float vY; varying float vA; void main(){ vY = -position.y; vA = atan(position.x, position.z); vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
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

  paint(colour: string) {
    this.colour = colour
    this.gold = 0
    this.toy.uniforms.uGilt.value = 0
    this.hull.geometry = saucerGeometry(colour)
    this.pilot.geometry = pilotGeometry(colour)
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

  /** Borrow the nearest world's sky. */
  daylight(from: SharedUniforms) {
    for (const k of Object.keys(this.light)) this.light[k].value = from[k].value
  }

  /** A long way from anybody: no sky, and not much sun. */
  alone = false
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
    o.uAmbient.value.setRGB(0.05, 0.06, 0.09)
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
      this.position.lerp(goal, this.snap ? 1 : ease(snappy, dt))
      if (this.snap) {
        va.copy(goal)
        this.snap = false
      }
      this.velocity.copy(this.position).sub(va).divideScalar(Math.max(dt, 1e-3))
      vb.crossVectors(upright, facing).normalize()
      const k = 1 / Math.max(this.radius, 1e-3)
      this.bank.to = clamp(-this.velocity.dot(vb) * k * 0.018, -0.75, 0.75)
      this.nose.to = clamp(this.velocity.dot(facing) * k * 0.014, -0.5, 0.5)
      m4.makeBasis(vb, upright, va.crossVectors(vb, upright))
      qa.setFromRotationMatrix(m4)
      this.group.quaternion.slerp(qa, ease(12, dt))
      this.hull.rotation.set(this.nose.step(dt), 0, this.bank.step(dt))
      this.pilot.rotation.set(this.nose.x * 0.6, 0, this.bank.x * 0.7)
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
    const pu = (this.pilot.material as Toy).uniforms.uObj.value
    pu.x = this.sing
    pu.y = Math.sin(time * 0.9) > 0.985 ? 1 : 0

    this.pull = lerp(this.pull, this.pullTo, ease(this.pullTo ? 14 : 9, dt))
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
