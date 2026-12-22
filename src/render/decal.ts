/** Paint on the ground: a small picture that follows the hills. */
import * as T from 'three'
import type { Living } from './living'

export function decal(
  p: { living: Living },
  dir: T.Vector3,
  radius: number,
  draw: (c: CanvasRenderingContext2D, n: number) => void,
  lift = 0.006,
) {
  const n = 256,
    canvas = document.createElement('canvas')
  canvas.width = canvas.height = n
  draw(canvas.getContext('2d')!, n)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const grid = 22
  const g = new T.PlaneGeometry(2, 2, grid, grid)
  const at = g.getAttribute('position')
  const right = new T.Vector3().crossVectors(new T.Vector3(0, 1, 0), dir).normalize(),
    up = new T.Vector3().crossVectors(dir, right)
  const v = new T.Vector3()
  for (let i = 0; i < at.count; i++) {
    v.copy(dir)
      .addScaledVector(right, at.getX(i) * radius)
      .addScaledVector(up, at.getY(i) * radius)
      .normalize()
    v.multiplyScalar(p.living.topAt(v) + lift)
    at.setXYZ(i, v.x, v.y, v.z)
  }
  g.computeVertexNormals()
  const u = p.living.view.uniforms
  const m = new T.ShaderMaterial({
    name: 'Decal',
    uniforms: { uMap: { value: map }, uSunDir: u.uSunDir, uPlanetCenter: u.uPlanetCenter },
    vertexShader:
      'varying vec2 vUv; varying vec3 vN; varying vec3 vP; void main(){ vUv = uv; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap; uniform vec3 uSunDir, uPlanetCenter; varying vec2 vUv; varying vec3 vN; varying vec3 vP;
      void main() {
        vec4 c = texture2D(uMap, vUv);
        if (c.a < 0.03) discard;
        float day = smoothstep(-0.1, 0.25, dot(normalize(vP - uPlanetCenter), uSunDir));
        float l = max(dot(normalize(vN), uSunDir), 0.0) * 0.95 * day + 0.22;
        gl_FragColor = vec4(c.rgb * l, c.a);
      }`,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  })
  const mesh = new T.Mesh(g, m)
  mesh.renderOrder = 2
  return mesh
}
