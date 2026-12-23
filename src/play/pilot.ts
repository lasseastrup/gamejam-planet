/** Employee four million and seventeen: you. Says one word, and does everything else with two arms, two eyes and an antenna. */
import * as T from 'three'
import { mitten, Sleeve } from '../render/arms'
import { Kit, type XYZ } from '../render/kit'
import { toyMaterial, type Toy } from '../render/toy'
import type { SharedUniforms } from '../tinyplanet/render/PlanetView'
import type { QualityDefines } from '../tinyplanet/render/quality'
import { clamp, ease, lerp, smooth, Spring } from '../core/util'

const ink = '#1d2747',
  cream = '#fff3cf',
  skin = '#ffe9cf',
  cotton = '#e0341f'
const wool = { soft: 0.75, gloss: 0.05 },
  linen = { soft: 0.7, gloss: 0.02 }

// ---------------------------------------------------------------- what it looks like

export function drawButton(k: Kit, pos: XYZ, r: number, rot: XYZ = [0, 0, 0], tint: string = cream) {
  k.at(pos, rot, r, () => {
    k.tube(tint, [0, 0, 0], 1, 0.26, 1, [Math.PI / 2, 0, 0], { gloss: 0.6 }, 28)
    k.ring(tint, [0, 0, 0.13], 0.86, 0.13, [0, 0, 0], { gloss: 0.6 })
    for (const x of [-1, 1])
      for (const y of [-1, 1])
        k.tube('#4b3a35', [x * 0.27, y * 0.27, 0.125], 0.13, 0.03, 0.13, [Math.PI / 2, 0, 0], {}, 12)
  })
}
/** The coat is the important part. One of its buttons is missing. */
function drawCoat(k: Kit, colour: string, d: number, pockets = false) {
  k.lathe(colour, [0, 0, 0], [[0, 0], [0.3, 0], [0.336, 0.012], [0.345, 0.05], [0.344, 0.12], [0.33, 0.2], [0.302, 0.3], [0.27, 0.4], [0.235, 0.47], [0.19, 0.52], [0, 0.54]], [0, 0, 0], wool, Math.round(30 * d)) // prettier-ignore
  // Lapels, a collar, and somewhere for the buttons to go.
  for (const s of [-1, 1])
    k.at([s * 0.085, 0.4, 0.2], [-0.35, s * 0.25, s * 0.5], 1, () =>
      k.box(colour, [0, 0, 0], [0.12, 0.2, 0.035], 0.017, [0, 0, 0], wool),
    )
  k.add(new T.TorusGeometry(0.165, 0.055, Math.round(8 * d), Math.round(28 * d)), colour, [0, 0.52, 0], [Math.PI / 2 - 0.1, 0, 0], wool) // prettier-ignore
  k.box('#000000', [0, 0.18, 0.329], [0.008, 0.34, 0.01], 0)
  if (pockets)
    for (const s of [-1, 1])
      k.at([s * 0.215, 0.13, 0.262], [-0.06, s * 0.68, 0], 1, () => {
        k.box(colour, [0, 0, 0], [0.17, 0.16, 0.03], 0.014, [0, 0, 0], wool)
        k.box(colour, [0, 0.075, 0.006], [0.18, 0.04, 0.034], 0.014, [0, 0, 0], wool)
      })
  ;[0.3, 0.19, 0.08].forEach((y, i) => {
    const z = [0.293, 0.327, 0.342][i]
    if (i !== 1) return void drawButton(k, [0.06, y, z], 0.042, [[-0.28, -0.14, -0.02][i], 0.18, 0])
    // Only a thread.
    k.rope(cotton, [[0.06, y, z], [0.075, y - 0.02, z + 0.03], [0.065, y - 0.06, z + 0.035]], 0.004, 0.004, { sway: 0.2 }, 6, 5) // prettier-ignore
    if (d > 1.2) k.rope(cotton, [[0.055, y, z], [0.045, y - 0.03, z + 0.026], [0.052, y - 0.045, z + 0.03]], 0.004, 0.003, { sway: 0.2 }, 6, 5) // prettier-ignore
  })
}
export function drawPilot(k: Kit, colour: string, o: { detail?: number; arms?: boolean } = {}) {
  const d = o.detail ?? 1
  drawCoat(k, colour, d)
  if (o.arms !== false)
    for (const s of [-1, 1]) {
      k.rope(colour, [[s * 0.2, 0.42, 0.02], [s * 0.34, 0.3, 0.08], [s * 0.33, 0.17, 0.2]], 0.085, 0.07, wool, 9, Math.round(12 * d)) // prettier-ignore
      k.ball(skin, [s * 0.325, 0.135, 0.235], 0.062, [1, 1, 1], { soft: 0.7 }, 0.8 * d)
    }
  k.ball(skin, [0, 0.73, 0.02], 0.255, [1.04, 0.96, 0.98], { soft: 0.7 }, 1.2 * d)
  // Antenna, in the company colour.
  k.rope(ink, [[0, 0.94, 0], [0.01, 1.04, 0], [0.05, 1.12, 0.01]], 0.014, 0.012, { sway: 0.5 }, 8, 7) // prettier-ignore
  k.ball(colour, [0.055, 1.15, 0.01], 0.05, [1, 1, 1], { gloss: 0.7, sway: 0.5, glow: 0.15 }, 0.8 * d)
  k.face([0, 0.745, 0.262], 0.2)
}

/** The end of the neck, in the coat. Everything about the head is measured from there. */
const NECK = new T.Vector3(0, 0.53, 0.01)
const MID: XYZ = [0, 0.2, 0.01]
const EYE: XYZ = [0.1, 0.216, 0.2405]
const SHOULDER = new T.Vector3(0.2, 0.42, 0.02)

function drawHead(k: Kit, d: number) {
  k.ball(skin, MID, 0.255, [1.04, 0.96, 0.98], linen, 2.4 * d)
  for (const s of [-1, 1]) {
    const x = s * 0.158,
      y = -0.052,
      z = Math.sqrt(0.255 ** 2 - (x / 1.04) ** 2 - (y / 0.96) ** 2)
    k.at([x, MID[1] + y, MID[2] + z * 0.98], [-Math.atan2(y, z), Math.atan2(x, z), 0], 1, () =>
      k.ball('#ff8f8a', [0, 0, -0.004], 0.032, [1.25, 0.85, 0.3], { soft: 1 }, 1.4 * d),
    )
  }
}
const tag = (g: T.BufferGeometry, c: XYZ, what: number) => {
  const f = g.getAttribute('aFace')
  for (let i = 0; i < f.count; i++) f.setXYZW(i, ...c, what)
}
/** Two beads. */
function drawEyes(k: Kit, d: number) {
  for (const s of [-1, 1]) {
    const c: XYZ = [s * EYE[0], EYE[1], EYE[2]]
    k.push(c, [-0.05, s * 0.4, 0])
    tag(k.ball('#17131f', [0, 0, 0], 0.041, [1, 1.24, 0.42], { gloss: 0.96 }, 1.6 * d), c, 1)
    tag(k.ball('#ffffff', [-0.011 - s * 0.002, 0.02, 0.0125], 0.0118, [1, 1, 0.32], { glow: 0.3 }, 0.9 * d), c, 1) // prettier-ignore
    tag(k.ball('#ffffff', [0.013, -0.019, 0.0138], 0.0052, [1, 1, 0.3], { glow: 0.2 }, 0.7 * d), c, 1)
    k.pop()
  }
}
/** The same two, being happy. */
function drawArcs(k: Kit, d: number) {
  for (const s of [-1, 1])
    k.at(
      [s * EYE[0], EYE[1], EYE[2]],
      [-0.05, s * 0.4, 0],
      1,
      () =>
      k.rope(ink, [[-0.043, -0.012, 0.004], [-0.024, 0.018, 0.011], [0, 0.029, 0.013], [0.024, 0.018, 0.011], [0.043, -0.012, 0.004]], 0.0085, 0.0085, { gloss: 0.5 }, Math.round(14 * d), Math.round(7 * d)), // prettier-ignore
    )
}
export type Mouth = 'smile' | 'flat' | 'frown' | 'wobble' | 'grin' | 'talk'
const MOUTH: XYZ = [0, 0.12, 0.2475]
/** Every mouth there is. Only one is ever worn at a time. */
function drawMouth(k: Kit, m: Mouth, d: number) {
  const line = (p: [number, number][], r = 0.0062) => {
    const at = p.map(([x, y]): XYZ => {
      // On the front of the head, wherever that is just there.
      const h = 0.255 ** 2 - (x / 1.04) ** 2 - ((y - MID[1]) / 0.96) ** 2
      return [x, y, MID[2] + Math.sqrt(h) * 0.98 + 0.0015]
    })
    k.rope(ink, at, r, r, { gloss: 0.4 }, Math.round(16 * d), Math.round(7 * d))
    for (const e of [at[0], at[at.length - 1]]) k.ball(ink, e, r, [1, 1, 1], { gloss: 0.4 }, 0.6 * d)
  }
  if (m === 'smile') line([[-0.05, 0.137], [-0.028, 0.119], [0, 0.112], [0.028, 0.119], [0.05, 0.137]]) // prettier-ignore
  if (m === 'flat') line([[-0.03, 0.121], [0, 0.12], [0.03, 0.121]]) // prettier-ignore
  if (m === 'frown') line([[-0.042, 0.105], [-0.024, 0.121], [0, 0.127], [0.024, 0.121], [0.042, 0.105]]) // prettier-ignore
  if (m === 'wobble') line([[-0.05, 0.113], [-0.034, 0.126], [-0.017, 0.114], [0, 0.126], [0.017, 0.114], [0.034, 0.126], [0.05, 0.113]], 0.0055) // prettier-ignore
  if (m === 'talk') {
    tag(k.ball('#5a1420', MOUTH, 0.034, [1.15, 1, 0.42], { gloss: 0.2 }, 1.3 * d), MOUTH, 2)
    tag(k.ball('#ff7d86', [0, 0.11, 0.2565], 0.019, [1.1, 0.7, 0.4], {}, 1.1 * d), MOUTH, 2)
  }
  if (m === 'grin') {
    // Flat along the top, and as wide as it goes.
    const half = (r: number, sx: number, sy: number, colour: string, at: XYZ, sz: number) => {
      const g = new T.SphereGeometry(r, Math.round(26 * d), Math.round(18 * d)),
        p = g.getAttribute('position')
      for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * sx, p.getY(i) * (p.getY(i) > 0 ? 0.12 : sy), p.getZ(i) * sz) // prettier-ignore
      g.computeVertexNormals()
      k.add(g, colour, at, [0.18, 0, 0], { gloss: 0.15 })
    }
    half(0.058, 1, 0.98, '#5a1420', [0, 0.14, 0.2435], 0.3)
    half(0.036, 1, 0.62, '#ff7d86', [0, 0.112, 0.2475], 0.3)
  }
}
/** Measured from where it comes out of the head. */
function drawWire(k: Kit, colour: string, d: number) {
  k.rope(ink, [[0, -0.02, 0], [0.01, 0.08, 0], [0.05, 0.16, 0]], 0.0145, 0.012, {}, Math.round(14 * d), Math.round(9 * d)) // prettier-ignore
  k.ball(colour, [0.055, 0.19, 0], 0.05, [1, 1, 1], { gloss: 0.7, glow: 0.12 }, 1.8 * d)
}
const TOP = new T.Vector3(0, 0.435, -0.005)

const cache = new Map<string, T.BufferGeometry>()
const cached = (key: string, draw: (k: Kit) => void) => {
  let g = cache.get(key)
  if (!g) {
    const k = new Kit(3)
    draw(k)
    cache.set(key, (g = k.geometry()))
  }
  return g
}
/** Sitting for a badge, in one piece. */
export const pilotGeometry = (colour: string) =>
  cached('p' + colour, (k) => {
    drawCoat(k, colour, 2.4, true)
    for (const s of [-1, 1]) {
      k.rope(colour, [[s * 0.2, 0.42, 0.02], [s * 0.36, 0.3, 0.05], [s * 0.35, 0.15, 0.17]], 0.09, 0.073, wool, 18, 24) // prettier-ignore
      k.at([s * 0.345, 0.115, 0.2], [0.7, 0, 0], 0.86, () => k.ball(skin, [0, 0, 0], 0.082, [1, 0.8, 1.2], linen, 2)) // prettier-ignore
    }
    k.at([NECK.x, NECK.y, NECK.z], [0, 0, 0], 1, () => {
      drawHead(k, 1.5)
      drawEyes(k, 1.5)
      drawMouth(k, 'smile', 1.5)
      k.at([TOP.x, TOP.y, TOP.z], [0, 0, 0], 1, () => drawWire(k, colour, 1.5))
    })
  })

// ---------------------------------------------------------------- what it does

/** Where everything would like to be. The springs do the rest. */
interface Pose {
  /** Its own left first, measured in the coat. */
  readonly hands: [T.Vector3, T.Vector3]
  /** 0 = along the arm; 1 = turned like `turn` says. */
  readonly palms: [number, number]
  readonly turns: [T.Euler, T.Euler]
  /** Down, round, and on one side: on top of whatever it is looking at. */
  nod: number
  round: number
  tilt: number
  /** The whole of it: forwards, sideways, round and up. */
  bow: number
  lean: number
  twist: number
  rise: number
  /** 1 is shut, less than nothing is wide open. */
  shut: number
  joy: boolean
  mouth: Mouth
  /** How far open, for `talk`. */
  open: number
  /** How fast hands get there. */
  haste: number
  /** How much it still minds what it was looking at. */
  heed: number
}
type Do = (t: number, p: Pose, k: number, me: Pilot) => void
/** How long, and what. `k` goes from 0 to 1. Anything not mentioned stays as it was. */
type Act = [seconds: number, act: Do]
const [L, R] = [0, 1]
/** There and back again: 0 → 1 → 0. */
const there = (k: number, a = 0.18, b = 0.82) => smooth(0, a, k) * (1 - smooth(b, 1, k))
const put = (p: Pose, side: number, x: number, y: number, z: number, palm = 0, rx = 0, ry = 0, rz = 0) => {
  p.hands[side].set(side ? -x : x, y, z)
  p.palms[side] = palm
  p.turns[side].set(rx, side ? -ry : ry, side ? -rz : rz)
}

const acts = {
  wave: [2, (t, p, k) => {
    if (k < 0.86) put(p, R, 0.44 + 0.1 * Math.sin(t * 15), 0.86, 0.14, 0.9, -1.5, 0, -0.3 - 0.35 * Math.sin(t * 15))
    p.tilt = -0.16
    p.lean = 0.07
    p.joy = k > 0.12 && k < 0.84
    p.mouth = 'grin'
  }],
  /** Only just. */
  tiny: [1.7, (t, p, k) => {
    if (k < 0.8) put(p, R, 0.26 + 0.035 * Math.sin(t * 17), 0.55, 0.3, 0.9, -1.4, 0, -0.25 * Math.sin(t * 17))
    p.tilt = -0.2
    p.nod = 0.06
    p.mouth = 'smile'
  }],
  nod: [1.05, (t, p) => {
    p.nod = 0.3 * Math.sin(t * 12) * Math.exp(-t * 1.2) + 0.08
    p.bow = 0.05 * Math.sin(t * 12)
  }],
  /** Far too fast to be believed. */
  nods: [1.5, (t, p) => {
    p.nod = 0.24 * Math.sin(t * 25)
    p.mouth = 'grin'
    p.shut = -0.2
  }],
  shake: [1.2, (t, p) => {
    p.round = 0.5 * Math.sin(t * 11) * Math.exp(-t * 0.9)
    p.mouth = 'flat'
  }],
  shrug: [1.6, (_, p, k) => {
    const a = there(k, 0.2, 0.7)
    p.rise = 0.05 * a
    if (a > 0.3) for (const s of [L, R]) put(p, s, 0.44, 0.4, 0.24, 1, -0.1, 0.5)
    p.tilt = 0.24 * a
    p.mouth = 'flat'
  }],
  gasp: [1.9, (t, p, k) => {
    if (k < 0.85) for (const s of [L, R]) put(p, s, 0.225, 0.62, 0.21, 1, -1.35, 0.2, 0.5)
    p.shut = -0.42
    p.mouth = 'talk'
    p.open = 0.2 + 0.12 * Math.sin(t * 3)
    p.bow = -0.12
    p.rise = 0.04 * (1 - k)
    p.haste = 22
  }],
  /** Nobody in here. */
  duck: [3, (t, p, k, me) => {
    const up = smooth(0.42, 0.56, k)
    p.rise = lerp(-0.74, -0.45, up)
    if (k > 0.9) p.rise = 0
    if (k > 0.36 && k < 0.92) for (const s of [L, R]) put(p, s, 0.27, 0.3 - p.rise, 0.5, 1, 0.35, 0)
    // Somebody ought to hold on to the levers, though.
    else for (const s of [L, R]) p.hands[s].y = me.rest[s].y - p.rise
    p.round = up * 0.45 * Math.sin((t - 1.5) * 4.2) * (k < 0.88 ? 1 : 0)
    p.shut = -0.3
    p.mouth = 'wobble'
    p.haste = 16
  }],
  salute: [1.7, (_, p, k) => {
    if (k > 0.06 && k < 0.78) put(p, R, 0.245, 0.865, 0.19, 1, -0.1, 1.25, 0.25)
    p.nod = -0.1
    p.rise = 0.035
    p.bow = -0.04
    p.mouth = k > 0.8 ? 'smile' : 'flat'
    p.haste = 20
    p.shut = k > 0.4 && k < 0.5 ? 1 : 0
  }],
  /** Who, this one? */
  me: [1.8, (t, p, k) => {
    if (k < 0.85) put(p, R, 0.0 + 0.012 * Math.sin(t * 13), 0.35, 0.33 + 0.03 * Math.sin(t * 13), 0.8, 0, 1.3, 0)
    p.tilt = 0.18
    p.shut = -0.2
    p.mouth = 'talk'
    p.open = 0.05
  }],
  clap: [2.2, (_, p, k, me) => {
    const a = Math.abs(Math.sin((me.beat + 0.5) * Math.PI))
    if (k < 0.92) for (const s of [L, R]) put(p, s, 0.055 + 0.2 * (1 - a), 0.47, 0.34, 1, 0, 0, 1.35)
    p.rise = 0.02 * a
    p.joy = true
    p.mouth = 'grin'
    p.haste = 26
  }],
  cheer: [1.7, (t, p, k) => {
    if (k < 0.85) for (const s of [L, R]) put(p, s, 0.37, 1.0 + 0.06 * Math.sin(t * 16 + s), 0.06, 0.6, -1.5, 0)
    p.rise = 0.1 * Math.abs(Math.sin(t * 8))
    p.joy = true
    p.mouth = 'grin'
    p.nod = -0.14
    p.haste = 20
  }],
  /** Much too loud. */
  ears: [2.2, (t, p, k) => {
    if (k < 0.88) for (const s of [L, R]) put(p, s, 0.29, 0.74, 0.03, 1, -1.5, 0.9, 0)
    p.shut = 1
    p.mouth = 'wobble'
    p.nod = 0.16
    p.rise = -0.06
    p.round = 0.04 * Math.sin(t * 46)
    p.haste = 22
  }],
  /** Is that somebody over there? */
  shade: [2.6, (t, p, k) => {
    if (k < 0.9) put(p, R, 0.12, 0.885, 0.27, 1, 0.1, 1.2, 0)
    p.bow = 0.1
    p.round = 0.5 * Math.sin(t * 2.6)
    p.mouth = 'flat'
  }],
  heart: [2.6, (_, p, k) => {
    if (k < 0.9) put(p, R, 0.03, 0.37, 0.33, 0.9, 0, 1.35, 0)
    p.tilt = 0.17
    p.nod = 0.06
    if (p.mouth !== 'frown') p.mouth = 'smile'
    p.shut = k > 0.35 && k < 0.6 ? 1 : 0
  }],
  think: [2.6, (t, p, k) => {
    if (k < 0.9) {
      put(p, R, 0.07, 0.56 + 0.012 * Math.sin(t * 9), 0.29, 0.8, -1.1, 0.4, 0)
      put(p, L, 0.0, 0.33, 0.33, 0.6, 0, -1.3, 0)
    }
    p.tilt = -0.16
    p.nod = -0.16
    p.round = 0.3
    p.mouth = 'flat'
    p.heed = 0.3
  }],
  scratch: [1.9, (t, p, k) => {
    if (k < 0.88) put(p, R, 0.2 + 0.03 * Math.sin(t * 22), 0.93, -0.03, 0.8, -1.3, 0.5, 0)
    p.tilt = 0.26
    p.mouth = 'flat'
  }],
  /** Presentable. */
  tug: [1.9, (t, p, k) => {
    if (k < 0.62) for (const s of [L, R]) put(p, s, 0.17, 0.3 - 0.07 * Math.abs(Math.sin(t * 6)), 0.36, 0.5, 0.5, 0)
    p.heed = k < 0.55 ? 0 : 1
    p.nod = k < 0.55 ? 0.5 : -0.14
    p.rise = k < 0.55 ? 0 : 0.05
    p.mouth = k < 0.6 ? 'flat' : 'smile'
  }],
  /** Not a word to anybody. */
  hush: [2, (_, p, k) => {
    if (k < 0.85) put(p, R, 0.035, 0.66, 0.345, 1, -1.45, 0.1, 0)
    p.nod = 0.1
    p.tilt = 0.1
    p.mouth = 'talk'
    p.open = 0
    p.shut = k > 0.4 && k < 0.6 ? 1 : 0
  }],
  phone: [2.5, (t, p, k) => {
    if (k < 0.96) put(p, R, 0.27, 0.71, 0.05, 1, -1.4, 0.9, 0)
    p.tilt = -0.15
    p.nod = 0.05 * Math.max(0, Math.sin(t * 2.4))
    p.round = 0.12 * Math.sin(t * 0.9)
    p.heed = 0.6
  }],
  /** There should be three of them. */
  missing: [3.6, (_, p, k) => {
    // Half standing up, for a better look.
    p.rise = 0.3 * there(k, 0.12, 0.76)
    p.heed = k < 0.6 ? 0 : 1
    p.nod = k < 0.6 ? 0.62 : -0.16
    if (k > 0.16 && k < 0.7) put(p, R, 0.115, 0.16, 0.36, 0.7, 0.1, 1.2, 0)
    p.shut = k > 0.62 ? -0.4 : 0
    p.mouth = k > 0.62 ? 'talk' : 'flat'
    p.open = 0.1
  }],
  /** Something in its eye. */
  wipe: [2.2, (t, p, k) => {
    if (k < 0.8) put(p, R, 0.1 + 0.02 * Math.sin(t * 10), 0.735, 0.285, 1, -1.4, 0.2, 0.3)
    p.nod = 0.16
    p.tilt = -0.1
    p.shut = 1
    p.mouth = 'wobble'
  }],
  /** Brr. */
  shiver: [2.4, (t, p, k) => {
    if (k < 0.92) (put(p, L, -0.12, 0.36, 0.31, 0.6, 0, -1.3, 0), put(p, R, -0.14, 0.3, 0.3, 0.6, 0, -1.3, 0))
    p.lean = 0.028 * Math.sin(t * 62)
    p.round = 0.03 * Math.sin(t * 55)
    p.rise = -0.05
    p.mouth = 'wobble'
    p.shut = 0.35
  }],
  dizzy: [2.8, (t, p, k) => {
    const a = 1 - k * 0.8
    p.nod = 0.3 * a * Math.cos(t * 5)
    p.tilt = 0.34 * a * Math.sin(t * 5)
    p.lean = 0.12 * a * Math.sin(t * 5 + 0.6)
    p.shut = Math.sin(t * 7) > 0.4 ? 0.8 : -0.1
    p.mouth = 'wobble'
    p.heed = 0
  }],
  sneeze: [2.1, (t, p) => {
    const up = smooth(0, 0.95, t)
    if (t < 1) {
      p.nod = -0.42 * up
      p.bow = -0.16 * up
      p.shut = 0.6 * up
      p.mouth = 'talk'
      p.open = 0.5 * up
      if (up > 0.4) put(p, R, 0.06, 0.6, 0.3 + 0.05 * up, 0.8, -1.2, 0.3, 0)
      return
    }
    const d = Math.exp(-(t - 1) * 3.4)
    p.nod = 0.75 * d
    p.bow = 0.35 * d
    p.shut = d > 0.35 ? 1 : 0
    p.mouth = d > 0.5 ? 'talk' : 'wobble'
    p.open = 0.25
  }],
  yawn: [2.6, (_, p, k) => {
    const a = there(k, 0.35, 0.75)
    p.nod = -0.28 * a
    p.shut = smooth(0.2, 0.6, a)
    p.mouth = a > 0.25 ? 'talk' : 'flat'
    p.open = a * 1.2
    if (a > 0.3) put(p, L, 0.05, 0.6, 0.34, 0.8, -1.2, -0.3, 0)
  }],
  /** Conducting, from the front. */
  conduct: [4, (_, p, k, me) => {
    const b = me.beat * Math.PI
    if (k < 0.96)
      for (const s of [L, R])
        put(p, s, 0.3 + 0.12 * Math.sin(b * 0.5) * (s ? 1 : -1), 0.72 - 0.17 * Math.abs(Math.cos(b)), 0.28, 0.6, -0.9, 0.3)
    p.nod = 0.1 * Math.abs(Math.cos(b))
    p.lean = 0.05 * Math.sin(b * 0.5)
    p.joy = true
    p.mouth = 'smile'
    p.haste = 20
  }],
  dance: [4, (_, p, k, me) => {
    const b = me.beat * Math.PI,
      s = Math.sin(b)
    if (k < 0.96) {
      put(p, L, 0.36, 0.72 + 0.24 * s, 0.14, 0.7, -1.4, 0)
      put(p, R, 0.36, 0.72 - 0.24 * s, 0.14, 0.7, -1.4, 0)
    }
    p.lean = 0.13 * s
    p.tilt = -0.18 * s
    p.rise = 0.05 * Math.abs(Math.cos(b))
    p.joy = true
    p.mouth = 'grin'
    p.haste = 22
  }],
  /** With the music, and without noticing. */
  sway: [4, (_, p, __, me) => {
    const s = Math.sin(me.beat * Math.PI * 0.5)
    p.lean = 0.085 * s
    p.tilt = -0.13 * s
    p.joy = true
    p.mouth = 'smile'
  }],
  /** All the way up. And up. */
  up: [3.4, (_, p, k) => {
    const a = smooth(0, 0.8, k)
    p.nod = -0.75 * a
    p.bow = -0.24 * a
    p.shut = -0.4 * a
    p.mouth = 'talk'
    p.open = 0.02 + 0.3 * a
    p.heed = 0
  }],
  stare: [2.4, (_, p) => {
    p.shut = -0.45
    p.mouth = 'flat'
    p.bow = 0.08
  }],
  /** Ta-da. */
  present: [1.8, (_, p, k) => {
    if (k < 0.86) for (const s of [L, R]) put(p, s, 0.46, 0.56, 0.26, 1, -0.5, 0.5)
    p.nod = -0.12
    p.rise = 0.04
    p.joy = k > 0.2
    p.mouth = 'grin'
  }],
  /** Everybody, or somebody, very tightly. */
  hug: [2.8, (t, p, k) => {
    if (k < 0.9) (put(p, L, 0.02, 0.44, 0.36, 0.5, 0, -1.2, 0), put(p, R, 0.02, 0.38, 0.38, 0.5, 0, -1.2, 0))
    p.lean = 0.06 * Math.sin(t * 3)
    p.tilt = 0.22
    p.joy = true
    p.mouth = 'smile'
  }],
} satisfies Record<string, Act> // prettier-ignore
export type ActName = keyof typeof acts

/** What sort of a day it is having, when it is not doing anything in particular. */
export type Temper = 'calm' | 'happy' | 'worried' | 'sad' | 'awe' | 'asleep'

const va = new T.Vector3(),
  vb = new T.Vector3(),
  vc = new T.Vector3(),
  vd = new T.Vector3(),
  forward = new T.Vector3(0, 0, 1),
  inv = new T.Matrix4(),
  qa = new T.Quaternion(),
  qb = new T.Quaternion()

export class Pilot {
  readonly group = new T.Group()
  /** Bends at the seat. */
  private readonly coat = new T.Group()
  private readonly head = new T.Group()
  private readonly wire = new T.Group()
  private readonly beads = new T.Group()
  private readonly cloth: Toy
  private readonly skin: Toy
  private readonly bulb: Toy
  private readonly torso: T.Mesh
  private readonly aerial: T.Mesh
  private readonly eyes: T.Mesh
  private readonly arcs: T.Mesh
  private readonly mouths = new Map<Mouth, T.Mesh>()
  private readonly sleeves: [Sleeve, Sleeve]
  private readonly hands: [T.Group, T.Group]

  /** Somewhere in the world, if it is looking at anything. */
  readonly gaze = new T.Vector3()
  gazing = false
  /** Keeps its back to whoever is talking. */
  turned = false
  /** Look at this instead for a moment. */
  private readonly glance = new T.Vector3()
  private glancing = 0
  temper: Temper = 'calm'
  /** 0..1 how hard it is pulling on something, and 1..2 if that is a planet. */
  strain = 0
  /** Between worlds, with nothing to hold on for. */
  whee = false
  /** What the music has got to, in beats. */
  beat = 0
  /** Where the hands go when there is nothing else for them to do: on the levers. */
  readonly rest: [T.Vector3, T.Vector3] = [new T.Vector3(0.24, 0.36, 0.44), new T.Vector3(-0.24, 0.36, 0.44)]

  private act: { do: Do; t: number; for: number; name: ActName } | null = null
  private queue: { name: ActName; wait: number; seconds?: number }[] = []
  private readonly pose: Pose = {
    hands: [new T.Vector3(), new T.Vector3()],
    palms: [0, 0],
    turns: [new T.Euler(), new T.Euler()],
    nod: 0,
    round: 0,
    tilt: 0,
    bow: 0,
    lean: 0,
    twist: 0,
    rise: 0,
    shut: 0,
    joy: false,
    mouth: 'smile',
    open: 0,
    haste: 12,
    heed: 1,
  }
  private readonly yaw = new Spring(0, 60, 0.75)
  private readonly pitch = new Spring(0, 70, 0.7)
  private readonly tilt = new Spring(0, 60, 0.55)
  private readonly twist = new Spring(0, 26, 0.85)
  private readonly bow = new Spring(0, 80, 0.55)
  private readonly lean = new Spring(0, 70, 0.55)
  private readonly rise = new Spring(0, 130, 0.5)
  private readonly shut = new Spring(0, 420, 0.8)
  private readonly look = [new Spring(0, 300, 0.9), new Spring(0, 300, 0.9)]
  private readonly swing = [new Spring(0, 150, 0.13), new Spring(0, 150, 0.13)]
  private readonly palms = [0, 0]
  private readonly was = new T.Vector3()
  private readonly speed = new T.Vector3()
  private blinking = 0
  private blinkIn = 2
  private readonly dart = new T.Vector2()
  private dartIn = 1
  private fresh = true
  private time = 0

  constructor(light: SharedUniforms, quality: QualityDefines, colour: string) {
    const q = { ...quality, SUN_SHADOWS: 0 }
    const make = (name: string, woven: number, lift: number) => {
      const m = toyMaterial(light, q, { doubleSide: true, name, woven: woven || undefined })
      m.uniforms.uLift.value = lift
      return m
    }
    this.cloth = make('Coat', 0.011, 0.45)
    this.skin = make('Pilot', 0.0056, 0.35)
    this.bulb = make('Antenna', 0, 0.45)
    const mesh = (g: T.BufferGeometry, m: Toy, to: T.Object3D) => {
      const o = new T.Mesh(g, m)
      o.frustumCulled = false
      to.add(o)
      return o
    }
    this.torso = mesh(new T.BufferGeometry(), this.cloth, this.coat)
    this.head.position.copy(NECK)
    mesh(
      cached('head', (k) => drawHead(k, 1.4)),
      this.skin,
      this.head,
    )
    // Eyes slide about on the front of the head.
    this.beads.position.set(...MID)
    this.eyes = mesh(
      cached('eyes', (k) => drawEyes(k, 1.3)),
      this.skin,
      this.beads,
    )
    this.arcs = mesh(
      cached('arcs', (k) => drawArcs(k, 1.3)),
      this.skin,
      this.beads,
    )
    for (const o of [this.eyes, this.arcs]) o.position.set(...MID).negate()
    for (const m of ['smile', 'flat', 'frown', 'wobble', 'grin', 'talk'] as const)
      this.mouths.set(
        m,
        mesh(
          cached('mouth ' + m, (k) => drawMouth(k, m, 1.3)),
          this.skin,
          this.head,
        ),
      )
    this.wire.position.copy(TOP)
    this.aerial = mesh(new T.BufferGeometry(), this.bulb, this.wire)
    this.head.add(this.beads, this.wire)
    this.coat.add(this.head)
    const sleeve = () => new Sleeve(this.cloth, colour, wool, 14, 16)
    this.sleeves = [sleeve(), sleeve()]
    this.hands = [new T.Group(), new T.Group()]
    for (const [i, s] of [1, -1].entries()) {
      mesh(mittens(s), this.skin, this.hands[i])
      this.coat.add(this.sleeves[i].mesh, this.hands[i])
    }
    this.group.add(this.coat)
    this.paint(colour)
  }

  paint(colour: string) {
    this.torso.geometry = cached('coat' + colour, (k) => drawCoat(k, colour, 2.6, true))
    this.aerial.geometry = cached('wire' + colour, (k) => drawWire(k, colour, 1.3))
    for (const s of this.sleeves) s.dye(colour)
  }

  // ---------------------------------------------------------------- orders

  /** Do this now, or after a little while. */
  do(name: ActName, o: { wait?: number; seconds?: number; then?: ActName } = {}) {
    if (o.wait) this.queue.push({ name, wait: o.wait, seconds: o.seconds })
    else this.begin(name, o.seconds)
    if (o.then) this.queue.push({ name: o.then, wait: (o.wait ?? 0) + (o.seconds ?? acts[name][0]) + 0.05 })
  }
  private begin(name: ActName, seconds?: number) {
    this.act = { do: acts[name][1] as Do, t: 0, for: seconds ?? acts[name][0], name }
  }
  /** Look over there for a moment, and then back. */
  peek(at: T.Vector3, seconds = 1.4) {
    this.glance.copy(at)
    this.glancing = seconds
  }
  get doing() {
    return this.act?.name ?? null
  }
  stop() {
    this.act = null
    this.queue.length = 0
    this.glancing = 0
  }
  blink() {
    this.blinking = 1
  }
  /** The middle of its face, in the world. */
  face(o = new T.Vector3()) {
    this.head.updateWorldMatrix(true, false)
    return o.set(MID[0], MID[1], MID[2]).applyMatrix4(this.head.matrixWorld)
  }

  // ---------------------------------------------------------------- every frame

  update(dt: number, time: number, sing: number) {
    this.time = time
    for (let i = this.queue.length; i--;) {
      const q = this.queue[i]
      if ((q.wait -= dt) > 0) continue
      this.queue.splice(i, 1)
      this.begin(q.name, q.seconds)
    }
    const p = this.pose
    this.usual(p)
    const a = this.act
    if (a) {
      a.do(a.t, p, clamp(a.t / a.for), this)
      if ((a.t += dt) > a.for) this.act = null
    }
    if (sing > 0.03) {
      p.mouth = 'talk'
      p.open = Math.max(p.open, sing)
    }

    // Where to look. Eyes go first, then the head, and if that is not enough, everything else.
    this.group.updateWorldMatrix(true, false)
    const M = this.group.matrixWorld
    let yaw = 0,
      pitch = 0
    const at = this.glancing > 0 ? this.glance : this.gazing ? this.gaze : null
    this.glancing -= dt
    const heed = this.glancing > 0 ? 1 : p.heed
    if (at) {
      inv.copy(M).invert()
      va.copy(at).applyMatrix4(inv)
      va.y -= 0.73
      yaw = Math.atan2(va.x, va.z)
      // Not all the way round like an owl.
      yaw = clamp(yaw, -2.3, 2.3) * heed
      pitch = -Math.atan2(va.y, Math.hypot(va.x, va.z)) * heed
    }
    const beyond = yaw - clamp(yaw, -1.0, 1.0)
    this.twist.to = p.twist + yaw * 0.22 + beyond * 0.78
    const turned = this.twist.step(dt)
    this.yaw.to = clamp(yaw - turned, -1.25, 1.25) + p.round
    this.pitch.to = clamp(pitch, -0.95, 0.6) + p.nod
    this.tilt.to = p.tilt
    this.yaw.step(dt)
    this.pitch.step(dt)
    this.tilt.step(dt)
    this.dartIn -= dt
    if (this.dartIn < 0) {
      // Eyes are never quite still.
      this.dartIn = 0.5 + 1.6 * Math.random()
      this.dart.set((Math.random() - 0.5) * 0.07, (Math.random() - 0.5) * 0.04)
    }
    const ahead = clamp(yaw - turned - this.yaw.x + p.round, -0.6, 0.6)
    this.look[0].to = clamp(ahead * 0.5, -0.17, 0.17) + this.dart.x
    this.look[1].to = clamp((this.pitch.to - this.pitch.x) * 0.4, -0.1, 0.1) + this.dart.y
    this.beads.rotation.set(this.look[1].step(dt), this.look[0].step(dt), 0)

    // The rest of it.
    this.bow.to = p.bow
    this.lean.to = p.lean
    this.rise.to = p.rise
    const breath = Math.sin(time * 2.1)
    this.coat.rotation.set(this.bow.step(dt) + 0.008 * breath, turned, this.lean.step(dt), 'YXZ')
    const up = this.rise.step(dt)
    const squeeze = clamp(this.rise.v * 0.045, -0.14, 0.14)
    this.coat.position.y = up
    this.coat.scale.set(1 - squeeze * 0.5, 1 + squeeze + 0.007 * breath, 1 - squeeze * 0.5)
    // There is a floor down there, so the coat folds up instead of coming out underneath.
    const fold = clamp(1 + (up + 0.1) / NECK.y, 0.05, 1)
    this.torso.scale.y = fold
    this.torso.position.y = NECK.y * (1 - fold)
    this.head.rotation.set(this.pitch.x, this.yaw.x, this.tilt.x, 'YXZ')

    for (const [i, s] of [1, -1].entries()) {
      const hand = this.hands[i]
      hand.position.lerp(p.hands[i], this.fresh ? 1 : ease(p.haste, dt))
      this.palms[i] = lerp(this.palms[i], p.palms[i], this.fresh ? 1 : ease(p.haste, dt))
      vb.copy(SHOULDER)
      vb.x *= s
      // Elbows go out and down.
      vc.copy(vb).add(hand.position).multiplyScalar(0.5)
      const slack = Math.max(0, 0.6 - vb.distanceTo(hand.position))
      vc.x += s * (0.06 + slack * 0.42)
      vc.y -= 0.04 + slack * 0.42
      vd.copy(hand.position).sub(vc).normalize()
      this.sleeves[i].lay(vb, vc, va.copy(hand.position).addScaledVector(vd, -0.045))
      qa.setFromUnitVectors(forward, vd)
      hand.quaternion.copy(qa).slerp(qb.setFromEuler(p.turns[i]), this.palms[i])
    }

    // The antenna is late for everything: it only knows where the top of the head has just been.
    this.head.updateWorldMatrix(true, false)
    va.copy(TOP)
      .setY(TOP.y + 0.19)
      .applyMatrix4(this.head.matrixWorld)
    if (this.fresh) this.was.copy(va)
    const size = vb.setFromMatrixColumn(this.head.matrixWorld, 1).length() || 1
    if (dt > 0) {
      vb.copy(va)
        .sub(this.was)
        .divideScalar(dt * size)
      vc.copy(vb).sub(this.speed)
      this.speed.copy(vb)
      this.was.copy(va)
      // Flying across half the solar system in one frame does not count.
      const kick = vc.length()
      if (kick > 9) vc.multiplyScalar(9 / kick)
      vc.applyQuaternion(this.head.getWorldQuaternion(qa).invert())
      this.swing[0].kick(vc.x * 2.1)
      this.swing[1].kick(-vc.z * 2.1)
    }
    const swing = (s: Spring) => {
      s.step(dt)
      if (Math.abs(s.x) > 1.1) s.v *= 0.6
      return clamp(s.x, -1.1, 1.1)
    }
    this.wire.rotation.z = swing(this.swing[0]) + 0.05 * Math.sin(time * 1.3)
    this.wire.rotation.x = swing(this.swing[1]) + 0.04 * Math.sin(time * 1.7 + 1)
    this.bulb.uniforms.uTint.value.setScalar(1 + sing * 1.2)

    // Eyes and mouth.
    this.blinkIn -= dt
    if (this.blinkIn < 0) {
      this.blinkIn = Math.random() < 0.16 ? 0.28 : 1.8 + 3.2 * Math.random()
      this.blinking = 1
    }
    this.blinking = Math.max(0, this.blinking - dt / 0.17)
    this.shut.to = p.shut
    const lid = Math.max(this.shut.step(dt), Math.sin(this.blinking * Math.PI))
    const u = this.skin.uniforms.uObj.value
    u.x = p.open
    u.y = clamp(lid, -0.6, 1)
    this.arcs.visible = p.joy
    this.eyes.visible = !p.joy
    for (const [m, o] of this.mouths) o.visible = m === p.mouth
    for (const m of [this.cloth, this.skin]) m.uniforms.uScale.value = size
    this.fresh = false
  }

  /** What it does when it is not doing anything. */
  private usual(p: Pose) {
    const t = this.time
    for (const s of [L, R]) {
      p.hands[s].copy(this.rest[s])
      p.palms[s] = 0.75
      p.turns[s].set(0.5, 0, 0)
    }
    p.nod = p.round = p.tilt = p.bow = p.lean = p.twist = p.rise = p.shut = p.open = 0
    p.joy = false
    p.mouth = 'smile'
    p.haste = 12
    p.heed = 1
    switch (this.temper) {
      case 'happy':
        p.mouth = 'grin'
        p.tilt = 0.06
        break
      case 'worried':
        p.mouth = 'wobble'
        p.rise = -0.04
        p.shut = -0.15
        p.bow = 0.05
        break
      case 'sad':
        p.mouth = 'frown'
        p.nod = 0.14
        p.rise = -0.05
        p.shut = 0.18
        break
      case 'awe':
        p.mouth = 'talk'
        p.open = 0.06
        p.shut = -0.35
        p.bow = -0.05
        break
      case 'asleep':
        p.mouth = 'flat'
        p.shut = 1
        p.heed = 0
        // Down, and down, and up again with a start.
        p.nod = 0.62 * ((t * 0.21) % 1) ** 0.6
        p.tilt = 0.22
        p.rise = -0.05 + 0.012 * Math.sin(t * 1.4)
        break
    }
    if (this.strain > 0.02) {
      // Lifting with the legs.
      const s = Math.min(1, this.strain),
        big = clamp(this.strain - 1)
      p.bow = -0.07 * s - 0.22 * big
      p.mouth = big > 0.4 ? 'wobble' : 'flat'
      p.heed = 1 - 0.4 * big
      p.lean = big * 0.022 * Math.sin(t * 41)
      p.rise -= 0.03 * big
      p.shut = big > 0.4 ? 0.85 + 0.15 * Math.sin(t * 3) : 0
      p.nod = 0.22 * big
      // Two hands for a planet.
      if (big > 0.2) p.hands[R].copy(this.rest[L]).add(va.set(-0.07, 0.05, -0.02))
    } else if (this.whee) {
      for (const s of [L, R]) put(p, s, 0.36, 0.98 + 0.05 * Math.sin(t * 13 + s * 2), 0.04, 0.6, -1.5, 0)
      p.joy = true
      p.mouth = 'grin'
      p.nod = -0.12
      p.heed = 0.3
    }
  }
}

let pair: T.BufferGeometry[] | null = null
const mittens = (s: number) => (pair ??= [mitten(1, 0.36), mitten(-1, 0.36)])[s > 0 ? 0 : 1]
