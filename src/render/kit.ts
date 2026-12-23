/** Build one mesh out of many coloured primitives. Sizes are in "tree heights": a tree is 1 tall. */
import * as T from 'three'

export type XYZ = [number, number, number]
export interface Look {
  /** 0..1 always lit, 1..2 lit at night. */
  glow?: number
  gloss?: number
  sway?: number
  soft?: number
}

/** The last few boxes that were made. Paper comes in piles, and every sheet is the same. */
const boxes = new Map<string, T.BufferGeometry>()
function rounded(size: XYZ, r: number) {
  const key = [...size, r].join()
  const made = boxes.get(key)
  if (made) return made
  // Two steps round every corner, and a long one in between.
  const g = new T.BoxGeometry(1, 1, 1, 5, 5, 5)
  const P = g.getAttribute('position').array,
    N = g.getAttribute('normal').array
  for (let i = 0; i < P.length; i += 3) {
    let l = 0
    for (let k = 0; k < 3; k++) l += (P[i + k] - Math.sign(P[i + k]) * 0.1) ** 2
    l = Math.sqrt(l)
    for (let k = 0; k < 3; k++) {
      const way = Math.sign(P[i + k]),
        n = (P[i + k] - way * 0.1) / l
      P[i + k] = way * (size[k] / 2 - r) + n * r
      N[i + k] = n
    }
  }
  if (boxes.size > 24) boxes.clear()
  boxes.set(key, g)
  return g
}

/** What every point knows, and in how many numbers. */
const knows = { position: 3, normal: 3, color: 3, aFx: 4, aFace: 4 }

export class Kit {
  private parts: T.BufferGeometry[] = []
  private stack: T.Matrix4[] = [new T.Matrix4()]
  private look: Look = {}
  private rnd: () => number

  constructor(seed = 1) {
    let s = seed * 7919
    this.rnd = () => {
      s = (s * 16807 + 11) % 2147483647
      return s / 2147483647
    }
  }
  random(a = 0, b = 1) {
    return a + this.rnd() * (b - a)
  }

  /** Default look for the parts that follow. */
  set(look: Look) {
    this.look = look
    return this
  }

  push(pos: XYZ = [0, 0, 0], rot: XYZ = [0, 0, 0], scale: number | XYZ = 1) {
    const s = typeof scale === 'number' ? new T.Vector3(scale, scale, scale) : new T.Vector3(...scale)
    const m = new T.Matrix4().compose(
      new T.Vector3(...pos),
      new T.Quaternion().setFromEuler(new T.Euler(...rot)),
      s,
    )
    this.stack.push(this.stack[this.stack.length - 1].clone().multiply(m))
    return this
  }
  pop() {
    this.stack.pop()
    return this
  }
  at(pos: XYZ, rot: XYZ, scale: number | XYZ, draw: () => void) {
    this.push(pos, rot, scale)
    draw()
    return this.pop()
  }

  add(
    geometry: T.BufferGeometry,
    color: T.ColorRepresentation,
    pos: XYZ = [0, 0, 0],
    rot: XYZ = [0, 0, 0],
    look: Look = {},
  ) {
    const m = new T.Matrix4().compose(
      new T.Vector3(...pos),
      new T.Quaternion().setFromEuler(new T.Euler(...rot)),
      new T.Vector3(1, 1, 1),
    )
    m.premultiply(this.stack[this.stack.length - 1])
    // By hand, all in one go. A single object can be made of hundreds of these.
    const P = geometry.getAttribute('position').array,
      N = geometry.getAttribute('normal').array,
      I = geometry.index?.array
    const n = P.length / 3
    const at = new Float32Array(n * 3),
      up = new Float32Array(n * 3),
      col = new Float32Array(n * 3),
      fx = new Float32Array(n * 4)
    const e = m.elements,
      q = new T.Matrix3().getNormalMatrix(m).elements
    const { r, g: green, b } = new T.Color(color)
    const { glow = 0, gloss = 0.12, sway = 0, soft = 0 } = { ...this.look, ...look }
    for (let i = 0; i < n; i++) {
      const o = i * 3
      let x = P[o],
        y = P[o + 1],
        z = P[o + 2]
      at[o] = e[0] * x + e[4] * y + e[8] * z + e[12]
      at[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]
      at[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]
      x = N[o]
      y = N[o + 1]
      z = N[o + 2]
      const nx = q[0] * x + q[3] * y + q[6] * z,
        ny = q[1] * x + q[4] * y + q[7] * z,
        nz = q[2] * x + q[5] * y + q[8] * z
      const k = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1)
      up[o] = nx * k
      up[o + 1] = ny * k
      up[o + 2] = nz * k
      col[o] = r
      col[o + 1] = green
      col[o + 2] = b
      fx[i * 4] = glow
      fx[i * 4 + 1] = gloss
      fx[i * 4 + 2] = sway
      fx[i * 4 + 3] = soft
    }
    // Points are shared: a ball has six times as many corners as it has points.
    const ix = I ? new Uint32Array(I) : Uint32Array.from({ length: n }, (_, i) => i)
    // Mirrored parts need their triangles turned round again.
    if (m.determinant() < 0)
      for (let i = 0; i + 2 < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]]
    const g = new T.BufferGeometry()
    g.setIndex(new T.BufferAttribute(ix, 1))
    g.setAttribute('position', new T.BufferAttribute(at, 3))
    g.setAttribute('normal', new T.BufferAttribute(up, 3))
    g.setAttribute('color', new T.BufferAttribute(col, 3))
    g.setAttribute('aFx', new T.BufferAttribute(fx, 4))
    g.setAttribute('aFace', new T.BufferAttribute(new Float32Array(n * 4), 4))
    this.parts.push(g)
    return g
  }

  ball(color: T.ColorRepresentation, pos: XYZ, r: number, scale: XYZ = [1, 1, 1], look?: Look, detail = 1) {
    const g = new T.SphereGeometry(r, Math.round(18 * detail), Math.round(12 * detail)).scale(...scale)
    return this.add(g, color, pos, [0, 0, 0], look)
  }
  /** Faceted lump, for stones and tufts. */
  lump(
    color: T.ColorRepresentation,
    pos: XYZ,
    r: number,
    scale: XYZ = [1, 1, 1],
    jitter = 0.12,
    look?: Look,
    detail = 1,
  ) {
    const g = new T.IcosahedronGeometry(r, detail)
    const p = g.getAttribute('position')
    const k = this.random(0, 90)
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i)
      const h =
        Math.sin(Math.round(x * 900) * 12.9 + Math.round(y * 900) * 78.2 + Math.round(z * 900) * 37.7 + k) *
        43758.5
      const f = 1 + (h - Math.floor(h) - 0.5) * 2 * jitter
      p.setXYZ(i, x * f * scale[0], y * f * scale[1], z * f * scale[2])
    }
    g.computeVertexNormals()
    return this.add(g, color, pos, [0, 0, 0], look)
  }
  tube(
    color: T.ColorRepresentation,
    pos: XYZ,
    bottom: number,
    h: number,
    top = bottom,
    rot: XYZ = [0, 0, 0],
    look?: Look,
    n = 18,
  ) {
    return this.add(new T.CylinderGeometry(top, bottom, h, n), color, pos, rot, look)
  }
  cone(
    color: T.ColorRepresentation,
    pos: XYZ,
    r: number,
    h: number,
    rot: XYZ = [0, 0, 0],
    look?: Look,
    n = 18,
  ) {
    return this.add(new T.ConeGeometry(r, h, n), color, pos, rot, look)
  }
  box(color: T.ColorRepresentation, pos: XYZ, size: XYZ, round = 0.03, rot: XYZ = [0, 0, 0], look?: Look) {
    const r = Math.min(round, Math.min(...size) * 0.49)
    return this.add(r > 0 ? rounded(size, r) : new T.BoxGeometry(...size), color, pos, rot, look)
  }
  ring(
    color: T.ColorRepresentation,
    pos: XYZ,
    r: number,
    tube: number,
    rot: XYZ = [0, 0, 0],
    look?: Look,
    arc = Math.PI * 2,
  ) {
    return this.add(new T.TorusGeometry(r, tube, 8, 28, arc), color, pos, rot, look)
  }
  /** Profile of [radius, height] points turned on a lathe. */
  lathe(
    color: T.ColorRepresentation,
    pos: XYZ,
    profile: [number, number][],
    rot: XYZ = [0, 0, 0],
    look?: Look,
    n = 22,
  ) {
    return this.add(
      new T.LatheGeometry(
        profile.map(([x, y]) => new T.Vector2(x, y)),
        n,
      ),
      color,
      pos,
      rot,
      look,
    )
  }
  /** Tapering tube through points. */
  rope(
    color: T.ColorRepresentation,
    points: XYZ[],
    r0: number,
    r1 = r0,
    look?: Look,
    segments = 14,
    sides = 8,
  ) {
    const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
    const g = new T.TubeGeometry(curve, segments, 1, sides)
    const p = g.getAttribute('position')
    const c = new T.Vector3()
    for (let i = 0; i <= segments; i++) {
      curve.getPointAt(i / segments, c)
      const r = r0 + (r1 - r0) * (i / segments)
      for (let j = 0; j <= sides; j++) {
        const k = i * (sides + 1) + j
        p.setXYZ(k, c.x + (p.getX(k) - c.x) * r, c.y + (p.getY(k) - c.y) * r, c.z + (p.getZ(k) - c.z) * r)
      }
    }
    return this.add(g, color, [0, 0, 0], [0, 0, 0], look)
  }
  /** Flat outline with a little thickness, in the XY plane. */
  plate(
    color: T.ColorRepresentation,
    outline: [number, number][],
    depth: number,
    pos: XYZ = [0, 0, 0],
    rot: XYZ = [0, 0, 0],
    look?: Look,
  ) {
    const shape = new T.Shape(outline.map(([x, y]) => new T.Vector2(x, y)))
    const bevel = Math.min(depth * 0.3, 0.02)
    const g = new T.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelSegments: 1,
      curveSegments: 10,
    })
    g.translate(0, 0, -depth / 2)
    return this.add(g, color, pos, rot, look)
  }

  /**
   * A tiny face looking along +Z: two bead eyes and a mouth that opens when it sings.
   * `r` is roughly the distance between the eyes.
   */
  face(
    pos: XYZ,
    r: number,
    o: {
      mouth?: boolean
      beak?: T.ColorRepresentation
      cheeks?: boolean
      tilt?: number
      white?: boolean
      /** Smoother, for somebody who will be looked at from close up. */
      detail?: number
    } = {},
  ) {
    const [x, y, z] = pos,
      fine = o.detail ?? 1
    const tag = (g: T.BufferGeometry, c: XYZ, kind: number) => {
      const m = this.stack[this.stack.length - 1]
      const v = new T.Vector3(...c).applyMatrix4(m)
      const f = g.getAttribute('aFace')
      for (let i = 0; i < f.count; i++) f.setXYZW(i, v.x, v.y, v.z, kind)
    }
    for (const s of [-1, 1]) {
      const c: XYZ = [x + s * r * 0.5, y, z]
      if (o.white)
        tag(
          this.ball(
            '#fffaf0',
            [c[0], c[1], c[2] - r * 0.05],
            r * 0.26,
            [1, 1.1, 0.6],
            { gloss: 0.5 },
            0.7 * fine,
          ),
          c,
          1,
        )
      tag(
        this.ball(
          '#17131f',
          [c[0], c[1], c[2] + (o.white ? r * 0.08 : 0)],
          r * (o.white ? 0.15 : 0.19),
          [1, 1.25, 0.65],
          { gloss: 0.95 },
          0.7 * fine,
        ),
        c,
        1,
      )
      tag(
        this.ball(
          '#ffffff',
          [c[0] - r * 0.05, c[1] + r * 0.09, c[2] + r * (o.white ? 0.16 : 0.105)],
          r * 0.055,
          [1, 1, 0.6],
          { glow: 0.35 },
          0.4 * fine,
        ),
        c,
        1,
      )
      if (o.cheeks !== false)
        this.ball(
          '#ff8f8a',
          [x + s * r * 0.82, y - r * 0.32, z - r * 0.08],
          r * 0.13,
          [1.2, 0.8, 0.35],
          { soft: 1 },
          0.5 * fine,
        )
    }
    if (o.beak)
      this.cone(
        o.beak,
        [x, y - r * 0.28, z + r * 0.14],
        r * 0.17,
        r * 0.42,
        [Math.PI / 2, 0, 0],
        { gloss: 0.4 },
        10,
      )
    else if (o.mouth !== false) {
      const c: XYZ = [x, y - r * 0.46, z + r * 0.02]
      tag(this.ball('#5a1420', c, r * 0.16, [1.15, 1, 0.45], { gloss: 0.2 }, 0.6 * fine), c, 2)
      tag(
        this.ball(
          '#ff7d86',
          [c[0], c[1] - r * 0.05, c[2] + r * 0.035],
          r * 0.09,
          [1.1, 0.7, 0.4],
          {},
          0.5 * fine,
        ),
        c,
        2,
      )
    }
  }

  /** Everything drawn inside turns about a point: kind 3 like a sail, 4 like a carousel. */
  spinning(pos: XYZ, kind: 3 | 4, draw: () => void) {
    const from = this.parts.length
    draw()
    const v = new T.Vector3(...pos).applyMatrix4(this.stack[this.stack.length - 1])
    for (const g of this.parts.slice(from)) {
      const f = g.getAttribute('aFace')
      for (let i = 0; i < f.count; i++) f.setXYZW(i, v.x, v.y, v.z, kind)
    }
  }

  /** All of it in one piece. */
  geometry(): T.BufferGeometry {
    const g = new T.BufferGeometry()
    let points = 0,
      corners = 0
    for (const p of this.parts) {
      points += p.getAttribute('position').count
      corners += p.index!.count
    }
    for (const [name, size] of Object.entries(knows)) {
      const all = new Float32Array(points * size)
      let at = 0
      for (const p of this.parts) {
        const { array } = p.getAttribute(name)
        all.set(array, at)
        at += array.length
      }
      g.setAttribute(name, new T.BufferAttribute(all, size))
    }
    const ix = points > 65535 ? new Uint32Array(corners) : new Uint16Array(corners)
    let i = 0,
      from = 0
    for (const p of this.parts) {
      for (const k of p.index!.array) ix[i++] = from + k
      from += p.getAttribute('position').count
    }
    g.setIndex(new T.BufferAttribute(ix, 1))
    g.computeBoundingSphere()
    g.computeBoundingBox()
    return g
  }
}
