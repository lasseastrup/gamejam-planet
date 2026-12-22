/** Turns a generated world into somebody: sockets, a nose, cheeks, a face clear of trees. */
import { lerp, smoothstep } from '../tinyplanet/core/math.ts'
import type { Sculpt } from '../tinyplanet/planet/generator.ts'
import type { PropMask } from '../tinyplanet/planet/props.ts'
import type { CastMember } from './cast.ts'

export const lonLat = (x: number, y: number, z: number): [number, number] => [
  Math.atan2(x, z),
  Math.asin(Math.max(-1, Math.min(1, y))),
]
export const fromLonLat = (lon: number, lat: number): [number, number, number] => {
  const c = Math.cos(lat)
  return [Math.sin(lon) * c, Math.sin(lat), Math.cos(lon) * c]
}

/** Bald patches and beaches a character should have, as [lon, lat, radius]. */
export const baldSpot: [number, number, number] = [Math.PI, 0.3, 0.42]

const gap = (lon: number, lat: number, lon0: number, lat0: number) => {
  let d = lon - lon0
  if (d > Math.PI) d -= Math.PI * 2
  if (d < -Math.PI) d += Math.PI * 2
  return Math.hypot(d * Math.cos((lat + lat0) / 2), lat - lat0)
}

export function sculptor(who: CastMember, sea: number): Sculpt {
  const f = who.face
  // Radius of the circle where an eyeball meets the ground.
  const socket = f.eye.r * Math.sqrt(1 - f.eye.sink ** 2)
  const plate = (lon: number, lat: number) =>
    1 - smoothstep(0.72, 1.12, Math.hypot(lon / f.plate.w, (lat - f.plate.y) / f.plate.h))
  return {
    shape(x, y, z, o) {
      const [lon, lat] = lonLat(x, y, z)
      if (who.id === 'bram') {
        // The back of his head is dry land too, so there is somewhere for the bald spot to be.
        const bald = 1 - smoothstep(0.8, 1.5, gap(lon, lat, baldSpot[0], baldSpot[1]) / baldSpot[2])
        o.height = lerp(o.height, sea + 0.16 + o.height * 0.12, bald)
        o.rock *= 1 - bald
      }
      if (z < -0.2) return
      // Sideburns: land frames the face on both sides, with the odd bay left in.
      const frame =
        smoothstep(0.55, 0.75, Math.abs(lon)) *
        (1 - smoothstep(1.05, 1.35, Math.abs(lon))) *
        smoothstep(-0.55, -0.3, lat) *
        (1 - smoothstep(0.75, 1.05, lat))
      const top =
        smoothstep(0.42, 0.6, lat) *
        (1 - smoothstep(0.8, 1.05, lat)) *
        (1 - smoothstep(0.5, 0.9, Math.abs(lon)))
      const mane = Math.max(frame, top) * who.hair.land
      if (mane > 0)
        o.height = Math.max(o.height, lerp(o.height, sea + 0.1 + Math.max(o.height, 0) * 0.35, mane))
      const m = plate(lon, lat)
      if (m > 0) {
        o.height = lerp(o.height, sea + f.land + o.height * 0.05, m)
        o.rock = lerp(o.rock, -1, m)
      }
      const ax = Math.abs(lon)
      const eye = gap(ax, lat, f.eye.x, f.eye.y) / socket
      // A bowl for the eyeball and a soft rim around it.
      if (eye < 1.9) {
        o.lift -= 0.13 * (1 - smoothstep(0.55, 0.98, eye))
        o.lift += 0.02 * Math.exp(-(((eye - 1.2) / 0.22) ** 2))
      }
      const nose = Math.hypot((lon / f.nose.wide) * Math.cos(lat), lat - f.nose.y) / f.nose.r
      if (nose < 1.6) {
        const t = Math.max(0, 1 - nose * nose)
        o.lift += f.nose.h * (0.82 * Math.pow(t, 0.8) + 0.18 * (1 - smoothstep(0.6, 1.6, nose)))
      }
      const cheek = gap(ax, lat, f.cheek.x, f.cheek.y) / f.cheek.r
      if (cheek < 2) o.lift += f.cheek.h * Math.exp(-(cheek * cheek) * 1.5)
      // Chin.
      const chin = gap(lon, lat, 0, f.mouth.y - 0.3) / 0.17
      if (chin < 2) o.lift += 0.022 * Math.exp(-(chin * chin) * 1.4)
      // The ground dips a little where the lips meet, so they have somewhere to rest.
      const lip = Math.hypot(lon / (f.mouth.w * 1.15), (lat - f.mouth.y) / 0.045)
      if (lip < 2) o.lift -= 0.008 * Math.exp(-lip * lip)
    },
    climate(x, y, z, o) {
      const [lon, lat] = lonLat(x, y, z)
      const m = plate(lon, lat)
      // "Hair": a mop of forest over the top and down the sides, never on the skin.
      const crown = smoothstep(who.hair.line - 0.2, who.hair.line + 0.16, lat + 0.5 * (1 - z) * 0.35)
      const hair = Math.max(crown, 0) * (1 - m)
      const wobble = 0.05 * Math.sin(x * 9 + y * 7) * Math.sin(z * 8 - y * 5)
      o.moist = lerp(o.moist, who.hair.moist + wobble, hair * 0.75)
      o.temp = lerp(o.temp, who.hair.temp, hair * 0.6)
      o.moist = lerp(o.moist, who.skin.moist - (who.params.humidity ?? 0) * 0 + wobble * 0.6, m)
      o.temp = lerp(o.temp, who.skin.temp + wobble * 0.2, m)
      if (who.id === 'bram') {
        const bald = 1 - smoothstep(0.72, 1.1, gap(lon, lat, baldSpot[0], baldSpot[1]) / baldSpot[2] + wobble)
        o.moist = lerp(o.moist, -0.35, bald)
        o.temp = lerp(o.temp, 0.72, bald)
      }
    },
  }
}

/** Keep trees off the eyes, nose and mouth, and pile them up where the hair goes. */
export function planting(who: CastMember): PropMask {
  const f = who.face
  const socket = f.eye.r * Math.sqrt(1 - f.eye.sink ** 2)
  return (x, y, z, kind) => {
    const [lon, lat] = lonLat(x, y, z)
    const ax = Math.abs(lon)
    if (who.id === 'bram' && gap(lon, lat, baldSpot[0], baldSpot[1]) < baldSpot[2] * 1.02) return 0
    if (z > 0) {
      if (gap(ax, lat, f.eye.x, f.eye.y) < socket * 1.5) return 0
      if (Math.hypot(lon, lat - f.nose.y) < f.nose.r * 1.35) return 0
      if (Math.abs(lon) < f.mouth.w * 1.5 && Math.abs(lat - f.mouth.y) < 0.22) return 0
      const m = Math.hypot(lon / f.plate.w, (lat - f.plate.y) / f.plate.h)
      if (m < 0.86) return kind === 'bush' ? 0.05 : 0
      if (m < 1.02) return 0.45
    }
    return lat > who.hair.line ? (kind === 'tree' ? 1.7 : 1) : 1
  }
}
