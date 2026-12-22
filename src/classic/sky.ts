import * as T from 'three'
import { Simplex3 } from './tinyplanet/core/noise'
import { Rng } from './tinyplanet/core/rng'

type Context = CanvasRenderingContext2D

export function halo(ctx: Context, x: number, y: number, radius: number, color: string) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius)
  gradient.addColorStop(0, color)
  gradient.addColorStop(1, 'transparent')
  ctx.fillStyle = gradient
  ctx.fillRect(x - radius, y - radius, 2 * radius, 2 * radius)
}

export function glint(ctx: Context, x: number, y: number, size: number, color: string) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(x, y - size)
  for (const [dx, dy] of [
    [0.66, 0],
    [0, 1],
    [-0.66, 0],
    [0, -1],
  ]) {
    ctx.quadraticCurveTo(x, y, x + dx * size, y + dy * size)
  }
  ctx.fill()
}

// Bake the dust once on the celestial sphere. Sampling 3D noise by direction
// keeps the nebula continuous at the longitude seam and over both poles.
function nebula() {
  const width = 1024,
    height = width / 2
  const pixels = new Uint8ClampedArray(width * height * 4)
  const noise = new Simplex3(new Rng(119).next)
  const gaussian = (v: number) => Math.exp(-v * v)
  for (let row = 0, k = 0; row < height; row++) {
    const lat = ((row + 0.5) / height - 0.5) * Math.PI
    const y = Math.sin(lat),
      radius = Math.cos(lat)
    for (let col = 0; col < width; col++) {
      const lon = ((col + 0.5) / width) * Math.PI * 2
      const x = -radius * Math.cos(lon),
        z = radius * Math.sin(lon)
      const n = noise.fbm(x * 2.8, y * 2.8, z * 2.8, 6, 2.08, 0.61)
      const mist = noise.fbm(x * 5 + n, y * 5 + n, z * 5 + n, 5)
      const band = y - 0.54 * x + 0.08 * z + n * 0.37
      const cloud = Math.max(0, 0.56 + n * 0.68 + mist * 1.05)
      const light = gaussian(band * 3.4) * cloud + gaussian(band * 1.85) * 0.28
      const blue = gaussian((x + 0.16) * 1.8) * light
      const purple = (gaussian((x - 0.62) * 2.2) + 0.54 * gaussian((x + 0.71) * 3)) * light
      pixels[k++] = 8 + blue * 10 + purple * 59 + 5 * n
      pixels[k++] = 13 + blue * 39 + purple * 16 + 6 * n
      pixels[k++] = 37 + blue * 78 + purple * 80 + 14 * n
      pixels[k++] = 255
    }
  }
  const map = new T.DataTexture(new Uint8Array(pixels.buffer), width, height)
  map.wrapS = T.RepeatWrapping
  map.magFilter = map.minFilter = T.LinearFilter
  map.colorSpace = T.SRGBColorSpace
  map.needsUpdate = true
  return new T.Mesh(new T.SphereGeometry(20, 80, 40), new T.MeshBasicMaterial({ map, side: T.BackSide }))
}

function stars() {
  const rng = new Rng(125)
  const count = 21000
  const positions = new Float32Array(count * 3)
  const brightness = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    positions.set(rng.unitVector(), 3 * i)
    brightness[i] = rng.next()
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(positions, 3))
  geometry.setAttribute('magnitude', new T.BufferAttribute(brightness, 1))
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { scale: { value: 1 } },
    vertexShader: `
      attribute float magnitude;
      uniform float scale;
      varying float light;
      void main() {
        light = magnitude;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
        gl_PointSize = scale * (light > .994 ? 18. : 2.5 + 6. * pow(light,6.));
      }`,
    fragmentShader: `
      varying float light;
      void main() {
        vec2 v = abs(gl_PointCoord - .5);
        float d = dot(v,v);
        float glow = exp(-d * 68.) + .12 * exp(-d * 14.);
        if (light > .994) {
          glow += max(0.,1. - sqrt(v.x * 2.9) - sqrt(v.y * 1.9)) * 3.;
        }
        vec3 color = mix(vec3(.48,.71,1.),vec3(1.,.94,.83),fract(light*37.));
        gl_FragColor = vec4(color, glow * (.25 + light * .69));
      }`,
  })
  return new T.Points(geometry, material)
}

// The sky spans the whole window, beyond the square planet canvas. Like a
// distant skybox it follows camera orientation only, never the dolly distance.
export class OrbitSky {
  private renderer: T.WebGLRenderer
  private scene = new T.Scene()
  private camera = new T.PerspectiveCamera(60, 1, 0.1, 25)
  private stars = stars()
  private dirty = true

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new T.WebGLRenderer({ canvas })
    this.scene.add(nebula(), this.stars)
    this.resize()
  }

  resize() {
    const w = innerWidth,
      h = innerHeight
    const density = Math.min(1.75, devicePixelRatio, 2560 / Math.max(w, h))
    this.renderer.setSize(w * density, h * density, false)
    this.stars.material.uniforms.scale.value = density * Math.min(1.4, Math.max(0.8, Math.sqrt(w * h) / 1000))
    this.camera.aspect = w / h
    this.camera.fov = T.MathUtils.radToDeg(2 * Math.atan(0.57 * Math.sqrt(h / w)))
    this.camera.updateProjectionMatrix()
    this.dirty = true
  }

  draw(orientation: T.Quaternion) {
    if (!this.dirty && this.camera.quaternion.equals(orientation)) return
    this.camera.quaternion.copy(orientation)
    this.renderer.render(this.scene, this.camera)
    this.dirty = false
  }
}
