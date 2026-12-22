import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { PlanetView } from './tinyplanet/render/PlanetView'
import { buildIcosphere } from './tinyplanet/planet/icosphere'

// Sample the actual terrain vertices on a sparser geodesic grid. The full
// mesh remains authoritative for coastlines, collision and construction.
// The two topologies are shared across seeds and only need matching once.
const samples = new Map<number, Uint32Array>()
function subsample(freq: number) {
  const coarse = Math.round(freq / 3)
  const cached = samples.get(freq)
  if (cached) return cached
  const fine = buildIcosphere(freq),
    low = buildIcosphere(coarse)
  const lookup = new Uint32Array(low.vertexCount)
  // Rows of each triangular face contain 2*(f-j)-1 triangles. Their first
  // vertices identify each site, including the shared seam vertices.
  const vertex = (f: number, indices: Uint32Array, face: number, i: number, j: number) => {
    const row = Math.min(f - 1, j)
    const col = Math.min(f - row - 1, i)
    const offset = face * f * f + row * (2 * f - row) + 2 * col
    return indices[offset * 3 + (row < j ? 2 : col < i ? 1 : 0)]
  }
  for (let face = 0; face < 20; face++) {
    for (let j = 0; j <= coarse; j++)
      for (let i = 0; i + j <= coarse; i++) {
        const a = Math.round((i * freq) / coarse)
        const b = Math.min(freq - a, Math.round((j * freq) / coarse))
        lookup[vertex(coarse, low.indices, face, i, j)] = vertex(freq, fine.indices, face, a, b)
      }
  }
  samples.set(freq, lookup)
  return lookup
}

function distantTerrain(full: T.BufferGeometry, frequency: number) {
  const map = subsample(frequency)
  const geo = new T.BufferGeometry()
  for (const [name, attr] of Object.entries(full.attributes)) {
    const size = attr.itemSize
    const values = new Float32Array(map.length * size)
    for (let i = 0; i < map.length; i++)
      for (let j = 0; j < size; j++) values[i * size + j] = attr.array[map[i] * size + j]
    geo.setAttribute(name, new T.BufferAttribute(values, size))
  }
  geo.setIndex(new T.BufferAttribute(buildIcosphere(Math.round(frequency / 3)).indices, 1))
  return geo
}

// At system scale, light the small silhouettes at their vertices. This
// keeps a few-pixel tree from doing the full atmospheric lookup per pixel.
function distantMaterial(world: PlanetView) {
  return new T.ShaderMaterial({
    uniforms: { sun: world.uniforms.uSunDir },
    vertexShader: `
    uniform vec3 sun;
    varying vec3 color;
    attribute float aPart;
    attribute vec3 aTint2;
    void main() {
      mat4 transform=modelMatrix*instanceMatrix;
      vec4 world=transform*vec4(position,1.);
      vec3 n=normalize(mat3(transform)*normal);
      float day=smoothstep(-.15,.22,dot(normalize(world.xyz),sun));
      float diffuse=max(0.,dot(n,sun));
      vec3 fill=mix(vec3(.1,.17,.34),vec3(.27,.34,.45),day);
      vec3 base=mix(instanceColor,aTint2,aPart);
      color=base*(fill+day*diffuse*vec3(1.7,1.52,1.28));
      gl_Position=projectionMatrix*viewMatrix*world;
    }`,
    fragmentShader: `
     varying vec3 color;
     void main(){
       gl_FragColor=vec4(color,1.);
       #include <tonemapping_fragment>
       #include <colorspace_fragment>
     }`,
  })
}

// Preserve each instance's original transform, tint and cloud motion.
function silhouette(mesh: T.InstancedMesh) {
  const puff = mesh.name === 'CloudPuffs'
  let parts: T.BufferGeometry[]
  if (puff)
    parts = [
      new T.IcosahedronGeometry(1).scale(0.52, 0.34, 0.45),
      new T.IcosahedronGeometry(1).scale(0.39, 0.23, 0.32).translate(0.38, -0.045, 0.04),
      new T.IcosahedronGeometry(1).scale(0.36, 0.22, 0.33).translate(-0.38, -0.05, -0.05),
    ]
  else if (/house|tower/.test(mesh.name))
    parts = [
      new T.BoxGeometry(0.83, 0.64, 0.78).toNonIndexed().translate(0, 0.27, 0),
      new T.ConeGeometry(0.76, 0.55, 4)
        .toNonIndexed()
        .rotateY(Math.PI / 4)
        .translate(0, 0.84, 0),
    ]
  else if (mesh.name.includes('conifer'))
    parts = [new T.ConeGeometry(0.38, 1.22, 5).toNonIndexed().translate(0, 0.61, 0)]
  else if (/rock|bush/.test(mesh.name))
    parts = [new T.OctahedronGeometry(0.44).scale(1, 0.68, 1).translate(0, 0.1, 0)]
  else parts = [new T.IcosahedronGeometry(1).scale(0.41, 0.54, 0.41).translate(0, 0.6, 0)]
  const geo = mergeGeometries(parts)
  const count = geo.attributes.position.count
  const part = new Float32Array(count)
  if (!puff && parts.length > 1) part.fill(1, 0, parts[0].attributes.position.count)
  geo.setAttribute('aPart', new T.BufferAttribute(part, 1))
  geo.setAttribute('aTint2', puff ? mesh.instanceColor! : mesh.geometry.getAttribute('aTint2'))
  return geo
}

export class DistanceDetail {
  private entries: {
    mesh: T.Mesh
    full: T.BufferGeometry
    small: T.BufferGeometry
    material: T.Mesh['material']
  }[] = []
  private material: T.ShaderMaterial
  private shadows: T.Object3D[]
  private distant = false
  constructor(world: PlanetView, simplifyTerrain: boolean) {
    this.material = distantMaterial(world)
    this.shadows = world.spin.children.filter((obj) => obj.visible && obj.name.startsWith('PropShadows_'))
    const add = (mesh: T.Mesh, small: T.BufferGeometry) =>
      this.entries.push({ mesh, small, full: mesh.geometry, material: mesh.material })
    for (const mesh of world.propMeshList) add(mesh, silhouette(mesh))
    if (world.puffMesh) add(world.puffMesh, silhouette(world.puffMesh))
    if (simplifyTerrain) {
      const surface = distantTerrain(world.terrain.geometry, world.terrainInfo!.frequency)
      add(world.terrain, surface)
      if (world.ocean.visible) add(world.ocean, surface)
    }
  }
  set(distant: boolean) {
    if (this.distant === distant) return false
    this.distant = distant
    for (const shadow of this.shadows) shadow.visible = !distant
    for (const { mesh, full, small, material } of this.entries) {
      mesh.geometry = distant ? small : full
      if (mesh instanceof T.InstancedMesh) mesh.material = distant ? this.material : material
    }
    return true
  }
  dispose() {
    this.set(false)
    this.material.dispose()
    for (const entry of this.entries) entry.small.dispose()
  }
}
