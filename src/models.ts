import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { Kind } from './catalog'
import { SHADOW_LAYER } from './tinyplanet/render/SunShadow'

const ink = 0x20304a,
  slate = 0x45607a,
  ivory = 0xfff3cd,
  white = 0xffffff,
  red = 0xff4937,
  orange = 0xff8a15
const gold = 0xffc326,
  mint = 0x27dbac,
  cyan = 0x52efff,
  blue = 0x187ece,
  rose = 0xf14187
type XYZ = [number, number, number]
const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.74, metalness: 0.06 })
export class Parts {
  parts: T.BufferGeometry[] = []
  add(geo: T.BufferGeometry, color: number, pos: XYZ, rot: XYZ = [0, 0, 0]) {
    const g = geo.index ? geo.toNonIndexed() : geo
    g.deleteAttribute('uv')
    g.clearGroups()
    g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...rot)))
    g.translate(...pos)
    const col = new T.Color(color)
    const data = new Float32Array(g.getAttribute('position').count * 3)
    for (let i = 0; i < data.length; i += 3) col.toArray(data, i)
    g.setAttribute('color', new T.BufferAttribute(data, 3))
    this.parts.push(g)
  }
  box(c: number, pos: XYZ, size: XYZ, round = 0, rot: XYZ = [0, 0, 0]) {
    this.add(round ? new RoundedBoxGeometry(...size, 1, round) : new T.BoxGeometry(...size), c, pos, rot)
  }
  tube(c: number, pos: XYZ, r: number, h: number, top = r, n = 20, rot: XYZ = [0, 0, 0]) {
    this.add(new T.CylinderGeometry(top, r, h, n), c, pos, rot)
  }
  ball(c: number, pos: XYZ, r: number, scale: XYZ = [1, 1, 1]) {
    this.add(new T.SphereGeometry(r, 16, 10).scale(...scale), c, pos)
  }
  rod(c: number, a: T.Vector3, b: T.Vector3, r: number, n = 8) {
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize())
    this.add(
      new T.CylinderGeometry(r, r, a.distanceTo(b), n).applyQuaternion(q),
      c,
      a.clone().lerp(b, 0.5).toArray(),
    )
  }
  mesh() {
    const m = new T.Mesh(mergeGeometries(this.parts), mat)
    m.layers.enable(SHADOW_LAYER)
    return m
  }
}

function platform(p: Parts, color: number) {
  p.tube(ink, [0, -0.08, 0], 0.85, 0.38, 1, 12)
  p.tube(color, [0, 0.1, 0], 1.02, 0.16, 1.02, 12)
  p.tube(slate, [0, 0.2, 0], 1.01, 0.12, 0.92, 12)
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4
    p.box(ink, [Math.sin(a) * 0.95, 0.05, Math.cos(a) * 0.95], [0.22, 0.31, 0.16], 0.035, [0, a, 0])
    p.box(ivory, [Math.sin(a) * 0.96, 0.21, Math.cos(a) * 0.96], [0.13, 0.045, 0.095], 0, [0, a, 0])
  }
}

function model(kind: Kind | 'belt' | 'bulldoze' | 'ship') {
  const group = new T.Group()
  const p = new Parts()
  if (kind === 'ship') {
    p.ball(ivory, [0, 0, 0], 0.58, [1, 1, 2.1])
    p.ball(ink, [0, 0.42, 0.29], 0.38, [1, 1, 1.3])
    p.ball(cyan, [0, 0.47, 0.3], 0.345, [1, 1, 1.3])
    for (const k of [-1, 1]) {
      p.box(orange, [k * 0.62, 0, -0.35], [0.94, 0.18, 0.89], 0.08, [0, k * 0.46, 0])
      p.tube(red, [k * 0.68, 0, -0.58], 0.24, 1, 0.2, 16, [Math.PI / 2, 0, 0])
      p.ball(cyan, [k * 0.68, 0, -1.15], 0.145, [0.8, 0.8, 2.4])
    }
    p.tube(ink, [0, 0, -0.88], 0.43, 0.44, 0.44, 16, [Math.PI / 2, 0, 0])
    p.ball(cyan, [0, 0, -1.19], 0.35, [0.8, 0.8, 1.8])
  } else if (kind === 'belt') {
    p.box(ink, [0, 0, 0], [2.65, 0.76, 1.45], 0.22)
    for (const k of [-1, 1]) {
      p.box(gold, [0, 0.28, k * 0.7], [2.6, 0.21, 0.17], 0.07)
      for (let i = -1; i < 2; i++)
        p.tube(ivory, [i * 0.84, -0.09, 0.73 * k], 0.21, 0.08, 0.21, 14, [1.57, 0, 0])
    }
    for (let i = -2; i < 3; i++) p.box(slate, [i * 0.5, 0.37, 0], [0.45, 0.14, 1.3], 0.035)
    p.box(orange, [0.35, 0.86, 0], [0.89, 0.84, 0.83], 0.1)
    p.box(ivory, [0.35, 0.86, 0], [0.24, 0.88, 0.86], 0.04)
  } else if (kind === 'bulldoze') {
    p.box(orange, [0, 0.4, 0], [1.92, 0.74, 1.3], 0.14)
    p.box(ink, [-0.34, 1, 0], [1.1, 0.94, 1.02], 0.12)
    p.box(cyan, [-0.32, 1, 0], [1.14, 0.56, 1.05], 0.09)
    p.box(gold, [-0.34, 1.48, 0], [1.37, 0.19, 1.19], 0.07)
    for (const k of [-1, 1])
      for (const i of [-1, 0, 1]) {
        p.tube(ink, [i * 0.64, 0.21, k * 0.64], 0.4, 0.4, 0.4, 12, [1.57, 0, 0])
        p.tube(gold, [i * 0.64, 0.21, k * 0.87], 0.2, 0.06, 0.2, 12, [1.57, 0, 0])
      }
    p.box(gold, [1.18, 0.27, 0], [0.23, 0.86, 1.87], 0.06, [0, 0, 0.24])
    p.box(slate, [1.32, -0.1, 0], [0.25, 0.18, 2], 0.03)
  } else {
    const color = { hub: red, apiary: gold, wind: mint, pump: blue, mill: rose, hatchery: mint, spire: gold }[
      kind
    ]
    platform(p, color)
    if (kind === 'hub') {
      p.tube(ivory, [0, 0.58, 0], 0.77, 0.68, 0.67, 12)
      p.tube(red, [0, 0.87, 0], 0.77, 0.22, 0.85, 12)
      p.tube(ink, [0, 1.18, 0], 0.74, 0.44, 0.8, 12)
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6
        p.box(cyan, [Math.sin(a) * 0.75, 1.18, Math.cos(a) * 0.75], [0.29, 0.21, 0.06], 0.025, [0, a, 0])
      }
      p.tube(white, [0, 1.42, 0], 0.89, 0.17, 0.89, 12)
      p.tube(red, [0, 1.62, 0], 0.91, 0.31, 0.5, 12)
      p.tube(gold, [0, 1.8, 0], 0.45, 0.08, 0.42)
      p.tube(slate, [0, 2.12, 0], 0.105, 0.62, 0.06)
      p.ball(cyan, [0, 2.43, 0], 0.14)
      p.box(red, [0.35, 2.22, 0], [0.62, 0.31, 0.075], 0.02, [0, 0.23, 0])
      p.box(ink, [0, 0.51, 0.73], [0.58, 0.59, 0.22], 0.07)
      for (const k of [-1, 1]) p.box(red, [0.75 * k, 0.6, 0], [0.41, 0.7, 0.52], 0.08, [0, 0, k * 0.18])
    }
    if (kind === 'apiary') {
      for (let i = 0; i < 4; i++) {
        const r = 0.78 - i * i * 0.031
        p.tube(0x964215, [0, 0.43 + i * 0.33, 0], r, 0.4, r * 0.96, 10)
        p.tube(i % 2 ? orange : gold, [0, 0.46 + i * 0.33, 0], r * 1.065, 0.31, r, 10)
      }
      p.tube(orange, [0, 1.65, 0], 0.56, 0.24, 0.31, 10)
      p.box(ink, [0, 0.69, 0.748], [0.6, 0.59, 0.16], 0.13)
      p.ball(ink, [0, 0.88, 0.73], 0.295, [1, 1, 0.28])
      p.box(ivory, [0, 0.43, 0.84], [0.86, 0.1, 0.35], 0.03)
      for (let j = 0; j < 6; j++) {
        const a = (j * Math.PI) / 3
        p.ball(ivory, [Math.sin(a) * 0.32, 1.79, Math.cos(a) * 0.32], 0.2, [1, 0.6, 1])
      }
      p.ball(orange, [0, 1.89, 0], 0.25)
      for (const k of [-1, 1]) p.ball(mint, [0.7 * k, 0.68, 0.14], 0.2, [1, 1.55, 1])
    }
    if (kind === 'pump') {
      p.tube(blue, [0, 0.51, 0], 0.83, 0.56, 0.67)
      p.tube(ink, [0, 0.78, 0], 0.74, 0.13)
      p.tube(cyan, [0, 1.08, 0], 0.6, 0.64)
      p.ball(0x26bfed, [0, 1.4, 0], 0.6, [1, 0.75, 1])
      p.tube(ivory, [0, 1.39, 0], 0.65, 0.15)
      p.tube(blue, [0, 1.76, 0], 0.41, 0.18, 0.29)
      for (const k of [-1, 1]) {
        p.box(ivory, [k * 0.68, 0.73, 0], [0.54, 0.28, 0.33], 0.09)
        p.tube(ivory, [k * 0.86, 0.34, 0], 0.158, 0.8)
        p.tube(blue, [k * 0.86, 0.51, 0], 0.196, 0.14)
      }
      p.ball(cyan, [0, 1.99, 0], 0.215)
      p.tube(cyan, [0, 2.16, 0], 0.2, 0.31, 0.004)
      p.tube(gold, [0, 0.47, 0.83], 0.18, 0.13, 0.18, 12, [1.57, 0, 0])
    }
    if (kind === 'wind') {
      p.tube(mint, [0, 0.58, 0], 0.64, 0.8, 0.41)
      p.tube(ivory, [0, 1.27, 0], 0.43, 1.68, 0.22)
      p.tube(red, [0, 1.83, 0], 0.29, 0.15, 0.28)
      p.ball(ink, [0, 2.19, 0], 0.39, [1, 1, 1.43])
      const rotor = new T.Group()
      rotor.name = 'rotor'
      rotor.position.set(0, 2.2, 0.56)
      const blade = new Parts()
      blade.box(ivory, [0, 0.86, 0], [0.29, 1.35, 0.1], 0.045, [0, 0.21, -0.11])
      blade.box(red, [0.096, 1.52, 0], [0.275, 0.29, 0.105], 0.045, [0, 0.21, -0.11])
      const wing = blade.mesh()
      for (let k = 0; k < 3; k++) {
        const part = wing.clone()
        part.rotation.z = (k * 2 * Math.PI) / 3
        rotor.add(part)
      }
      p.ball(gold, [0, 2.2, 0.63], 0.29)
      group.add(rotor)
    }
    if (kind === 'mill') {
      p.box(ivory, [0, 0.75, 0], [1.42, 1.03, 1.25], 0.13)
      p.box(rose, [0, 1.23, 0], [1.68, 0.31, 1.44], 0.12)
      p.box(0x973b95, [0, 1.39, 0], [1.42, 0.16, 1.16], 0.07)
      for (const k of [-1, 1]) {
        p.tube(gold, [k * 0.39, 1.79, -0.08], 0.23, 0.81)
        p.tube(rose, [k * 0.39, 1.82, -0.08], 0.305, 0.65)
        for (let i = 0; i < 3; i++) p.tube(0xff9fca, [k * 0.39, 1.64 + i * 0.18, -0.08], 0.313, 0.087)
        p.tube(slate, [k * 0.39, 2.18, -0.08], 0.16, 0.14)
        p.box(ink, [k * 0.35, 0.8, 0.65], [0.46, 0.48, 0.1], 0.06)
        p.box(cyan, [k * 0.35, 0.8, 0.71], [0.29, 0.27, 0.1], 0.04)
      }
    }
    if (kind === 'hatchery') {
      p.tube(mint, [0, 0.62, 0], 0.65, 0.81, 0.9, 10)
      p.tube(gold, [0, 1, 0], 0.9, 0.17)
      p.ball(0x47fbcd, [0, 1.22, 0], 0.73, [1, 1.32, 1])
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3
        p.ball(ivory, [0.65 * Math.sin(a), 1.27, 0.65 * Math.cos(a)], 0.25, [1, 1.71, 1])
      }
      for (const k of [-1, 1]) p.ball(ink, [0.2 * k, 1.64, 0.62], 0.08, [1, 1.35, 1])
      p.ball(gold, [0, 2.24, 0], 0.13)
    }
    if (kind === 'spire') {
      p.tube(ink, [0, 0.71, 0], 0.78, 1, 0.38, 8)
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3
        p.tube(gold, [0.58 * Math.sin(a), 1.27, 0.58 * Math.cos(a)], 0.24, 2.16, 0.04, 5)
      }
      p.add(new T.OctahedronGeometry(0.61).scale(1, 1.7, 1), 0xffed83, [0, 1.98, 0])
      p.add(new T.TorusGeometry(0.86, 0.06, 8, 32), ivory, [0, 2.18, 0], [1.22, 0, 0.39])
    }
  }
  group.add(p.mesh())
  return group
}

const templates = new Map<string, T.Group>()
export function miniature(kind: Parameters<typeof model>[0]) {
  if (!templates.has(kind)) templates.set(kind, model(kind))
  return templates.get(kind)!.clone()
}
export function sunshine(scene: T.Scene) {
  const key = new T.DirectionalLight(0xfff4db, 2.55)
  key.position.set(-4, 7, 5)
  const rim = new T.DirectionalLight(0x99ccff, 1.3)
  rim.position.set(4, 3, -4)
  scene.add(key, rim, new T.HemisphereLight(0xfffaff, 0x9396cf, 1.85))
}
