/** Who has something to say to whom, once they live next door. Plain data, so it can be tested without a screen. */
import type { PlanetId } from '../world/cast.ts'

export type Body = PlanetId | 'sun' | 'marble'
export interface Pair {
  id: string
  who: [Body, Body]
  /** What gets said, in order. */
  lines: string[]
}
const table = `
bram lagoon  y1a y1b
bram honey   y2a y2b
bram frost   y3a y3b
bram rose    y4a y4b
bram mo      y5a y5b y5c
lagoon honey y6a y6b
lagoon frost y7a y7b y7c
lagoon rose  y8a y8b
lagoon mo    y9a y9b
honey frost  y10a y10b
honey rose   y11a y11b
honey mo     y12a y12b y12c
frost rose   y13a y13b y13c
frost mo     y14a y14b y14c
rose mo      y15a y15b y15c
bram sun     y16a
lagoon sun   y17a
honey sun    y18a
frost sun    y19a
rose sun     y20a y20b
mo sun       y21a y21b
frost marble y22a
`
export const pairs: Pair[] = table
  .trim()
  .split('\n')
  .map((row) => {
    const [a, b, ...lines] = row.trim().split(/\s+/)
    return { id: a + '+' + b, who: [a as Body, b as Body], lines }
  })
export const pairOf = (a: string, b: string) =>
  pairs.find((p) => (p.who[0] === a && p.who[1] === b) || (p.who[0] === b && p.who[1] === a)) ?? null
