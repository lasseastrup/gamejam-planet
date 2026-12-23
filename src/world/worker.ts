import { generateWorld, type WorldData } from './generate.ts'
import type { HeadId } from './cast.ts'

export interface Order {
  id: HeadId
  frequency: number
  props: number
  grass: number
}
self.onmessage = ({ data }: MessageEvent<Order>) => {
  const world: WorldData = generateWorld(data.id, data.frequency, data.props, data.grass)
  const m = world.terrain.mesh
  const transfer: Transferable[] = [
    m.positions.buffer,
    m.normals.buffer,
    m.data.buffer,
    m.ao.buffer,
    world.turf.position.buffer,
    world.turf.normal.buffer,
    world.turf.colour.buffer,
    world.grid.start.buffer,
    world.grid.items.buffer,
  ]
  if (m.indices) transfer.push(m.indices.buffer)
  ;(self as unknown as Worker).postMessage(world, transfer)
}
