/** Get a world made, off to one side if the browser allows it. */
import type { WorldData } from './generate'
import type { HeadId } from './cast'
import type { Tier } from '../render/tiers'
import { adoptLocator } from '../tinyplanet/planet/props'

let worker: Worker | null | undefined
const waiting = new Map<HeadId, (w: WorldData | null) => void>()

function start() {
  if (worker !== undefined) return worker
  try {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e: MessageEvent<WorldData>) => {
      const id = e.data.id
      waiting.get(id)?.(e.data)
      waiting.delete(id)
    }
    worker.onerror = () => {
      // No workers here (some sandboxes). Everybody still waiting gets made the slow way.
      worker?.terminate()
      worker = null
      for (const f of waiting.values()) f(null)
      waiting.clear()
    }
  } catch {
    worker = null
  }
  return worker
}

/** Whether worlds are made somewhere they are not in anybody's way. */
export const aside = () => !!start()

export async function loadWorld(id: HeadId, tier: Tier): Promise<WorldData> {
  // The smallest world does not need as many triangles, and nothing grows on the sun.
  const k = id === 'mo' || id === 'aurora' ? 0.7 : 1
  const bare = id === 'mo' || id === 'aurora'
  const order = {
    id,
    frequency: Math.round(tier.frequency * k),
    props: Math.round(tier.props * k),
    grass: bare ? 0 : tier.grass,
  }
  const w = start()
  if (w) {
    const made = await new Promise<WorldData | null>((done) => {
      waiting.set(id, done)
      w.postMessage(order)
    })
    if (made) {
      adoptLocator(made.terrain.mesh, made.grid)
      return made
    }
  }
  await new Promise((r) => setTimeout(r, 0))
  const { generateWorld } = await import('./generate')
  return generateWorld(order.id, order.frequency, order.props, order.grass)
}
