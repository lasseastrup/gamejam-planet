/** Arms and mittens, for anybody in this line of work, whatever size they are. */
import * as T from 'three'
import { lerp, TAU } from '../core/util'
import { Kit, type Look } from './kit'

const skin = '#ffe9cf'
const linen: Look = { soft: 0.7, gloss: 0.02 }
const va = new T.Vector3(),
  vb = new T.Vector3()

/** An arm of a coat: baggy, and as long as it needs to be. */
export class Sleeve {
  readonly mesh: T.Mesh
  /** `n` rings along it, of `m` points each. */
  constructor(
    material: T.Material,
    colour: string,
    look: Look,
    private readonly n = 22,
    private readonly m = 26,
  ) {
    const count = (n + 1) * (m + 1)
    const g = new T.BufferGeometry()
    for (const k of ['position', 'normal'])
      g.setAttribute(k, new T.BufferAttribute(new Float32Array(count * 3), 3).setUsage(T.DynamicDrawUsage))
    const fx = new Float32Array(count * 4),
      flat = new Float32Array(count * 4)
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= m; j++) {
        const at = (i * (m + 1) + j) * 4,
          u = (j / m) * TAU
        fx.set([0, look.gloss ?? 0, 0, look.soft ?? 0], at)
        // Where it was on the roll of cloth, so that the threads stay put when it bends.
        flat.set([Math.cos(u) * 0.08, 1 + (i / n) * 0.5, Math.sin(u) * 0.08, 0], at)
      }
    g.setAttribute('color', new T.BufferAttribute(new Float32Array(count * 3), 3))
    g.setAttribute('aFx', new T.BufferAttribute(fx, 4))
    g.setAttribute('aFace', new T.BufferAttribute(flat, 4))
    const ix: number[] = []
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++) {
        const a = i * (m + 1) + j,
          b = a + m + 1
        ix.push(a, a + 1, b, a + 1, b + 1, b)
      }
    g.setIndex(ix)
    this.mesh = new T.Mesh(g, material)
    this.mesh.frustumCulled = false
    this.dye(colour)
  }
  dye(colour: string) {
    const c = new T.Color(colour),
      a = this.mesh.geometry.getAttribute('color') as T.BufferAttribute
    for (let i = 0; i < a.count; i++) a.setXYZ(i, c.r, c.g, c.b)
    a.needsUpdate = true
  }
  private readonly curve = new T.QuadraticBezierCurve3()
  lay(a: T.Vector3, elbow: T.Vector3, b: T.Vector3) {
    const { curve, n, m } = this
    curve.v0.copy(a)
    curve.v1.copy(elbow)
    curve.v2.copy(b)
    const p = this.mesh.geometry.getAttribute('position') as T.BufferAttribute,
      q = this.mesh.geometry.getAttribute('normal') as T.BufferAttribute
    side.set(1, 0, 0)
    for (let i = 0; i <= n; i++) {
      const k = i / n
      curve.getPoint(k, va)
      curve.getTangent(k, along)
      side.addScaledVector(along, -side.dot(along)).normalize()
      up.crossVectors(along, side)
      // Baggy, with a few creases at the elbow, and turned back at the wrist.
      const crease = 0.004 * Math.sin(k * 41) * Math.sin(k * Math.PI)
      const cuff = k > 0.9 ? 0.009 : 0
      const end = i === n ? 0.7 : 1
      const r = (lerp(0.092, 0.072, k) + crease + cuff) * end
      for (let j = 0; j <= m; j++) {
        const u = (j / m) * TAU
        vb.copy(side).multiplyScalar(Math.cos(u)).addScaledVector(up, Math.sin(u))
        const at = i * (m + 1) + j
        p.setXYZ(at, va.x + vb.x * r, va.y + vb.y * r, va.z + vb.z * r)
        q.setXYZ(at, vb.x, vb.y, vb.z)
      }
    }
    p.needsUpdate = q.needsUpdate = true
  }
}
const along = new T.Vector3(),
  side = new T.Vector3(),
  up = new T.Vector3()

/** Good for holding things. `s` says which side the thumb is on. */
export function mitten(s: number, detail = 1) {
  const k = new Kit(68)
  const g = new T.SphereGeometry(1, Math.round(96 * detail), Math.round(64 * detail))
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
  k.rope(skin, [[-s * 0.055, -0.012, 0.0], [-s * 0.098, 0.004, 0.026], [-s * 0.112, 0.022, 0.062]], 0.032, 0.026, linen, Math.round(26 * detail), Math.round(24 * detail)) // prettier-ignore
  k.ball(skin, [-s * 0.112, 0.022, 0.062], 0.0262, [1, 1, 1], linen, 3 * detail)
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
