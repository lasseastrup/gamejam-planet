import { generateWorld, type WorldData } from './generate'
import { surfaceColors } from './lightweight'

// The generator gives each mesh its own index buffer. Transfer the
// complete mesh to the renderer without copying it between threads.
self.onmessage = ({ data: { id, climate, seed, bake } }) => {
  const world: WorldData = generateWorld({ climate, seed })
  const { positions, normals, data, ao, indices } = world.terrain.mesh
  const transfer = [positions.buffer, normals.buffer, data.buffer, ao.buffer]
  if (indices) transfer.push(indices.buffer)
  if (bake) {
    world.baked = surfaceColors(world)
    transfer.push(world.baked.buffer)
  }
  self.postMessage({ id, world }, { transfer })
}
