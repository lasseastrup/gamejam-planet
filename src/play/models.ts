/** What everything looks like. Drawn at any size, then normalised to one unit tall. */
import * as T from 'three'
import { Kit, type XYZ } from '../render/kit'
import { items } from './catalog'

const C = {
  leaf: '#4fae45', leafy: '#7ccb50', lime: '#aee061', pine: '#2c7d58', pine2: '#3f9d6e', trunk: '#8f5d3f', bark: '#6d4530',
  rock: '#a2adb9', rock2: '#7e8a99', pale: '#c9d2da', moss: '#8fbf55', wool: '#fff5e2', dusk: '#41323f', skin: '#f6c9a2',
  roof: '#e5573a', roof2: '#c33d33', wall: '#fff0d0', wood: '#b67d4a', wood2: '#8b5a35', ink: '#2d2433', gold: '#ffc637', cream: '#fff5dc',
  red: '#e9402e', pink: '#ff94bb', rose: '#ee3d78', blue: '#3e9ae9', sky: '#9bd9ff', lilac: '#a98bf0', white: '#ffffff', teal: '#2fb9a8',
  sand: '#f3d393', sand2: '#d9ae66', cactus: '#4fa25b', cactus2: '#7fc46c', ice: '#cdeeff', snow: '#f4faff', night: '#39406e', orange: '#ff9436',
  milk: '#fffaf0', cow: '#3a2f3a', muzzle: '#ffb9b0', horn: '#f1dfb8', grape: '#7a55c7', water: '#5cc8f5', brass: '#f0b13c', window: '#ffdf8a',
} // prettier-ignore

type Draw = (k: Kit) => void
const lit = { glow: 1.75, gloss: 0.4 }
const fuzzy = { soft: 1, gloss: 0 }
const shiny = { gloss: 0.7 }
const each = (n: number, f: (i: number, a: number) => void) => {
  for (let i = 0; i < n; i++) f(i, (i / n) * Math.PI * 2)
}
/** Evenly spread points on a ball. */
const spread = (n: number, f: (p: XYZ, i: number) => void) => {
  for (let i = 0; i < n; i++) {
    const y = 1 - ((i + 0.5) / n) * 2,
      r = Math.sqrt(1 - y * y),
      a = i * 2.39996
    f([Math.cos(a) * r, y, Math.sin(a) * r], i)
  }
}

/** Round off a lathe profile. */
const curve = (points: [number, number][], n = 22): [number, number][] =>
  new T.CatmullRomCurve3(
    points.map(([x, y]) => new T.Vector3(x, y, 0)),
    false,
    'centripetal',
  )
    .getPoints(n)
    .map((p) => [Math.max(0, p.x), p.y])

// ---------------------------------------------------------------- creatures

function sheep(
  k: Kit,
  o: {
    wool?: string | ((i: number) => string)
    skin?: string
    legs?: boolean
    eyes?: boolean
    size?: number
  } = {},
) {
  const skin = o.skin ?? C.dusk
  const wool = (i: number) => (typeof o.wool === 'function' ? o.wool(i) : (o.wool ?? C.wool))
  if (o.legs !== false) for (const [x, z] of [[-0.17, 0.2], [0.17, 0.2], [-0.17, -0.22], [0.17, -0.22]]) k.tube(skin, [x, 0.1, z], 0.05, 0.2, 0.055, [0, 0, 0], {}, 10) // prettier-ignore
  k.ball(wool(0), [0, 0.42, -0.03], 0.31, [1, 0.88, 1.16], fuzzy)
  spread(22, ([x, y, z], i) => {
    if (z > 0.72 && y > -0.3) return
    k.ball(
      wool(i),
      [x * 0.27, 0.42 + y * 0.23, -0.03 + z * 0.32],
      0.125 + 0.02 * Math.sin(i * 5),
      [1, 1, 1],
      fuzzy,
      0.6,
    )
  })
  k.ball(wool(3), [0, 0.47, -0.42], 0.09, [1, 1, 1], fuzzy, 0.6)
  k.ball(skin, [0, 0.55, 0.36], 0.175, [0.94, 1.1, 0.92], { soft: 0.6 })
  for (const s of [-1, 1]) k.ball(skin, [s * 0.2, 0.61, 0.32], 0.075, [1.5, 0.55, 0.85], { soft: 0.6 }, 0.7)
  for (const [x, y, z, r] of [[0, 0.74, 0.33, 0.1], [-0.09, 0.72, 0.29, 0.085], [0.09, 0.72, 0.29, 0.085]]) k.ball(wool(1), [x, y, z], r, [1, 0.9, 1], fuzzy, 0.6) // prettier-ignore
  if (o.eyes !== false) k.face([0, 0.565, 0.515], 0.18, { white: true, cheeks: false })
}

function cow(k: Kit, o: { hide?: string; spots?: string } = {}) {
  const hide = o.hide ?? C.milk,
    spots = o.spots ?? C.cow
  for (const [x, z] of [[-0.2, 0.24], [0.2, 0.24], [-0.2, -0.28], [0.2, -0.28]]) {
    k.tube(hide, [x, 0.15, z], 0.07, 0.24, 0.085, [0, 0, 0], { soft: 0.4 }, 12)
    k.tube(C.ink, [x, 0.03, z], 0.08, 0.06, 0.075, [0, 0, 0], shiny, 12)
  } // prettier-ignore
  k.ball(hide, [0, 0.45, -0.03], 0.34, [0.92, 0.82, 1.22], { soft: 0.5 })
  for (const [x, y, z, r] of [[0.24, 0.52, 0.05, 0.13], [-0.25, 0.48, -0.2, 0.15], [0.1, 0.66, -0.26, 0.13], [-0.16, 0.66, 0.16, 0.1], [0.24, 0.4, -0.3, 0.1]]) k.ball(spots, [x, y, z], r, [0.75, 0.7, 1], { soft: 0.5 }, 0.8) // prettier-ignore
  k.ball(C.pink, [0, 0.22, -0.2], 0.11, [1.1, 0.8, 1], { soft: 0.4 }, 0.7)
  k.rope(
    hide,
    [
      [0, 0.55, -0.42],
      [0.04, 0.5, -0.52],
      [0.02, 0.3, -0.54],
    ],
    0.03,
    0.02,
    {},
    8,
    6,
  )
  k.ball(spots, [0.02, 0.27, -0.54], 0.05, [1, 1.3, 1], fuzzy, 0.6)
  k.ball(hide, [0, 0.72, 0.42], 0.2, [0.95, 1, 0.95], { soft: 0.5 })
  k.ball(spots, [0.1, 0.8, 0.46], 0.115, [0.9, 1.05, 0.95], { soft: 0.5 }, 0.8)
  k.ball(C.muzzle, [0, 0.62, 0.55], 0.135, [1.2, 0.8, 0.8], { soft: 0.4 })
  for (const s of [-1, 1]) {
    k.ball(hide, [s * 0.25, 0.76, 0.38], 0.08, [1.5, 0.6, 0.7], { soft: 0.5 }, 0.7)
    k.cone(C.horn, [s * 0.12, 0.93, 0.38], 0.04, 0.13, [0, 0, -s * 0.45], shiny, 10)
    k.ball('#8a4a55', [s * 0.055, 0.63, 0.66], 0.022, [1, 1, 0.6], {}, 0.5)
  }
  k.face([0, 0.77, 0.6], 0.19, { white: true, cheeks: false, mouth: true })
}

function penguin(k: Kit, o: { coat?: string; arms?: number } = {}) {
  const coat = o.coat ?? C.night
  for (const s of [-1, 1]) k.ball(C.orange, [s * 0.13, 0.04, 0.1], 0.1, [1, 0.4, 1.4], shiny, 0.7)
  k.lathe(coat, [0, 0, 0], curve([[0, 0.03], [0.22, 0.05], [0.31, 0.22], [0.3, 0.48], [0.25, 0.7], [0.17, 0.87], [0, 0.95]]), [0, 0, 0], { soft: 0.5, gloss: 0.25 }, 32)
  k.ball(C.snow, [0, 0.36, 0.115], 0.25, [0.92, 1.25, 0.9], { soft: 0.5 }, 1.6)
  for (const s of [-1, 1]) {
    k.ball(C.snow, [s * 0.075, 0.76, 0.11], 0.115, [1, 1.1, 0.75], { soft: 0.4 }, 1.2)
    k.at([s * 0.29, 0.6, 0], [0, 0, s * (0.35 + (o.arms ?? 0))], 1, () => k.ball(coat, [s * 0.02, -0.16, 0], 0.17, [0.3, 1.15, 0.7], { soft: 0.5 }, 0.8))
  }
  k.face([0, 0.76, 0.232], 0.16, { beak: C.orange, cheeks: true })
} // prettier-ignore

function camel(k: Kit) {
  const c = '#dba765'
  for (const [x, z] of [[-0.14, 0.2], [0.14, 0.2], [-0.14, -0.24], [0.14, -0.24]]) {
    k.tube(c, [x, 0.2, z], 0.045, 0.4, 0.06, [0, 0, 0], { soft: 0.5 }, 10)
    k.ball('#8c6238', [x, 0.03, z + 0.02], 0.06, [1, 0.6, 1.2], {}, 0.6)
  } // prettier-ignore
  k.ball(c, [0, 0.5, -0.02], 0.25, [0.82, 0.78, 1.35], { soft: 0.7 })
  for (const z of [0.12, -0.2]) k.ball('#c58c4c', [0, 0.7, z], 0.13, [0.85, 1.15, 0.95], fuzzy)
  k.box(C.red, [0, 0.7, -0.04], [0.36, 0.05, 0.16], 0.02, [0, 0, 0], { soft: 0.8 })
  k.rope(
    c,
    [
      [0, 0.5, 0.28],
      [0, 0.55, 0.46],
      [0, 0.78, 0.5],
      [0, 0.94, 0.5],
    ],
    0.1,
    0.075,
    { soft: 0.6 },
    12,
    10,
  )
  k.ball(c, [0, 0.96, 0.55], 0.125, [0.9, 0.9, 1.15], { soft: 0.6 })
  k.ball('#edc792', [0, 0.91, 0.67], 0.085, [1.1, 0.8, 0.9], { soft: 0.6 })
  k.ball('#8c6238', [0, 1.06, 0.5], 0.07, [1, 0.8, 1], fuzzy, 0.6)
  for (const s of [-1, 1]) k.ball(c, [s * 0.11, 1.05, 0.48], 0.04, [0.7, 1.2, 0.5], { soft: 0.6 }, 0.6)
  k.face([0, 0.99, 0.665], 0.13, { white: true, cheeks: false })
}

function swan(k: Kit) {
  k.ball(C.snow, [0, 0.27, -0.05], 0.29, [0.88, 0.72, 1.25], { soft: 0.8 })
  k.cone(C.snow, [0, 0.42, -0.42], 0.12, 0.26, [-1.05, 0, 0], { soft: 0.8 }, 12)
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.ball(C.snow, [s * (0.2 + i * 0.015), 0.38 + i * 0.05, -0.1 - i * 0.09], 0.17 - i * 0.03, [0.35, 0.8, 1.35], { soft: 0.9 }, 0.7) // prettier-ignore
  k.rope(
    C.snow,
    [
      [0, 0.3, 0.24],
      [0, 0.5, 0.42],
      [0, 0.78, 0.3],
      [0, 0.98, 0.34],
    ],
    0.095,
    0.065,
    { soft: 0.7 },
    16,
    10,
  )
  k.ball(C.snow, [0, 1, 0.38], 0.1, [0.9, 0.95, 1.1], { soft: 0.7 })
  k.ball(C.ink, [0, 1, 0.47], 0.05, [1.1, 0.8, 0.7], {}, 0.6)
  k.face([0, 1.03, 0.465], 0.12, { beak: C.orange, cheeks: false })
}

function wings(k: Kit, at: XYZ, s: number, a: string, b: string) {
  for (const side of [-1, 1])
    k.at(at, [0.15, side * 0.35, 0], s, () => {
      k.ball(a, [side * 0.34, 0.2, 0], 0.32, [1, 0.95, 0.1], { gloss: 0.35, sway: 0.4 }, 0.9)
      k.ball(b, [side * 0.27, -0.2, 0], 0.23, [1, 0.95, 0.12], { gloss: 0.35, sway: 0.4 }, 0.9)
      k.ball(C.gold, [side * 0.38, 0.24, 0.03], 0.13, [1, 1, 0.14], {}, 0.7)
      k.ball(C.white, [side * 0.3, -0.2, 0.03], 0.09, [1, 1, 0.14], {}, 0.6)
    })
}

function gnome(k: Kit, hat: string = C.red, coat: string = C.blue) {
  for (const s of [-1, 1]) k.ball(C.wood2, [s * 0.1, 0.05, 0.06], 0.08, [1, 0.7, 1.35], shiny, 0.7)
  k.lathe(
    coat,
    [0, 0.03, 0],
    [
      [0, 0],
      [0.23, 0.02],
      [0.24, 0.16],
      [0.18, 0.36],
      [0, 0.42],
    ],
    [0, 0, 0],
    { soft: 0.5 },
  )
  k.ring(C.wood2, [0, 0.19, 0], 0.225, 0.025, [Math.PI / 2, 0, 0])
  k.box(C.gold, [0, 0.19, 0.24], [0.08, 0.07, 0.03], 0.01, [0, 0, 0], shiny)
  k.ball(C.skin, [0, 0.47, 0.02], 0.16, [1, 1, 0.95], { soft: 0.6 })
  k.ball(C.skin, [0, 0.455, 0.185], 0.04, [1, 1, 1], { soft: 0.6 }, 0.6)
  for (const [x, y, r] of [[0, 0.33, 0.13], [-0.09, 0.37, 0.09], [0.09, 0.37, 0.09], [0, 0.22, 0.08]]) k.ball(C.white, [x, y, 0.12], r, [1, 1.1, 0.7], fuzzy, 0.7) // prettier-ignore
  k.rope(
    hat,
    [
      [0, 0.54, 0],
      [0, 0.72, -0.01],
      [0.03, 0.88, -0.03],
      [0.1, 0.98, -0.05],
    ],
    0.185,
    0.02,
    { soft: 0.7 },
    12,
    16,
  )
  k.ring(hat, [0, 0.55, 0], 0.165, 0.035, [Math.PI / 2, 0, 0], { soft: 0.7 })
  k.face([0, 0.51, 0.165], 0.13, { mouth: false, cheeks: true })
}

// ---------------------------------------------------------------- plants

function tree(k: Kit, a: string = C.leaf, b: string = C.leafy, o: { face?: boolean; tall?: number } = {}) {
  const h = o.tall ?? 0.36
  k.rope(C.trunk, [[0, 0, 0], [0.015, h * 0.5, 0], [0, h + 0.12, 0]], 0.1, 0.065, { gloss: 0.05 }, 6, 9)
  each(4, (_, t) => k.cone(C.trunk, [Math.cos(t + 0.4) * 0.08, 0.04, Math.sin(t + 0.4) * 0.08], 0.05, 0.12, [Math.sin(t + 0.4) * 0.5, 0, -Math.cos(t + 0.4) * 0.5], {}, 6))
  const leaf = { sway: 0.35, soft: 0.8, gloss: 0 }
  k.lump(a, [0, h + 0.3, 0], 0.31, [1, 0.95, 1], 0.05, leaf, 2)
  spread(11, ([x, y, z], i) => k.lump(i % 3 ? a : b, [x * 0.22, h + 0.32 + y * 0.2, z * 0.22], 0.16 + 0.03 * Math.sin(i * 7), [1, 0.95, 1], 0.07, leaf, 1))
  k.lump(b, [-0.05, h + 0.55, 0.05], 0.16, [1.1, 0.8, 1.1], 0.06, leaf, 1)
  if (o.face !== false) k.face([0, h + 0.3, 0.375], 0.2)
} // prettier-ignore

function pine(k: Kit) {
  k.tube(C.bark, [0, 0.1, 0], 0.07, 0.22, 0.055, [0, 0, 0], {}, 9)
  for (let i = 0; i < 4; i++) {
    const r = 0.34 - i * 0.075,
      y = 0.18 + i * 0.2
    k.lathe(i % 2 ? C.pine2 : C.pine, [0, y, 0], [[0, 0.02], [r * 0.8, 0], [r, 0.03], [r * 0.55, 0.17], [0.03, 0.33], [0, 0.34]], [0, i, 0], { sway: 0.2 + i * 0.12, soft: 0.6, gloss: 0 }, 11)
  } // prettier-ignore
  k.face([0, 0.42, 0.305], 0.17)
}

function palm(k: Kit, o: { face?: boolean; lean?: number } = {}) {
  const l = o.lean ?? 0.14
  k.rope('#b98a57', [[0, 0, 0], [l * 0.25, 0.3, 0], [l * 0.7, 0.6, 0], [l, 0.82, 0]], 0.085, 0.05, {}, 12, 9)
  for (let i = 1; i < 6; i++) k.ring('#9a6e42', [l * (i / 6) ** 1.6, i * 0.135, 0], 0.075 - i * 0.004, 0.012, [Math.PI / 2, 0, 0], {})
  each(8, (i, a) => {
    const c = Math.cos(a),
      s = Math.sin(a),
      r = 0.36 + (i % 2) * 0.05
    k.rope(i % 2 ? C.leaf : C.leafy, [[l, 0.83, 0], [l + c * r * 0.5, 0.97, s * r * 0.5], [l + c * r, 0.86, s * r], [l + c * r * 1.25, 0.66, s * r * 1.25]], 0.05, 0.012, { sway: 0.5, soft: 0.4 }, 10, 5)
  }) // prettier-ignore
  for (const [x, z] of [[0.06, 0.05], [-0.05, 0.06], [0, -0.06]]) k.ball('#8a5a34', [l + x, 0.78, z], 0.06, [1, 1.1, 1], {}, 0.6)
  if (o.face !== false) k.face([l * 0.6, 0.5, 0.075], 0.12)
} // prettier-ignore

function flower(k: Kit, petal: string = C.white, eye: string = C.gold) {
  k.rope(
    C.leaf,
    [
      [0, 0, 0],
      [0.03, 0.25, 0],
      [0, 0.55, 0.02],
    ],
    0.035,
    0.03,
    { sway: 0.2 },
    8,
    8,
  )
  for (const s of [-1, 1]) k.ball(C.leafy, [s * 0.13, 0.16, 0.02], 0.13, [1.1, 0.3, 0.55], { soft: 0.4 }, 0.7)
  k.at([0, 0.68, 0.05], [-0.15, 0, 0], 1, () => {
    each(8, (i, a) =>
      k.ball(
        petal,
        [Math.cos(a) * 0.21, Math.sin(a) * 0.21, -0.01 - (i % 2) * 0.02],
        0.125,
        [1.05, 1.05, 0.35],
        { soft: 0.9, sway: 0.15 },
        0.7,
      ),
    )
    k.ball(eye, [0, 0, 0.03], 0.155, [1, 1, 0.55], { soft: 0.5 })
    k.face([0, 0.02, 0.115], 0.15)
  })
}

function mushroom(k: Kit, cap: string = C.red, spots: string = C.white, o: { flat?: number; face?: boolean } = {}) {
  const f = o.flat ?? 1
  k.lathe(C.cream, [0, 0, 0], [[0, 0], [0.19, 0.01], [0.2, 0.12], [0.15, 0.3], [0.14, 0.46], [0, 0.48]], [0, 0, 0], { soft: 0.6 })
  k.lathe(cap, [0, 0.38, 0], [[0, 0.03], [0.3 / f, 0], [0.4 / f, 0.06], [0.36 / f, 0.22 * f], [0.2 / f, 0.37 * f], [0, 0.42 * f]], [0, 0, 0], { soft: 0.5, gloss: 0.45 }, 28)
  k.lathe('#ffe6c4', [0, 0.375, 0], [[0, 0], [0.31 / f, 0.005], [0.33 / f, 0.03], [0, 0.04]], [0, 0, 0], {}, 24)
  for (const [a, t, r] of [[0.5, 0.75, 0.07], [2.1, 0.7, 0.085], [3.6, 0.8, 0.07], [5.1, 0.7, 0.08], [1.4, 0.32, 0.06], [4.3, 0.3, 0.07]]) k.ball(spots, [(Math.cos(a) * 0.38 * t) / f, 0.4 + f * (0.42 - 0.34 * t * t), (Math.sin(a) * 0.38 * t) / f], r, [1, 0.45, 1], { soft: 0.6 }, 0.6)
  if (o.face !== false) k.face([0, 0.25, 0.17], 0.16)
} // prettier-ignore

function cactus(k: Kit, o: { arms?: boolean; face?: boolean } = {}) {
  const rib = (r: number, h: number, pos: XYZ, rot: XYZ = [0, 0, 0]) =>
    k.at(pos, rot, 1, () => {
      k.lathe(C.cactus, [0, 0, 0], [[0, 0], [r, 0.01], [r * 1.06, h * 0.5], [r * 0.9, h * 0.85], [r * 0.5, h * 0.98], [0, h]], [0, 0, 0], { gloss: 0.2 }, 20)
      each(8, (_, a) => k.ball(C.cactus2, [Math.cos(a) * r * 0.86, h * 0.46, Math.sin(a) * r * 0.86], r * 0.24, [1, (h * 0.42) / (r * 0.24), 1], {}, 0.6))
    }) // prettier-ignore
  rib(0.17, 0.95, [0, 0, 0])
  if (o.arms !== false)
    for (const s of [-1, 1]) {
      k.rope(C.cactus, [[s * 0.12, 0.42 + s * 0.05, 0], [s * 0.3, 0.42 + s * 0.05, 0], [s * 0.34, 0.52 + s * 0.05, 0]], 0.08, 0.08, { gloss: 0.2 }, 8, 10)
      rib(0.08, 0.26, [s * 0.34, 0.5 + s * 0.05, 0])
    } // prettier-ignore
  k.ball(C.pink, [0.02, 0.98, 0], 0.07, [1, 0.7, 1], { soft: 0.8 }, 0.7)
  if (o.face !== false) k.face([0, 0.62, 0.195], 0.15)
}

function cloud(k: Kit, tint: string = C.white, o: { face?: boolean; r?: number } = {}) {
  const l = { soft: 1, gloss: 0 }
  for (const [x, y, z, r] of [[0, 0.3, 0, 0.3], [-0.32, 0.24, 0, 0.22], [0.33, 0.25, 0, 0.23], [-0.14, 0.42, -0.05, 0.21], [0.17, 0.44, -0.06, 0.2], [-0.52, 0.17, 0, 0.13], [0.53, 0.17, 0, 0.13], [-0.16, 0.24, 0.17, 0.2], [0.16, 0.24, 0.17, 0.2], [0, 0.25, -0.2, 0.22]]) k.ball(tint, [x, y, z], r, [1, 0.94, 1], l, 0.9) // prettier-ignore
  if (o.face !== false) k.face([0, 0.31, 0.345], 0.22)
}

function rock(k: Kit, a: string = C.rock, o: { face?: boolean } = {}) {
  k.lump(a, [0, 0.36, 0], 0.42, [1.08, 0.9, 1], 0.1, { gloss: 0.06 }, 2)
  k.lump(C.rock2, [0.33, 0.15, 0.1], 0.19, [1.1, 0.85, 1], 0.12, { gloss: 0.06 }, 1)
  k.lump(C.pale, [-0.32, 0.12, 0.16], 0.14, [1.2, 0.8, 1], 0.12, { gloss: 0.06 }, 1)
  k.lump(C.moss, [-0.1, 0.69, -0.04], 0.2, [1.3, 0.32, 1.1], 0.12, fuzzy, 1)
  if (o.face !== false) k.face([0, 0.42, 0.41], 0.22)
}

const shellShape = (k: Kit, tint: string, tint2: string) => {
  for (let i = -4; i <= 4; i++) {
    const a = i * 0.27
    k.at([0, 0.06, 0], [0, 0, -a], 1, () =>
      k.ball(
        i % 2 ? tint2 : tint,
        [0, 0.42 - Math.abs(i) * 0.018, 0.02],
        0.42,
        [0.23, 0.95, 0.32],
        { gloss: 0.4 },
        0.8,
      ),
    )
  }
  for (const s of [-1, 1]) k.ball(tint2, [s * 0.14, 0.07, 0], 0.12, [1.1, 0.6, 0.7], { gloss: 0.4 }, 0.7)
}

// ---------------------------------------------------------------- buildings

function cottage(
  k: Kit,
  o: {
    wall?: string
    roof?: string
    w?: number
    h?: number
    door?: string
    face?: boolean
    chimney?: boolean
  } = {},
) {
  const w = o.w ?? 0.62,
    h = o.h ?? 0.4,
    roof = o.roof ?? C.roof
  k.box(C.rock2, [0, 0.03, 0], [w + 0.08, 0.08, w + 0.02], 0.02)
  k.box(o.wall ?? C.wall, [0, h / 2 + 0.05, 0], [w, h, w * 0.92], 0.035)
  const g = w * 0.44
  k.plate(o.wall ?? C.wall, [[-w / 2 + 0.05, 0], [w / 2 - 0.05, 0], [0, g * 0.86]], w * 0.76, [0, h + 0.02, 0]) // prettier-ignore
  const slope = Math.atan2(g, w / 2),
    len = Math.hypot(g, w / 2) + 0.1
  for (const s of [-1, 1]) {
    k.at([0, h + 0.09 + g, 0], [0, 0, -s * slope], 1, () => {
      k.box(roof, [(s * len) / 2 - s * 0.01, 0, 0], [len, 0.07, w + 0.14], 0.03, [0, 0, 0], {
        soft: 0.3,
        gloss: 0.2,
      })
      for (let i = 1; i < 4; i++)
        k.box(C.roof2, [s * len * i * 0.26, 0.04, 0], [0.022, 0.025, w + 0.12], 0.008)
    })
    k.box(C.window, [s * (w / 2 + 0.005), h * 0.62, 0.02], [0.02, 0.13, 0.16], 0.01, [0, 0, 0], lit)
  }
  k.ball(roof, [0, h + 0.105 + g, 0], 0.045, [1, 1, (w + 0.16) / 0.07], {}, 0.6)
  if (o.chimney !== false) {
    k.box(C.rock2, [w * 0.24, h + g * 0.85, -w * 0.16], [0.11, 0.3, 0.11], 0.02)
    k.box(C.rock, [w * 0.24, h + g * 0.85 + 0.15, -w * 0.16], [0.15, 0.05, 0.15], 0.02)
  }
  const z = w * 0.46
  k.box(o.door ?? C.blue, [w * 0.27, 0.17, z], [0.14, 0.25, 0.035], 0.02, [0, 0, 0], { gloss: 0.4 })
  k.ball(C.gold, [w * 0.27 - 0.045, 0.17, z + 0.025], 0.014, [1, 1, 1], shiny, 0.5)
  k.box(C.window, [-w * 0.24, h * 0.36, z], [0.15, 0.11, 0.025], 0.01, [0, 0, 0], lit)
  k.box(C.wood, [-w * 0.24, h * 0.36 - 0.075, z + 0.02], [0.2, 0.035, 0.05], 0.01)
  for (const x of [-0.05, 0, 0.05])
    k.ball(x ? C.pink : C.red, [-w * 0.24 + x, h * 0.36 - 0.045, z + 0.03], 0.026, [1, 1, 1], fuzzy, 0.4)
  if (o.face !== false) k.face([0, h + 0.05, z + 0.025], 0.2)
}

function tower(k: Kit, o: { wall?: string; roof?: string | null; face?: boolean } = {}) {
  const wall = o.wall ?? C.pale
  k.lathe(wall, [0, 0, 0], [[0, 0], [0.21, 0], [0.18, 0.08], [0.155, 0.35], [0.15, 0.66], [0.2, 0.72], [0.2, 0.8], [0, 0.8]], [0, 0, 0], { gloss: 0.06 }, 20)
  each(7, (i, a) => k.box(C.rock2, [Math.sin(a + i) * 0.158, 0.12 + i * 0.08, Math.cos(a + i) * 0.158], [0.07, 0.045, 0.03], 0.01, [0, a + i, 0]))
  if (o.roof !== null) {
    k.cone(o.roof ?? C.blue, [0, 0.99, 0], 0.27, 0.38, [0, 0, 0], { soft: 0.3, gloss: 0.2 }, 24)
    k.tube(C.wood, [0, 1.24, 0], 0.01, 0.16, 0.01, [0, 0, 0], {}, 6)
    k.plate(C.red, [[0, 0], [0.13, 0.035], [0, 0.07]], 0.012, [0.005, 1.24, 0], [0, 0, 0], { sway: 0.5 })
  } else each(8, (_, a) => k.box(wall, [Math.sin(a) * 0.175, 0.83, Math.cos(a) * 0.175], [0.07, 0.08, 0.05], 0.01, [0, a, 0]))
  k.box(C.wood2, [0, 0.1, 0.19], [0.12, 0.19, 0.04], 0.03)
  for (const a of [-1.2, 1.2]) k.box(C.window, [Math.sin(a) * 0.155, 0.5, Math.cos(a) * 0.155], [0.06, 0.11, 0.02], 0.01, [0, a, 0], lit)
  if (o.face !== false) k.face([0, 0.52, 0.155], 0.15)
} // prettier-ignore

function hive(k: Kit, a: string = '#f3b43f', b: string = '#d98f2b') {
  const r = [0.3, 0.36, 0.37, 0.33, 0.25, 0.14]
  r.forEach((x, i) => k.ring(i % 2 ? b : a, [0, 0.1 + i * 0.125, 0], x * 0.72, x * 0.3, [Math.PI / 2, 0, 0], { soft: 0.7 }))
  k.lathe(a, [0, 0, 0], [[0, 0.02], [0.24, 0.02], [0.33, 0.25], [0.3, 0.5], [0.15, 0.78], [0, 0.84]], [0, 0, 0], { soft: 0.6 })
  k.ball(C.ink, [0, 0.13, 0.31], 0.075, [1, 1, 0.5], {}, 0.7)
  each(4, (i, t) => k.spinning([0, 0.5, 0], 4, () => {
    const p: XYZ = [Math.cos(t) * 0.5, 0.35 + i * 0.14, Math.sin(t) * 0.5]
    k.ball(C.gold, p, 0.045, [1, 0.9, 1.3], { soft: 0.6 }, 0.5)
    k.ball(C.ink, p, 0.046, [1.02, 0.92, 0.35], {}, 0.5)
    for (const s of [-1, 1]) k.ball(C.white, [p[0] + s * 0.03, p[1] + 0.045, p[2]], 0.035, [1, 0.25, 0.7], shiny, 0.4)
  }))
  k.face([0, 0.42, 0.36], 0.2)
} // prettier-ignore

const flame = (k: Kit, pos: XYZ, s: number, face = true) =>
  k.at(pos, [0, 0, 0], s, () => {
    const f = (c: string, r: number, h: number, g: number, z = 0) => k.lathe(c, [0, 0, z], [[0, 0], [r * 0.8, h * 0.06], [r, h * 0.24], [r * 0.72, h * 0.52], [r * 0.25, h * 0.82], [0, h]], [0, 0, 0], { glow: g, sway: 1 }, 16) // prettier-ignore
    f('#ff5a1f', 0.27, 0.86, 0.5)
    k.at([0.13, 0, -0.03], [0, 0, -0.22], 1, () => f('#ff7a22', 0.17, 0.6, 0.55))
    k.at([-0.14, 0, -0.02], [0, 0, 0.2], 1, () => f('#ff7a22', 0.17, 0.55, 0.55))
    f('#ffb52b', 0.19, 0.56, 0.75, 0.1)
    if (face) k.face([0, 0.24, 0.3], 0.18, { cheeks: false })
  })

const pot = (k: Kit, tint: string, pos: XYZ = [0, 0, 0], s = 1) =>
  k.at(pos, [0, 0, 0], s, () => {
    k.lathe(
      tint,
      [0, 0, 0],
      [
        [0, 0.02],
        [0.24, 0.02],
        [0.38, 0.18],
        [0.4, 0.36],
        [0.3, 0.55],
        [0.18, 0.61],
        [0, 0.61],
      ],
      [0, 0, 0],
      { gloss: 0.6 },
      28,
    )
    k.lathe(
      tint,
      [0, 0.6, 0],
      [
        [0, 0],
        [0.2, 0],
        [0.17, 0.06],
        [0.05, 0.1],
        [0, 0.1],
      ],
      [0, 0, 0],
      { gloss: 0.6 },
    )
  })

const gramophone = (k: Kit) => {
  k.box(C.wood2, [0, 0.13, 0], [0.56, 0.24, 0.5], 0.035, [0, 0, 0], { gloss: 0.45 })
  k.box(C.brass, [0, 0.03, 0], [0.6, 0.05, 0.54], 0.02, [0, 0, 0], shiny)
  k.spinning([0, 0.28, 0], 4, () => {
    k.tube('#1d1820', [0, 0.28, 0], 0.22, 0.02, 0.22, [0, 0, 0], shiny, 28)
    k.tube(C.red, [0.004, 0.292, 0], 0.075, 0.012, 0.075, [0, 0, 0], {}, 16)
    k.box(C.cream, [0.045, 0.3, 0], [0.03, 0.006, 0.012], 0)
  })
  k.rope(C.brass, [[0.2, 0.3, -0.16], [0.22, 0.52, -0.2], [0.08, 0.64, -0.12], [0, 0.68, 0.02]], 0.035, 0.06, shiny, 12, 10)
  k.at([0, 0.68, 0.02], [1.22, 0, 0], 1, () => {
    k.lathe('#ffd56a', [0, 0, 0], [[0.055, 0], [0.09, 0.12], [0.17, 0.24], [0.33, 0.33], [0.4, 0.34], [0.33, 0.31], [0.15, 0.22], [0.07, 0.1], [0.04, 0]], [0, 0, 0], { gloss: 0.6 }, 28)
    k.ball(C.ink, [0, 0.12, 0], 0.075, [1, 0.6, 1], {}, 0.7)
  })
  k.face([0, 0.15, 0.255], 0.18)
} // prettier-ignore

const crown = (k: Kit, pos: XYZ, s: number, rot: XYZ = [0, 0, 0]) =>
  k.at(pos, rot, s, () => {
    k.tube(C.gold, [0, 0.05, 0], 0.18, 0.1, 0.19, [0, 0, 0], shiny, 20)
    each(5, (i, a) => {
      k.cone(C.gold, [Math.sin(a) * 0.17, 0.17, Math.cos(a) * 0.17], 0.055, 0.17, [0, 0, 0], shiny, 8)
      k.ball(
        i % 2 ? C.rose : C.blue,
        [Math.sin(a) * 0.17, 0.27, Math.cos(a) * 0.17],
        0.03,
        [1, 1, 1],
        { gloss: 1 },
        0.5,
      )
    })
  })

const heartLine: [number, number][] = Array.from({ length: 28 }, (_, i) => {
  const t = (i / 28) * Math.PI * 2
  return [
    0.021 * 16 * Math.sin(t) ** 3,
    0.021 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)),
  ]
})
const heart = (k: Kit, pos: XYZ, s: number, tint: string = C.rose) =>
  k.at(pos, [0, 0, 0], s, () =>
    k.plate(tint, heartLine, 0.16, [0, 0, 0], [0, 0, 0], { gloss: 0.6, glow: 0.12 }),
  )

const shades = (k: Kit, pos: XYZ, s: number, lens: string) =>
  k.at(pos, [0, 0, 0], s, () => {
    for (const x of [-1, 1]) {
      k.tube(lens, [x * 0.1, 0, 0], 0.085, 0.02, 0.085, [Math.PI / 2, 0, 0], { gloss: 0.9 }, 18)
      k.ring(C.gold, [x * 0.1, 0, 0], 0.085, 0.011, [0, 0, 0], shiny)
    }
    k.box(C.gold, [0, 0.01, 0], [0.05, 0.015, 0.015], 0)
  })

// ---------------------------------------------------------------- the list

const draw: Record<string, Draw> = {
  tree: (k) => tree(k),
  pine,
  rock: (k) => rock(k),
  flower: (k) => flower(k),
  mushroom: (k) => mushroom(k),
  sheep: (k) => sheep(k),
  cow: (k) => cow(k),
  cloud: (k) => cloud(k),
  oak(k) {
    k.rope(C.trunk, [[0, 0, 0], [0.03, 0.25, 0.01], [0, 0.5, 0]], 0.17, 0.12, {}, 8, 11)
    each(6, (_, t) => k.rope(C.trunk, [[Math.cos(t) * 0.1, 0.12, Math.sin(t) * 0.1], [Math.cos(t) * 0.24, 0.03, Math.sin(t) * 0.24], [Math.cos(t) * 0.32, -0.02, Math.sin(t) * 0.32]], 0.06, 0.02, {}, 6, 6))
    each(5, (_, t) => k.rope(C.trunk, [[0, 0.42, 0], [Math.cos(t) * 0.2, 0.55, Math.sin(t) * 0.2], [Math.cos(t) * 0.34, 0.68, Math.sin(t) * 0.34]], 0.06, 0.03, {}, 6, 6))
    const leaf = { sway: 0.25, soft: 0.85, gloss: 0 }
    k.lump(C.leaf, [0, 0.82, 0], 0.4, [1.15, 0.8, 1.15], 0.05, leaf, 2)
    spread(20, ([x, y, z], i) => k.lump([C.leaf, '#3f9a41', C.leafy, C.leaf][i % 4], [x * 0.42, 0.8 + y * 0.24, z * 0.42], 0.19 + 0.03 * Math.sin(i * 3), [1.05, 0.9, 1.05], 0.06, leaf, 1))
    k.box(C.ink, [0.02, 0.33, 0.135], [0.06, 0.07, 0.03], 0.02)
    for (const s of [-1, 1]) k.rope(C.wood, [[s * 0.36, 0.72, 0.3], [s * 0.36, 0.4, 0.3]], 0.008, 0.008, { sway: 0.3 }, 4, 5)
    k.box(C.red, [-0.36, 0.39, 0.3], [0.16, 0.025, 0.08], 0.01, [0, 0, 0], { sway: 0.3 })
    k.box(C.gold, [0.36, 0.39, 0.3], [0.16, 0.025, 0.08], 0.01, [0, 0, 0], { sway: 0.3 })
    k.face([0, 0.8, 0.585], 0.24)
  },
  cottage: (k) => cottage(k),
  apple(k) {
    tree(k)
    for (const [x, y, z] of [[-0.24, 0.82, 0.24], [0.25, 0.86, 0.2], [-0.3, 0.55, 0.14], [0.3, 0.56, 0.18], [0.06, 0.95, 0.22], [-0.02, 0.44, 0.33]]) {
      k.ball(C.red, [x, y, z], 0.062, [1, 0.95, 1], { gloss: 0.8 }, 0.7)
      k.box(C.leafy, [x + 0.02, y + 0.065, z], [0.05, 0.012, 0.025], 0.004, [0, 0, 0.5])
    }
    k.ball(C.red, [0.24, 0.05, 0.2], 0.055, [1, 0.95, 1], { gloss: 0.8 }, 0.7)
  },
  treehouse(k) {
    tree(k, C.leaf, C.leafy, { face: false, tall: 0.55 })
    k.at([0, 0.44, 0.16], [0, 0, 0], 0.62, () => cottage(k, { wall: '#e7bd83', roof: C.red, chimney: false }))
    k.box(C.wood2, [0, 0.43, 0.16], [0.56, 0.04, 0.52], 0.01)
    for (const s of [-1, 1]) k.rope(C.wood, [[s * 0.06 - 0.12, 0.43, 0.42], [s * 0.06 - 0.12, 0, 0.5]], 0.013, 0.013, {}, 4, 5)
    for (let i = 0; i < 5; i++) k.box(C.wood, [-0.12, 0.06 + i * 0.08, 0.49 - i * 0.015], [0.13, 0.02, 0.02], 0.005)
  },
  woolly(k) {
    k.rope(C.trunk, [[0, 0, 0], [0.02, 0.2, 0], [0, 0.46, 0]], 0.1, 0.07, {}, 6, 9)
    const c = ['#ffd4e2', '#cfe9ff', '#fff2c2', '#d8f5d4', '#e5d8ff']
    k.ball(C.wool, [0, 0.68, 0], 0.3, [1, 0.95, 1], fuzzy)
    spread(26, ([x, y, z], i) => k.ball(c[i % 5], [x * 0.27, 0.69 + y * 0.25, z * 0.27], 0.125, [1, 1, 1], fuzzy, 0.6))
    k.rope(C.rose, [[-0.3, 0.55, 0.2], [-0.42, 0.3, 0.26], [-0.3, 0.08, 0.34], [-0.2, 0.09, 0.4]], 0.012, 0.012, {}, 14, 5)
    k.ball(C.rose, [-0.18, 0.09, 0.42], 0.085, [1, 1, 1], fuzzy, 0.8)
    k.face([0, 0.68, 0.385], 0.2)
  },
  willow(k) {
    k.rope(C.bark, [[0.05, 0, 0], [-0.03, 0.3, 0], [0.05, 0.62, 0], [0, 0.8, 0]], 0.12, 0.07, {}, 10, 9)
    k.lump('#86bb62', [0, 0.86, 0], 0.26, [1.35, 0.7, 1.35], 0.05, { soft: 0.8, sway: 0.2 }, 2)
    each(22, (i, a) => {
      const r = 0.24 + 0.17 * ((i * 7) % 5) * 0.25,
        c = Math.cos(a),
        s = Math.sin(a),
        low = 0.14 + ((i * 3) % 4) * 0.07
      if (s > 0.86) return
      k.rope(i % 2 ? '#9ed073' : '#7fb75c', [[c * r * 0.7, 0.93, s * r * 0.7], [c * r * 1.25, 0.8, s * r * 1.25], [c * r * 1.42, 0.5, s * r * 1.42], [c * r * 1.4, low, s * r * 1.4]], 0.04, 0.016, { sway: 0.9, soft: 0.6 }, 9, 5)
    })
    k.face([0, 0.86, 0.35], 0.19)
    k.ball(C.water, [-0.115, 0.79, 0.375], 0.024, [0.8, 1.4, 0.7], { gloss: 1 }, 0.5)
  },
  cowtree(k) {
    tree(k, C.leaf, C.leafy, { face: false })
    k.at([0, 0.88, 0], [0, 0.25, 0.05], 0.52, () => cow(k))
  },
  stones(k) {
    for (const [x, z, h, r, t] of [[-0.3, 0, 0.62, 0.13, 0.03], [0.3, 0, 0.62, 0.13, -0.03], [0.02, -0.44, 0.52, 0.12, 0.05], [-0.5, -0.36, 0.36, 0.11, -0.12], [0.52, -0.34, 0.42, 0.11, 0.1]]) {
      k.box(C.rock, [x, h / 2, z], [r * 1.9, h, r * 1.45], 0.055, [0.03, t * 9, t], { gloss: 0.05 })
      k.lump(C.moss, [x, h * 0.99, z], 0.1, [r * 8, 0.3, r * 6], 0.1, fuzzy, 1)
      k.lump(C.moss, [x + r * 0.7, 0.03, z + r * 0.6], 0.07, [1.3, 0.6, 1], 0.1, fuzzy, 1)
    }
    k.box(C.pale, [0, 0.71, 0], [0.98, 0.17, 0.25], 0.06, [0, 0.03, 0.02], { gloss: 0.05 })
    k.lump(C.moss, [0.2, 0.8, 0], 0.1, [2, 0.3, 1], 0.1, fuzzy, 1)
    for (const s of [-1, 1]) k.face([s * 0.3, 0.4, 0.1], 0.13)
  },
  gnome: (k) => {
    gnome(k)
    k.rope(C.wood, [[0.2, 0.28, 0.1], [0.36, 0.5, 0.2], [0.5, 0.72, 0.3]], 0.014, 0.01, {}, 6, 6)
    k.rope(C.white, [[0.5, 0.72, 0.3], [0.52, 0.4, 0.31], [0.52, 0.12, 0.31]], 0.004, 0.004, { sway: 0.4 }, 6, 4)
    k.ball(C.skin, [0.21, 0.28, 0.1], 0.05, [1, 1, 1], { soft: 0.5 }, 0.6)
    k.ball(C.orange, [0.52, 0.1, 0.31], 0.05, [0.6, 1.2, 0.35], { gloss: 0.6 }, 0.6)
  },
  stool(k) {
    mushroom(k, C.red, C.white, { flat: 0.82, face: false })
    k.at([0, 0.68, 0.02], [0, 0, 0], 0.5, () => {
      k.ball('#7fae4a', [0, 0.24, 0], 0.3, [1.1, 0.8, 1], { gloss: 0.3 })
      k.ball('#d9e8a2', [0, 0.18, 0.12], 0.23, [1.1, 0.75, 0.9], { gloss: 0.3 })
      for (const s of [-1, 1]) {
        k.ball('#7fae4a', [s * 0.16, 0.46, 0.12], 0.105, [1, 1, 1], { gloss: 0.3 }, 0.8)
        k.ball('#6c9a3e', [s * 0.3, 0.08, 0.1], 0.13, [0.8, 0.6, 1.5], { gloss: 0.3 }, 0.7)
      }
      k.face([0, 0.47, 0.215], 0.32, { mouth: false, cheeks: false })
      k.rope('#4d6b2c', [[-0.17, 0.27, 0.27], [0, 0.21, 0.325], [0.17, 0.27, 0.27]], 0.014, 0.014, {}, 10, 6)
    })
  },
  statue(k) {
    k.box(C.rock2, [0, 0.05, 0], [0.86, 0.1, 0.86], 0.03)
    k.box(C.pale, [0, 0.24, 0], [0.66, 0.32, 0.66], 0.03)
    k.box(C.rock2, [0, 0.42, 0], [0.76, 0.07, 0.76], 0.03)
    k.box(C.brass, [0, 0.24, 0.335], [0.34, 0.13, 0.02], 0.01, [0, 0, 0], shiny)
    k.at([0, 0.45, 0], [0, 0, 0], 0.86, () => sheep(k, { wool: '#b9c4cd', skin: '#8995a2' }))
    k.lump(C.moss, [-0.25, 0.46, 0.25], 0.1, [1.6, 0.4, 1.2], 0.1, fuzzy, 1)
  },
  fountain(k) {
    k.lathe(C.pale, [0, 0, 0], [[0, 0], [0.5, 0], [0.56, 0.06], [0.55, 0.2], [0.5, 0.22], [0.47, 0.12], [0, 0.1]], [0, 0, 0], { gloss: 0.1 }, 28)
    k.tube(C.water, [0, 0.16, 0], 0.48, 0.02, 0.48, [0, 0, 0], { gloss: 1, glow: 0.08 }, 28)
    k.lathe(C.rock, [0, 0.1, 0], [[0, 0], [0.13, 0], [0.09, 0.12], [0.08, 0.32], [0.3, 0.42], [0.31, 0.48], [0.26, 0.47], [0, 0.42]], [0, 0, 0], { gloss: 0.1 }, 24)
    k.tube(C.water, [0, 0.545, 0], 0.26, 0.02, 0.26, [0, 0, 0], { gloss: 1, glow: 0.08 }, 24)
    k.lathe(C.water, [0, 0.55, 0], [[0, 0], [0.05, 0], [0.04, 0.2], [0.1, 0.32], [0.05, 0.38], [0, 0.38]], [0, 0, 0], { gloss: 1, glow: 0.12, sway: 0.5 })
    each(9, (_, a) => k.rope('#a7e6ff', [[Math.cos(a) * 0.05, 0.88, Math.sin(a) * 0.05], [Math.cos(a) * 0.18, 0.9, Math.sin(a) * 0.18], [Math.cos(a) * 0.29, 0.66, Math.sin(a) * 0.29], [Math.cos(a) * 0.4, 0.18, Math.sin(a) * 0.4]], 0.018, 0.012, { gloss: 1, glow: 0.12, sway: 0.4 }, 9, 5))
    k.face([0, 0.31, 0.165], 0.14)
    k.ball(C.rock, [0, 0.3, 0.05], 0.12, [1, 1.1, 1], { gloss: 0.1 })
  },
  hive: (k) => hive(k),
  hippie(k) {
    sheep(k, { wool: '#ffe9c9' })
    each(9, (i, a) => k.ball([C.pink, C.gold, C.white, C.lilac][i % 4], [Math.cos(a) * 0.17, 0.76, 0.32 + Math.sin(a) * 0.15], 0.05, [1, 0.7, 1], fuzzy, 0.5))
    shades(k, [0, 0.575, 0.56], 0.95, '#c86bd6')
    k.ring(C.gold, [0, 0.33, 0.47], 0.06, 0.012, [0.2, 0, 0], shiny)
  },
  rainbow(k) {
    ;['#ff5a4f', '#ff9a3c', '#ffd84a', '#66cf5a', '#4aa9f5', '#9a70ea'].forEach((c, i) => k.ring(c, [0, 0.12, 0], 0.86 - i * 0.075, 0.042, [0, 0, 0], { glow: 0.12, gloss: 0.3, soft: 0.6 }, Math.PI))
    for (const s of [-1, 1]) k.at([s * 0.67, 0, 0.02], [0, 0, 0], 0.52, () => cloud(k))
  },
  buttercup(k) {
    cow(k, { spots: '#ffcf3d' })
    each(7, (i, a) => k.at([Math.cos(a) * 0.17, 0.93, 0.4 + Math.sin(a) * 0.13], [0, 0, 0], 1, () => k.ball(i % 2 ? C.gold : '#fff0a0', [0, 0, 0], 0.06, [1, 0.7, 1], fuzzy, 0.5)))
  },
  bouncer(k) {
    mushroom(k, '#ff7a3d', '#fff0c9', { flat: 0.62 })
    k.ring('#ffd24a', [0, 0.45, 0], 0.62, 0.035, [Math.PI / 2, 0, 0], { gloss: 0.5 })
  },
  oddsheep(k) {
    const c = ['#b56cf0', '#6ad3d0', '#ff8fd0', '#8a86ff']
    sheep(k, { wool: (i) => c[i % 4], eyes: false, skin: '#3b2a55' })
    for (const s of [-1, 1]) {
      k.ball(C.white, [s * 0.09, 0.585, 0.5], 0.075, [1, 1.05, 0.55], { gloss: 0.5 }, 0.8)
      k.spinning([s * 0.09, 0.585, 0.545], 3, () => {
        k.ring('#e8388a', [s * 0.09, 0.585, 0.545], 0.045, 0.011, [0, 0, 0], {}, 4.4)
        k.ring('#2d2433', [s * 0.09, 0.585, 0.547], 0.02, 0.01, [0, 0, 1], {}, 4.4)
      })
    }
    k.rope('#ff9ab8', [[-0.05, 0.47, 0.51], [0, 0.45, 0.525], [0.05, 0.47, 0.51]], 0.012, 0.012, {}, 8, 5)
    for (const [x, z, r] of [[-0.12, -0.1, 0.1], [0.13, 0.02, 0.08], [0.02, -0.28, 0.07]]) k.at([x, 0.64, z], [0, 0, -x], r * 4, () => mushroom(k, C.red, C.white, { face: false }))
  },
  frog(k) {
    k.ball('#62b94a', [0, 0.3, -0.05], 0.34, [1.05, 0.82, 1.05], { gloss: 0.55 })
    k.ball('#d6efa0', [0, 0.25, 0.1], 0.27, [1.05, 0.8, 0.85], { gloss: 0.4 })
    for (const s of [-1, 1]) {
      k.ball('#62b94a', [s * 0.17, 0.58, 0.08], 0.125, [1, 1, 1], { gloss: 0.55 }, 0.9)
      k.ball('#53a43e', [s * 0.32, 0.14, -0.02], 0.18, [0.75, 0.75, 1.3], { gloss: 0.5 }, 0.8)
      k.ball('#62b94a', [s * 0.24, 0.04, 0.26], 0.1, [1.2, 0.4, 1.1], { gloss: 0.5 }, 0.6)
      k.ball(C.white, [s * 0.17, 0.6, 0.165], 0.09, [1, 1, 0.6], { gloss: 0.6 }, 0.8)
    }
    k.face([0, 0.6, 0.215], 0.34, { mouth: false, cheeks: false })
    k.rope('#3b6b2c', [[-0.22, 0.38, 0.25], [0, 0.31, 0.325], [0.22, 0.38, 0.25]], 0.016, 0.016, {}, 12, 6)
    k.lathe(C.leafy, [0, 0.7, 0], [[0, 0.04], [0.22, 0], [0.24, 0.02], [0, 0.07]], [0.1, 0, -0.2], { soft: 0.4 }, 9)
  },
  lamb(k) {
    for (const [x, z] of [[-0.12, 0.13], [0.12, 0.13], [-0.12, -0.14], [0.12, -0.14]]) k.tube('#ffd9cf', [x, 0.12, z], 0.045, 0.24, 0.05, [0, 0, 0], {}, 9)
    k.ball(C.wool, [0, 0.38, -0.02], 0.22, [1, 0.92, 1.15], fuzzy)
    spread(14, ([x, y, z]) => k.ball(C.white, [x * 0.18, 0.38 + y * 0.16, z * 0.21 - 0.02], 0.1, [1, 1, 1], fuzzy, 0.5))
    k.ball('#ffd9cf', [0, 0.62, 0.24], 0.21, [1, 1, 0.92], { soft: 0.6 })
    for (const s of [-1, 1]) k.ball('#ffc4b8', [s * 0.24, 0.62, 0.2], 0.09, [1.4, 0.55, 0.8], { soft: 0.6 }, 0.7)
    for (const [x, y] of [[0, 0.83], [-0.08, 0.8], [0.08, 0.8]]) k.ball(C.white, [x, y, 0.2], 0.08, [1, 1, 1], fuzzy, 0.5)
    k.face([0, 0.62, 0.435], 0.22)
  },
  cloudsheep(k) {
    k.at([0, 0, 0], [0, 0, 0], 0.95, () => cloud(k, '#ffffff', { face: false }))
    k.ball(C.dusk, [0, 0.4, 0.4], 0.17, [0.95, 1.08, 0.9], { soft: 0.6 })
    for (const s of [-1, 1]) k.ball(C.dusk, [s * 0.2, 0.46, 0.35], 0.07, [1.5, 0.55, 0.8], { soft: 0.6 }, 0.7)
    for (const x of [-0.08, 0, 0.08]) k.ball(C.white, [x, 0.58, 0.37], 0.09, [1, 0.9, 1], fuzzy, 0.6)
    k.face([0, 0.42, 0.55], 0.18, { white: true, cheeks: false })
  },
  committee(k) {
    k.at([-0.42, 0, 0], [0, 0.25, 0], 0.72, () => sheep(k))
    k.at([0.42, 0, 0], [0, -0.25, 0], 0.76, () => cow(k))
    k.box(C.wood2, [0, 0.3, 0.52], [1.2, 0.05, 0.32], 0.02, [0, 0, 0], { gloss: 0.4 })
    for (const s of [-1, 1]) k.box(C.wood, [s * 0.5, 0.15, 0.52], [0.06, 0.3, 0.24], 0.02)
    k.box(C.white, [-0.25, 0.335, 0.54], [0.18, 0.012, 0.22], 0, [0, 0.2, 0])
    k.box(C.white, [0.12, 0.335, 0.52], [0.18, 0.012, 0.22], 0, [0, -0.15, 0])
    k.tube(C.water, [0.42, 0.38, 0.55], 0.035, 0.11, 0.045, [0, 0, 0], { gloss: 1 }, 12)
    k.box(C.gold, [-0.02, 0.36, 0.66], [0.24, 0.06, 0.03], 0.008, [-0.2, 0, 0], shiny)
  },
  thunder(k) {
    cloud(k, '#6d7396')
    k.plate('#ffe14d', [[0.02, 0], [0.13, 0], [0.06, -0.16], [0.16, -0.16], [-0.06, -0.46], [0, -0.23], [-0.09, -0.23]], 0.05, [-0.02, 0.16, 0.08], [0, 0, 0], { glow: 0.75 })
    for (const s of [-1, 1]) k.box(C.ink, [s * 0.11, 0.43, 0.37], [0.12, 0.028, 0.03], 0.008, [0, 0, -s * 0.42])
  },
  milkshake(k) {
    k.lathe('#ffffff', [0, 0, 0], [[0, 0.02], [0.2, 0.02], [0.22, 0.06], [0.07, 0.12], [0.09, 0.2], [0.26, 0.42], [0.3, 0.74], [0, 0.74]], [0, 0, 0], { gloss: 0.8 }, 28)
    for (const [a, y, r] of [[0.9, 0.5, 0.09], [2.4, 0.62, 0.1], [4, 0.48, 0.09], [5.4, 0.62, 0.08]]) k.ball(C.cow, [Math.cos(a) * 0.235, y, Math.sin(a) * 0.235], r, [0.9, 0.9, 0.9], { gloss: 0.7 }, 0.7)
    k.ball(C.pink, [0, 0.76, 0], 0.28, [1.05, 0.6, 1.05], { soft: 0.8 })
    k.ball(C.white, [0, 0.9, 0], 0.2, [1.05, 0.7, 1.05], fuzzy)
    k.ball(C.red, [0.03, 1.06, 0.02], 0.065, [1, 1, 1], { gloss: 1 }, 0.7)
    k.rope(C.red, [[-0.1, 0.75, -0.05], [-0.16, 1.02, -0.08], [-0.2, 1.2, -0.1], [-0.32, 1.24, -0.12]], 0.028, 0.028, shiny, 10, 8)
    k.face([0, 0.54, 0.285], 0.19)
  },
  village(k) {
    k.tube('#d9c49a', [0, 0.012, 0.04], 0.55, 0.03, 0.55, [0, 0, 0], {}, 24)
    k.at([-0.42, 0, -0.18], [0, 0.35, 0], 0.72, () => cottage(k))
    k.at([0.42, 0, -0.2], [0, -0.35, 0], 0.72, () => cottage(k, { roof: '#4a8fd8', wall: '#ffe3c7', door: C.red }))
    k.at([0, 0, -0.5], [0, 0, 0], 0.82, () => cottage(k, { roof: '#5aa85a', wall: '#fdf7ea', door: C.gold, h: 0.55 }))
    k.tube(C.wood2, [0, 0.2, 0.18], 0.025, 0.4, 0.025, [0, 0, 0], {}, 8)
    k.lathe(C.brass, [0.07, 0.24, 0.18], [[0, 0.14], [0.035, 0.13], [0.05, 0.05], [0.085, 0], [0, 0.01]], [0, 0, 0], shiny)
    k.box(C.wood2, [0.05, 0.39, 0.18], [0.14, 0.025, 0.025], 0.005)
  },
  tower: (k) => tower(k),
  tearoom(k) {
    pot(k, '#fff3e4', [0, 0, 0], 1.05)
    k.rope('#fff3e4', [[0.36, 0.2, 0], [0.55, 0.28, 0], [0.62, 0.5, 0], [0.72, 0.6, 0]], 0.095, 0.05, { gloss: 0.6 }, 12, 10)
    k.ring('#fff3e4', [-0.42, 0.36, 0], 0.17, 0.045, [0, 0, 0], { gloss: 0.6 })
    k.ball(C.rose, [0, 0.78, 0], 0.06, [1, 1, 1], { gloss: 0.7 }, 0.7)
    each(7, (i, a) => i !== 0 && k.ball(i % 2 ? C.pink : C.rose, [Math.sin(a) * 0.41, 0.3, Math.cos(a) * 0.41], 0.055, [1, 1, 0.5], {}, 0.6))
    k.box(C.teal, [0.17, 0.17, 0.37], [0.15, 0.27, 0.05], 0.05, [0, 0.42, 0], { gloss: 0.4 })
    k.box(C.window, [-0.22, 0.27, 0.36], [0.13, 0.13, 0.03], 0.02, [0, -0.5, 0], lit)
    k.face([0, 0.46, 0.4], 0.2)
    for (const [x, y, r] of [[0.76, 0.72, 0.06], [0.8, 0.85, 0.075], [0.75, 1, 0.09]]) k.ball(C.white, [x, y, 0], r, [1, 1, 1], { soft: 1, sway: 1 }, 0.6)
  },
  damphouse(k) {
    mushroom(k, '#d65aa0', '#ffe3f1', { face: false })
    k.box(C.wood2, [0.02, 0.13, 0.185], [0.14, 0.24, 0.04], 0.05)
    k.ball(C.gold, [0.06, 0.13, 0.21], 0.014, [1, 1, 1], shiny, 0.4)
    for (const [a, y] of [[-0.75, 0.25], [0.8, 0.25]]) k.ball(C.window, [Math.sin(a) * 0.17, y, Math.cos(a) * 0.17], 0.05, [1, 1, 0.5], lit, 0.7)
    k.box(C.rock2, [0.18, 0.78, -0.08], [0.08, 0.2, 0.08], 0.02)
    k.face([0, 0.56, 0.4], 0.2)
  },
  knitwear(k) {
    cottage(k, { wall: '#ffb7c9', roof: '#fff1e2', door: C.teal, chimney: false })
    for (let y = 0; y < 3; y++) for (let x = -3; x <= 3; x++) for (const s of [-1, 1]) k.box('#f58aa6', [x * 0.085 + s * 0.016, 0.12 + y * 0.12, 0.292], [0.018, 0.06, 0.012], 0.004, [0, 0, s * 0.6])
    k.ball(C.rose, [0, 0.86, 0.05], 0.18, [1, 1, 1], fuzzy)
    for (let i = 0; i < 5; i++) k.ring('#ff6b9b', [0, 0.86, 0.05], 0.18, 0.014, [i * 0.63, i * 1.1, 0], { soft: 0.8 })
    for (const s of [-1, 1]) k.at([s * 0.02, 0.88, 0.05], [0.25 * s, 0, -s * 0.75], 1, () => {
      k.tube(C.wood, [0, 0.1, 0], 0.014, 0.6, 0.014, [0, 0, 0], shiny, 8)
      k.ball(C.gold, [0, 0.41, 0], 0.034, [1, 1, 1], shiny, 0.5)
    })
  },
  dairy(k) {
    cottage(k, { wall: C.milk, roof: '#4c9fe0', door: C.red, chimney: false })
    for (const [x, y, z, r] of [[-0.32, 0.3, 0.1, 0.1], [0.32, 0.24, -0.1, 0.12], [-0.2, 0.36, 0.285, 0.07], [0.12, 0.4, 0.285, 0.05]]) k.ball(C.cow, [x, y, z], r, [Math.abs(x) > 0.3 ? 0.2 : 1, 0.8, Math.abs(x) > 0.3 ? 1 : 0.2], {}, 0.7)
    k.at([0, 0.72, 0], [0, 0, 0], 0.62, () => {
      k.lathe(C.white, [0, 0, 0], [[0, 0], [0.16, 0], [0.17, 0.04], [0.17, 0.34], [0.08, 0.5], [0.08, 0.6], [0, 0.6]], [0, 0, 0], { gloss: 0.9 })
      k.tube(C.blue, [0, 0.62, 0], 0.09, 0.06, 0.09, [0, 0, 0], shiny)
    })
  },
  windmill(k) {
    k.lathe(C.wall, [0, 0, 0], [[0, 0], [0.26, 0], [0.22, 0.3], [0.17, 0.66], [0, 0.66]], [0, 0, 0], {}, 12)
    k.lathe(C.roof, [0, 0.65, 0], [[0, 0], [0.21, 0], [0.18, 0.1], [0.08, 0.22], [0, 0.24]], [0, 0, 0], { soft: 0.3 }, 18)
    k.box(C.wood2, [0.0, 0.11, 0.245], [0.13, 0.22, 0.05], 0.04)
    for (const a of [-1, 1]) k.box(C.window, [Math.sin(a) * 0.2, 0.4, Math.cos(a) * 0.2], [0.08, 0.09, 0.02], 0.01, [0, a, 0], lit)
    k.tube(C.wood2, [0, 0.68, 0.22], 0.03, 0.14, 0.03, [Math.PI / 2, 0, 0], {}, 8)
    k.spinning([0, 0.68, 0.29], 3, () => {
      for (let i = 0; i < 4; i++) k.at([0, 0.68, 0.29], [0, 0, (i * Math.PI) / 2 + 0.3], 1, () => {
        k.box(C.wood2, [0, 0.27, 0], [0.028, 0.5, 0.02], 0.005)
        k.box(C.cream, [0.065, 0.32, 0], [0.11, 0.36, 0.014], 0.005, [0, 0.2, 0], { soft: 0.6 })
        for (let j = 0; j < 4; j++) k.box(C.wood, [0.065, 0.18 + j * 0.095, 0.01], [0.12, 0.012, 0.012], 0)
      })
      k.ball(C.red, [0, 0.68, 0.3], 0.05, [1, 1, 0.8], shiny, 0.7)
    })
    k.face([0, 0.41, 0.205], 0.16)
  },
  town(k) {
    k.box(C.pale, [0, 0.03, 0], [1.02, 0.06, 0.72], 0.02)
    k.box('#ffe6bd', [0, 0.24, 0], [0.9, 0.38, 0.56], 0.02)
    k.box('#ffe6bd', [0, 0.52, 0.04], [0.3, 0.62, 0.34], 0.02)
    for (const s of [-1, 1]) {
      k.plate(C.roof, [[-0.26, 0], [0.26, 0], [0, 0.17]], 0.6, [s * 0.26, 0.42, 0])
      for (const x of [0.2, 0.36]) k.box(C.window, [s * x, 0.24, 0.285], [0.08, 0.16, 0.02], 0.02, [0, 0, 0], lit)
    }
    k.at([0, 0.82, 0.04], [0, Math.PI / 4, 0], 1, () => k.cone('#3f8f8a', [0, 0.18, 0], 0.28, 0.38, [0, 0, 0], { gloss: 0.3 }, 4))
    k.ball(C.gold, [0, 1.22, 0.04], 0.03, [1, 1, 1], shiny, 0.6)
    k.tube(C.white, [0, 0.66, 0.215], 0.11, 0.02, 0.11, [Math.PI / 2, 0, 0], { glow: 1.4 }, 24)
    k.ring(C.brass, [0, 0.66, 0.225], 0.11, 0.014, [0, 0, 0], shiny)
    k.spinning([0, 0.66, 0.235], 3, () => k.box(C.ink, [0, 0.69, 0.235], [0.012, 0.075, 0.008], 0))
    k.box(C.ink, [0.02, 0.66, 0.235], [0.05, 0.012, 0.008], 0)
    for (const s of [-1, 1]) k.tube(C.white, [s * 0.11, 0.16, 0.33], 0.028, 0.24, 0.024, [0, 0, 0], {}, 12)
    k.box(C.pale, [0, 0.3, 0.33], [0.34, 0.05, 0.12], 0.01)
    k.box(C.wood2, [0, 0.13, 0.22], [0.13, 0.2, 0.03], 0.03)
    k.face([0, 0.43, 0.225], 0.17)
  },
  campfire(k) {
    each(8, (i, a) => k.lump(i % 2 ? C.rock : C.rock2, [Math.cos(a) * 0.4, 0.06, Math.sin(a) * 0.4], 0.11, [1.1, 0.8, 1], 0.1, {}, 1))
    each(5, (_, a) => k.tube(C.trunk, [Math.cos(a) * 0.15, 0.13, Math.sin(a) * 0.15], 0.05, 0.42, 0.045, [Math.sin(a) * 1.05, 0, -Math.cos(a) * 1.05].map((x) => -x) as XYZ, {}, 8))
    flame(k, [0, 0.12, 0], 1)
  },
  crystal(k) {
    const c = ['#9fe8ff', '#c6a8ff', '#ffb0e6', '#a6ffe6', '#b7c9ff']
    each(8, (i, a) => {
      const r = i ? 0.24 : 0,
        h = i ? 0.42 + ((i * 5) % 4) * 0.1 : 1
      k.at([Math.cos(a) * r, 0, Math.sin(a) * r], [Math.sin(a) * r * 1.5, 0, -Math.cos(a) * r * 1.5], 1, () => {
        k.tube(c[i % 5], [0, h * 0.4, 0], 0.085 + (i ? 0 : 0.05), h * 0.8, 0.1 + (i ? 0 : 0.06), [0, 0, 0], { gloss: 1, glow: 0.22 }, 6)
        k.cone(c[i % 5], [0, h * 0.8 + h * 0.13, 0], 0.1 + (i ? 0 : 0.06), h * 0.26, [0, 0, 0], { gloss: 1, glow: 0.22 }, 6)
      })
    })
    k.lump(C.rock2, [0, 0.05, 0], 0.4, [1.1, 0.25, 1.1], 0.1, {}, 1)
    k.face([0, 0.5, 0.155], 0.16)
  },
  bakery(k) {
    cottage(k, { wall: '#ffdca3', roof: '#b8693a', door: C.wood2 })
    k.at([0, 0.8, 0.12], [0, 0, 0], 1, () => {
      k.ring('#d98a3d', [0, 0.05, 0], 0.13, 0.05, [0, 0, 0], { gloss: 0.5 })
      k.rope('#d98a3d', [[-0.13, 0.02, 0.02], [0, 0.1, 0.05], [0.13, 0.02, 0.02]], 0.04, 0.04, { gloss: 0.5 }, 10, 8)
    })
    for (let i = 0; i < 4; i++) k.box(i % 2 ? C.white : C.red, [-0.3 + i * 0.1, 0.335, 0.34], [0.1, 0.02, 0.15], 0.005, [0.5, 0, 0])
    for (const [x, y, r] of [[0.15, 1.0, 0.06], [0.19, 1.12, 0.08], [0.13, 1.26, 0.09]]) k.ball(C.white, [x, y, -0.1], r, [1, 1, 1], { soft: 1, sway: 1 }, 0.6)
  },
  balloon(k) {
    const c = [C.red, C.cream, C.gold, C.cream, C.blue, C.cream, C.red, C.cream, C.gold, C.cream, C.blue, C.cream]
    c.forEach((x, i) => {
      const g = new T.LatheGeometry(curve([[0.07, 0.3], [0.2, 0.42], [0.36, 0.66], [0.39, 0.86], [0.28, 1.05], [0, 1.13]]).map(([a, b]) => new T.Vector2(a, b)), 4, (i / 12) * Math.PI * 2, Math.PI / 6)
      k.add(g, x, [0, 0, 0], [0, 0, 0], { gloss: 0.35, soft: 0.5, glow: 0.05 })
    })
    each(4, (_, a) => k.rope(C.wood, [[Math.cos(a) * 0.11, 0.15, Math.sin(a) * 0.11], [Math.cos(a) * 0.17, 0.4, Math.sin(a) * 0.17]], 0.007, 0.007, {}, 3, 4))
    k.lathe('#c08a4e', [0, 0, 0], [[0, 0], [0.12, 0], [0.15, 0.15], [0.13, 0.15], [0.1, 0.03], [0, 0.03]], [0, 0, 0], {}, 14)
    k.ring(C.wood2, [0, 0.15, 0], 0.14, 0.018, [Math.PI / 2, 0, 0])
    flame(k, [0, 0.24, 0], 0.2, false)
    k.face([0, 0.8, 0.385], 0.24)
  },
  soup(k) {
    each(5, (_, a) => k.tube(C.trunk, [Math.cos(a) * 0.12, 0.06, Math.sin(a) * 0.12], 0.04, 0.4, 0.04, [Math.sin(a) * 1.3, 0, -Math.cos(a) * 1.3], {}, 8))
    k.at([0, 0.02, 0], [0, 0, 0], 0.6, () => flame(k, [0, 0, 0], 0.7, false))
    k.lathe('#4a4456', [0, 0.18, 0], [[0, 0], [0.24, 0.02], [0.38, 0.2], [0.38, 0.4], [0.42, 0.44], [0.36, 0.45], [0.34, 0.38], [0, 0.38]], [0, 0, 0], { gloss: 0.6 }, 26)
    k.tube('#ff9d3d', [0, 0.585, 0], 0.35, 0.02, 0.35, [0, 0, 0], { gloss: 0.9 }, 24)
    for (const [x, z, c] of [[0.1, 0.1, C.red], [-0.14, 0.05, '#ffe6c4'], [0.05, -0.16, C.leafy], [0.2, -0.05, '#ffe6c4']] as const) k.ball(c, [x, 0.61, z], 0.06, [1, 0.6, 1], { gloss: 0.4 }, 0.6)
    k.rope(C.wood, [[-0.1, 0.6, -0.05], [-0.3, 0.95, -0.12]], 0.022, 0.026, {}, 4, 7)
    k.face([0, 0.38, 0.385], 0.22)
  },
  rocket(k) {
    k.lathe(C.cream, [0, 0.14, 0], [[0, 0], [0.13, 0], [0.2, 0.16], [0.21, 0.36], [0.15, 0.6], [0, 0.61]], [0, 0, 0], { gloss: 0.6 }, 28)
    k.lathe(C.red, [0, 0.72, 0], [[0, 0], [0.157, 0], [0.1, 0.14], [0.03, 0.25], [0, 0.27]], [0, 0, 0], { gloss: 0.6 }, 28)
    k.ring(C.red, [0, 0.32, 0], 0.205, 0.018, [Math.PI / 2, 0, 0], shiny)
    each(4, (_, a) => k.at([0, 0, 0], [0, a + 0.785, 0], 1, () => k.plate(C.red, [[0.15, 0.38], [0.36, 0.1], [0.36, -0.02], [0.13, 0.16]], 0.035, [0, 0, 0], [0, 0, 0], { gloss: 0.6 })))
    k.tube(C.rock2, [0, 0.11, 0], 0.13, 0.08, 0.09, [0, 0, 0], shiny)
    k.tube(C.sky, [0, 0.42, 0.2], 0.085, 0.03, 0.085, [Math.PI / 2, 0, 0], { gloss: 1 }, 20)
    k.ring(C.brass, [0, 0.42, 0.21], 0.088, 0.018, [0, 0, 0], shiny)
    k.face([0, 0.6, 0.175], 0.15)
    k.ball(C.gold, [0, 1.0, 0], 0.03, [1, 1, 1], shiny, 0.6)
  },
  observatory(k) {
    k.tube(C.pale, [0, 0.2, 0], 0.34, 0.4, 0.32, [0, 0, 0], {}, 24)
    k.tube(C.rock2, [0, 0.41, 0], 0.36, 0.05, 0.36, [0, 0, 0], {}, 24)
    k.lathe('#5b77c9', [0, 0.43, 0], [[0.33, 0], [0.31, 0.12], [0.22, 0.25], [0.1, 0.31], [0, 0.32]], [0, 0, 0], { gloss: 0.5 }, 28)
    k.at([0, 0.58, 0.12], [-0.85, 0, 0], 1, () => {
      k.tube(C.brass, [0, 0, 0.0], 0.07, 0.1, 0.07, [Math.PI / 2, 0, 0], shiny)
      k.tube(C.cream, [0, 0, 0.2], 0.075, 0.34, 0.085, [Math.PI / 2, 0, 0], { gloss: 0.6 })
      k.tube(C.sky, [0, 0, 0.375], 0.075, 0.02, 0.075, [Math.PI / 2, 0, 0], { gloss: 1, glow: 0.4 })
      k.ring(C.brass, [0, 0, 0.36], 0.083, 0.014, [0, 0, 0], shiny)
    })
    k.box(C.wood2, [0.16, 0.13, 0.3], [0.13, 0.24, 0.05], 0.04, [0, 0.5, 0])
    k.face([-0.04, 0.24, 0.335], 0.19)
  },
  palm: (k) => palm(k),
  shell(k) {
    shellShape(k, '#ffd9c7', '#ffb59b')
    k.face([0, 0.33, 0.15], 0.2)
  },
  fish(k) {
    k.ball('#ff8a5b', [0, 0.36, 0], 0.3, [0.8, 0.95, 1.15], { gloss: 0.6 })
    k.ball('#ffe2b8', [0, 0.27, 0.09], 0.23, [0.85, 0.75, 1.05], { gloss: 0.5 })
    k.at([0, 0.38, -0.36], [0, Math.PI / 2, 0], 1, () => { for (const s of [-1, 1]) k.ball('#ff6a4a', [0.1, s * 0.12, 0], 0.15, [0.95, 0.7, 0.25], { sway: 0.6, gloss: 0.4 }, 0.8) })
    k.ball('#ff6a4a', [0, 0.66, -0.04], 0.13, [0.25, 0.8, 1.2], { gloss: 0.4 }, 0.8)
    for (const s of [-1, 1]) k.ball('#ff6a4a', [s * 0.26, 0.28, 0.02], 0.11, [0.8, 0.35, 0.9], { sway: 0.4, gloss: 0.4 }, 0.7)
    k.rope(C.dusk, [[0, 0.64, 0.12], [0, 0.84, 0.18], [0, 0.88, 0.36], [0, 0.78, 0.44]], 0.02, 0.014, { sway: 0.4 }, 12, 6)
    k.ball('#fff3a8', [0, 0.73, 0.45], 0.075, [1, 1, 1], { glow: 0.9, sway: 0.4 }, 0.8)
    k.face([0, 0.42, 0.325], 0.25, { white: true, cheeks: false })
  },
  lighthouse(k) {
    for (let i = 0; i < 5; i++) k.tube(i % 2 ? C.red : C.white, [0, 0.13 + i * 0.13, 0], 0.17 - i * 0.012, 0.132, 0.158 - i * 0.012, [0, 0, 0], { gloss: 0.4 }, 24)
    k.lump(C.rock, [0, 0.03, 0], 0.3, [1.15, 0.36, 1.15], 0.1, {}, 2)
    k.tube(C.night, [0, 0.76, 0], 0.17, 0.035, 0.17, [0, 0, 0], {}, 24)
    each(10, (_, a) => k.tube(C.night, [Math.cos(a) * 0.155, 0.81, Math.sin(a) * 0.155], 0.006, 0.08, 0.006, [0, 0, 0], {}, 5))
    k.ring(C.night, [0, 0.85, 0], 0.155, 0.007, [Math.PI / 2, 0, 0])
    k.tube('#fff2a0', [0, 0.85, 0], 0.075, 0.15, 0.075, [0, 0, 0], { glow: 0.95 }, 18)
    k.spinning([0, 0.85, 0], 4, () => { for (const s of [-1, 1]) k.cone('#fff6c0', [s * 0.13, 0.85, 0], 0.055, 0.16, [0, 0, s * Math.PI / 2], { glow: 0.9 }, 12) })
    k.lathe(C.red, [0, 0.93, 0], [[0, 0], [0.13, 0], [0.09, 0.08], [0.02, 0.14], [0, 0.15]], [0, 0, 0], { gloss: 0.4 })
    k.ball(C.gold, [0, 1.1, 0], 0.025, [1, 1, 1], shiny, 0.5)
    k.box(C.wood2, [0, 0.13, 0.165], [0.09, 0.16, 0.03], 0.03)
    k.face([0, 0.46, 0.15], 0.15)
  },
  merino(k) {
    k.ball(C.wool, [0, 0.42, 0], 0.28, [1, 1, 1], fuzzy)
    spread(18, ([x, y, z]) => (z < 0.7 || y < -0.3) && k.ball(C.wool, [x * 0.24, 0.42 + y * 0.24, z * 0.24], 0.12, [1, 1, 1], fuzzy, 0.6))
    k.rope('#3fb9b0', [[0, 0.3, -0.1], [0, 0.18, -0.36], [0, 0.26, -0.62], [0, 0.5, -0.78]], 0.21, 0.06, { gloss: 0.75 }, 14, 12)
    for (const s of [-1, 1]) k.ball('#7fe3cf', [s * 0.14, 0.62, -0.84], 0.17, [0.95, 0.85, 0.25], { gloss: 0.6, sway: 0.4 }, 0.8)
    k.ball(C.dusk, [0, 0.58, 0.28], 0.165, [0.95, 1.08, 0.92], { soft: 0.6 })
    for (const s of [-1, 1]) k.ball('#7fe3cf', [s * 0.2, 0.62, 0.24], 0.08, [1.3, 0.8, 0.3], { gloss: 0.6 }, 0.7)
    for (const x of [-0.08, 0, 0.08]) k.ball(C.wool, [x, 0.75, 0.25], 0.085, [1, 0.9, 1], fuzzy, 0.6)
    k.ball(C.pink, [0.13, 0.75, 0.33], 0.05, [1, 1, 0.5], { gloss: 0.5 }, 0.6)
    k.face([0, 0.59, 0.43], 0.175, { white: true, cheeks: false })
  },
  boat(k) {
    const hull: [number, number][] = [[0, 0], [0.16, 0.02], [0.26, 0.14], [0.3, 0.28], [0.26, 0.27], [0.2, 0.1], [0, 0.07]]
    k.at([0, 0, 0], [0, 0, 0], [0.85, 1, 1.75], () => k.lathe(C.red, [0, 0, 0], hull, [0, 0, 0], { gloss: 0.5 }, 22))
    k.at([0, 0.275, 0], [Math.PI / 2, 0, 0], [0.85, 1.75, 1], () => k.ring(C.cream, [0, 0, 0], 0.285, 0.026, [0, 0, 0], { gloss: 0.4 }))
    k.tube(C.wood, [0, 0.6, -0.05], 0.022, 0.8, 0.018, [0, 0, 0], {}, 8)
    k.at([0.02, 0.42, -0.03], [0, Math.PI / 2, 0], 0.62, () => shellShape(k, '#ffe3d2', '#ffc2a6'))
    k.plate(C.blue, [[0, 0], [-0.16, 0.04], [0, 0.08]], 0.012, [0, 0.93, -0.05], [0, 0, 0], { sway: 0.6 })
    k.face([0, 0.17, 0.44], 0.17)
  },
  castle(k) {
    const s = C.sand
    k.lathe(s, [0, 0, 0], [[0, 0], [0.55, 0], [0.5, 0.08], [0, 0.1]], [0, 0, 0], { gloss: 0 }, 20)
    k.box(s, [0, 0.24, 0], [0.6, 0.34, 0.6], 0.03, [0, 0, 0], { gloss: 0 })
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      k.tube(s, [x * 0.3, 0.28, z * 0.3], 0.13, 0.44, 0.115, [0, 0, 0], { gloss: 0 }, 16)
      k.cone(C.sand2, [x * 0.3, 0.6, z * 0.3], 0.14, 0.22, [0, 0, 0], { gloss: 0 }, 16)
    }
    k.tube(s, [0, 0.52, 0], 0.15, 0.4, 0.13, [0, 0, 0], { gloss: 0 }, 16)
    each(6, (_, a) => k.box(s, [Math.sin(a) * 0.12, 0.74, Math.cos(a) * 0.12], [0.06, 0.07, 0.05], 0.008, [0, a, 0], { gloss: 0 }))
    k.tube(C.wood, [0, 0.88, 0], 0.012, 0.26, 0.012, [0, 0, 0], {}, 6)
    k.plate(C.blue, [[0, 0], [0.18, 0.045], [0, 0.09]], 0.012, [0, 0.92, 0], [0, 0, 0], { sway: 0.6 })
    for (const [x, y] of [[-0.18, 0.12], [0.18, 0.12]]) k.at([x, y, 0.3], [0, 0, 0], 0.13, () => shellShape(k, '#ffd9c7', '#ffb59b'))
    k.face([0, 0.27, 0.305], 0.2)
  },
  pearl(k) {
    k.at([0, 0.02, -0.12], [-0.45, 0, 0], 1, () => shellShape(k, '#d9c8ff', '#b79df0'))
    k.at([0, 0.02, 0.05], [1.35, 0, 0], 0.95, () => shellShape(k, '#d9c8ff', '#b79df0'))
    k.ball('#fff6ff', [0, 0.27, 0.12], 0.19, [1, 1, 1], { gloss: 1, glow: 0.22 }, 1.3)
    k.face([0, 0.28, 0.3], 0.15)
  },
  hermit(k) {
    k.at([0, 0.2, -0.12], [-0.12, 0, 0.08], 0.85, () => cottage(k, { face: false }))
    k.ball('#ff6b4a', [0, 0.17, 0.22], 0.2, [1.15, 0.75, 0.95], { gloss: 0.6 })
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) k.rope('#e8553a', [[s * 0.18, 0.15, 0.24 - i * 0.12], [s * 0.36, 0.22, 0.26 - i * 0.15], [s * 0.44, 0, 0.28 - i * 0.18]], 0.032, 0.014, { gloss: 0.5 }, 7, 6)
      k.rope('#ff6b4a', [[s * 0.18, 0.18, 0.32], [s * 0.34, 0.18, 0.44], [s * 0.34, 0.3, 0.52]], 0.045, 0.045, { gloss: 0.5 }, 7, 7)
      k.ball('#ff6b4a', [s * 0.33, 0.38, 0.54], 0.11, [0.8, 1.05, 0.6], { gloss: 0.6 }, 0.8)
      k.tube('#ff6b4a', [s * 0.08, 0.36, 0.32], 0.022, 0.16, 0.022, [0, 0, 0], {}, 7)
      k.ball(C.white, [s * 0.08, 0.46, 0.33], 0.06, [1, 1, 0.8], { gloss: 0.6 }, 0.7)
    }
    k.face([0, 0.465, 0.375], 0.16, { mouth: false, cheeks: false })
    k.face([0, 0.25, 0.395], 0.16, { mouth: true, cheeks: true })
  },
  snail(k) {
    k.rope('#e9c08f', [[0, 0.07, -0.5], [0, 0.09, -0.1], [0, 0.12, 0.3], [0, 0.34, 0.46], [0, 0.44, 0.48]], 0.07, 0.12, { gloss: 0.6, soft: 0.4 }, 16, 10)
    k.at([0, 0.42, -0.1], [0, Math.PI / 2, 0], 1, () => {
      for (let i = 0; i < 26; i++) {
        const a = i * 0.42,
          r = 0.29 * (1 - i / 30)
        k.ball(i % 4 < 2 ? '#b5673f' : '#e0965a', [Math.cos(a) * r, Math.sin(a) * r, 0], 0.13 * (1 - i / 40), [1, 1, 1.25], { gloss: 0.6 }, 0.6)
      }
    })
    for (const s of [-1, 1]) {
      k.rope('#e9c08f', [[s * 0.05, 0.5, 0.48], [s * 0.1, 0.72, 0.54]], 0.025, 0.02, {}, 4, 6)
      k.ball(C.white, [s * 0.1, 0.76, 0.55], 0.06, [1, 1, 0.8], { gloss: 0.6 }, 0.7)
    }
    k.face([0, 0.765, 0.595], 0.2, { mouth: false, cheeks: false })
    k.face([0, 0.49, 0.59], 0.17, { mouth: true })
  },
  island(k) {
    k.lathe(C.sand, [0, 0, 0], [[0, 0], [0.58, 0], [0.5, 0.09], [0.25, 0.18], [0, 0.2]], [0, 0, 0], { gloss: 0 }, 24)
    k.at([-0.14, 0.14, -0.1], [0, 0, 0], 0.85, () => palm(k, { face: false, lean: 0.2 }))
    k.at([0.2, 0.13, 0.12], [0, 0.2, 0], 0.42, () => gnome(k, '#c98f4e', '#d9b98c'))
    k.plate(C.cream, [[-0.12, 0], [0.12, 0], [0.12, 0.09], [-0.12, 0.09]], 0.015, [-0.26, 0.12, 0.32], [-0.2, 0.3, 0.05])
    for (const x of [-0.07, 0, 0.07]) k.box(C.red, [-0.26 + x, 0.165, 0.335 - x * 0.3], [0.03, 0.045, 0.02], 0.004, [-0.2, 0.3, 0.05])
  },
  oasis(k) {
    k.lathe(C.sand, [0, 0, 0], [[0, 0.04], [0.42, 0.04], [0.5, 0.1], [0.62, 0.02], [0.6, 0], [0, 0]], [0, 0, 0], { gloss: 0 }, 26)
    k.tube(C.water, [0, 0.07, 0], 0.45, 0.02, 0.45, [0, 0, 0], { gloss: 1, glow: 0.1 }, 26)
    k.at([-0.42, 0.04, -0.2], [0, 0.4, 0], 0.95, () => palm(k, { face: false, lean: 0.2 }))
    k.at([0.45, 0.04, -0.12], [0, 2.6, 0], 0.72, () => palm(k, { face: false, lean: 0.16 }))
    each(9, (i, a) => k.ball(i % 2 ? C.leaf : C.leafy, [Math.cos(a) * 0.52, 0.1, Math.sin(a) * 0.52], 0.075, [1, 0.8, 1], fuzzy, 0.5))
    k.at([0, 0.09, 0.08], [-1.15, 0, 0], 1, () => k.face([0, 0, 0], 0.26))
  },
  coconut(k) {
    k.ball('#7a4b2a', [0, 0.42, 0], 0.4, [1, 0.98, 1], { gloss: 0.2, soft: 0.5 })
    for (const [x, y, z, r] of [[0.27, 0.6, 0.15, 0.17], [-0.3, 0.35, 0.12, 0.19], [0.05, 0.75, -0.12, 0.17], [0.22, 0.2, 0.2, 0.13]]) k.ball(C.milk, [x, y, z], r, [0.8, 0.8, 0.8], { soft: 0.5 }, 0.8)
    for (const s of [-1, 1]) k.cone(C.horn, [s * 0.17, 0.86, 0.02], 0.055, 0.18, [0, 0, -s * 0.4], shiny, 10)
    k.rope(C.red, [[0.12, 0.75, 0.05], [0.2, 0.98, 0.08], [0.32, 1.02, 0.1]], 0.025, 0.025, shiny, 8, 7)
    k.face([0, 0.45, 0.4], 0.23)
  },
  hammock(k) {
    k.at([-0.55, 0, 0], [0, Math.PI, 0], 1, () => palm(k, { face: false, lean: 0.1 }))
    k.at([0.55, 0, 0], [0, 0, 0], 1, () => palm(k, { face: false, lean: 0.1 }))
    for (let i = -2; i <= 2; i++) k.rope(i % 2 ? C.red : C.cream, [[-0.55, 0.48, i * 0.03], [-0.25, 0.28, i * 0.075], [0.25, 0.28, i * 0.075], [0.55, 0.48, i * 0.03]], 0.035, 0.035, { soft: 0.6, sway: 0.2 }, 14, 6)
    k.at([0.02, 0.3, 0.02], [0, 0.2, 0], 0.42, () => sheep(k, { legs: false }))
  },
  cactus: (k) => cactus(k),
  camel,
  pricklamb(k) {
    sheep(k, { wool: (i) => (i % 3 ? C.cactus : C.cactus2), skin: '#3f5a3a' })
    spread(34, ([x, y, z]) => z < 0.6 && k.at([x * 0.38, 0.42 + y * 0.33, -0.03 + z * 0.44], [z * 1.2, 0, -x * 1.2], 1, () => k.cone(C.cream, [0, 0.03, 0], 0.012, 0.1, [0, 0, 0], {}, 5)))
    k.ball(C.pink, [0.08, 0.83, 0.3], 0.06, [1, 0.7, 1], fuzzy, 0.6)
  },
  bloom(k) {
    cactus(k)
    k.at([0, 0.98, 0.03], [0.5, 0, 0], 1, () => {
      each(9, (i, a) => k.ball(i % 2 ? '#ff5f9a' : '#ff9ac2', [Math.cos(a) * 0.2, 0.03, Math.sin(a) * 0.2], 0.12, [1.1, 0.35, 1.1], { soft: 0.9, glow: 0.05 }, 0.7))
      k.ball(C.gold, [0, 0.06, 0], 0.11, [1, 0.6, 1], fuzzy, 0.8)
    })
  },
  saloon(k) {
    k.box('#c98f5a', [0, 0.27, -0.06], [0.82, 0.5, 0.56], 0.02)
    k.box('#e0ad72', [0, 0.42, 0.23], [0.9, 0.78, 0.05], 0.02)
    k.box(C.red, [0, 0.72, 0.265], [0.66, 0.17, 0.03], 0.015)
    each(5, (i) => k.box(C.cream, [-0.2 + i * 0.1, 0.72, 0.285], [0.05, 0.09, 0.01], 0.008))
    k.box(C.wood2, [0, 0.83, 0.23], [0.98, 0.05, 0.12], 0.015)
    k.box(C.wood2, [0, 0.4, 0.4], [0.96, 0.035, 0.36], 0.01, [0.12, 0, 0])
    for (const s of [-1, 1]) {
      k.tube(C.wood2, [s * 0.42, 0.2, 0.55], 0.022, 0.4, 0.022, [0, 0, 0], {}, 7)
      k.box(C.wood, [s * 0.062, 0.17, 0.27], [0.105, 0.19, 0.025], 0.015, [0, s * 0.35, 0])
      k.box(C.window, [s * 0.29, 0.19, 0.26], [0.13, 0.15, 0.02], 0.01, [0, 0, 0], lit)
    }
    k.face([0, 0.54, 0.265], 0.2)
  },
  caravan(k) {
    for (let i = 0; i < 3; i++) k.at([(i - 1) * 0.44, 0, (i % 2) * -0.12], [0, 0.5, 0], 0.8 - i * 0.1, () => camel(k))
  },
  pyramid(k) {
    for (let i = 0; i < 6; i++) k.box(i % 2 ? '#ecc678' : '#f6d995', [0, 0.07 + i * 0.13, 0], [1 - i * 0.16, 0.13, 1 - i * 0.16], 0.015, [0, 0, 0], { gloss: 0 })
    k.at([0, 0.79, 0], [0, Math.PI / 4, 0], 1, () => k.cone(C.gold, [0, 0.09, 0], 0.16, 0.18, [0, 0, 0], { gloss: 0.8, glow: 0.1 }, 4))
    k.box(C.ink, [0, 0.1, 0.5], [0.14, 0.18, 0.02], 0.01)
    k.face([0, 0.42, 0.29], 0.2)
  },
  sphinx(k) {
    const s = '#e8c077'
    k.box(C.sand2, [0, 0.05, -0.1], [0.72, 0.1, 1.15], 0.02, [0, 0, 0], { gloss: 0 })
    k.ball(s, [0, 0.27, -0.25], 0.27, [0.95, 0.75, 1.45], { gloss: 0 })
    for (const x of [-1, 1]) k.box(s, [x * 0.2, 0.17, 0.26], [0.15, 0.14, 0.44], 0.05, [0, 0, 0], { gloss: 0 })
    k.ball(s, [0, 0.42, 0.06], 0.22, [0.95, 1.1, 0.9], { gloss: 0 })
    for (let i = 0; i < 5; i++) for (const x of [-1, 1]) k.box(i % 2 ? C.blue : C.gold, [x * (0.2 + i * 0.012), 0.82 - i * 0.085, 0.1], [0.09 + i * 0.02, 0.075, 0.24], 0.02, [0, 0, x * 0.2], { gloss: 0.3 })
    k.ball(C.wool, [0, 0.92, 0.08], 0.17, [1.15, 0.7, 1], fuzzy)
    for (const x of [-0.12, 0, 0.12]) k.ball(C.wool, [x, 0.95, 0.17], 0.085, [1, 0.9, 1], fuzzy, 0.6)
    k.ball(s, [0, 0.72, 0.17], 0.175, [0.95, 1.05, 0.92], { gloss: 0 })
        k.face([0, 0.74, 0.335], 0.18, { white: true, cheeks: false })
  },
  royalhive(k) {
    hive(k, '#ffd24a', '#f0a52c')
    crown(k, [0, 0.8, 0], 1.05)
    k.box('#8a2f6b', [0, 0.02, 0.05], [0.95, 0.04, 0.9], 0.02, [0, 0, 0], { soft: 0.8 })
  },
  snow(k) {
    k.ball(C.snow, [0, 0.42, 0], 0.42, [1, 0.97, 1], { soft: 1, gloss: 0.1 }, 1.2)
    k.lump(C.white, [0, 0.42, 0], 0.425, [1, 0.97, 1], 0.03, { soft: 1 }, 2)
    k.face([0, 0.45, 0.415], 0.22)
  },
  penguin: (k) => penguin(k),
  snowman(k) {
    k.ball(C.snow, [0, 0.27, 0], 0.3, [1, 0.94, 1], { soft: 1 }, 1.1)
    k.ball(C.snow, [0, 0.64, 0], 0.22, [1, 0.96, 1], { soft: 1 }, 1.1)
    k.ball(C.snow, [0, 0.93, 0], 0.17, [1, 0.98, 1], { soft: 1 }, 1.1)
    k.cone(C.orange, [0, 0.92, 0.24], 0.032, 0.2, [Math.PI / 2, 0, 0], {}, 9)
    for (const y of [0.55, 0.66, 0.3]) k.ball(C.ink, [0, y, y > 0.4 ? 0.215 : 0.295], 0.026, [1, 1, 0.6], {}, 0.5)
    k.ring(C.red, [0, 0.79, 0], 0.16, 0.045, [Math.PI / 2, 0, 0], { soft: 0.8 })
    k.box(C.red, [0.13, 0.68, 0.17], [0.075, 0.22, 0.035], 0.015, [0.1, 0.3, 0.1], { soft: 0.8 })
    for (const s of [-1, 1]) k.rope(C.bark, [[s * 0.18, 0.66, 0], [s * 0.38, 0.8, 0.03], [s * 0.46, 0.9, 0.04]], 0.016, 0.01, {}, 6, 5)
    k.tube(C.ink, [0, 1.1, 0], 0.2, 0.025, 0.2, [0.08, 0, 0.08], {}, 20)
    k.tube(C.ink, [0.01, 1.2, 0], 0.125, 0.2, 0.135, [0.08, 0, 0.08], {}, 20)
    k.face([0, 0.965, 0.16], 0.13)
  },
  igloo(k) {
    k.lathe(C.snow, [0, 0, 0], [[0, 0], [0.5, 0], [0.49, 0.16], [0.4, 0.34], [0.24, 0.47], [0, 0.52]], [0, 0, 0], { soft: 0.6, gloss: 0.2 }, 28)
    for (let r = 0; r < 4; r++) each(12 - r * 2, (_, a) => {
      const y = 0.07 + r * 0.12,
        q = Math.sqrt(Math.max(0, 1 - (y / 0.53) ** 2)) * 0.5
      if (Math.sin(a + r * 0.3) > 0.72 && r < 3) return
      k.box(r % 2 ? '#dff1ff' : C.white, [Math.cos(a + r * 0.3) * q, y, Math.sin(a + r * 0.3) * q], [0.05, 0.1, (q * 5.4) / (12 - r * 2)], 0.02, [0, -(a + r * 0.3), 0.35 * r * 0.6], { soft: 0.5 })
    })
    k.tube(C.snow, [0, 0.13, 0.5], 0.17, 0.26, 0.17, [Math.PI / 2, 0, 0], { soft: 0.6 }, 20)
    k.tube(C.night, [0, 0.12, 0.635], 0.12, 0.02, 0.12, [Math.PI / 2, 0, 0], {}, 18)
    k.box(C.rock2, [0.2, 0.52, -0.1], [0.09, 0.18, 0.09], 0.02)
    k.face([0, 0.37, 0.425], 0.18)
  },
  alaska(k) {
    k.tube('#e8f4ff', [0, 0.02, 0], 0.56, 0.035, 0.52, [0, 0, 0], { gloss: 0.8 }, 28)
    k.tube('#ffb0c4', [0, 0.1, 0], 0.4, 0.13, 0.4, [0, 0, 0], { soft: 0.5 }, 28)
    for (let r = 0; r < 4; r++) each(11 - r * 3, (_, a) => {
      const q = 0.33 - r * 0.1,
        x = Math.cos(a + r) * q,
        z = Math.sin(a + r) * q
      if (z > 0.2 && r > 0) return
      k.lathe('#fff4de', [x, 0.16 + r * 0.13, z], [[0, 0], [0.13, 0.01], [0.12, 0.08], [0.05, 0.16], [0, 0.22]], [z * 1.2, 0, -x * 1.2], { soft: 0.8 }, 10)
      k.ball('#d99a4e', [x * 1.28, 0.36 + r * 0.13, z * 1.28], 0.03, [1, 1, 1], { soft: 0.6 }, 0.5)
    })
    k.ball('#fff4de', [0, 0.36, -0.04], 0.32, [1, 1, 1], { soft: 0.8 })
    k.ball(C.dusk, [0, 0.45, 0.32], 0.17, [0.95, 1.08, 0.92], { soft: 0.6 })
    for (const s of [-1, 1]) k.ball(C.dusk, [s * 0.2, 0.5, 0.28], 0.07, [1.5, 0.55, 0.8], { soft: 0.6 }, 0.7)
    k.face([0, 0.47, 0.475], 0.175, { white: true, cheeks: false })
    flame(k, [0, 0.72, 0], 0.26, false)
  },
  icecream(k) {
    k.at([0, 0.52, 0], [Math.PI, 0, 0], 1, () => k.lathe('#e0a35a', [0, 0, 0], [[0, 0], [0.24, 0], [0.22, 0.05], [0.03, 0.5], [0, 0.52]], [0, 0, 0], { gloss: 0.2 }, 22))
    for (let i = 0; i < 6; i++) k.ring('#c07f3c', [0, 0.12 + i * 0.075, 0], 0.045 + i * 0.034, 0.009, [Math.PI / 2, 0, 0.0])
    k.ball(C.milk, [0, 0.66, 0], 0.27, [1, 0.95, 1], { soft: 0.7, gloss: 0.3 })
    for (const [x, y, z, r] of [[0.2, 0.74, 0.1, 0.12], [-0.2, 0.62, 0.12, 0.13], [0.02, 0.86, -0.1, 0.12]]) k.ball(C.cow, [x, y, z], r, [0.75, 0.7, 0.8], { soft: 0.6 }, 0.8)
    each(9, (_, a) => k.ball(C.milk, [Math.cos(a) * 0.22, 0.5, Math.sin(a) * 0.22], 0.065, [1, 0.8, 1], { soft: 0.7, gloss: 0.3 }, 0.6))
    for (const s of [-1, 1]) {
      k.cone(C.horn, [s * 0.14, 0.95, 0], 0.045, 0.15, [0, 0, -s * 0.4], shiny, 10)
      k.ball(C.milk, [s * 0.29, 0.76, 0], 0.075, [1.5, 0.6, 0.7], { soft: 0.6 }, 0.7)
    }
    k.ball(C.muzzle, [0, 0.58, 0.23], 0.11, [1.25, 0.8, 0.7], { soft: 0.5 }, 0.8)
    k.ball(C.red, [0, 0.96, 0.03], 0.06, [1, 1, 1], { gloss: 1 }, 0.7)
    k.face([0, 0.72, 0.265], 0.18, { white: true, cheeks: false })
  },
  huddle(k) {
    for (const [x, z, r, s] of [[-0.3, 0.12, 0.35, 0.82], [0.3, 0.1, -0.35, 0.86], [0, -0.26, 0, 1], [0, 0.32, 0, 0.6]]) k.at([x, 0, z], [0, r, 0], s, () => penguin(k))
  },
  proposal(k) {
    penguin(k, { arms: 0.5 })
    k.lump('#c9d5e2', [0, 0.4, 0.46], 0.11, [1.1, 0.85, 1], 0.08, { gloss: 0.7 }, 1)
    for (const s of [-1, 1]) k.at([s * 0.22, 0.48, 0.24], [1.25, s * -0.5, 0], 1, () => k.ball(C.night, [0, 0.05, 0], 0.14, [0.45, 1.1, 0.4], { soft: 0.5 }, 0.7))
    heart(k, [0.34, 0.95, 0.1], 0.34)
    k.box(C.red, [0, 0.58, 0.25], [0.16, 0.07, 0.04], 0.03, [0, 0, 0], { gloss: 0.4 })
  },
  airmail(k) {
    k.at([0, 0, -0.05], [0, 0, 0], 0.7, () => cloud(k, C.white, { face: false }))
    k.at([0, 0.32, 0.05], [0.25, 0, 0], 0.8, () => penguin(k, { arms: 1.1 }))
    for (const s of [-1, 1]) {
      k.tube(C.sky, [s * 0.06, 1.05, 0.33], 0.06, 0.03, 0.06, [Math.PI / 2 + 0.25, 0, 0], { gloss: 1 }, 16)
      k.ring(C.brass, [s * 0.06, 1.05, 0.34], 0.06, 0.014, [0.25, 0, 0], shiny)
    }
    k.rope(C.red, [[0.02, 0.88, 0.08], [0.2, 0.92, -0.1], [0.42, 0.86, -0.22], [0.62, 0.95, -0.3]], 0.05, 0.03, { soft: 0.7, sway: 0.6 }, 12, 7)
  },
  swan,
  butterfly(k) {
    wings(k, [0, 0.5, 0], 1.1, '#ff8ad0', '#8f7bff')
    k.ball(C.dusk, [0, 0.42, 0.03], 0.08, [0.9, 2.4, 0.9], { soft: 0.6 })
    k.ball('#ffe0c9', [0, 0.72, 0.05], 0.125, [1, 0.95, 0.95], { soft: 0.6 })
    for (const s of [-1, 1]) {
      k.rope(C.dusk, [[s * 0.04, 0.82, 0.05], [s * 0.1, 0.96, 0.08], [s * 0.17, 0.99, 0.1]], 0.01, 0.01, { sway: 0.5 }, 6, 4)
      k.ball(C.gold, [s * 0.17, 0.99, 0.1], 0.026, [1, 1, 1], {}, 0.4)
    }
    k.face([0, 0.73, 0.165], 0.14)
  },
  gramophone,
  hearts(k) {
    for (const s of [-1, 1]) k.at([s * 0.42, 0, 0], [0, -s * Math.PI / 2, 0], 1, () => swan(k))
    heart(k, [0, 1.18, 0], 0.5)
    k.at([0, 0.62, 0.2], [0, 0, 0], 0.01, () => k.ball(C.white, [0, 0, 0], 0.01))
  },
  flutter(k) {
    wings(k, [0, 0.66, -0.12], 1.15, '#ffb14a', '#ff6f8f')
    sheep(k)
  },
  theatre(k) {
    k.box(C.pale, [0, 0.04, 0], [1.05, 0.08, 0.7], 0.02)
    k.box('#b8323f', [0, 0.4, -0.05], [0.92, 0.66, 0.5], 0.02)
    k.box(C.ink, [0, 0.3, 0.205], [0.56, 0.42, 0.02], 0.01)
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) k.tube(i % 2 ? '#e5404d' : '#c9303f', [s * (0.27 - i * 0.055), 0.31, 0.225], 0.03, 0.4, 0.03, [0, 0, s * 0.05 * i], { soft: 0.8 }, 9)
      k.tube(C.cream, [s * 0.4, 0.36, 0.26], 0.045, 0.56, 0.04, [0, 0, 0], {}, 14)
      k.ball(C.gold, [s * 0.4, 0.66, 0.26], 0.06, [1, 0.7, 1], shiny, 0.7)
    }
    k.box(C.gold, [0, 0.53, 0.24], [0.62, 0.06, 0.05], 0.02, [0, 0, 0], shiny)
    k.plate(C.cream, [[-0.52, 0], [0.52, 0], [0, 0.26]], 0.5, [0, 0.72, 0])
    k.box('#b8323f', [0, 0.06, 0.34], [0.24, 0.03, 0.18], 0.005, [0, 0, 0], { soft: 0.8 })
    each(9, (i) => k.ball('#fff0b0', [-0.4 + i * 0.1, 0.715, 0.275], 0.022, [1, 1, 1], { glow: 0.8 }, 0.4))
    k.face([0, 0.82, 0.265], 0.19)
  },
  opera(k) {
    cow(k)
    k.lathe(C.brass, [0, 0.86, 0.38], [[0.21, 0], [0.19, 0.09], [0.1, 0.17], [0, 0.19]], [0, 0, 0], shiny)
    for (const s of [-1, 1]) {
      k.rope(C.horn, [[s * 0.17, 0.95, 0.38], [s * 0.32, 1.0, 0.38], [s * 0.36, 1.18, 0.38]], 0.055, 0.008, shiny, 10, 8)
      for (let i = 0; i < 5; i++) k.ball('#ffcf4a', [s * (0.24 + i * 0.012), 0.74 - i * 0.075, 0.5], 0.048, [1, 1, 1], fuzzy, 0.5)
      k.ball(C.red, [s * 0.295, 0.36, 0.5], 0.035, [1.2, 0.8, 1], {}, 0.5)
      k.lathe(C.brass, [s * 0.14, 0.44, 0.36], [[0.13, 0], [0.09, 0.07], [0, 0.13]], [Math.PI / 2, 0, 0], shiny, 16)
    }
  },
  disco(k) {
    const c = ['#eef4ff', '#b9c8e8', '#ffffff', '#93a6d6']
    for (const [x, z] of [[-0.17, 0.2], [0.17, 0.2], [-0.17, -0.22], [0.17, -0.22]]) k.tube(C.dusk, [x, 0.1, z], 0.05, 0.2, 0.055, [0, 0, 0], {}, 10)
    for (let r = 0; r < 9; r++) {
      const p = ((r + 0.5) / 9) * Math.PI,
        n = Math.max(4, Math.round(Math.sin(p) * 17))
      each(n, (i, a) => k.box(c[(i * 7 + r * 3) % 4], [Math.cos(a) * Math.sin(p) * 0.36, 0.46 + Math.cos(p) * 0.33, -0.04 + Math.sin(a) * Math.sin(p) * 0.4], [0.02, 0.1, 0.115], 0.006, [0, -a, Math.PI / 2 - p], { gloss: 1, glow: (i * 13 + r * 5) % 7 === 0 ? 0.35 : 0.02 }))
    }
    k.ball('#7d8fc0', [0, 0.46, -0.04], 0.34, [1, 0.94, 1.12], shiny)
    k.ball(C.dusk, [0, 0.58, 0.38], 0.175, [0.94, 1.1, 0.92], { soft: 0.6 })
    for (const s of [-1, 1]) k.ball(C.dusk, [s * 0.2, 0.63, 0.34], 0.075, [1.5, 0.55, 0.85], { soft: 0.6 }, 0.7)
    for (const [x, y, z, r] of [[0, 0.82, 0.32, 0.15], [-0.12, 0.78, 0.3, 0.12], [0.12, 0.78, 0.3, 0.12]]) k.ball('#4a2f45', [x, y, z], r, [1, 1, 1], fuzzy, 0.7)
    shades(k, [0, 0.6, 0.56], 1.05, '#ff5fa8')
    k.rope(C.white, [[-0.05, 0.47, 0.525], [0, 0.45, 0.54], [0.06, 0.48, 0.525]], 0.012, 0.012, {}, 8, 5)
  },

  // Things that change other things.
  hat(k) {
    k.lathe(C.red, [0, 0, 0], [[0.42, 0.1], [0.42, 0.26], [0.36, 0.46], [0.22, 0.62], [0, 0.68]], [0, 0, 0], fuzzy, 26)
    for (let i = 0; i < 3; i++) k.ring(i % 2 ? C.white : '#ffd9d0', [0, 0.3 + i * 0.1, 0], 0.405 - i * 0.04, 0.018, [Math.PI / 2, 0, 0], fuzzy)
    each(20, (_, a) => k.ball(C.wool, [Math.cos(a) * 0.4, 0.09, Math.sin(a) * 0.4], 0.09, [0.85, 1.25, 0.85], fuzzy, 0.5))
    spread(12, ([x, y, z]) => k.ball(C.wool, [x * 0.08, 0.76 + y * 0.08, z * 0.08], 0.085, [1, 1, 1], fuzzy, 0.5))
  },
  big(k) {
    k.lathe('#ffb32e', [0, 0, 0], [[0, 0.02], [0.28, 0.02], [0.34, 0.12], [0.34, 0.46], [0.26, 0.58], [0, 0.6]], [0, 0, 0], { gloss: 1, glow: 0.25 }, 26)
    k.tube('#fff0cf', [0, 0.64, 0], 0.29, 0.12, 0.3, [0, 0, 0], { soft: 0.8 }, 26)
    k.ring(C.red, [0, 0.6, 0], 0.27, 0.022, [Math.PI / 2, 0, 0])
    crown(k, [0, 0.7, 0], 0.8)
    k.face([0, 0.32, 0.345], 0.22)
  },
  rose(k) {
    k.rope(C.leaf, [[0, 0, 0], [0.04, 0.3, 0], [0, 0.6, 0]], 0.035, 0.03, {}, 10, 8)
    for (const s of [-1, 1]) k.ball(C.leafy, [s * 0.14, 0.26 + s * 0.06, 0], 0.12, [1.2, 0.35, 0.6], {}, 0.7)
    k.ball(C.rose, [0, 0.74, 0], 0.16, [1, 1.05, 1], { soft: 0.8 })
    for (let r = 0; r < 3; r++) each(5 + r, (_, a) => k.ball(['#d92a63', C.rose, '#ff6a9a'][r], [Math.cos(a + r) * (0.09 + r * 0.055), 0.76 - r * 0.045, Math.sin(a + r) * (0.09 + r * 0.055)], 0.115, [1, 1.1, 1], { soft: 0.9 }, 0.6))
    k.face([0, 0.69, 0.315], 0.17)
  },

  // Company property.
  drill(k) {
    k.at([0, 0.02, 0], [Math.PI, 0, 0], 1, () => {
      k.cone('#c9d2dc', [0, 0.17, 0], 0.2, 0.36, [0, 0, 0], { gloss: 0.9 }, 22)
      for (let i = 0; i < 26; i++) k.ball('#8a96a6', [Math.cos(i * 0.62) * 0.2 * (1 - i / 27), i * 0.0135, Math.sin(i * 0.62) * 0.2 * (1 - i / 27)], 0.026, [1, 0.8, 1], { gloss: 0.8 }, 0.4)
    })
    k.tube('#ffcf33', [0, 0.2, 0], 0.24, 0.36, 0.27, [0, 0, 0], { gloss: 0.5 }, 24)
    each(8, (_, a) => k.box(C.ink, [Math.sin(a) * 0.253, 0.12, Math.cos(a) * 0.253], [0.06, 0.13, 0.02], 0.004, [0, a, 0.5]))
    k.tube(C.ink, [0, 0.4, 0], 0.29, 0.07, 0.29, [0, 0, 0], shiny, 24)
    k.box(C.red, [0, 0.58, 0], [0.42, 0.3, 0.36], 0.05, [0, 0, 0], { gloss: 0.5 })
    k.box(C.cream, [0, 0.6, 0.185], [0.26, 0.15, 0.02], 0.01)
    k.box(C.ink, [0, 0.6, 0.198], [0.2, 0.035, 0.012], 0.004)
    for (const s of [-1, 1]) {
      k.rope('#ffcf33', [[s * 0.2, 0.62, 0], [s * 0.42, 0.72, 0], [s * 0.42, 0.9, 0]], 0.045, 0.045, { gloss: 0.5 }, 8, 9)
      k.tube(C.ink, [s * 0.42, 0.95, 0], 0.055, 0.16, 0.055, [0, 0, 0], {}, 12)
    }
    k.tube(C.rock2, [0.1, 0.8, -0.08], 0.05, 0.2, 0.04, [0, 0, 0], shiny, 12)
    k.ball('#ff5a3c', [-0.1, 0.78, 0.05], 0.05, [1, 1, 1], { glow: 0.8 }, 0.7)
  },
  bubble(k) {
    k.ball('#bff4ff', [0, 0.5, 0], 0.46, [1, 1, 1], { gloss: 1, glow: 0.12 }, 1.2)
    k.ball('#ffffff', [-0.17, 0.68, 0.33], 0.08, [1.2, 0.8, 0.5], { glow: 0.6 }, 0.6)
    k.ball('#e9d3ff', [0.2, 0.32, 0.34], 0.05, [1, 1, 0.5], { glow: 0.4 }, 0.5)
  },
  ice(k) {
    k.box('#bfe9ff', [0, 0.33, 0], [0.6, 0.6, 0.6], 0.07, [0.02, 0.3, 0.04], { gloss: 0.95, glow: 0.08 })
    k.box('#e6f7ff', [0.24, 0.76, 0.05], [0.36, 0.36, 0.36], 0.05, [0.2, 0.9, 0.3], { gloss: 0.95, glow: 0.1 })
    k.box('#ffffff', [-0.1, 0.42, 0.29], [0.08, 0.26, 0.03], 0.01, [0, 0.3, 0.3], { glow: 0.4 })
  },
  folk0(k) {
    person(k, '#d8574a', '#ffe9cf', '#f7c948', 0)
  },
  folk1(k) {
    person(k, '#3f8fc4', '#e9b58c', '#e8604c', 1)
  },
  folk2(k) {
    person(k, '#58a65a', '#c98a5e', '#fff1d0', 2)
  },
  folk3(k) {
    person(k, '#a06bc9', '#ffd9b8', '#54c2b6', 0)
  },
  folk4(k) {
    person(k, '#e39a35', '#8f5d42', '#6a7ff0', 1)
  },
  moon(k) {
    k.ball('#dcd5d0', [0, 0.5, 0], 0.5, [1, 1, 1], { soft: 0.7 }, 2.6)
    // Older, darker seas.
    for (const [x, y, r] of [[-0.55, -0.1, 0.24], [0.5, 0.62, 0.2], [0.28, -0.8, 0.2], [-0.75, 0.52, 0.12]] as const) {
      const z = Math.sqrt(Math.max(0, 1 - x * x - y * y))
      k.at([x * 0.462, 0.5 + y * 0.462, z * 0.462], [-Math.asin(y), Math.atan2(x, z), 0], 1, () => k.ball('#c3bab8', [0, 0, 0], r, [1, 0.86, 0.2], { soft: 0.7 }))
    }
    for (const [x, y, r] of [[-0.62, 0.42, 0.13], [0.7, 0.3, 0.1], [-0.35, -0.68, 0.12], [0.45, -0.62, 0.08], [0.1, 0.78, 0.11], [0.82, -0.25, 0.07]] as const) {
      const z = Math.sqrt(Math.max(0, 1 - x * x - y * y))
      k.at([x * 0.49, 0.5 + y * 0.49, z * 0.49], [-Math.asin(y), Math.atan2(x, z), 0], 1, () => {
        k.ring('#ece7e2', [0, 0, 0], r * 0.52, r * 0.13, [0, 0, 0], { soft: 0.7 })
        k.ball('#b5adab', [0, 0, -0.012], r * 0.5, [1, 1, 0.22], { soft: 0.7 })
      })
    }
    k.face([0, 0.47, 0.485], 0.3)
  },
  whale(k) {
    const blue = '#4d7fb8'
    k.ball(blue, [0, 0.36, 0.06], 0.36, [1.02, 0.94, 1.42], { gloss: 0.6, soft: 0.5 }, 1.6)
    k.ball('#eef4f7', [0, 0.27, 0.13], 0.345, [0.93, 0.83, 1.36], { gloss: 0.4, soft: 0.5 }, 1.5)
    for (let i = -2; i <= 2; i++) k.rope('#c3d3dd', [[i * 0.1, 0.17, 0.585], [i * 0.115, 0.035, 0.44], [i * 0.12, -0.015, 0.2]], 0.008, 0.006, {}, 8, 5)
    k.rope(blue, [[0, 0.4, -0.38], [0, 0.42, -0.62], [0, 0.56, -0.82]], 0.2, 0.05, { gloss: 0.6, soft: 0.5 }, 12, 14)
    for (const s of [-1, 1]) {
      k.at([s * 0.13, 0.6, -0.9], [0.5, s * -0.5, s * 0.2], 1, () => k.ball(blue, [0, 0, 0], 0.15, [1.35, 0.28, 0.8], { gloss: 0.6, soft: 0.5 }))
      k.at([s * 0.36, 0.2, 0.16], [0.2, s * 0.5, s * -0.55], 1, () => k.ball(blue, [s * 0.1, 0, -0.04], 0.13, [1.5, 0.3, 0.8], { gloss: 0.6, soft: 0.5 }))
    }
    k.tube('#35608f', [0, 0.695, 0.04], 0.05, 0.02, 0.04, [0, 0, 0], {}, 12)
    k.face([0, 0.4, 0.555], 0.42)
  },
  tumbleweed(k) {
    for (let i = 0; i < 15; i++) {
      const a = k.random(0, 6.3),
        b = k.random(0, 3.1),
        r = k.random(0.28, 0.48)
      k.at([0, 0.5, 0], [a, b, a * 0.7], 1, () => k.ring(['#b98a4e', '#9b7240', '#d0a566'][i % 3], [k.random(-0.06, 0.06), k.random(-0.06, 0.06), 0], r, 0.016, [0, 0, 0], {}, k.random(3.4, 6.2)))
    }
  },
  crate(k) {
    k.box(C.wood, [0, 0.4, 0], [0.76, 0.76, 0.76], 0.02)
    for (const y of [0.05, 0.4, 0.75]) for (const s of [-1, 1]) {
      k.box('#d79a5e', [0, y, s * 0.39], [0.82, 0.1, 0.04], 0.01)
      k.box('#d79a5e', [s * 0.39, y, 0], [0.04, 0.1, 0.82], 0.01)
    }
    k.box('#d79a5e', [0, 0.79, 0], [0.82, 0.05, 0.82], 0.01)
    k.ball(C.red, [0, 0.4, 0.42], 0.13, [1, 1, 0.12], {}, 0.8)
    k.ball(C.gold, [0, 0.4, 0.43], 0.085, [1, 1, 0.12], {}, 0.8)
  },
  parcel(k) {
    k.box('#d9a566', [0, 0.32, 0], [0.7, 0.56, 0.6], 0.03)
    k.box(C.red, [0, 0.32, 0], [0.1, 0.575, 0.615], 0.01, [0, 0, 0], { gloss: 0.5 })
    k.box(C.red, [0, 0.32, 0], [0.715, 0.575, 0.1], 0.01, [0, 0, 0], { gloss: 0.5 })
    for (const s of [-1, 1]) k.at([s * 0.1, 0.68, 0], [0, 0, s * 0.5], 1, () => k.ball(C.red, [0, 0, 0], 0.11, [1.2, 0.7, 0.6], { gloss: 0.5 }, 0.7))
    k.box(C.cream, [0.2, 0.42, 0.31], [0.18, 0.12, 0.01], 0.004)
  },
} // prettier-ignore

/** Little ones. With hats. */
function person(k: Kit, coat: string, skin: string, hat: string, style: number) {
  k.lathe(coat, [0, 0, 0], [[0, 0], [0.25, 0], [0.28, 0.06], [0.22, 0.3], [0.12, 0.46], [0, 0.48]], [0, 0, 0], { soft: 0.6 }, 20) // prettier-ignore
  for (const s of [-1, 1]) {
    k.ball(C.ink, [s * 0.1, 0.01, 0.06], 0.075, [1, 0.6, 1.4], {}, 0.6)
    k.ball(coat, [s * 0.25, 0.3, 0.04], 0.075, [0.8, 1.4, 0.9], { soft: 0.6 }, 0.6)
    k.ball(skin, [s * 0.27, 0.19, 0.06], 0.05, [1, 1, 1], {}, 0.5)
  }
  k.ball(skin, [0, 0.62, 0], 0.21, [1, 0.96, 0.96], { soft: 0.6 }, 1)
  k.face([0, 0.62, 0.2], 0.17)
  if (style === 0) {
    k.lathe(hat, [0, 0.72, -0.01], [[0, 0], [0.27, -0.02], [0.27, 0.03], [0.17, 0.06], [0.15, 0.2], [0, 0.21]], [-0.1, 0, 0.08], { soft: 0.6 }, 20) // prettier-ignore
  } else if (style === 1) {
    k.lathe(hat, [0, 0.7, -0.01], [[0, 0], [0.215, 0.02], [0.2, 0.12], [0.1, 0.23], [0, 0.25]], [-0.12, 0, 0], { soft: 0.6 }, 20) // prettier-ignore
    k.ball(C.cream, [0, 0.97, -0.04], 0.075, [1, 1, 1], { soft: 0.6 }, 0.6)
    k.ring(C.cream, [0, 0.725, 0], 0.2, 0.035, [Math.PI / 2 - 0.1, 0, 0], { soft: 0.6 })
  } else {
    k.lathe(hat, [0, 0.7, -0.01], [[0, 0], [0.22, 0], [0.12, 0.2], [0.02, 0.44], [0, 0.45]], [-0.14, 0, 0.14], { soft: 0.6 }, 20) // prettier-ignore
  }
}

const cache = new Map<string, T.BufferGeometry>()
/** Geometry one unit tall (or wide, for flat things) with its feet at the origin. */
export function geometryOf(id: string): T.BufferGeometry {
  let g = cache.get(id)
  if (g) return g
  const f = draw[id]
  if (!f) throw new Error('No model for ' + id)
  const k = new Kit([...id].reduce((a, c) => a + c.charCodeAt(0), 7))
  f(k)
  g = k.geometry()
  const b = g.boundingBox!
  const h = b.max.y - b.min.y,
    w = Math.max(b.max.x - b.min.x, b.max.z - b.min.z)
  const s = 1 / Math.max(h, w * 0.8)
  const lift = id === 'drill' ? 0 : -b.min.y
  // Everything to size, with its feet on the ground. Eyes and mouths carry their own centres along.
  const P = g.getAttribute('position').array,
    F = g.getAttribute('aFace').array
  const fit = (a: T.TypedArray, i: number) => {
    a[i] *= s
    a[i + 1] = (a[i + 1] + lift) * s
    a[i + 2] *= s
  }
  for (let i = 0; i < P.length; i += 3) fit(P, i)
  for (let i = 0; i < F.length; i += 4) if (F[i + 3]) fit(F, i)
  g.computeBoundingBox()
  g.computeBoundingSphere()
  cache.set(id, g)
  return g
}

/** Everything there is, one at a time, so that it is there when somebody thinks of it. */
export function* stock() {
  for (const id in draw) yield void geometryOf(id)
}

/** The crate in five pieces, each about its own middle; `at` is where it belongs and `out` which way it faces. */
let boards: { geometry: T.BufferGeometry; at: T.Vector3; out: T.Vector3 }[] | null = null
export function crateBoards() {
  if (boards) return boards
  const whole = geometryOf('crate').boundingBox!.max.x / 0.41
  const made = (draw: (k: Kit) => void, at: [number, number, number], out: [number, number, number]) => {
    const k = new Kit()
    k.at([0, 0, 0], [0, Math.atan2(out[0], out[2]), 0], whole, () => draw(k))
    return {
      geometry: k.geometry(),
      at: new T.Vector3(...at).multiplyScalar(whole),
      out: new T.Vector3(...out),
    }
  }
  const side = (k: Kit) => {
    k.box(C.wood, [0, 0, 0], [0.76, 0.76, 0.05], 0.01)
    for (const y of [-0.35, 0, 0.35]) k.box('#d79a5e', [0, y, 0.035], [0.82, 0.1, 0.04], 0.01)
  }
  boards = [
    made(
      (k) => {
        side(k)
        k.ball(C.red, [0, 0, 0.065], 0.13, [1, 1, 0.12], {}, 0.8)
        k.ball(C.gold, [0, 0, 0.075], 0.085, [1, 1, 0.12], {}, 0.8)
      },
      [0, 0.4, 0.355],
      [0, 0, 1],
    ),
    made(side, [0, 0.4, -0.355], [0, 0, -1]),
    made(side, [0.355, 0.4, 0], [1, 0, 0]),
    made(side, [-0.355, 0.4, 0], [-1, 0, 0]),
    made(
      (k) => {
        k.box('#d79a5e', [0, 0.005, 0], [0.82, 0.05, 0.82], 0.01)
        k.box(C.wood, [0, -0.03, 0], [0.76, 0.03, 0.76], 0.01)
      },
      [0, 0.785, 0],
      [0, 0, 0],
    ),
  ]
  return boards
}
export const modelled = (id: string) => id in draw
export const missing = () => Object.keys(items).filter((id) => !(id in draw))
