import type { Lot } from './construction'
import { beltPath } from './belts'
import type { WorldData } from './generate'
import { Saucer } from './saucer'
import { Garden } from './garden'
import { DistanceDetail } from './distance'
import { OrbitCamera } from './orbit'
import { bakeSurface } from './lightweight'
import * as T from 'three'
import { PlanetView } from './tinyplanet/render/PlanetView'
import { qualitySettings } from './tinyplanet/render/quality'
import { miniature, sunshine, Parts } from './models'
import { landscape, sizeOf, type Landscape } from './terrain'
import { segments, parcelSegments, distance, type Segment, type Tap, type Junction } from './network'
import { type Building, type Colony, type Game } from './sim'
import { tint, type Direction, type Kind } from './catalog'

const V = T.Vector3,
  up = new V(0, 1, 0),
  forward = new V(0, 0, 1)
const strokeKeys = new WeakMap<Direction[], string>()
function routeKey(from: number, to: number, long = false, bends?: Direction[]) {
  const pair = from + ':' + to
  if (long) return pair + ':long'
  if (!bends?.length) return pair
  // Equal traces may be separate arrays after restoring a save.
  let id = strokeKeys.get(bends)
  if (!id) {
    id = JSON.stringify(bends)
    strokeKeys.set(bends, id)
  }
  return pair + ':' + id
}

function path(from: Direction, to: Direction, land: Landscape, bends?: Direction[], long = false) {
  return beltPath(from, to, bends, long).map((dir) => {
    const floor = land.ground(dir.toArray()).radius
    return dir.multiplyScalar(floor + 0.013)
  })
}

function track(a: Direction, b: Direction, land: Landscape, bends?: Direction[], longArc = false) {
  const points = path(a, b, land, bends, longArc)
  // Recompute the lateral direction along the stroke, sharing each rail joint
  // across neighboring segments so tight bends don't leave gaps.
  const sides = points.map((point, i) => {
    const prev = points[i - 1] ?? point,
      next = points[i + 1] ?? point
    return point.clone().cross(next.clone().sub(prev)).normalize()
  })
  const parts = new Parts()
  const rail = longArc ? 0x4effcb : 0xffc333
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1],
      pos = points[i],
      axis = sides[i]
    parts.rod(0x243450, prev, pos, 0.0068, 6)
    for (const edge of [-0.006, 0.006]) {
      parts.rod(
        rail,
        prev
          .clone()
          .multiplyScalar(1.005)
          .addScaledVector(sides[i - 1], edge),
        pos.clone().multiplyScalar(1.005).addScaledVector(axis, edge),
        0.0024,
        5,
      )
    }
    const top = pos.clone().multiplyScalar(1.006)
    parts.rod(
      0x90a7b3,
      top.clone().addScaledVector(axis, -0.005),
      top.addScaledVector(axis, 0.005),
      0.0017,
      4,
    )
    if (i % 3 === 0) parts.rod(0x425475, pos, pos.clone().multiplyScalar(0.98), 0.004, 5)
  }
  return { mesh: parts.mesh(), curve: new T.CatmullRomCurve3(points) }
}

// The junction sockets are real geometry, also visible with the HUD off.
function socket(color: number) {
  const parts = new Parts()
  parts.tube(0x263552, [0, 0.005, 0], 0.014, 0.017, 0.021, 8)
  parts.tube(color, [0, 0.015, 0], 0.021, 0.006, 0.02, 8)
  parts.tube(0x263552, [0, 0.019, 0], 0.013, 0.003, 0.012, 8)
  parts.tube(0xfff5cc, [0, 0.021, 0], 0.006, 0.002, 0.006, 8)
  return parts.mesh()
}
const splitter = socket(0x68ffcf),
  merger = socket(0xffc333)
const freight = new Map<string, T.Mesh>()
for (const [k, v] of Object.entries(tint)) {
  const m = new T.Mesh(
    new T.IcosahedronGeometry(0.0077, 1),
    new T.MeshStandardMaterial({ color: v, emissive: v, emissiveIntensity: 0.64, flatShading: true }),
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
    depthTest: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.BackSide,
    vertexShader: `varying vec3 wp;
      void main(){wp=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 wp;
      void main(){
        float d=length(cross(cameraPosition,normalize(wp-cameraPosition)));
        float a=exp(-abs(d-1.0)*17.)*(1.-smoothstep(1.17,1.27,d));
        float glow=exp(-max(0.,d-1.)*6.)*(1.-smoothstep(1.4,1.84,d));
        gl_FragColor=vec4(.14+.24*a,.52+.26*a,1.,a*.38+glow*.48);
      }`,
  })
  const m = new T.Mesh(new T.SphereGeometry(1.86, 56, 32), material)
  m.renderOrder = 10
  return m
}

export class Globe {
  renderer: T.WebGLRenderer
  scene = new T.Scene()
  readonly camera = new OrbitCamera()
  readonly garden = new Garden()
  factories = new T.Group()
  routes = new Map<string, ReturnType<typeof track>>()
  buildings = new Map<number, T.Group>()
  private rotors: T.Object3D[] = []
  private parcels = new T.Group()
  private haze = atmosphere()
  private saucer = new Saucer()
  constructing = false
  private wasFlying = false
  readonly pilot = this.saucer.pilot
  private ring = new T.Mesh(
    new T.TorusGeometry(1, 0.052, 6, 56),
    new T.MeshBasicMaterial({ color: 0xffe98a }),
  )
  private ghosts = new T.Group()
  private previewMaterial = new T.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.79,
    depthWrite: false,
  })
  private globe!: PlanetView
  private detail!: DistanceDetail
  private high = false
  get quality() {
    return this.high ? 'high' : 'low'
  }
  soft = false
  private shadowDirty = true
  private lastLight = 0
  private lastDraw = 0
  // The planet is much more expensive than the machinery under software
  // WebGL. Cache its lit surface only while the camera is stationary.
  private still: HTMLCanvasElement
  private surfaceMask = new T.Mesh(
    new T.SphereGeometry(1.007, 56, 36),
    new T.MeshBasicMaterial({ colorWrite: false }),
  )
  private stale = true
  private hovering = false
  land!: Landscape
  colony!: Colony
  private side = 0
  get radius() {
    return this.camera.radius
  }
  center = { x: 0, y: 0 }

  constructor(
    public canvas: HTMLCanvasElement,
    host?: Globe,
  ) {
    // All worlds share one WebGL context, depth buffer and display surface.
    if (host) {
      this.renderer = host.renderer
      this.still = host.still
      this.soft = host.soft
    } else {
      this.still = document.createElement('canvas')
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
    }
    this.surfaceMask.renderOrder = -10
    this.surfaceMask.visible = false
    this.scene.add(this.haze, this.saucer, this.surfaceMask)
    this.scene.add(this.garden, this.factories, this.parcels, this.ring, this.ghosts)
    this.ring.geometry.rotateX(-Math.PI / 2)
    this.ring.visible = this.ghosts.visible = false
    sunshine(this.scene)
  }

  resize(orbiting = false) {
    const w = innerWidth,
      h = innerHeight
    const mobile = w < 760 && (w < h || h > 510)
    const top = mobile ? 164 : h < 510 ? 55 : 90
    const bottom = mobile ? 174 : h < 510 ? 74 : 145
    const r = Math.min(w * (mobile ? 0.4 : 0.269), Math.max(95, (h - top - bottom) * 0.401))
    this.center = { x: w * 0.5, y: (h + top - bottom) / 2 }
    document.documentElement.style.setProperty('--center', this.center.y + 'px')
    const side = (this.side = Math.round(4.25 * r))
    this.camera.frame(r, side)
    this.stale = this.shadowDirty = true
    if (orbiting) return
    this.canvas.classList.remove('flying')
    this.canvas.style.width = this.canvas.style.height = side + 'px'
    const density = this.soft ? 1 : Math.min(devicePixelRatio, this.high ? 1.8 : 1.25)
    const pixels = Math.min(this.soft && !this.high ? 1040 : 2600, Math.round(side * density))
    this.renderer.setSize(pixels, pixels, false)
    this.still.style.width = this.still.style.height = side + 'px'
    document.documentElement.style.setProperty('--diameter', this.radius * 2 + 'px')
  }

  load(c: Colony, quality: Game['quality'], data?: WorldData, remote = false) {
    if (this.globe) {
      this.detail.dispose()
      this.scene.remove(this.globe.root)
      this.globe.dispose()
    }
    this.colony = c
    this.pilot.load(c)
    this.land = landscape(c, data)
    const { props, p, rotation, terrain, heightScale } = this.land
    this.high = quality === 'high' || (quality === 'auto' && !this.soft && innerWidth > 720)
    const globe = (this.globe = new PlanetView(qualitySettings(this.high ? 'high' : 'low').defines))
    globe.setTerrain(terrain, heightScale, false)
    globe.applyParams(p)
    globe.setProps(props)
    if (!this.high) bakeSurface(globe, this.land)
    this.detail = new DistanceDetail(globe, this.soft || !this.high)
    globe.root.quaternion.copy(rotation)
    globe.uniforms.uAmbient.value.add(new T.Color(0.07, 0.077, 0.15))
    globe.shadowReach = 1.4
    this.scene.add(globe.root)
    this.camera.home(true)
    this.resize(remote)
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
    this.garden.rebuild(this.colony, this.land)
    this.refreshBelts(true)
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
    this.stale = true
    this.shadowDirty = true
  }
  // Keep old routes until the last in-flight parcel reaches its destination.
  private sockets = new T.Group()
  private active: Segment[] = []
  // Hit-test only live rails. A draining route is visible, but cannot be edited.
  beltHit(x: number, y: number, sectionOnly = false): Tap | Junction | undefined {
    let best = sectionOnly ? 13 : 10
    let hit: Tap | Junction | undefined
    if (!sectionOnly) {
      for (const j of this.colony.junctions) {
        const p = this.screen(j.at, 0.013)
        if (!p) continue
        const d = Math.hypot(x - p.x, y - p.y)
        if (d < best) {
          best = d
          hit = j
        }
      }
      if (hit) return hit
    }
    for (const l of this.active) {
      const points = this.routes.get(routeKey(l.from, l.to, l.longArc, l.bends))!.curve.points
      for (let i = 1; i < points.length - 1; i++) {
        const p = this.project(points[i])
        if (!p) continue
        const d = Math.hypot(x - p.x, y - p.y)
        if (d < best) {
          best = d
          hit = { at: points[i].clone().normalize().toArray(), segment: l, index: i }
        }
      }
    }
    return hit
  }
  private draining = false
  refreshBelts(force = false) {
    let changed = force
    const { sites, cargo } = this.colony
    const needed = new Map<string, Segment>()
    const add = (l: Segment) => needed.set(routeKey(l.from, l.to, l.longArc, l.bends), l)
    this.active = segments(this.colony)
    for (const l of this.active) add(l)
    const active = needed.size
    for (const p of cargo) for (const l of parcelSegments(this.colony, p)) add(l)
    this.draining = needed.size > active
    for (const [key, t] of this.routes)
      if (!needed.has(key)) {
        this.factories.remove(t.mesh)
        t.mesh.geometry.dispose()
        this.routes.delete(key)
        changed = true
      }
    for (const [key, l] of needed)
      if (!this.routes.has(key)) {
        const link = track(l.start, l.end, this.land, l.bends, l.longArc)
        this.factories.add(link.mesh)
        this.routes.set(key, link)
        changed = true
      }
    if (!changed) return
    this.stale = this.shadowDirty = true
    this.sockets.clear()
    for (const j of this.colony.junctions) {
      const joint = (j.links.length > 1 ? splitter : merger).clone()
      face(joint, j.at, this.land.ground(j.at).radius)
      this.sockets.add(joint)
    }
    this.factories.add(this.sockets)
    const lots = sites.map((b) => ({ center: new V(...b.at), limit: Math.cos(sizeOf(b.kind) + 0.021) }))
    const samples = Array.from(this.routes.values()).flatMap(({ curve }) =>
      curve.points.map((p) => p.clone().normalize()),
    )
    // Clear just the narrow strip underneath a belt. Leave the village
    // intact, and restore the local vegetation when the route changes.
    for (const set of this.land.props.sets) {
      for (let i = 0; i < set.count; i++) {
        const p = new V()
          .fromArray(set.positions, i * 3)
          .applyQuaternion(this.land.rotation)
          .normalize()
        const hide =
          lots.some((lot) => p.dot(lot.center) > lot.limit) ||
          (set.kind !== 'house' && set.kind !== 'tower' && samples.some((q) => p.dot(q) > 0.9997))
        this.globe.setPropScale(set.kind, i, hide ? 0 : 1)
      }
    }
  }

  advanceCamera(dt: number, follow = false) {
    const radius = this.radius
    if (!this.camera.advance(dt, follow ? this.pilot.up : undefined)) return false
    this.stale = true
    if (radius !== this.radius)
      document.documentElement.style.setProperty('--diameter', this.radius * 2 + 'px')
    return true
  }
  pilotScreen() {
    // The saucer is high enough to be visible beyond the surface horizon.
    const ship = this.saucer.ship.position
    const eye = this.camera.position
    if (ship.dot(eye) < ship.lengthSq()) {
      const ray = eye.clone().sub(ship).normalize()
      if (ship.clone().cross(ray).length() < 1.015) return null
    }
    return this.project(ship, true)
  }
  screen(at: Direction, extra: number) {
    const dir = new V(...at)
    return this.project(dir.multiplyScalar(this.land.ground(at).radius + extra))
  }
  beltPreview(source: { at: Direction }, dest: Direction, bends: Direction[]) {
    return path(source.at, dest, this.land, bends).map((p) => this.project(p))
  }
  private projected = new V()
  private project(point: T.Vector3, elevated = false) {
    if (!elevated && point.dot(this.camera.position) < 0.07 * this.camera.position.length()) return null
    const ndc = this.projected.copy(point).project(this.camera)
    const side = this.side
    return { x: this.center.x + (ndc.x * side) / 2, y: this.center.y - (ndc.y * side) / 2 }
  }
  surfaceAt(x: number, y: number, followGround = false) {
    const side = this.side
    const ray = new T.Raycaster()
    ray.setFromCamera(
      new T.Vector2(((x - this.center.x) * 2) / side, ((this.center.y - y) * 2) / side),
      this.camera,
    )
    const sphere = new T.Sphere(new V(), 1.012)
    const point = ray.ray.intersectSphere(sphere, new V())
    if (!point) return
    let at = point.normalize().toArray()
    if (followGround) {
      // Project back onto the raised terrain so tapping a guide near the
      // limb still lands on the same cell that is drawn on screen.
      for (let i = 0; i < 2; i++) {
        sphere.radius = this.land.ground(at).radius + 0.008
        if (!ray.ray.intersectSphere(sphere, point)) break
        at = point.normalize().toArray()
      }
    }
    return at
  }
  pick(x: number, y: number) {
    const mouse = new T.Vector2(x, y)
    let building: Building | undefined
    let best = Infinity
    for (const site of this.colony.sites) {
      const projected = this.screen(site.at, sizeOf(site.kind))
      if (!projected) continue
      const d = new T.Vector2(projected.x, projected.y).distanceTo(mouse)
      if (d < best && d < Math.max(21, sizeOf(site.kind) * this.radius * 1.6)) {
        building = site
        best = d
      }
    }
    return { at: this.surfaceAt(x, y), building }
  }
  screenRight(): Direction {
    return new V(1, 0, 0).applyQuaternion(this.camera.quaternion).toArray()
  }
  highlight(at?: Direction) {
    this.ring.visible = !!at
    this.ghosts.visible = this.hovering = false
    if (!at) return
    face(this.ring, at, this.land.ground(at).radius + 0.014)
    this.ring.material.color.setHex(0xffdb60)
    this.ring.scale.setScalar(Math.max(0.048, 10 / this.radius))
  }

  // Keep the models in a separate layer so they never enter the terrain
  // cache. Reuse the same meshes as the player adjusts a row.
  previewLots(kind: Kind, lots: Lot[]) {
    this.ring.visible = false
    this.ghosts.visible = this.hovering = true
    if (this.ghosts.name !== kind) {
      this.ghosts.clear()
      this.ghosts.name = kind
    }
    while (this.ghosts.children.length < lots.length) {
      const ghost = miniature(kind)
      ghost.scale.setScalar(sizeOf(kind))
      ghost.traverse((m) => {
        if (m instanceof T.Mesh) {
          m.material = this.previewMaterial
          m.layers.set(0)
        }
      })
      this.ghosts.add(ghost)
    }
    this.ghosts.children.forEach((ghost, i) => {
      const lot = lots[i]
      ghost.visible = !!lot && !lot.error
      if (ghost.visible) face(ghost, lot.at, this.land.ground(lot.at).radius + 0.01)
    })
  }

  flightViewport() {
    this.still.hidden = true
    this.canvas.classList.add('flying')
    this.canvas.style.removeProperty('width')
    this.canvas.style.removeProperty('height')
    const density = this.soft ? 1 : Math.min(devicePixelRatio, 1.6, 2560 / Math.max(innerWidth, innerHeight))
    this.renderer.setSize(Math.round(innerWidth * density), Math.round(innerHeight * density), false)
  }

  dispose() {
    this.detail.dispose()
    this.globe.dispose()
    for (const route of this.routes.values()) route.mesh.geometry.dispose()
    for (const group of this.buildings.values())
      (group.getObjectByName('level') as T.Mesh | undefined)?.geometry.dispose()
    this.haze.geometry.dispose()
    this.haze.material.dispose()
    this.ring.geometry.dispose()
    this.ring.material.dispose()
    this.previewMaterial.dispose()
    this.surfaceMask.geometry.dispose()
    this.surfaceMask.material.dispose()
  }

  draw(t: number, dt: number, partial = 0, flight?: T.PerspectiveCamera, distant = false, local = true) {
    this.garden.draw(t, this, this.garden.interactive && !flight, !!flight)
    this.saucer.visible = local && !distant
    const flying = !!this.pilot.target || this.pilot.throttle > 0
    if (this.saucer.visible) this.saucer.draw(t, this.land, flight ?? this.camera, !this.constructing)
    if (this.detail.set(distant) && this.high) {
      this.globe.setQuality(qualitySettings(distant ? 'low' : 'high').defines)
      this.shadowDirty = true
    }
    if (
      this.soft &&
      !this.stale &&
      !this.shadowDirty &&
      !flight &&
      !this.hovering &&
      t - this.lastDraw < (this.high && !this.wasFlying && !flying ? 2 : 0.075)
    )
      return
    this.wasFlying = flying
    this.lastDraw = t
    if (this.draining) this.refreshBelts()
    this.parcels.clear()
    for (const p of this.colony.cargo) {
      const legs = parcelSegments(this.colony, p)
      let along = Math.min(1, p.t + partial / p.duration)
      let leg = legs[0]
      if (legs.length > 1) {
        let remaining = along * legs.reduce((sum, l) => sum + distance(l), 0)
        for (const l of legs) {
          leg = l
          const length = distance(l)
          along = Math.min(1, remaining / Math.max(1e-8, length))
          if (remaining <= length) break
          remaining -= length
        }
      }
      const curve = this.routes.get(routeKey(leg.from, leg.to, leg.longArc, leg.bends))!.curve
      const m = freight.get(p.item)!.clone()
      m.position.copy(curve.getPointAt(along)).multiplyScalar(1.013)
      if (p.longArc) {
        const second = m.clone()
        second.position.copy(curve.getPointAt(Math.max(0, along - 0.0035))).multiplyScalar(1.013)
        this.parcels.add(second)
      }
      this.parcels.add(m)
    }
    for (const rotor of this.rotors) rotor.rotation.z = -t * 1.7
    if (flight || !this.soft || this.stale || this.high) this.globe.update(t, dt)
    if (this.shadowDirty || t - this.lastLight > (distant ? 0.9 : 0.085)) {
      this.globe.renderShadows(this.renderer, this.scene)
      this.lastLight = t
      this.shadowDirty = false
    }
    if (flight) {
      this.stale = true
      this.renderer.render(this.scene, flight)
    } else if (this.soft && !this.high) this.renderCached()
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
      const layers = [this.garden, this.factories, this.parcels, this.saucer, this.ring, this.ghosts]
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
