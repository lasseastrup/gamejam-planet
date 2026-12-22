/** Scatter grass over a world. Pure, so it can run in the worker. */
import { biomeColorSrgb } from '../tinyplanet/planet/biomes.ts'
import { mulberry32 } from '../tinyplanet/core/rng.ts'
import { smoothstep } from '../tinyplanet/core/math.ts'
import type { PlanetParams } from '../tinyplanet/planet/params.ts'
import type { MeshData } from '../tinyplanet/planet/generator.ts'
import type { CastMember } from './cast.ts'
import { lonLat } from './sculpt.ts'

export interface Turf {
  count: number
  /** xyz per tuft. */
  position: Float32Array
  /** Normal and a random byte. */
  normal: Int8Array
  /** sRGB colour and height. */
  colour: Uint8Array
}

export function growTurf(mesh: MeshData, p: PlanetParams, who: CastMember, wanted: number): Turf {
  const { positions: P, normals: N, data: D, indices: I } = mesh
  const position = new Float32Array(wanted * 3),
    normal = new Int8Array(wanted * 4),
    colour = new Uint8Array(wanted * 4)
  let count = 0
  if (!I || !wanted) return { count, position, normal, colour }
  const rnd = mulberry32(p.seed ^ 0x6a55)
  const triangles = I.length / 3
  const f = who.face
  const socket = f.eye.r * Math.sqrt(1 - f.eye.sink ** 2)
  const rgb = [0, 0, 0]
  const dry = who.id === 'honey'
  for (let tries = 0; tries < wanted * 3 && count < wanted; tries++) {
    const t = Math.floor(rnd() * triangles) * 3
    const a = I[t],
      b = I[t + 1],
      c = I[t + 2]
    let u = rnd(),
      v = rnd()
    if (u + v > 1) {
      u = 1 - u
      v = 1 - v
    }
    const w = 1 - u - v
    const mix = (A: Float32Array, stride: number, k: number) =>
      A[a * stride + k] * w + A[b * stride + k] * u + A[c * stride + k] * v
    const h = mix(D, 4, 0)
    const elev = h - p.seaLevel
    if (p.liquid !== 'none' && elev < 0.035) continue
    const rock = mix(D, 4, 3)
    if (rock > 0.55) continue
    const x = mix(P, 3, 0),
      y = mix(P, 3, 1),
      z = mix(P, 3, 2)
    const r = Math.hypot(x, y, z)
    let nx = mix(N, 3, 0),
      ny = mix(N, 3, 1),
      nz = mix(N, 3, 2)
    const nl = Math.hypot(nx, ny, nz)
    nx /= nl
    ny /= nl
    nz /= nl
    const slope = 1 - (nx * x + ny * y + nz * z) / r
    if (slope > 0.17 + rnd() * 0.05) continue
    const temp = mix(D, 4, 1) + p.temperature - Math.max(elev, 0) * 0.45
    const moist = Math.min(1, Math.max(0, mix(D, 4, 2) + p.humidity))
    if (temp < p.snowLine + 0.02) continue
    const [lon, lat] = lonLat(x / r, y / r, z / r)
    let tall = 1
    if (z > 0) {
      const dx = Math.abs(lon) - f.eye.x,
        dy = lat - f.eye.y
      const eye = Math.hypot(dx * Math.cos(lat), dy) / socket
      if (eye < 1.0) continue
      // Trimmed neatly round the eyes and lips, soft as peach fuzz over the rest of the face.
      const face = 1 - smoothstep(0.8, 1.1, Math.hypot(lon / f.plate.w, (lat - f.plate.y) / f.plate.h))
      tall *= 1 - 0.5 * face
      tall *= smoothstep(0.98, 1.3, eye)
      const lip = Math.hypot(lon / (f.mouth.w * 1.12), (lat - f.mouth.y) / 0.05)
      if (lip < 1) continue
      tall *= smoothstep(1, 1.9, lip) * 0.6 + 0.4
    }
    if (!dry) {
      const lush = smoothstep(0.1, 0.3, moist)
      if (rnd() > lush) continue
      tall *= 0.55 + 0.45 * smoothstep(0.2, 0.6, moist)
    }
    if (dry) biomeColorSrgb(p, 0.6, 0.45 + rnd() * 0.25, rgb)
    else {
      biomeColorSrgb(p, Math.min(0.99, Math.max(0.01, temp)), Math.min(0.99, moist), rgb)
      // Nothing grows on sand. Blades the colour of sand look like breadcrumbs.
      const green = smoothstep(-0.06, 0.1, rgb[1] - rgb[0])
      if (rnd() > green) continue
      tall *= 0.5 + 0.5 * green
    }
    const k = 0.9 + rnd() * 0.26
    const warm = (rnd() - 0.5) * 0.09
    position[count * 3] = x
    position[count * 3 + 1] = y
    position[count * 3 + 2] = z
    normal[count * 4] = nx * 127
    normal[count * 4 + 1] = ny * 127
    normal[count * 4 + 2] = nz * 127
    normal[count * 4 + 3] = rnd() * 127
    colour[count * 4] = Math.min(255, rgb[0] * 255 * (k + warm))
    colour[count * 4 + 1] = Math.min(255, rgb[1] * 255 * k)
    colour[count * 4 + 2] = Math.min(255, rgb[2] * 255 * (k - warm))
    colour[count * 4 + 3] = Math.min(255, tall * (0.55 + 0.45 * rnd()) * 255)
    count++
  }
  return {
    count,
    position: position.slice(0, count * 3),
    normal: normal.slice(0, count * 4),
    colour: colour.slice(0, count * 4),
  }
}
