import * as T from 'three'
import { reach } from './pilot'
import { Parts } from './models'
import { machines, tint, type Direction, type Item } from './catalog'
import { afford, craftAvailable, current, entries, type Colony, type Game } from './sim'
import type { Landscape } from './terrain'
import type { Globe } from './planet'
import { patches, sources, recipeHint, type Source, type Patch } from './forage'

const tau = Math.PI * 2
const up = new T.Vector3(0, 1, 0)
const glow = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
const leaf = 0x218a65
function petals(
  p: Parts,
  count: number,
  colors: number[],
  radius: number,
  height: number,
  size: number,
  tip: number,
) {
  for (let i = 0; i < count; i++) {
    const a = (i * tau) / count
    p.add(
      new T.IcosahedronGeometry(size, 1).scale(0.65, 0.38, 1),
      colors[i % colors.length],
      [Math.sin(a) * radius, height, Math.cos(a) * radius],
      [0, a, 0],
    )
    if (tip) p.ball(tip, [Math.sin(a) * radius * 1.38, height + 0.12, Math.cos(a) * radius * 1.38], 0.135)
  }
}
function plant(kind: Source) {
  const base = new Parts(),
    fruit = new Parts()
  petals(base, 5, [leaf, 0x68c53d], 0.47, 0.07, 0.53, 0)
  switch (kind) {
    case 'apiary':
      base.tube(leaf, [0, 0.38, 0], 0.11, 0.8)
      petals(base, 8, [0xff9812, 0xffcb29], 0.65, 0.78, 0.51, 0xffec6a)
      fruit.ball(0xff8200, [0, 0, 0], 0.53, [1, 0.85, 1])
      fruit.ball(0xffeb74, [0, 0.29, 0], 0.37, [1, 0.6, 1])
      break
    case 'pump':
      petals(base, 7, [0x1268e4, 0x3e9bff], 0.59, 0.23, 0.49, 0x83fffe)
      fruit.ball(0x20d3ff, [0, -0.08, 0], 0.55)
      fruit.tube(0x4defff, [0, 0.36, 0], 0.5, 0.87, 0.02, 10)
      fruit.ball(0xecffff, [0.19, 0.25, 0.26], 0.15)
      break
    case 'mill':
      petals(base, 6, [0xa33685, 0xf45aac], 0.61, 0.39, 0.48, 0xffc7ea)
      fruit.ball(0xff4aaa, [0, 0, 0], 0.54, [1, 1.31, 1])
      for (let i = -1; i <= 1; i++)
        fruit.add(
          new T.TorusGeometry(0.51 - Math.abs(i) * 0.07, 0.075, 6, 16),
          0xffdaee,
          [0, i * 0.32, 0],
          [1.3, 0, 0.24],
        )
      break
    case 'hatchery':
      for (let i = 0; i < 3; i++)
        base.add(
          new T.TorusGeometry(0.85 - i * 0.09, 0.14, 6, 12),
          i === 1 ? 0xffbe5b : 0x9a4f36,
          [0, 0.18 + i * 0.15, 0],
          [Math.PI / 2, 0, 0],
        )
      fruit.ball(0x4fffc4, [0, 0, 0], 0.61)
      fruit.tube(0xadffd4, [0, 0.52, 0], 0.46, 0.77, 0.02, 9)
      fruit.ball(0x16485c, [0, 0.23, 0.33], 0.41, [1, 0.91, 0.67])
      for (const x of [-0.16, 0.16]) fruit.ball(0xbaffdd, [x, 0.37, 0.53], 0.079)
      break
    case 'spire':
      petals(base, 5, [0x6935d4], 0.69, 0.5, 0.68, 0xffed83)
      fruit.add(new T.OctahedronGeometry(0.67).scale(0.78, 1.33, 0.78), 0xffeb53, [0, 0, 0])
      fruit.add(new T.TorusGeometry(0.76, 0.054, 5, 20), 0xffae26, [0, 0, 0], [1.1, 0, 0])
  }
  const flower = base.mesh(),
    bud: T.Mesh = fruit.mesh()
  bud.material = glow
  flower.add(bud)
  return flower
}
const models = new Map<Source, T.Mesh>()
const spark = new T.Mesh(
  new T.OctahedronGeometry(0.009),
  new T.MeshBasicMaterial({ color: 0xffffac, toneMapped: false }),
)
const beads = new Map<Item, T.Mesh>()
function cargo(item: Item) {
  if (!beads.has(item))
    beads.set(
      item,
      new T.Mesh(
        new T.IcosahedronGeometry(0.02, 1),
        new T.MeshBasicMaterial({ color: tint[item], toneMapped: false }),
      ),
    )
  return beads.get(item)!.clone()
}
function sprout(patch: Patch, height: number) {
  const { kind, at } = patch
  if (!models.has(kind)) {
    models.set(kind, plant(kind))
  }
  const mesh = models.get(kind)!.clone()
  mesh.quaternion.setFromUnitVectors(up, new T.Vector3(...at))
  mesh.position.set(...at).multiplyScalar(height)
  const lights = new T.Group()
  lights.quaternion.copy(mesh.quaternion)
  lights.position.copy(mesh.position)
  const swarm = new T.Group()
  for (let j = 0; j < 4; j++) {
    const mote = spark.clone()
    mote.scale.setScalar(j % 2 ? 0.75 : 1.28)
    const a = (j * tau) / 4
    mote.position.set(0.063 * Math.sin(a), 0.067 + 0.022 * (j % 2), 0.063 * Math.cos(a))
    swarm.add(mote)
  }
  lights.add(swarm)
  const hit = document.createElement('button')
  hit.type = 'button'
  hit.dataset.gather = kind
  hit.dataset.patch = String(patch.slot)
  const label = sources[kind].action + (recipeHint(kind) ? ' · ' + recipeHint(kind) : '')
  hit.setAttribute('aria-label', label)
  hit.dataset.hint = label
  return {
    ...patch,
    mesh,
    lights,
    swarm,
    hit,
    bud: mesh.children[0],
    label,
    wait: 0,
    available: false,
    ready: false,
  }
}
export type Blossom = ReturnType<typeof sprout>

export class Garden extends T.Group {
  interactive = false
  flowers: Blossom[] = []
  private travel: { bead: T.Mesh; from: T.Vector3; to: T.Vector3; start: number }[] = []
  private reduced = matchMedia('(prefers-reduced-motion: reduce)')
  private target?: Source
  private focus?: Source
  private pulse = 0
  private anchor?: Direction
  rebuild(c: Colony, land: Landscape) {
    this.clear()
    this.travel = []
    this.focus = undefined
    this.anchor = c.sites[0]?.at
    this.flowers = patches(c, land).map((site) => sprout(site, land.ground(site.at).radius))
    for (const f of this.flowers) {
      f.mesh.visible = f.lights.visible = false
      this.add(f.mesh, f.lights)
    }
  }
  bind(container: HTMLElement, work: (flower: Blossom) => void) {
    container.replaceChildren(
      ...this.flowers.map((f) => {
        f.hit.hidden = true
        // Keyboard activation. Pointer gestures go through the same stage
        // as buildings, so a drag across a petal still orbits the world.
        f.hit.onclick = (e) => {
          if (!e.detail) work(f)
        }
        return f.hit
      }),
    )
  }
  update(g: Game, goal?: Source) {
    this.target = goal
    for (const f of this.flowers) {
      f.available = craftAvailable(g, f.kind)
      f.wait = current(g).regrowth?.[f.slot] ?? 0
      const title = f.wait ? sources[f.kind].name + ' · Ready in ' + Math.ceil(f.wait) + 's' : f.label
      if (f.hit.dataset.hint !== title) {
        f.hit.dataset.hint = title
        f.hit.ariaLabel = title
      }
      f.hit.toggleAttribute('data-resting', !!f.wait)
      f.ready = !f.wait && afford(g.bag, machines[f.kind].needs)
    }
  }
  indicate(kind: Source, t: number) {
    this.pulse = t + 3
    this.focus = kind
  }
  locate(kind: Source, t: number, view: Globe) {
    this.indicate(kind, t)
    const f = this.flowers.filter((f) => f.kind === kind).sort((a, b) => a.wait - b.wait)[0]
    if (f) view.camera.focusOn(f.at)
  }
  pick(x: number, y: number, view: Globe) {
    let best = Math.max(21, view.radius * 0.065),
      hit: Blossom | undefined
    for (const f of this.flowers) {
      if (!f.available || f.hit.hidden) continue
      const p = view.screen(f.at, 0.04)
      if (!p) continue
      const d = Math.hypot(x - p.x, y - p.y)
      if (d < best) {
        best = d
        hit = f
      }
    }
    return hit
  }
  harvest(f: Blossom, t: number) {
    if (this.reduced.matches || !this.anchor) return
    this.focus = undefined
    const hub = new T.Vector3(...this.anchor)
    const plant = f.mesh.position
    const { output, needs } = machines[f.kind]
    // Show the actual recipe in motion. Each ingredient travels from the
    // vault to the plant, followed by the finished item flying home.
    let delay = 0
    const send = (item: Item, from: T.Vector3, to: T.Vector3, start: number) => {
      const bead = cargo(item)
      bead.visible = false
      this.travel.push({ bead, from, to, start })
      this.add(bead)
    }
    for (const [item, count] of entries(needs)) {
      for (let i = 0; i < count; i++) {
        send(item, hub, plant, t + delay)
        delay += 0.09
      }
    }
    send(output!, plant, hub, t + (delay ? delay + 0.48 : 0))
  }
  draw(t: number, view: Globe, active: boolean, flight: boolean) {
    const moving = !this.reduced.matches
    for (const [i, f] of this.flowers.entries()) {
      f.mesh.visible = f.available
      const p = active && f.available && view.screen(f.at, 0.04)
      f.hit.hidden = !p
      if (p) {
        f.hit.style.left = p.x + 'px'
        f.hit.style.top = p.y + 'px'
      }
      const focused = this.focus && this.pulse > t
      const nearby =
        !view.pilot.target &&
        f.ready &&
        view.pilot.up.dot(f.mesh.position) >= Math.cos(reach) * f.mesh.position.length()
      const guide = active && !f.wait && (nearby || f.kind === (focused ? this.focus : this.target))
      f.lights.visible = guide
      if (!f.available) continue
      const time = moving ? t : 0
      const open = 1 - Math.min(1, f.wait / 2)
      const size = flight ? 0.042 : Math.min(0.061, Math.max(0.038, 9 / view.radius))
      f.mesh.scale.setScalar(size * (active || flight ? 1 : 0.7) * (0.63 + 0.37 * open))
      f.mesh.scale.y *= 0.45 + 0.55 * open
      f.bud.visible = open > 0
      const lift = f.kind === 'apiary' ? 1 : 0.86
      f.bud.position.y = lift + (moving && f.ready ? 0.14 * Math.sin(time * 3 + i) : 0)
      f.bud.scale.setScalar((f.ready ? 1 : 0.55) * open)
      f.bud.rotation.y = time * 1.6 + i
      if (guide) {
        f.swarm.rotation.y = time * 2
        f.swarm.scale.setScalar(
          (size / 0.042) * (1 + 0.12 * Math.sin(time * 5)) * (focused || nearby ? 1.32 : 1),
        )
      }
    }
    for (let i = this.travel.length - 1; i >= 0; i--) {
      const { bead, from, to, start } = this.travel[i]
      const a = (t - start) / 0.64
      if (a < 0) continue
      bead.visible = true
      if (a >= 1) {
        this.remove(bead)
        this.travel.splice(i, 1)
        continue
      }
      bead.position
        .copy(from)
        .lerp(to, a)
        .normalize()
        .multiplyScalar(1.075 + 0.19 * Math.sin(Math.PI * a))
    }
  }
}
