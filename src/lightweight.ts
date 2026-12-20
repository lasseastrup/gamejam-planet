import * as T from 'three'
import { colorContext, terrainAlbedo, waterColor } from './tinyplanet/planet/colors'
import type { PlanetView } from './tinyplanet/render/PlanetView'
import type { Landscape } from './terrain'

// On software WebGL, move the climate lookup to load time. Retain the same
// height field, prop instances, animation, lighting direction and hit testing.
export function bakeSurface(world: PlanetView, land: Landscape) {
  const mesh = land.terrain.mesh
  const p = land.p
  const ctx = colorContext(p),
    color: number[] = [],
    water: number[] = []
  const rgb = new Float32Array(mesh.positions.length)
  const pos = new T.Vector3(),
    normal = new T.Vector3()
  const geo = world.terrain.geometry
  const coords = geo.getAttribute('position'),
    normals = geo.getAttribute('normal')
  for (let i = 0; i < mesh.ao.length; i++) {
    pos.fromArray(mesh.positions, i * 3).normalize()
    normal.fromArray(mesh.normals, i * 3)
    const h = mesh.data[i * 4]
    terrainAlbedo(
      ctx,
      h,
      mesh.data[i * 4 + 1],
      mesh.data[i * 4 + 2],
      mesh.data[i * 4 + 3],
      1 - pos.dot(normal),
      color,
    )
    const depth = p.seaLevel - h
    if (depth > 0) {
      waterColor(p, depth, water)
      for (let j = 0; j < 3; j++) color[j] = T.MathUtils.lerp(color[j], water[j], Math.max(0.7, water[3]))
      normal.copy(pos)
      pos.multiplyScalar(1 + land.heightScale * p.seaLevel)
      coords.setXYZ(i, pos.x, pos.y, pos.z)
      normals.setXYZ(i, normal.x, normal.y, normal.z)
    }
    for (let j = 0; j < 3; j++) rgb[3 * i + j] = color[j] * mesh.ao[i]
  }
  geo.setAttribute('baked', new T.BufferAttribute(rgb, 3))
  world.ocean.visible = false
  const mat = world.terrain.material as T.ShaderMaterial
  mat.vertexShader = `
    attribute vec3 baked;
    attribute vec4 aData;
    varying vec3 albedo;
    varying vec3 N;
    varying float h;
    void main(){
      albedo=baked;
      h=aData.x;
      // Keep normals and the sun in world space while the camera orbits.
      N=mat3(modelMatrix)*normal;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`
  mat.fragmentShader = `
    uniform vec3 uSunDir;
    uniform float uSeaLevel;
    varying vec3 N;
    varying vec3 albedo;
    varying float h;
    void main(){
      vec3 n=normalize(N);
      float s=dot(n,uSunDir);
      vec3 night=vec3(.16,.27,.53)*(.68+.84*max(0.,-s));
      vec3 fill=mix(night,vec3(.17,.22,.33),smoothstep(-.18,.3,s));
      vec3 col=albedo*(fill+max(0.,s)*vec3(1.7,1.52,1.28));
      if(h<uSeaLevel){
        if(s>0.) col+=pow(max(0.,dot(n,normalize(normalize(cameraPosition)+uSunDir))),90.)*.31;
        col+=vec3(.22,.3,.28)*(1.-smoothstep(.0,.034,uSeaLevel-h));
      }
      gl_FragColor=vec4(col,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
}
