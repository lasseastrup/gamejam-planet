/** Somebody we have met before, only more so. */
import * as T from 'three'
import { clamp, ease, lerp, Spring, TAU } from '../core/util'
import { drawButton } from '../play/saucer'
import { bigMaterial, type Big, type BigLight } from './big'
import { Kit, type XYZ } from './kit'

/** One pilot unit, out here. */
export const GIANT = 730
const skin = '#ffe9cf',
  ink = '#1d2747',
  cotton = '#e0341f'
const cloth = { soft: 0.85, gloss: 0.03 },
  linen = { soft: 0.7, gloss: 0.02 }
/** Where the hem of the coat is, above the ground. */
const LEGS = 0.17
const SHOULDER = new T.Vector3(0.2, 0.42, 0.02)
const NECK = new T.Vector3(0, 0.53, 0.01)
/** The middle of the head, from the neck. */
const MID: XYZ = [0, 0.2, 0.01]

/** An arm of a coat. */
class Sleeve {
  readonly mesh: T.Mesh<T.BufferGeometry, Big>
  private readonly n = 22
  private readonly m = 26
  constructor(material: Big, colour: string) {
    const count = (this.n + 1) * (this.m + 1)
    const g = new T.BufferGeometry()
    for (const k of ['position', 'normal'])
      g.setAttribute(k, new T.BufferAttribute(new Float32Array(count * 3), 3).setUsage(T.DynamicDrawUsage))
    const c = new T.Color(colour),
      col = new Float32Array(count * 3),
      fx = new Float32Array(count * 4)
    for (let i = 0; i < count; i++) {
      c.toArray(col, i * 3)
      fx.set([0, cloth.gloss, 0, cloth.soft], i * 4)
    }
    g.setAttribute('color', new T.BufferAttribute(col, 3))
    g.setAttribute('aFx', new T.BufferAttribute(fx, 4))
    g.setAttribute('aFace', new T.BufferAttribute(new Float32Array(count * 4), 4))
    const ix: number[] = []
    for (let i = 0; i < this.n; i++)
      for (let j = 0; j < this.m; j++) {
        const a = i * (this.m + 1) + j,
          b = a + this.m + 1
        ix.push(a, a + 1, b, a + 1, b + 1, b)
      }
    g.setIndex(ix)
    this.mesh = new T.Mesh(g, material)
    this.mesh.frustumCulled = false
  }
  lay(a: T.Vector3, elbow: T.Vector3, b: T.Vector3) {
    const curve = new T.QuadraticBezierCurve3(a.clone(), elbow.clone(), b.clone())
    const p = this.mesh.geometry.getAttribute('position') as T.BufferAttribute,
      q = this.mesh.geometry.getAttribute('normal') as T.BufferAttribute
    const t = new T.Vector3(),
      side = new T.Vector3(1, 0, 0),
      up = new T.Vector3()
    for (let i = 0; i <= this.n; i++) {
      const k = i / this.n
      curve.getPoint(k, va)
      curve.getTangent(k, t)
      side.addScaledVector(t, -side.dot(t)).normalize()
      up.crossVectors(t, side)
      // Baggy, with a few creases at the elbow, and turned back at the wrist.
      const crease = 0.004 * Math.sin(k * 41) * Math.sin(k * Math.PI)
      const cuff = k > 0.9 ? 0.009 : 0
      const end = i === this.n ? 0.7 : 1
      const r = (lerp(0.092, 0.072, k) + crease + cuff) * end
      for (let j = 0; j <= this.m; j++) {
        const u = (j / this.m) * TAU
        vb.copy(side).multiplyScalar(Math.cos(u)).addScaledVector(up, Math.sin(u))
        const at = i * (this.m + 1) + j
        p.setXYZ(at, va.x + vb.x * r, va.y + vb.y * r, va.z + vb.z * r)
        q.setXYZ(at, vb.x, vb.y, vb.z)
      }
    }
    p.needsUpdate = q.needsUpdate = true
  }
}

export class Giant {
  /** Stands with its feet here, looking along +Z. */
  readonly group = new T.Group()
  /** Bends at the bottom of the coat. */
  readonly coat = new T.Group()
  readonly head = new T.Group()
  readonly hands: [T.Group, T.Group]
  readonly light: BigLight
  private sleeves: [Sleeve, Sleeve]
  private readonly face: Big
  private readonly eyes: T.Mesh
  private readonly arcs: T.Mesh
  private readonly talking: T.Mesh
  private readonly smile: T.Mesh
  private readonly wire = new T.Group()
  private readonly spring = new Spring(0, 90, 0.18)
  private was = 0
  private readonly torso: T.Mesh
  private readonly trim: T.Mesh
  private readonly stub: T.Mesh
  private readonly sewn: T.Mesh
  /** Only what is above this can be seen, while everybody is still in the pocket. */
  readonly floor = { value: -1e9 }
  /** Where the hands are, in the world. Left first: its own left. */
  readonly reach: [T.Vector3, T.Vector3]
  /** And how fast they get there. */
  haste = 3
  /** Which way the palms are up, 0..1. */
  readonly palm = [0, 0]
  readonly turn = [new T.Euler(-0.1, -0.5, 0), new T.Euler(-0.1, 0.5, 0)]
  /** What it is looking at, in the world, or nothing in particular. */
  readonly gaze = new T.Vector3()
  gazing = false
  readonly bend = new Spring(0, 9, 0.9)
  /** Head on one side. */
  readonly tilt = new Spring(0, 40, 0.55)
  private readonly yaw = new Spring(0, 14, 0.85)
  private readonly pitch = new Spring(0, 14, 0.85)
  /** 0..1, mouth open. */
  sing = 0
  /** Eyes shut because of being happy, and not for any other reason. */
  joy = false
  private quiet = 0
  private blinking = 0
  private blinkIn = 2

  constructor(light: BigLight, colour: string) {
    this.light = light
    const floor = this.floor
    const wool = () => bigMaterial(light, { kind: 'cloth', grain: 0.0032, pale: 0.9, floor })
    const toy = bigMaterial(light, { pale: 0.62, floor })
    const g = this.group
    g.scale.setScalar(GIANT)

    const k = new Kit(61)
    for (const s of [-1, 1]) {
      k.lathe(ink, [s * 0.13, 0.05, 0.01], [[0, 0], [0.085, 0], [0.088, 0.05], [0.082, 0.14], [0, 0.15]], [0, 0, 0], cloth, 40) // prettier-ignore
      // Boots. Everybody in this line of work has the same boots.
      k.ball(cotton, [s * 0.135, 0.045, 0.045], 0.09, [1, 0.72, 1.45], { gloss: 0.55 }, 3)
      k.lathe('#fff3d6', [s * 0.135, 0, 0.045], [[0, 0], [0.093, 0], [0.098, 0.012], [0.093, 0.026], [0, 0.026]], [0, 0, 0], { gloss: 0.3 }, 44) // prettier-ignore
    }
    g.add(new T.Mesh(k.geometry(), toy))

    this.coat.position.y = LEGS
    const c = new Kit(62)
    c.lathe(colour, [0, 0, 0], [[0, 0.02], [0.27, 0.01], [0.31, 0], [0.336, 0.012], [0.345, 0.05], [0.344, 0.12], [0.33, 0.2], [0.302, 0.3], [0.27, 0.4], [0.235, 0.47], [0.19, 0.52], [0.12, 0.54], [0, 0.545]], [0, 0, 0], cloth, 132) // prettier-ignore
    for (const s of [-1, 1])
      c.at([s * 0.085, 0.4, 0.2], [-0.35, s * 0.25, s * 0.5], 1, () =>
        c.box(colour, [0, 0, 0], [0.13, 0.22, 0.03], 0.014, [0, 0, 0], cloth),
      )
    // The collar, and a pocket on each side.
    c.add(new T.TorusGeometry(0.165, 0.055, 22, 72), colour, [0, 0.52, 0], [Math.PI / 2 - 0.1, 0, 0], cloth)
    for (const s of [-1, 1])
      c.at([s * 0.215, 0.13, 0.262], [-0.06, s * 0.68, 0], 1, () => {
        c.box(colour, [0, 0, 0], [0.17, 0.16, 0.03], 0.014, [0, 0, 0], cloth)
        c.box(colour, [0, 0.075, 0.006], [0.18, 0.04, 0.034], 0.014, [0, 0, 0], cloth)
      })
    this.coat.add((this.torso = new T.Mesh(c.geometry(), wool())))

    // Everything that is sewn to it.
    const b = new Kit(63)
    b.box('#000000', [0, 0.2, 0.329], [0.004, 0.38, 0.01], 0.001, [-0.05, 0, 0])
    const up: [number, number, number][] = [
      [0.3, 0.3, -0.28],
      [0.19, 0.335, -0.14],
      [0.08, 0.345, -0.02],
    ]
    const fix = (q: Kit, i: number) => {
      const [y, z, lean] = up[i]
      drawButton(q, [0.06, y, z], 0.043, [lean, 0.18, 0])
      q.at([0.06, y, z], [lean, 0.18, 0], 0.043, () => {
        for (const s of [-1, 1]) q.rope(cotton, [[s * -0.27, 0.27, 0.13], [0, 0, 0.21], [s * 0.27, -0.27, 0.13]], 0.055, 0.055, { soft: 0.6 }, 8, 7) // prettier-ignore
      })
    }
    fix(b, 0)
    fix(b, 2)
    for (const s of [-1, 1])
      b.at([s * 0.215, 0.13, 0.262], [-0.06, s * 0.68, 0], 1, () => {
        const stitch = (x: number, y: number) =>
          b.ball('#f6b651', [x, y, 0.0165], 0.0024, [2.6, 0.9, 0.7], { soft: 0.6 }, 0.6)
        for (let i = -5; i <= 5; i++) (stitch(i * 0.0145, -0.068), stitch(i * 0.0155, 0.062))
        for (let i = 0; i < 9; i++)
          for (const t of [-1, 1])
            b.ball('#f6b651', [t * 0.075, -0.06 + i * 0.0142, 0.0165], 0.0024, [0.9, 2.6, 0.7], { soft: 0.6 }, 0.6) // prettier-ignore
      })
    this.coat.add((this.trim = new T.Mesh(b.geometry(), toy)))
    // There should be one here.
    const y1 = up[1]
    const l = new Kit(64)
    for (const [i, s] of [1, -1, 1].entries())
      l.rope(cotton, [[0.055 + i * 0.006, y1[0], y1[1]], [0.06 + i * 0.012, y1[0] - 0.012, y1[1] + 0.028], [0.06 + s * 0.02, y1[0] - 0.045 - i * 0.01, y1[1] + 0.02], [0.06 + s * 0.012, y1[0] - 0.07 - i * 0.008, y1[1] + 0.024]], 0.0032, 0.0026, { soft: 0.7 }, 20, 6) // prettier-ignore
    this.stub = new T.Mesh(l.geometry(), toy)
    const n = new Kit(65)
    fix(n, 1)
    this.sewn = new T.Mesh(n.geometry(), toy)
    this.sewn.visible = false
    this.coat.add(this.stub, this.sewn)

    // The head, which is where it gets familiar.
    this.face = bigMaterial(light, { kind: 'cloth', grain: 0.0019, pale: 0.72 })
    const h = new Kit(66)
    h.ball(skin, MID, 0.255, [1.04, 0.96, 0.98], linen, 6)
    const on = (x: number, y: number, draw: () => void) => {
      // Square to the head at this spot.
      va.set(x / 1.04, y / 0.96, 0)
      const z = Math.sqrt(Math.max(0, 0.255 ** 2 - va.lengthSq()))
      h.at([x, MID[1] + y, MID[2] + z * 0.98], [-Math.atan2(y, z), Math.atan2(x, z), 0], 1, draw)
    }
    for (const s of [-1, 1])
      on(s * 0.158, -0.052, () => h.ball('#ff8f8a', [0, 0, -0.004], 0.03, [1.25, 0.85, 0.3], { soft: 1 }, 3))
    this.head.position.copy(NECK)
    this.coat.add(this.head)
    this.head.add(new T.Mesh(h.geometry(), this.face))
    // Buttons for eyes would have been too much.
    const eyes = new Kit(67),
      arcs = new Kit(70)
    for (const s of [-1, 1]) {
      const c: XYZ = [s * 0.1, 0.216, 0.2405]
      const tag = (q: T.BufferGeometry) => {
        const f = q.getAttribute('aFace')
        for (let i = 0; i < f.count; i++) f.setXYZW(i, ...c, 1)
      }
      eyes.push(c, [-0.05, s * 0.4, 0])
      tag(eyes.ball('#17131f', [0, 0, 0], 0.041, [1, 1.24, 0.42], { gloss: 0.96 }, 4))
      tag(eyes.ball('#ffffff', [-0.011 - s * 0.002, 0.02, 0.0125], 0.0118, [1, 1, 0.32], { glow: 0.3 }, 2))
      tag(eyes.ball('#ffffff', [0.013, -0.019, 0.0138], 0.0052, [1, 1, 0.3], { glow: 0.2 }, 1.5))
      eyes.pop()
      arcs.at(
        c,
        [-0.05, s * 0.4, 0],
        1,
        () =>
        arcs.rope(ink, [[-0.043, -0.012, 0.004], [-0.024, 0.018, 0.011], [0, 0.029, 0.013], [0.024, 0.018, 0.011], [0.043, -0.012, 0.004]], 0.0085, 0.0085, { gloss: 0.5 }, 26, 12), // prettier-ignore
      )
    }
    this.eyes = new T.Mesh(eyes.geometry(), this.face)
    this.arcs = new T.Mesh(arcs.geometry(), this.face)
    this.arcs.visible = false
    const o = new Kit(71),
      mc: XYZ = [0, 0.12, 0.2475]
    for (const q of [o.ball('#5a1420', mc, 0.034, [1.15, 1, 0.42], { gloss: 0.2 }, 3), o.ball('#ff7d86', [0, 0.11, 0.2565], 0.019, [1.1, 0.7, 0.4], {}, 2.4)]) {
      const f = q.getAttribute('aFace')
      for (let i = 0; i < f.count; i++) f.setXYZW(i, ...mc, 2)
    } // prettier-ignore
    this.talking = new T.Mesh(o.geometry(), this.face)
    const m0 = new Kit(72)
    m0.rope(ink, [[-0.05, 0.137, 0.2455], [-0.028, 0.119, 0.2525], [0, 0.112, 0.2535], [0.028, 0.119, 0.2525], [0.05, 0.137, 0.2455]], 0.0062, 0.0062, { gloss: 0.4 }, 26, 12) // prettier-ignore
    for (const x of [-1, 1]) m0.ball(ink, [x * 0.05, 0.137, 0.2455], 0.0062, [1, 1, 1], { gloss: 0.4 }, 1)
    this.smile = new T.Mesh(m0.geometry(), this.face)
    this.head.add(this.eyes, this.arcs, this.talking, this.smile)
    // The antenna moves by itself.
    const a0 = new Kit(73)
    a0.rope(
      ink,
      [
        [0, -0.02, 0],
        [0.01, 0.08, 0],
        [0.05, 0.16, 0],
      ],
      0.0145,
      0.012,
      {},
      26,
      16,
    )
    a0.ball(colour, [0.055, 0.19, 0], 0.05, [1, 1, 1], { gloss: 0.7, glow: 0.12 }, 4)
    this.wire.position.set(0, 0.435, -0.005)
    this.wire.add(new T.Mesh(a0.geometry(), bigMaterial(light, { pale: 0.8 })))
    this.head.add(this.wire)

    const knit = () => bigMaterial(light, { kind: 'cloth', grain: 0.0032, pale: 0.9 })
    this.sleeves = [new Sleeve(knit(), colour), new Sleeve(knit(), colour)]
    this.hands = [new T.Group(), new T.Group()]
    this.reach = [new T.Vector3(), new T.Vector3()]
    for (const [i, s] of [1, -1].entries()) {
      this.hands[i].add(new T.Mesh(mitten(s), this.face))
      this.coat.add(this.sleeves[i].mesh, this.hands[i])
    }
    g.add(this.coat)
    g.traverse((o) => (o.frustumCulled = false))
    g.visible = false
  }

  /** As good as new. */
  mend(on = true) {
    this.sewn.visible = on
    this.stub.visible = !on
  }
  /** Seen through its own eyes there is no head, and not much coat. */
  mine(on: boolean) {
    this.head.visible = this.torso.visible = this.trim.visible = !on
    this.stub.visible = !on && !this.sewn.visible
  }
  /** The middle of the head, in the world. */
  eye(o = new T.Vector3()) {
    return o.set(0, 0.2, 0.01).applyMatrix4(this.head.matrixWorld)
  }
  /** Where a spot on the coat is, in the world. */
  spot(x: number, y: number, z: number, o = new T.Vector3()) {
    this.coat.updateWorldMatrix(true, false)
    return o.set(x, y, z).applyMatrix4(this.coat.matrixWorld)
  }
  blink() {
    this.blinking = 1
  }
  /** Be there already. */
  settle() {
    this.bend.set(this.bend.to)
    this.tilt.set(this.tilt.to)
    this.update(0, 0, true)
    this.update(0, 0, true)
  }

  update(dt: number, time: number, now = false) {
    if (!this.group.visible && !now) return
    this.coat.rotation.x = this.bend.step(dt) + 0.006 * Math.sin(time * 1.1)
    this.coat.scale.setScalar(1 + 0.004 * Math.sin(time * 1.1))
    this.group.updateWorldMatrix(true, false)
    this.coat.updateWorldMatrix(true, false)
    inv.copy(this.coat.matrixWorld).invert()

    // Head.
    if (this.gazing) {
      va.copy(this.gaze)
        .applyMatrix4(inv)
        .sub(vb.copy(NECK).add(vc.set(0, 0.2, 0)))
      this.yaw.to = clamp(Math.atan2(va.x, va.z), -1.1, 1.1)
      this.pitch.to = clamp(-Math.atan2(va.y, Math.hypot(va.x, va.z)), -0.7, 1.05)
    } else this.yaw.to = this.pitch.to = 0
    if (now) (this.yaw.set(this.yaw.to), this.pitch.set(this.pitch.to))
    this.head.rotation.set(this.pitch.step(dt), this.yaw.step(dt), this.tilt.step(dt), 'YXZ')

    // Arms.
    for (const [i, s] of [1, -1].entries()) {
      const hand = this.hands[i]
      va.copy(this.reach[i]).applyMatrix4(inv)
      hand.position.lerp(va, now ? 1 : ease(this.haste, dt))
      vb.copy(SHOULDER)
      vb.x *= s
      // Elbows go out and down.
      vc.copy(vb).add(hand.position).multiplyScalar(0.5)
      const slack = Math.max(0, 0.62 - vb.distanceTo(hand.position))
      vc.x += s * (0.08 + slack * 0.55)
      vc.y -= 0.06 + slack * 0.75
      vd.copy(hand.position).sub(vc).normalize()
      this.sleeves[i].lay(vb, vc, va.copy(hand.position).addScaledVector(vd, -0.045))
      // Along the arm, unless there is something on it.
      qa.setFromUnitVectors(forward, vd)
      hand.quaternion.copy(qa).slerp(qb.setFromEuler(this.turn[i]), this.palm[i])
    }

    // The antenna is late for everything.
    const swing = this.tilt.x * 1.5 + this.yaw.x * 0.5
    if (dt > 0 && !now) this.spring.kick(-(swing - this.was) * 9)
    this.was = swing
    this.wire.rotation.z = this.spring.step(dt) + 0.05 * Math.sin(time * 1.3)
    this.wire.rotation.x = 0.04 * Math.sin(time * 1.7 + 1)

    this.blinkIn -= dt
    if (this.blinkIn < 0) {
      this.blinkIn = 2.4 + 3.4 * Math.random()
      this.blinking = 1
    }
    this.blinking = Math.max(0, this.blinking - dt / 0.34)
    const u = this.face.uniforms.uObj.value
    u.x = this.sing
    u.y = Math.sin(Math.min(1, this.blinking) * Math.PI)
    this.arcs.visible = this.joy
    this.eyes.visible = !this.joy
    this.quiet = this.sing > 0.03 ? 0 : this.quiet + dt
    this.talking.visible = this.quiet < 0.25
    this.smile.visible = !this.talking.visible
  }
}
/** Good for holding things. `s` says which side the thumb is on. */
function mitten(s: number) {
  const k = new Kit(68)
  const g = new T.SphereGeometry(1, 96, 64)
  const p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    // Flat on top, and hollow in the middle, so that nothing rolls off.
    const r = Math.min(1, Math.hypot(x, z))
    if (y > 0) y = y * 0.36 - 0.24 * (1 - r * r) ** 2 * y
    else y *= 0.72
    // Longer towards the fingers.
    z *= z > 0 ? 1.28 : 0.98
    p.setXYZ(i, x * 0.086, y * 0.086, z * 0.086)
  }
  g.computeVertexNormals()
  k.add(g, skin, [0, 0, 0.016], [0, 0, 0], linen)
  k.rope(skin, [[-s * 0.055, -0.012, 0.0], [-s * 0.098, 0.004, 0.026], [-s * 0.112, 0.022, 0.062]], 0.032, 0.026, linen, 26, 24) // prettier-ignore
  k.ball(skin, [-s * 0.112, 0.022, 0.062], 0.0262, [1, 1, 1], linen, 3)
  // Sewn round the edge.
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * TAU,
      x = Math.sin(a),
      z = Math.cos(a)
    if (-s * x > 0.55 && z > -0.5 && z < 0.55) continue
    const zz = z * (z > 0 ? 1.28 : 0.98)
    k.at([x * 0.0868, -0.004, 0.016 + zz * 0.0868], [0, Math.atan2(x * (z > 0 ? 1.28 : 0.98), z), 0], 1, () =>
      k.ball('#e0a45c', [0, 0, 0], 0.0019, [2.4, 1, 0.8], { soft: 0.6 }, 0.6),
    )
  }
  return k.geometry()
}
const va = new T.Vector3(),
  vb = new T.Vector3(),
  vc = new T.Vector3(),
  vd = new T.Vector3(),
  forward = new T.Vector3(0, 0, 1),
  inv = new T.Matrix4(),
  qa = new T.Quaternion(),
  qb = new T.Quaternion()
