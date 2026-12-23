/** A little photo studio: portraits of anything, for the field guide, cards and badges. */
import * as T from 'three'
import { createSharedUniforms } from '../tinyplanet/render/PlanetView'
import type { QualityDefines } from '../tinyplanet/render/quality'
import { items } from '../play/catalog'
import { geometryOf, modelled } from '../play/models'
import { toyMaterial, type Toy } from './toy'

const plain: QualityDefines = {
  SUN_STEPS: 1,
  CLOUD_OCTAVES: 1,
  SHADOW_OCTAVES: 1,
  CLOUD_SHADOWS: 0,
  SUN_SHADOWS: 0,
}

/** Even, flattering light from the upper left, with no planet in the way. */
export function studioLight() {
  const u = createSharedUniforms()
  u.uPlanetCenter.value.set(0, -400, 0)
  u.uPlanetRadius.value = 400
  u.uAtmoOn.value = 0
  u.uHasOcean.value = 0
  u.uCloudOpacity.value = 0
  u.uCloudShadow.value = 0
  u.uSunDir.value.set(-0.45, 0.62, 0.64).normalize()
  u.uSunColor.value.setRGB(2.5, 2.35, 2.1)
  u.uSkyLight.value.setRGB(0.42, 0.5, 0.66)
  u.uAmbient.value.setRGB(0.09, 0.09, 0.13)
  return u
}

export class Studio {
  readonly renderer: T.WebGLRenderer
  readonly scene = new T.Scene()
  readonly camera = new T.PerspectiveCamera(24, 1, 0.1, 30)
  readonly light = studioLight()
  readonly toy: Toy
  readonly mesh: T.Mesh<T.BufferGeometry, Toy>
  private cache = new Map<string, string>()

  constructor(readonly size = 256) {
    this.renderer = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true })
    this.renderer.setPixelRatio(1)
    this.renderer.setSize(size, size, false)
    this.renderer.setClearColor(0, 0)
    this.renderer.toneMapping = T.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 0.95
    this.toy = toyMaterial(this.light, plain, { doubleSide: true, name: 'Portrait' })
    this.mesh = new T.Mesh(new T.BufferGeometry(), this.toy)
    this.mesh.frustumCulled = false
    this.scene.add(this.mesh)
  }

  /** Draw one thing filling the frame. The picture is on `renderer.domElement` until the next call. */
  pose(g: T.BufferGeometry, yaw = -0.42, pitch = 0.2) {
    this.mesh.geometry = g
    const b = g.boundingBox!
    const c = b.getCenter(new T.Vector3())
    const r = Math.max(0.5, b.getSize(new T.Vector3()).length() * 0.46)
    const d = (r / Math.sin((this.camera.fov * Math.PI) / 360)) * 1.02
    this.camera.position
      .set(Math.sin(-yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
      .multiplyScalar(d)
      .add(c)
    this.camera.lookAt(c)
    this.renderer.render(this.scene, this.camera)
    return this.renderer.domElement
  }
  /** Everybody's portrait. */
  *album() {
    for (const id of Object.keys(items)) if (modelled(id)) yield void this.portrait(id)
  }
  /** Picture of a catalogue entry as a data address. */
  portrait(id: string) {
    let url = this.cache.get(id)
    if (!url) {
      this.pose(geometryOf(id))
      url = this.renderer.domElement.toDataURL('image/webp', 0.9)
      this.cache.set(id, url)
    }
    return url
  }
}
