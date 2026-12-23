// Workbench: the toys without the story. Everything is reachable from the console as `g`.
import { Game } from '../src/game'
import { readSave } from '../src/core/save'
import { choose } from '../src/render/choose'
import type { PlanetId } from '../src/world/cast'

const q = new URLSearchParams(location.search)
const g = new Game(document.querySelector('canvas')!, choose(readSave(), null, q.get('tier')), Number(q.get('sky') ?? 512))
g.save.things = {}
g.save.taken = {}
for (const id of (q.get('worlds') ?? 'bram').split(',') as PlanetId[]) await g.bring(id)
g.rig.overview = true
g.power = 3
;(window as never as { g: Game; ready: boolean }).g = g
;(window as never as { ready: boolean }).ready = true
document.title = 'ready'
if (!q.has('still')) requestAnimationFrame(g.loop)
