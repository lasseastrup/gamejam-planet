/**
 * The name of the game. Every letter is a piece of felt on another piece of felt, sewn on by hand:
 * outlines are traced from the typeface, given an edge, and covered in fluff.
 */
import * as T from 'three'
import { atOnce } from '../core/slowly'
import { NOISE_GLSL } from '../tinyplanet/render/shaders/noise'

/** A square with one letter in it, in pixels: how big, and where the letter stands. */
const EM = 240,
  N = 384,
  OX = 74,
  OY = 288
/** How far the backing sticks out, and where in that the stitches run. */
const MARGIN = 0.092,
  SEAM = 0.058
const MAP = 128

type Loop = [number, number][]

/** How much ink there is in every pixel, with this much of an outline. */
function ink(ch: string, grow = 0) {
  const c = document.createElement('canvas')
  c.width = c.height = N
  const q = c.getContext('2d', { willReadFrequently: true })!
  q.font = `400 ${EM}px 'Lilita One'`
  q.lineJoin = 'round'
  q.fillText(ch, OX, OY)
  if (grow) {
    q.lineWidth = grow * 2 * EM
    q.strokeText(ch, OX, OY)
  }
  const d = q.getImageData(0, 0, N, N).data,
    a = new Float32Array(N * N)
  for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3] / 255
  return a
}

/** Round the edge of it, with the inside always on the left. Marching squares. */
function trace(a: Float32Array): Loop[] {
  const next = new Map<number, number>(),
    spot = new Map<number, [number, number]>()
  const along = (p: number, q: number) => (0.5 - p) / (q - p)
  for (let y = 0; y < N - 1; y++)
    for (let x = 0; x < N - 1; x++) {
      const i = y * N + x,
        A = a[i],
        B = a[i + 1],
        C = a[i + N + 1],
        D = a[i + N]
      const k = (A > 0.5 ? 1 : 0) | (B > 0.5 ? 2 : 0) | (C > 0.5 ? 4 : 0) | (D > 0.5 ? 8 : 0)
      if (!k || k === 15) continue
      const top = i * 2,
        left = i * 2 + 1,
        right = (i + 1) * 2 + 1,
        bottom = (i + N) * 2
      const go = (from: number, to: number) => {
        next.set(from, to)
        for (const e of [from, to])
          if (e === top) spot.set(e, [x + along(A, B), y])
          else if (e === bottom) spot.set(e, [x + along(D, C), y + 1])
          else if (e === left) spot.set(e, [x, y + along(A, D)])
          else spot.set(e, [x + 1, y + along(B, C)])
      }
      if (k === 1 || k === 5) go(left, top)
      if (k === 4 || k === 5) go(right, bottom)
      if (k === 2 || k === 10) go(top, right)
      if (k === 8 || k === 10) go(bottom, left)
      if (k === 3) go(left, right)
      if (k === 6) go(top, bottom)
      if (k === 12) go(right, left)
      if (k === 9) go(bottom, top)
      if (k === 14) go(top, left)
      if (k === 13) go(right, top)
      if (k === 11) go(bottom, right)
      if (k === 7) go(left, bottom)
    }
  const loops: Loop[] = []
  while (next.size) {
    const start = next.keys().next().value!
    const loop: Loop = []
    let e: number | undefined = start
    while (e !== undefined && next.has(e)) {
      const [x, y] = spot.get(e)!
      loop.push([(x + 0.5 - OX) / EM, (OY - y - 0.5) / EM])
      const n: number = next.get(e)!
      next.delete(e)
      e = n
    }
    if (loop.length > 20) loops.push(loop)
  }
  return loops
}
const length = (l: Loop) =>
  l.reduce((s, p, i) => s + Math.hypot(p[0] - l[(i + 1) % l.length][0], p[1] - l[(i + 1) % l.length][1]), 0)
/** The same line, a little steadier, with points this far apart. */
function even(l: Loop, step: number, calm = 2): Loop {
  for (let k = 0; k < calm; k++)
    l = l.map((p, i) => {
      const a = l[(i + l.length - 1) % l.length],
        b = l[(i + 1) % l.length]
      return [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4]
    })
  const total = length(l),
    n = Math.max(8, Math.round(total / step)),
    out: Loop = []
  let i = 0,
    done = 0
  for (let k = 0; k < n; k++) {
    const want = (k / n) * total
    for (;;) {
      const p = l[i % l.length],
        q = l[(i + 1) % l.length],
        d = Math.hypot(p[0] - q[0], p[1] - q[1])
      if (done + d >= want || i > l.length * 2) {
        const f = d ? (want - done) / d : 0
        out.push([p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f])
        break
      }
      done += d
      i++
    }
  }
  return out
}
const area = (l: Loop) =>
  l.reduce((s, p, i) => s + p[0] * l[(i + 1) % l.length][1] - l[(i + 1) % l.length][0] * p[1], 0) / 2

/** A sheet of something with that outline: this thick, with an edge that is this round. */
function sheet(loops: Loop[], thick: number, bevel: number) {
  const pos: number[] = [],
    nor: number[] = [],
    ix: number[] = []
  // Up the side, and over the top.
  const rings: [off: number, z: number, out: number, up: number][] = [
    [bevel * 0.5, 0, 0.75, -0.66],
    [0, thick * 0.3, 1, 0],
  ]
  for (let i = 1; i <= 5; i++) {
    const a = (i / 5) * (Math.PI / 2)
    rings.push([bevel * (1 - Math.cos(a)), thick * (0.3 + 0.7 * Math.sin(a)), Math.cos(a), Math.sin(a)])
  }
  const fronts: T.Vector2[][] = [],
    firsts: number[] = [],
    backs: number[] = []
  for (const l of loops) {
    const m = l.length,
      base = pos.length / 3
    const out = l.map((_, i) => {
      const a = l[(i + m - 1) % m],
        b = l[(i + 1) % m],
        x = b[0] - a[0],
        y = b[1] - a[1],
        d = Math.hypot(x, y) || 1
      return [y / d, -x / d]
    })
    for (const [off, z, o, u] of rings)
      for (let i = 0; i < m; i++) {
        pos.push(l[i][0] - out[i][0] * off, l[i][1] - out[i][1] * off, z)
        nor.push(out[i][0] * o, out[i][1] * o, u)
      }
    for (let r = 0; r < rings.length - 1; r++)
      for (let i = 0; i < m; i++) {
        const a = base + r * m + i,
          b = base + r * m + ((i + 1) % m)
        ix.push(a, b, b + m, a, b + m, a + m)
      }
    const last = base + (rings.length - 1) * m
    fronts.push(
      Array.from({ length: m }, (_, i) => new T.Vector2(pos[(last + i) * 3], pos[(last + i) * 3 + 1])),
    )
    firsts.push(last)
    backs.push(base)
  }
  // The biggest is the outside. The rest are holes in it.
  const order = loops.map((_, i) => i).sort((a, b) => Math.abs(area(loops[b])) - Math.abs(area(loops[a])))
  const at = (list: number[]) => order.flatMap((k) => loops[k].map((_, i) => list[k] + i))
  const tris = T.ShapeUtils.triangulateShape(
    fronts[order[0]],
    order.slice(1).map((k) => fronts[k]),
  )
  const front = at(firsts),
    back = at(backs)
  for (const [a, b, c] of tris) {
    ix.push(front[a], front[b], front[c])
    ix.push(back[a], back[c], back[b])
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3))
  g.setIndex(ix)
  return g
}

/** Three times over is as good as a proper one. */
function blur(a: Float32Array, r: number) {
  const b = new Float32Array(a.length)
  const pass = (from: Float32Array, to: Float32Array, step: number, row: number) => {
    for (let y = 0; y < N; y++) {
      let s = 0
      for (let x = -r; x < N; x++) {
        if (x + r < N) s += from[y * row + (x + r) * step]
        if (x - r - 1 >= 0) s -= from[y * row + (x - r - 1) * step]
        if (x >= 0) to[y * row + x * step] = s / (2 * r + 1)
      }
    }
  }
  for (let k = 0; k < 3; k++) {
    pass(a, b, 1, N)
    pass(b, a, N, 1)
  }
  return a
}

interface Cut {
  letter: T.BufferGeometry
  backing: T.BufferGeometry
  /** Where every stitch goes: x, y, and which way. */
  stitches: [number, number, number][]
  puff: T.DataTexture
}
const LIFT = 0.052
const drawer = new Map<string, Cut>()
/** One of them, a snip at a time. */
export function* snip(ch: string): Generator<void, Cut> {
  const had = drawer.get(ch)
  if (had) return had
  const plain = ink(ch)
  yield
  const wide = ink(ch, MARGIN)
  yield
  const outline = (a: Float32Array, step: number) => trace(a).map((l) => even(l, step))
  const stitches: Cut['stitches'] = []
  for (const l of trace(ink(ch, SEAM))) {
    const total = length(l)
    if (total < 0.4) continue
    const n = Math.round(total / 0.084)
    const p = even(l, total / n, 6)
    for (let i = 0; i < p.length; i++) {
      const a = p[(i + p.length - 1) % p.length],
        b = p[(i + 1) % p.length]
      // Not where there is one already, coming back the other way.
      if (stitches.some(([x, y]) => Math.hypot(x - p[i][0], y - p[i][1]) < 0.045)) continue
      stitches.push([p[i][0], p[i][1], Math.atan2(b[1] - a[1], b[0] - a[0])])
    }
  }
  // Somewhere for the light to notice that it is stuffed, and pulled in where the stitches are.
  const holes = new Float32Array(N * N)
  for (const [x, y, a] of stitches)
    for (const s of [-1, 1]) {
      const cx = OX + (x + Math.cos(a) * 0.029 * s) * EM,
        cy = OY - (y + Math.sin(a) * 0.029 * s) * EM
      for (let j = -5; j <= 5; j++)
        for (let i = -5; i <= 5; i++) {
          const k = (Math.round(cy) + j) * N + Math.round(cx) + i
          if (k >= 0 && k < holes.length) holes[k] = Math.max(holes[k], 1 - Math.hypot(i, j) / 5)
        }
    }
  const maps: Float32Array[] = []
  for (const [a, r] of [
    [plain, 13],
    [wide, 7],
    [holes, 2],
    [plain, 5],
  ] as const) {
    yield
    maps.push(blur(a.slice(), r))
  }
  yield
  const px = new Uint8Array(MAP * MAP * 4),
    s = N / MAP
  for (let y = 0; y < MAP; y++)
    for (let x = 0; x < MAP; x++)
      for (let k = 0; k < 4; k++)
        px[(y * MAP + x) * 4 + k] =
          255 * Math.min(1, maps[k][Math.floor((y + 0.5) * s) * N + Math.floor((x + 0.5) * s)])
  const puff = new T.DataTexture(px, MAP, MAP)
  puff.magFilter = puff.minFilter = T.LinearFilter
  puff.needsUpdate = true
  yield
  const letter = sheet(outline(plain, 0.012), 0.075, 0.032).translate(0, 0, LIFT - 0.004)
  yield
  const c: Cut = { letter, backing: sheet(outline(wide, 0.016), LIFT, 0.02), stitches, puff }
  drawer.set(ch, c)
  return c
}
const cut = (ch: string) => atOnce(snip(ch))

const LIGHT = /* glsl */ `
uniform vec3 uKey;
vec3 lamp(vec3 base, vec3 N, vec3 V, float shade) {
  float n = dot(N, uKey);
  float diff = mix(max(n, 0.0), smoothstep(-0.45, 1.0, n), 0.6);
  vec3 col = base * (vec3(2.15, 1.92, 1.62) * diff * shade + mix(vec3(0.20, 0.13, 0.26), vec3(0.36, 0.40, 0.60), N.y * 0.5 + 0.5) * (0.5 + 0.5 * shade));
  // Fluff catches the light round the edges.
  float rim = pow(1.0 - max(dot(N, V), 0.0), 2.4);
  return col + (base * 0.8 + 0.12) * rim * vec3(0.85, 0.80, 0.95) * (0.35 + 0.65 * max(N.y * 0.6 + 0.4, 0.0));
}`
const FELT_VERT = /* glsl */ `
attribute float aShell;
uniform float uFluff;
varying vec3 vP, vN, vV; varying float vH;
void main() {
  vP = position; vH = aShell; vN = normal;
  vec3 p = position + normal * uFluff * aShell;
  // It has been in a pocket. None of it points the same way.
  p.xy += 0.55 * uFluff * aShell * aShell * vec2(sin(position.y * 31.0 + position.x * 17.0), cos(position.x * 29.0 - position.y * 13.0));
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`
const FELT_FRAG = /* glsl */ `
${NOISE_GLSL}
${LIGHT}
uniform mat3 normalMatrix; uniform vec3 uInk; uniform sampler2D uPuff; uniform float uUnder;
varying vec3 vP, vN, vV; varying float vH;
float dice(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec4 puff(vec2 p) { return texture2D(uPuff, vec2(${OX}.0 + p.x * ${EM}.0, ${OY}.0 - p.y * ${EM}.0) / ${N}.0); }
void main() {
  // Matted: whichever way a fibre started, it did not carry on like that.
  vec3 q = vP * 96.0 + 1.5 * vec3(snoise(vP * 17.0), snoise(vP * 17.0 + 9.0), 0.0);
  vec3 id = floor(q);
  float r = dice(id), long_ = 0.22 + 0.78 * r * r;
  if (vH > 0.0) {
    float d = length(fract(q) - 0.5);
    if (vH > long_ || d > 0.62 * (1.0 - 0.72 * vH / long_)) discard;
  }
  vec3 n = normalize(vN);
  float top = smoothstep(0.35, 0.95, n.z);
  vec4 a = puff(vP.xy);
  float e = 0.012;
  vec4 dx = puff(vP.xy + vec2(e, 0.0)) - puff(vP.xy - vec2(e, 0.0)), dy = puff(vP.xy + vec2(0.0, e)) - puff(vP.xy - vec2(0.0, e));
  float hx = uUnder > 0.5 ? dx.g * 0.5 - dx.b * 0.9 : dx.r * 2.6, hy = uUnder > 0.5 ? dy.g * 0.5 - dy.b * 0.9 : dy.r * 2.6;
  // Lumps, where the stuffing is.
  float w = snoise(vP * 5.0) * 0.5 + snoise(vP * 11.0) * 0.25;
  n = normalize(n + top * vec3(-hx * 1.5, -hy * 1.5, 0.0) + 0.10 * vec3(snoise(vP * 7.0 + 3.0), snoise(vP * 7.0 + 21.0), 0.0) + 0.22 * vec3(dice(id + 3.0) - 0.5, dice(id + 7.0) - 0.5, 0.0));
  // Fibres go every way there is.
  float s = 0.0;
  for (int i = 0; i < 3; i++) {
    float c = float(i) * 1.047 + 0.5 + 0.35 * w;
    vec2 u = mat2(cos(c), -sin(c), sin(c), cos(c)) * vP.xy;
    s += snoise(vec3(u * vec2(17.0, 150.0), float(i) * 5.0 + vP.z * 40.0));
  }
  vec3 base = uInk * (1.0 + 0.085 * s + 0.05 * w) * mix(0.80, 1.14, vH) * (0.93 + 0.14 * r);
  float shade = mix(0.72, 1.0, clamp(vH * 2.0 + 0.35, 0.0, 1.0));
  if (uUnder > 0.5) {
    // The letter leans over it.
    shade *= 1.0 - 0.62 * top * smoothstep(0.12, 0.85, puff(vP.xy + vec2(-0.020, 0.030)).a);
    shade *= 1.0 - 0.5 * top * a.b;
  } else shade *= mix(0.86, 1.04, smoothstep(0.45, 0.95, a.r));
  vec3 N = normalize(normalMatrix * n);
  gl_FragColor = vec4(lamp(base, N, normalize(vV), shade), 1.0);
}`
const THREAD_VERT = /* glsl */ `
attribute float aTurn;
uniform float uSewn;
varying vec3 vP, vN, vV;
void main() {
  float k = smoothstep(aTurn, aTurn + 0.06, uSewn * 1.06);
  vP = position;
  vN = normalize(normalMatrix * mat3(instanceMatrix) * normal);
  // Down at both ends, where it goes through.
  vec3 p = position;
  p.z -= 0.55 * p.x * p.x / 0.03;
  vec4 mv = modelViewMatrix * instanceMatrix * vec4(p * k, 1.0);
  vV = -mv.xyz;
  gl_Position = k > 0.0 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
}`
const THREAD_FRAG = /* glsl */ `
${LIGHT}
uniform vec3 uInk; varying vec3 vP, vN, vV;
void main() {
  float ply = 0.5 + 0.5 * sin(vP.x * 420.0 + atan(vP.y, vP.z) * 2.0);
  vec3 N = normalize(vN), V = normalize(vV);
  vec3 col = lamp(uInk * mix(0.62, 1.12, ply), N, V, 1.0);
  col += pow(max(dot(N, normalize(uKey + V)), 0.0), 28.0) * 0.35 * ply;
  gl_FragColor = vec4(col, 1.0);
}`

/** From up on the left, wherever you are standing. */
const key = { value: new T.Vector3(-0.42, 0.62, 0.66).normalize() }
export interface Letter {
  ch: string
  group: T.Group
  /** Where it belongs, in half-heights of the picture, and how big an em of it is. */
  home: T.Vector3
  size: number
  width: number
  /** Its middle, so that it turns round that. */
  sewn: T.IUniform<number>
}
const measure = (ch: string) => {
  const q = document.createElement('canvas').getContext('2d')!
  q.font = `400 ${EM}px 'Lilita One'`
  return q.measureText(ch).width / EM
}
let stitch: T.BufferGeometry | null = null
/** One line of the title, middled. `up` is where the letters stand. */
export function line(
  text: string,
  o: { colour: string; size: number; up: number; shells: number; thread?: string },
) {
  const out: Letter[] = []
  const gap = 0.05
  const widths = [...text].map(measure)
  let x = (-(widths.reduce((a, b) => a + b, 0) + gap * (text.length - 1)) / 2) * o.size
  stitch ??= new T.CapsuleGeometry(0.0125, 0.036, 3, 8).rotateZ(Math.PI / 2)
  const shells = new Float32Array(o.shells).map((_, i) => i / Math.max(1, o.shells - 1))
  for (const [i, ch] of [...text].entries()) {
    const c = cut(ch),
      w = widths[i]
    const group = new T.Group(),
      inner = new T.Group()
    inner.position.set(-w / 2, -0.35, 0)
    group.add(inner)
    const felt = (g: T.BufferGeometry, ink: string, under: number, fluff: number) => {
      const many = new T.InstancedBufferGeometry()
      many.index = g.index
      many.setAttribute('position', g.getAttribute('position'))
      many.setAttribute('normal', g.getAttribute('normal'))
      many.setAttribute('aShell', new T.InstancedBufferAttribute(shells, 1))
      many.instanceCount = o.shells
      const m = new T.Mesh(
        many,
        new T.ShaderMaterial({
          name: 'Felt',
          uniforms: {
            uKey: key,
            uInk: { value: new T.Color(ink) },
            uPuff: { value: c.puff },
            uUnder: { value: under },
            uFluff: { value: fluff },
          },
          vertexShader: FELT_VERT,
          fragmentShader: FELT_FRAG,
          side: T.DoubleSide,
        }),
      )
      m.frustumCulled = false
      inner.add(m)
    }
    felt(c.backing, '#fff0d0', 1, 0.013)
    felt(c.letter, o.colour, 0, 0.022)
    const sewn = { value: 0 }
    const row = new T.InstancedMesh(
      stitch.clone(),
      new T.ShaderMaterial({
        name: 'Thread',
        uniforms: { uKey: key, uInk: { value: new T.Color(o.thread ?? '#d9542f') }, uSewn: sewn },
        vertexShader: THREAD_VERT,
        fragmentShader: THREAD_FRAG,
      }),
      c.stitches.length,
    )
    const m4 = new T.Matrix4(),
      z = new T.Vector3(0, 0, 1),
      q = new T.Quaternion(),
      one = new T.Vector3(1, 1, 1)
    const turns = new Float32Array(c.stitches.length)
    c.stitches.forEach(([sx, sy, a], k) => {
      row.setMatrixAt(k, m4.compose(new T.Vector3(sx, sy, LIFT + 0.008), q.setFromAxisAngle(z, a), one))
      turns[k] = k / c.stitches.length
    })
    row.geometry.setAttribute('aTurn', new T.InstancedBufferAttribute(turns, 1))
    row.frustumCulled = false
    inner.add(row)
    group.scale.setScalar(o.size)
    out.push({
      ch,
      group,
      // A little in front of the one before, like patches on a jacket.
      home: new T.Vector3(x + (w * o.size) / 2, o.up + 0.35 * o.size, 0.012 * o.size * (i % 2)),
      size: o.size,
      width: w,
      sewn,
    })
    x += (w + gap) * o.size
  }
  return out
}
export function scrap(l: Letter) {
  l.group.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    o.geometry.dispose()
    ;(o.material as T.Material).dispose()
  })
  l.group.removeFromParent()
}
