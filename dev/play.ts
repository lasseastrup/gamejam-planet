// Workbench: the toys without the story. Everything is reachable from the console as `g`.
import { Game } from '../src/game'
import type { TierName } from '../src/render/tiers'
import type { PlanetId } from '../src/world/cast'

const q = new URLSearchParams(location.search)
const g = new Game(document.querySelector('canvas')!, { tier: (q.get('tier') ?? undefined) as TierName | undefined, sky: Number(q.get('sky') ?? 512) })
g.save.things = {}
g.save.taken = {}
for (const id of (q.get('worlds') ?? 'bram').split(',') as PlanetId[]) await g.bring(id)
g.rig.overview = true
g.power = 3
;(window as never as { g: Game; ready: boolean }).g = g
;(window as never as { ready: boolean }).ready = true
document.title = 'ready'
if (!q.has('still')) requestAnimationFrame(g.loop)
