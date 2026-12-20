import { bakeSurface } from './lightweight'
import * as T from 'three'
import { PlanetView } from './tinyplanet/render/PlanetView'
import { qualitySettings } from './tinyplanet/render/quality'
import { miniature, sunshine, Parts } from './models'
import { landscape, sizeOf, type Landscape } from './terrain'
import { find, type Building, type Colony, type Game } from './sim'
import { tint, type Direction, type Kind } from './catalog'

const V = T.Vector3,
  up = new V(0, 1, 0),
  forward = new V(0, 0, 1)
function track(a: Building, b: Building, land: Landscape, longArc: boolean) {
  const from = new V(...a.at),
    to = new V(...b.at)
  const arc = Math.max(0.01, from.angleTo(to))
  const axis = from.clone().cross(to).normalize()
  if (axis.length() < 0.5) axis.set(1, 0, 0).cross(from).normalize()
  const parts = new Parts(),
    pts: T.Vector3[] = []
  const radians = longArc ? arc - 2 * Math.PI : arc
  const n = Math.ceil(Math.abs(radians) * 23)
  for (let i = 0; i <= n; i++) {
    const dir = from.clone().applyAxisAngle(axis, (i * radians) / n)
    const floor = land.ground(dir.toArray()).radius
    const pos = dir.clone().multiplyScalar(floor + 0.044)
    pts.push(pos)
    if (i > 0) {
      const prev = pts[i - 1]
      parts.rod(0x263855, prev, pos, 0.031, 8)
      for (const side of [-0.028, 0.028]) {
        const offset = axis.clone().multiplyScalar(side).addScaledVector(dir, 0.019)
        parts.rod(longArc ? 0x4effcb : 0xffb320, prev.clone().add(offset), pos.clone().add(offset), 0.0075)
      }
      const top = dir.clone().multiplyScalar(0.03)
      parts.rod(
        0x748591,
        pos.clone().add(top).addScaledVector(axis, -0.022),
        pos.clone().add(top).addScaledVector(axis, 0.022),
        0.005,
      )
      if (i % 3 === 0) parts.rod(0x445470, pos, pos.clone().multiplyScalar(0.92), 0.017)
    }
  }
  return { mesh: parts.mesh(), curve: new T.CatmullRomCurve3(pts) }
}

const freight = new Map<string, T.Mesh>()
for (const [k, v] of Object.entries(tint)) {
  const m = new T.Mesh(
    new T.IcosahedronGeometry(0.026, 1),
    new T.MeshStandardMaterial({ color: v, emissive: v, emissiveIntensity: 0.42, flatShading: true }),
  )
  freight.set(k, m)
}

function face(m: T.Object3D, at: Direction, r: number) {
  const dir = new V(...at)
  m.position.copy(dir).multiplyScalar(r)
  m.quaternion.setFromUnitVectors(up, dir)
  const south = new V(0, -1, 0).projectOnPlane(dir).normalize().applyQuaternion(m.quaternion.clone().invert())
  m.rotateY(Math.atan2(south.x, south.z) + 0.37)
}

function atmosphere() {
  const material = new T.ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.BackSide,
    vertexShader: `varying vec3 wp;
      void main(){wp=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 wp;
      void main(){
        float d=length(cross(cameraPosition,normalize(wp-cameraPosition)));
        float a=exp(-abs(d-1.0)*17.)*(1.-smoothstep(1.17,1.27,d));
        gl_FragColor=vec4(.22,.62,1.,a*.36);
      }`,
  })
  const m = new T.Mesh(new T.SphereGeometry(1.29, 80, 40), material)
  m.renderOrder = 10
  return m
}

export class Globe {
  renderer: T.WebGLRenderer
  scene = new T.Scene()
  camera = new T.PerspectiveCamera(26, 1, 0.05, 30)
  holder = new T.Group()
  factories = new T.Group()
  routes = new Map<string, ReturnType<typeof track>>()
  buildings = new Map<number, T.Group>()
  private rotors: T.Object3D[] = []
  private parcels = new T.Group()
  private haze = atmosphere()
  private orbit = new T.Group()
  private ship = miniature('ship')
  private ring = new T.Mesh(
    new T.TorusGeometry(1, 0.052, 6, 56),
    new T.MeshBasicMaterial({ color: 0xffe98a }),
  )
  private ghost?: T.Group
  private globe!: PlanetView
  private high = false
  private soft = false
  private shadowDirty = true
  private lastLight = 0
  private lastDraw = 0
  private target?: T.Quaternion
  // The planet is much more expensive than the machinery under software
  // WebGL. Cache its lit surface only while the camera is stationary.
  private still = document.createElement('canvas')
  private surfaceMask = new T.Mesh(
    new T.SphereGeometry(1.007, 56, 36),
    new T.MeshBasicMaterial({ colorWrite: false }),
  )
  private stale = true
  private hovering = false
  land!: Landscape
  colony!: Colony
  radius = 0
  center = { x: 0, y: 0 }
  zoom = 1
  battle = false

  constructor(public canvas: HTMLCanvasElement) {
    this.renderer = new T.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    })
    const gl = this.renderer.getContext()
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    this.soft = !!ext && /swiftshader|llvmpipe/i.test(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL))
    this.renderer.setClearColor(0, 0)
    this.renderer.toneMapping = T.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.04
    this.still.id = 'still'
    canvas.before(this.still)
    this.surfaceMask.renderOrder = -10
    this.surfaceMask.visible = false
    this.scene.add(this.holder, this.haze, this.orbit, this.surfaceMask)
    this.holder.add(this.factories, this.parcels, this.ring)
    this.ring.geometry.rotateX(-Math.PI / 2)
    this.ring.visible = false
    sunshine(this.scene)
    this.orbit.rotateZ(0.32)
    this.orbit.rotateX(-0.29)
    const loop = new T.LineLoop(
      new T.BufferGeometry().setFromPoints(
        Array.from({ length: 220 }, (_, i) => {
          const a = (i / 220) * Math.PI * 2
          return new V(Math.cos(a) * 1.71, 0, Math.sin(a) * 1.71)
        }),
      ),
      new T.LineBasicMaterial({ color: 0xb6e5ff, transparent: true, opacity: 0.22, depthWrite: false }),
    )
    this.orbit.add(loop, this.ship)
    this.ship.scale.setScalar(0.061)
  }

  resize() {
    const w = innerWidth,
      h = innerHeight
    const mobile = w < 760 && (w < h || h > 510)
    const top = mobile ? 164 : h < 510 ? 55 : 90
    const bottom = mobile ? 174 : h < 510 ? 74 : 145
    const r = this.battle
      ? Math.min(h * 0.18, w * 0.22)
      : Math.min(w * (mobile ? 0.4 : 0.269), Math.max(95, (h - top - bottom) * 0.401)) * this.zoom
    this.center = { x: w * 0.5, y: this.battle ? h * 0.5 : (h + top - bottom) / 2 }
    this.radius = r
    document.documentElement.style.setProperty('--diameter', r * 2 + 'px')
    document.documentElement.style.setProperty('--center', this.center.y + 'px')
    const side = Math.round(4.25 * r)
    this.canvas.style.width = this.canvas.style.height = side + 'px'
    const density = this.soft ? 1 : Math.min(devicePixelRatio, this.high ? 1.8 : 1.25)
    const pixels = Math.min(this.soft && !this.high ? 1040 : 2600, Math.round(side * density))
    this.renderer.setSize(pixels, pixels, false)
    this.still.style.width = this.still.style.height = side + 'px'
    this.stale = true
    this.camera.position.z = Math.hypot(1, side / (2 * r * Math.tan((13 * Math.PI) / 180)))
    this.camera.updateMatrixWorld()
    this.orbit.visible = !this.battle
    this.shadowDirty = true
  }

  load(c: Colony, quality: Game['quality']) {
    if (this.globe) {
      this.holder.remove(this.globe.root)
      this.globe.dispose()
    }
    this.colony = c
    this.land = landscape(c)
    const { props, p, rotation, terrain, heightScale } = this.land
    this.high = quality === 'high' || (quality === 'auto' && !this.soft && innerWidth > 720)
    const globe = (this.globe = new PlanetView(qualitySettings(this.high ? 'high' : 'low').defines))
    globe.setTerrain(terrain, heightScale, false)
    globe.applyParams(p)
    globe.setProps(props)
    if (!this.high) bakeSurface(globe, this.land)
    globe.root.quaternion.copy(rotation)
    globe.uniforms.uAmbient.value.add(new T.Color(0.07, 0.077, 0.15))
    globe.shadowReach = 1.4
    this.holder.add(globe.root)
    this.home(true)
    this.resize()
    this.rebuild()
  }

  rebuild() {
    for (const t of this.routes.values()) t.mesh.geometry.dispose()
    this.factories.clear()
    this.routes.clear()
    for (const group of this.buildings.values()) {
      const trim = group.getObjectByName('level') as T.Mesh | undefined
      trim?.geometry.dispose()
    }
    this.buildings.clear()
    this.rotors = []
    this.highlight()
    const sites = this.colony.sites
    for (const set of this.land.props.sets) {
      for (let i = 0; i < set.count; i++) {
        const p = new V()
          .fromArray(set.positions, i * 3)
          .applyQuaternion(this.land.rotation)
          .normalize()
        const hide = sites.some((b) => p.dot(new V(...b.at)) > Math.cos(sizeOf(b.kind) + 0.019))
        this.globe.setPropScale(set.kind, i, hide ? 0 : 1)
      }
    }
    for (const site of sites) {
      const group = miniature(site.kind)
      const at = site.at
      face(group, at, this.land.ground(at).radius)
      if (site.kind === 'wind') {
        const normal = new V(...at)
        const right = normal.clone().cross(forward)
        if (right.lengthSq() > 0.001) {
          right.normalize()
          group.quaternion.setFromRotationMatrix(
            new T.Matrix4().makeBasis(right, normal, right.clone().cross(normal)),
          )
        }
      }
      group.scale.setScalar(sizeOf(site.kind))
      if (site.level > 1) {
        const badges = new Parts()
        for (let i = 1; i < site.level; i++) {
          const a = (i * 2 * Math.PI) / (site.level - 1)
          badges.ball(0xffe26b, [0.93 * Math.sin(a), 0.28, 0.93 * Math.cos(a)], 0.108)
        }
        const trim = badges.mesh()
        trim.name = 'level'
        group.add(trim)
      }
      this.buildings.set(site.id, group)
      const blade = group.getObjectByName('rotor')
      if (blade) this.rotors.push(blade)
      this.factories.add(group)
    }
    this.updateTracks()
    this.stale = true
    this.shadowDirty = true
  }
  // Keep old routes until the last in-flight parcel reaches its destination.
  private updateTracks() {
    const { sites, cargo } = this.colony
    const needed = new Set<string>()
    function pair(a: number, b: number, longArc = false) {
      needed.add(a + ':' + b + ':' + Number(longArc))
    }
    for (const b of sites) if (!['wind', 'hub'].includes(b.kind)) pair(b.id, b.target, b.longArc)
    for (const p of cargo) pair(p.from, p.to, p.longArc)
    for (const [key, t] of this.routes)
      if (!needed.has(key)) {
        this.factories.remove(t.mesh)
        t.mesh.geometry.dispose()
        this.routes.delete(key)
      }
    for (const key of needed)
      if (!this.routes.has(key)) {
        const [a, b, long] = key.split(':').map(Number)
        const link = track(find(this.colony, a)!, find(this.colony, b)!, this.land, !!long)
        this.factories.add(link.mesh)
        this.routes.set(key, link)
        this.shadowDirty = true
      }
  }

  home(instant = false) {
    this.target = new T.Quaternion()
    if (instant) this.holder.quaternion.identity()
  }
  focus(at: Direction) {
    this.target = new T.Quaternion().setFromUnitVectors(new V(...at), forward)
  }
  rotate(dx: number, dy: number) {
    this.target = undefined
    const rotation = new T.Quaternion().setFromEuler(new T.Euler(dy / this.radius, dx / this.radius, 0))
    this.holder.quaternion.premultiply(rotation).normalize()
    this.stale = true
    this.shadowDirty = true
  }
  screen(at: Direction, extra: number) {
    const dir = new V(...at).applyQuaternion(this.holder.quaternion)
    if (dir.z < 0.07) return null
    const ndc = dir.multiplyScalar(this.land.ground(at).radius + extra).project(this.camera)
    const side = parseFloat(this.canvas.style.width)
    return { x: this.center.x + (ndc.x * side) / 2, y: this.center.y - (ndc.y * side) / 2 }
  }
  pick(x: number, y: number) {
    const side = parseFloat(this.canvas.style.width)
    const ray = new T.Raycaster()
    ray.setFromCamera(
      new T.Vector2(((x - this.center.x) * 2) / side, ((this.center.y - y) * 2) / side),
      this.camera,
    )
    ray.ray.applyMatrix4(this.holder.matrixWorld.clone().invert())
    const point = ray.ray.intersectSphere(new T.Sphere(new V(), 1.012), new V())
    const mouse = new T.Vector2(x, y)
    let building: Building | undefined
    let best = Infinity
    for (const site of this.colony.sites) {
      const projected = this.screen(site.at, sizeOf(site.kind))
      if (!projected) continue
      const d = new T.Vector2(projected.x, projected.y).distanceTo(mouse)
      if (d < best && d < Math.max(18, sizeOf(site.kind) * this.radius * 1.52)) {
        building = site
        best = d
      }
    }
    return { at: point?.normalize().toArray(), building }
  }
  highlight(at?: Direction, kind?: Kind, error = false) {
    this.ring.visible = !!at
    this.hovering = !!kind
    if (this.ghost && this.ghost.name !== kind) {
      this.holder.remove(this.ghost)
      this.ghost = undefined
    }
    if (!at) return
    const r = this.land.ground(at).radius
    face(this.ring, at, r + 0.039)
    this.ring.material.color.setHex(error ? 0xff594e : kind ? 0x5effbb : 0xffdb60)
    this.ring.scale.setScalar(0.137)
    if (kind && !error) {
      if (!this.ghost) {
        this.ghost = miniature(kind)
        this.ghost.name = kind
        this.ghost.scale.setScalar(sizeOf(kind))
        this.holder.add(this.ghost)
      }
      face(this.ghost, at, r)
    } else if (this.ghost) {
      this.holder.remove(this.ghost)
      this.ghost = undefined
    }
  }

  draw(t: number, dt: number, partial = 0) {
    if (this.target) {
      this.stale = true
      this.holder.quaternion.slerp(this.target, 1 - Math.exp(-dt * 9))
      if (this.holder.quaternion.angleTo(this.target) < 0.002) {
        this.holder.quaternion.copy(this.target)
        this.target = undefined
      }
      this.shadowDirty = true
    }
    if (
      this.soft &&
      !this.stale &&
      !this.shadowDirty &&
      !this.hovering &&
      t - this.lastDraw < (this.battle ? 1000 : this.high ? 2 : 0.075)
    )
      return
    this.lastDraw = t
    this.updateTracks()
    this.parcels.clear()
    for (const p of this.colony.cargo) {
      const curve = this.routes.get(p.from + ':' + p.to + ':' + Number(!!p.longArc))!.curve
      const m = freight.get(p.item)!.clone()
      const along = Math.min(1, p.t + partial / p.duration)
      m.position.copy(curve.getPoint(along)).multiplyScalar(1.052)
      if (p.longArc) {
        const second = m.clone()
        second.position.copy(curve.getPoint(Math.max(0, along - 0.012))).multiplyScalar(1.052)
        this.parcels.add(second)
      }
      this.parcels.add(m)
    }
    for (const rotor of this.rotors) rotor.rotation.z = -t * 1.7
    const a = 2.87 + t * 0.092
    this.ship.position.set(Math.cos(a) * 1.71, 0, Math.sin(a) * 1.71)
    this.ship.rotation.set(0, -a, 0.2)
    if (!this.soft || this.stale || this.high) this.globe.update(t, dt)
    if (this.shadowDirty || t - this.lastLight > 0.085) {
      this.globe.renderShadows(this.renderer, this.scene)
      this.lastLight = t
      this.shadowDirty = false
    }
    if (this.soft && !this.high) this.renderCached()
    else {
      this.stale = false
      this.still.hidden = true
      this.renderer.render(this.scene, this.camera)
    }
  }

  private renderCached() {
    this.still.hidden = false
    const base = this.globe.root
    if (this.stale) {
      const layers = [this.factories, this.parcels, this.orbit, this.ring]
      if (this.ghost) layers.push(this.ghost)
      const visibility = layers.map((layer) => layer.visible)
      layers.forEach((layer) => (layer.visible = false))
      this.renderer.render(this.scene, this.camera)
      this.still.width = this.canvas.width
      this.still.height = this.canvas.height
      this.still.getContext('2d')!.drawImage(this.canvas, 0, 0)
      layers.forEach((layer, i) => (layer.visible = visibility[i]))
      this.stale = false
    }
    base.visible = this.haze.visible = false
    this.surfaceMask.visible = true
    this.renderer.render(this.scene, this.camera)
    this.surfaceMask.visible = false
    base.visible = this.haze.visible = true
  }
}
