/** Head Office. All of it. */
import * as T from 'three'
import { atOnce } from '../core/slowly'
import { hash, TAU } from '../core/util'
import { sampleSurface, type SurfaceHit } from '../tinyplanet/planet/props'
import { cast } from '../world/cast'
import type { WorldData } from '../world/generate'
import { fromLonLat } from '../world/sculpt'
import type { Living } from './living'
import { Kit, type XYZ } from './kit'
import { inks, postcard } from './print'
import { toyMaterial, type Toy } from './toy'
import type { Tier } from './tiers'

const teal = '#2fa7a0',
  orange = '#ff7a3c',
  dark = '#2a2438',
  paper = '#fff8e6',
  steel = '#7f8ea3',
  wood = '#a8703f'

/** The headset, the spectacles, and hair made of whatever was about. */
function dressed(k: Kit, eye: { x: number; y: number; r: number }) {
  // Hair: a bun of fluff with a pencil through it.
  const strands = ['#8d86ad', '#a9a0c4', '#c9c0da', '#756d96']
  for (let i = 0; i < 120; i++) {
    const a = hash(i) * TAU,
      y = hash(i + 40) * 2 - 1,
      r = Math.sqrt(1 - y * y)
    const p = (q: number, s: number): XYZ => {
      const b = a + q * 1.3
      return [
        Math.cos(b) * r * s * 0.27,
        1.2 + (y * Math.cos(q * 1.1) + Math.sin(q * 2 + i) * 0.25) * s * 0.23,
        -0.12 + Math.sin(b) * r * s * 0.27,
      ]
    }
    k.rope(
      strands[i % 4],
      [p(0, 0.9), p(0.5, 1.02), p(1, 1.06), p(1.5, 0.96)],
      0.017,
      0.008,
      { soft: 1 },
      9,
      5,
    )
  }
  k.ball('#6f6890', [0, 1.19, -0.12], 0.225, [1, 0.88, 1], { soft: 1 })
  // Fringe.
  for (let i = -5; i <= 5; i++) {
    const x = i * 0.075
    k.rope(strands[(i + 9) % 4], [[x * 0.6, 1.07, 0.0], [x * 1.3, 1.06 - x * x * 0.2, 0.2], [x * 2.2, 0.97 - x * x * 0.6, 0.36]], 0.026, 0.006, { soft: 1 }, 9, 6) // prettier-ignore
  }
  k.at([0.02, 1.24, -0.06], [0.3, 0, -1.15], 1, () => {
    k.tube('#ffc23c', [0, 0, 0], 0.028, 0.78, 0.028, [0, 0, 0], { gloss: 0.4 }, 6)
    k.cone('#f1d3a4', [0, 0.43, 0], 0.028, 0.08, [0, 0, 0], {}, 6)
    k.cone(dark, [0, 0.458, 0], 0.012, 0.03, [0, 0, 0], {}, 6)
    k.tube('#b9c2cf', [0, -0.41, 0], 0.03, 0.05, 0.03, [0, 0, 0], { gloss: 0.7 }, 10)
    k.ball('#ff8fa3', [0, -0.45, 0], 0.03, [1, 1, 1], { soft: 0.6 }, 0.6)
  })
  // Headset.
  const R = 1.1
  k.ring(teal, [0, 0.02, -0.1], R, 0.036, [0, 0, 0], { gloss: 0.55 }, Math.PI)
  k.ring(dark, [0, 0.02, -0.1], R - 0.035, 0.04, [0, 0, 0.55], { soft: 0.8 }, Math.PI - 1.1)
  for (const s of [-1, 1])
    k.at([s * (R - 0.01), 0.0, -0.1], [0, 0, s * -0.02], 1, () => {
      k.tube(dark, [-s * 0.05, 0, 0], 0.21, 0.11, 0.21, [0, 0, Math.PI / 2], { soft: 0.9 }, 28)
      k.ring(dark, [-s * 0.11, 0, 0], 0.15, 0.06, [0, Math.PI / 2, 0], { soft: 0.9 })
      k.tube(
        teal,
        [s * 0.035, 0, 0],
        s > 0 ? 0.185 : 0.16,
        0.08,
        s > 0 ? 0.16 : 0.185,
        [0, 0, Math.PI / 2],
        { gloss: 0.6 },
        28,
      )
      k.tube(orange, [s * 0.085, 0, 0], 0.07, 0.03, 0.07, [0, 0, Math.PI / 2], { gloss: 0.6 }, 20)
    })
  k.rope(dark, [[-1.12, -0.08, -0.06], [-1.12, -0.36, 0.28], [-0.92, -0.56, 0.68], [-0.5, -0.6, 1.0]], 0.022, 0.018, { gloss: 0.3 }, 20, 8) // prettier-ignore
  k.ball(dark, [-0.45, -0.595, 1.03], 0.062, [1.2, 1, 1], { soft: 1 }, 0.8)
  k.ball(orange, [-0.52, -0.6, 0.99], 0.028, [1, 1, 1], { glow: 0.9 }, 0.5)
  // Spectacles, with corners.
  for (const s of [-1, 1]) {
    const at = new T.Vector3(...fromLonLat(s * eye.x, eye.y)).multiplyScalar(1.17)
    k.at(at.toArray() as XYZ, [0, s * eye.x * 1.05, 0], 1, () => {
      k.ring(orange, [0, 0, 0], eye.r * 1.17, 0.021, [0, 0, 0], { gloss: 0.75 })
      k.at([s * eye.r * 0.98, eye.r * 0.86, 0], [0, 0, s * -0.75], 1, () =>
        k.cone(orange, [0, 0.055, 0], 0.04, 0.19, [0, 0, 0], { gloss: 0.75 }, 12),
      )
      k.rope(orange, [[s * eye.r * 1.17, 0.05, 0], [s * 0.42, 0.03, -0.16], [s * 0.72, 0.0, -0.74]], 0.02, 0.014, { gloss: 0.7 }, 12, 8) // prettier-ignore
    })
  }
  k.rope(
    orange,
    [
      [-0.055, 0.13, 1.18],
      [0, 0.165, 1.2],
      [0.055, 0.13, 1.18],
    ],
    0.019,
    0.019,
    { gloss: 0.75 },
    8,
    8,
  )
}

function desk(k: Kit) {
  k.box(wood, [0, 0.52, 0], [1.5, 0.08, 0.8], 0.03, [0, 0, 0], { gloss: 0.3 })
  for (const x of [-0.62, 0.62]) k.box('#8a5830', [x, 0.25, 0], [0.12, 0.5, 0.66], 0.02)
  for (let i = 0; i < 3; i++) {
    k.box('#93602f', [0.42, 0.42 - i * 0.15, 0.06], [0.36, 0.13, 0.66], 0.02)
    k.ball('#e9b04a', [0.42, 0.42 - i * 0.15, 0.4], 0.022, [1, 1, 1], { gloss: 0.8 }, 0.5)
  }
  // A typewriter, with a form in it.
  k.at([-0.22, 0.56, 0.02], [0, 0.1, 0], 1, () => {
    k.box('#d8604a', [0, 0.1, -0.06], [0.52, 0.2, 0.34], 0.05, [0, 0, 0], { gloss: 0.5 })
    k.box('#c04f3b', [0, 0.05, 0.16], [0.5, 0.08, 0.24], 0.03, [0.22, 0, 0], { gloss: 0.5 })
    for (let r = 0; r < 3; r++)
      for (let i = 0; i < 8; i++)
        k.ball(
          paper,
          [-0.18 + i * 0.052, 0.12 - r * 0.018, 0.1 + r * 0.062],
          0.02,
          [1, 0.6, 1],
          { gloss: 0.3 },
          0.4,
        )
    k.tube(dark, [0, 0.24, -0.12], 0.045, 0.62, 0.045, [0, 0, Math.PI / 2], { gloss: 0.4 }, 14)
    k.box(paper, [0, 0.38, -0.15], [0.34, 0.34, 0.01], 0.003, [-0.16, 0, 0])
    for (let i = 0; i < 5; i++)
      k.box(
        '#8d94a8',
        [-0.02 - 0.01 * i, 0.5 - i * 0.045, -0.165 + i * 0.008],
        [0.24 - 0.03 * (i % 3), 0.012, 0.004],
        0,
        [-0.16, 0, 0],
      )
  })
  // The telephone.
  k.at([0.42, 0.56, 0.1], [0, -0.4, 0], 1, () => {
    k.box(teal, [0, 0.07, 0], [0.34, 0.13, 0.26], 0.05, [0, 0, 0], { gloss: 0.7 })
    k.tube(paper, [0, 0.145, 0.04], 0.085, 0.02, 0.085, [0.1, 0, 0], { gloss: 0.4 }, 18)
    k.rope(
      teal,
      [
        [-0.2, 0.22, -0.03],
        [-0.1, 0.26, -0.03],
        [0.1, 0.26, -0.03],
        [0.2, 0.22, -0.03],
      ],
      0.034,
      0.034,
      { gloss: 0.7 },
      10,
      8,
    )
    for (const s of [-1, 1]) k.ball(teal, [s * 0.2, 0.2, -0.03], 0.06, [1, 0.8, 1], { gloss: 0.7 }, 0.6)
  })
  // Tea, gone cold some time ago.
  k.tube('#f7e6c4', [0.12, 0.62, 0.26], 0.05, 0.11, 0.055, [0, 0, 0], { gloss: 0.5 }, 16)
  k.ring('#f7e6c4', [0.18, 0.62, 0.26], 0.034, 0.011, [0, 0, 0], { gloss: 0.5 })
  k.tube('#6b3b20', [0.12, 0.668, 0.26], 0.046, 0.005, 0.046, [0, 0, 0], { gloss: 0.6 }, 16)
}
function lamp(k: Kit) {
  k.tube(dark, [0, 0.02, 0], 0.16, 0.04, 0.15, [0, 0, 0], { gloss: 0.5 }, 20)
  k.rope(
    steel,
    [
      [0, 0.03, 0],
      [-0.13, 0.4, 0],
    ],
    0.02,
    0.02,
    { gloss: 0.6 },
    4,
    8,
  )
  k.rope(
    steel,
    [
      [-0.13, 0.4, 0],
      [0.12, 0.76, 0],
    ],
    0.02,
    0.02,
    { gloss: 0.6 },
    4,
    8,
  )
  k.ball(dark, [-0.13, 0.4, 0], 0.035, [1, 1, 1], {}, 0.5)
  k.at([0.18, 0.76, 0], [0, 0, 0.9], 1, () => {
    k.lathe(orange, [0, 0, 0], [[0.045, 0.12], [0.06, 0.06], [0.17, -0.1], [0.165, -0.105], [0.05, 0.05]], [0, 0, 0], { gloss: 0.6 }, 24) // prettier-ignore
    k.ball('#ffe9b0', [0, -0.05, 0], 0.075, [1, 1, 1], { glow: 1 }, 0.7)
  })
}
function cabinet(k: Kit, tint: string, open: number) {
  k.box(tint, [0, 0.52, 0], [0.46, 1.04, 0.5], 0.03, [0, 0, 0], { gloss: 0.45 })
  for (let i = 0; i < 4; i++) {
    const y = 0.9 - i * 0.25,
      out = i === open ? 0.3 : i === (open + 2) % 4 ? 0.08 : 0
    k.box(tint, [0, y, 0.25 + out / 2], [0.4, 0.21, 0.03 + out], 0.015, [0, 0, 0], { gloss: 0.45 })
    k.box(paper, [0, y + 0.04, 0.268 + out], [0.14, 0.05, 0.012], 0.003)
    k.box('#dfe5ee', [0, y - 0.04, 0.28 + out], [0.12, 0.018, 0.03], 0.006, [0, 0, 0], { gloss: 0.8 })
    if (out > 0.1)
      for (let j = 0; j < 7; j++)
        k.box(
          j % 3 ? paper : '#ffd98a',
          [0.015 * (j % 2), y + 0.12 + 0.03 * hash(j), 0.24 + (out * j) / 8],
          [0.32, 0.17, 0.012],
          0.002,
          [0.1 * (hash(j + 3) - 0.5), 0, 0.12 * (hash(j) - 0.5)],
        )
  }
}
function pile(k: Kit, n: number, seed: number) {
  for (let i = 0; i < n; i++)
    k.box(
      i % 9 === 4 ? '#ffd98a' : i % 7 === 2 ? '#cfe6ff' : paper,
      [(hash(i + seed) - 0.5) * 0.07, 0.014 + i * 0.027, (hash(i + seed + 5) - 0.5) * 0.07],
      [0.36, 0.026, 0.46],
      0.004,
      [0, (hash(i + seed + 9) - 0.5) * 0.5, 0],
    )
}
/** Every line she has. */
function switchboard(k: Kit) {
  k.box(wood, [0, 0.62, 0], [1.05, 1.24, 0.26], 0.04, [0, 0, 0], { gloss: 0.3 })
  k.box(dark, [0, 0.76, 0.12], [0.92, 0.82, 0.05], 0.02)
  k.box(wood, [0, 0.27, 0.2], [1.05, 0.07, 0.36], 0.02, [0.12, 0, 0], { gloss: 0.3 })
  for (let y = 0; y < 6; y++)
    for (let x = 0; x < 9; x++) {
      k.tube(
        '#c79a4a',
        [-0.38 + x * 0.095, 1.08 - y * 0.115, 0.15],
        0.022,
        0.02,
        0.022,
        [Math.PI / 2, 0, 0],
        { gloss: 0.7 },
        8,
      )
      if (hash(x * 7 + y) > 0.6)
        k.ball(
          hash(x + y * 9) > 0.5 ? '#ff6a4a' : '#ffd95c',
          [-0.38 + x * 0.095, 1.115 - y * 0.115, 0.152],
          0.013,
          [1, 1, 1],
          { glow: hash(x * 3 + y * 5) > 0.75 ? 0.9 : 0.1 },
          0.4,
        )
    }
  for (let i = 0; i < 9; i++) {
    const a = -0.38 + Math.floor(hash(i + 2) * 9) * 0.095,
      y = 1.08 - Math.floor(hash(i + 60) * 5) * 0.115,
      b = -0.4 + i * 0.1
    k.rope(
      ['#ff7a3c', '#2fa7a0', '#ffd35a', '#e463c4'][i % 4],
      [
        [a, y, 0.16],
        [a + 0.02, y - 0.12, 0.3],
        [(a + b) / 2, 0.5, 0.38],
        [b, 0.31, 0.24],
      ],
      0.013,
      0.013,
      { gloss: 0.2 },
      12,
      6,
    )
  }
}

/** All of it as one piece, a bit at a time. There is a good deal of paper. */
export function* furniture({ id, terrain }: WorldData): Generator<void, T.BufferGeometry> {
  const k = new Kit(17)
  dressed(k, cast[id].face.eye)
  yield
  const hit: SurfaceHit = { radius: 1, height: 0, nx: 0, ny: 1, nz: 0 }
  const stand = (lon: number, lat: number, size: number, turn: number, draw: () => void) => {
    const n = new T.Vector3(...fromLonLat(lon, lat))
    const r = sampleSurface(terrain.mesh, n.x, n.y, n.z, hit) ? hit.radius : 1
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), n)
    // Fronts towards whoever is in front of her.
    const front = new T.Vector3(0, 0, 1).addScaledVector(n, -n.z).normalize()
    const now = new T.Vector3(0, 0, 1).applyQuaternion(q)
    const angle = Math.atan2(new T.Vector3().crossVectors(now, front).dot(n), now.dot(front))
    q.premultiply(new T.Quaternion().setFromAxisAngle(n, angle + turn))
    const e = new T.Euler().setFromQuaternion(q)
    k.at(n.multiplyScalar(r - 0.015).toArray() as XYZ, [e.x, e.y, e.z], size, draw)
  }
  yield stand(-0.98, 0.62, 0.46, 0.35, () => desk(k))
  yield stand(-0.66, 0.92, 0.5, 0.4, () => lamp(k))
  yield stand(0.98, 0.72, 0.5, -0.4, () => cabinet(k, '#7fa08a', 0))
  yield stand(1.24, 0.5, 0.5, -0.45, () => cabinet(k, '#8fa9bf', 2))
  yield stand(1.5, 0.3, 0.5, -0.5, () => cabinet(k, '#c79a6a', 1))
  yield stand(1.1, 0.24, 0.42, -0.2, () => pile(k, 34, 1))
  yield stand(1.32, 0.04, 0.42, 0.1, () => pile(k, 22, 4))
  yield stand(-1.28, 0.28, 0.5, 0.5, () => switchboard(k))
  yield stand(-1.1, -0.18, 0.4, 0.2, () => pile(k, 27, 8))
  for (let i = 0; i < 16; i++)
    yield stand(1.9 + hash(i) * 2.4, -0.7 + hash(i + 9) * 1.5, 0.42, hash(i + 4) * 6, () =>
      pile(k, 6 + Math.floor(hash(i + 2) * 40), i * 11),
    )
  return k.geometry()
}

export interface Card {
  caption: string
  /** Written down as text, or nothing at all. */
  picture?: string
}

export class Office {
  readonly group = new T.Group()
  readonly toy: Toy
  readonly cards = new T.Group()
  private made: T.Mesh[] = []
  private glow: T.Mesh
  /** The lamp on the desk. */
  shine = 1

  constructor(
    readonly living: Living,
    private readonly tier: Tier,
    furnished = atOnce(furniture(living.data)),
  ) {
    const u = living.view.uniforms
    this.toy = toyMaterial(u, tier.defines, { doubleSide: true, name: 'Office' })
    this.group.add(new T.Mesh(furnished, this.toy))

    // What the lamp does to the dark.
    this.glow = new T.Mesh(
      new T.PlaneGeometry(1, 1),
      new T.ShaderMaterial({
        name: 'Lamplight',
        uniforms: { uOn: { value: 1 }, uS: { value: 1 } },
        vertexShader:
          'varying vec2 vQ; uniform float uS; void main(){ vQ = position.xy * 2.0; vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); mv.xy += position.xy * uS * 3.6; mv.z += 0.2 * uS; gl_Position = projectionMatrix * mv; }',
        fragmentShader:
          'varying vec2 vQ; uniform float uOn; void main(){ float d = length(vQ); gl_FragColor = vec4(vec3(1.0, 0.62, 0.28) * (exp(-d * 5.0) * 0.34 + exp(-d * 18.0) * 1.1) * uOn * smoothstep(1.0, 0.7, d), 1.0); }',
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    )
    const n = new T.Vector3(...fromLonLat(-0.62, 0.88)).multiplyScalar(1.36)
    this.glow.position.copy(n)
    this.group.add(this.glow, this.cards)
    living.ground.add(this.group)
  }

  /** Peg them out, all the way round, like a crown. */
  async hang(list: Card[]) {
    await inks()
    for (const m of this.made) {
      m.geometry.dispose()
      const q = m.material as T.MeshBasicMaterial
      q.map?.dispose()
      q.dispose()
    }
    this.cards.clear()
    this.made = []
    const R = 1.52,
      n = 13,
      tilt = 0.56
    const string = new Kit(5)
    const line: XYZ[] = []
    const at = (a: number, r: number, drop: number) => {
      const p = new T.Vector3(Math.sin(a) * r, 0, Math.cos(a) * r).applyAxisAngle(
        new T.Vector3(1, 0, 0),
        -tilt,
      )
      p.y += drop
      return p
    }
    for (let i = 0; i <= n * 6; i++) {
      const a = (i / (n * 6)) * TAU
      line.push(at(a, R, -0.045 * Math.abs(Math.sin((i / 6) * Math.PI))).toArray() as XYZ)
    }
    string.rope('#fff1d0', line, 0.008, 0.008, { soft: 0.5 }, 220, 5)
    const w = 0.42,
      h = w * (460 / 640)
    for (let i = 0; i < n; i++) {
      // The good ones go at the front.
      const slot = i % 2 ? -(i + 1) / 2 : i / 2
      const a = (slot / n) * TAU
      const card = list[i] ?? {
        caption: ['nothing to report', 'weather: none', 'still here', 'lovely and quiet', 'reception: me'][
          i % 5
        ],
      }
      const picture = card.picture ? await load(card.picture) : null
      const p = at(a, R, 0)
      const m = new T.Mesh(
        new T.PlaneGeometry(w, h, 8, 1),
        new T.MeshBasicMaterial({
          map: postcard(picture, card.caption, i + 3, this.tier.pixelRatio > 1 ? 1.5 : 1),
          side: T.DoubleSide,
          forceSinglePass: true,
          transparent: true,
          alphaTest: 0.5,
          color: new T.Color().setScalar(card.picture ? 0.62 : 0.34),
        }),
      )
      const q = m.geometry.getAttribute('position')
      for (let j = 0; j < q.count; j++) {
        const x = q.getX(j) / w
        q.setXYZ(j, q.getX(j), q.getY(j) - h / 2 - 0.012, -0.1 * x * x)
      }
      m.position.copy(p)
      m.rotation.set(-0.1, a, (hash(i + 6) - 0.5) * 0.14)
      this.cards.add(m)
      this.made.push(m)
      for (const s of [-1, 1]) {
        const e = at(a + (s * w * 0.36) / R, R + 0.006, -0.02)
        string.at(e.toArray() as XYZ, [0, a, 0], 1, () =>
          string.box(
            ['#ff7a3c', '#2fa7a0', '#ffd35a'][i % 3],
            [0, 0, 0.012],
            [0.026, 0.07, 0.022],
            0.006,
            [0, 0, 0],
            { gloss: 0.4 },
          ),
        )
      }
    }
    const m = new T.Mesh(string.geometry(), this.toy)
    this.cards.add(m)
  }

  update(time: number) {
    // It has a loose connection.
    const f = this.shine * (hash(Math.floor(time * 11)) > 0.985 ? 0.4 : 1)
    const L = this.living,
      u = L.view.uniforms
    this.glow.getWorldPosition(at)
    u.uLamp.value.set(at.x, at.y, at.z, 1.9 * f)
    u.uLampTint.value.set(1, 0.6, 0.28, 1.35 * L.size)
    const g = (this.glow.material as T.ShaderMaterial).uniforms
    g.uOn.value = f
    g.uS.value = L.size
    for (const [i, m] of this.made.entries()) m.rotation.x = -0.1 + 0.05 * Math.sin(time * 0.9 + i * 1.7)
  }
}
const at = new T.Vector3()
const load = (src: string) =>
  new Promise<HTMLImageElement | null>((done) => {
    const i = new Image()
    i.onload = () => done(i)
    i.onerror = () => done(null)
    i.src = src
  })
