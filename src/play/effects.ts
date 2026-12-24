/** What you see when something happens. */
import * as T from 'three'
import type { Game } from '../game'
import type { Kind } from '../render/fx'
import type { Place } from './place'

const v = new T.Vector3(),
  w = new T.Vector3(),
  n = new T.Vector3()

/** A burst of anything, from a spot on a world. */
export function burst(
  p: Place,
  at: T.Vector3,
  o: {
    kind: Kind | Kind[]
    n: number
    colour: string | string[]
    size?: number
    speed?: number
    up?: number
    life?: number
    weight?: number
    drag?: number
    spin?: number
    spread?: number
    power?: number
    delay?: number
  },
) {
  n.copy(at).normalize()
  // One at a time, they would all be the first kind.
  const first = Math.floor(Math.random() * 60)
  for (let i = first; i < first + o.n; i++) {
    w.randomDirection().multiplyScalar((o.speed ?? 0.4) * (0.35 + Math.random() * 0.8))
    w.addScaledVector(n, (o.up ?? 0.3) * (0.5 + Math.random() * 0.8))
    v.copy(at)
    if (o.spread) v.add(tmp.randomDirection().multiplyScalar(o.spread * Math.random()))
    p.sparks.emit({
      at: v,
      vel: w,
      kind: Array.isArray(o.kind) ? o.kind[i % o.kind.length] : o.kind,
      colour: Array.isArray(o.colour) ? o.colour[i % o.colour.length] : o.colour,
      size: (o.size ?? 0.025) * (0.6 + Math.random() * 0.8),
      life: (o.life ?? 0.9) * (0.6 + Math.random() * 0.7),
      weight: o.weight ?? 0.6,
      drag: o.drag ?? 2.4,
      spin: (o.spin ?? 0) * (Math.random() - 0.5) * 2,
      power: o.power,
      delay: (o.delay ?? 0) * Math.random(),
    })
  }
}
const tmp = new T.Vector3()
export const party = ['#ff5a7a', '#ffd84a', '#5fe0c8', '#6bb8ff', '#c78bff', '#ff9a4a']

export function effects(g: Game) {
  const top = (t: { pos: T.Vector3; dir: T.Vector3; size: number }, k = 0.5) =>
    at.copy(t.pos).addScaledVector(t.dir, t.size * k)
  const at = new T.Vector3()
  g.on('grab', ({ thing, scenery }) => {
    const p = thing.place
    burst(p, thing.pos, {
      kind: scenery ? ['leaf', 'puff'] : 'puff',
      n: scenery ? 14 : 6,
      colour: scenery ? ['#7ad04c', '#a98254'] : '#f3ead8',
      size: 0.02,
      speed: 0.35,
      up: 0.3,
      spin: 4,
      weight: 1.4,
    })
    g.saucer.jolt.kick(3)
  })
  g.on('release', () => g.saucer.jolt.kick(-4))
  g.on('land', ({ thing, speed, water }) => {
    const p = thing.place
    const k = Math.min(1.4, 0.5 + speed * 0.6)
    if (water) {
      burst(p, thing.pos, {
        kind: 'drop',
        n: 18,
        colour: ['#bff4ff', '#7fdcff'],
        size: 0.016,
        speed: 0.3 * k,
        up: 0.75 * k,
        weight: 2.6,
        drag: 0.6,
      })
      p.sparks.emit({ at: thing.pos, kind: 'ring', colour: '#d8fbff', size: 0.12, life: 0.7, power: 0.7 })
    } else
      burst(p, thing.pos, {
        kind: 'puff',
        n: 9,
        colour: ['#f2e6cf', '#e3d3b4'],
        size: 0.03 * k,
        speed: 0.42 * k,
        up: 0.08,
        weight: 0,
        drag: 5,
        life: 0.7,
      })
    p.living.squash.kick(-0.0001 + 0.05 * k)
  })
  g.on('bounce', ({ thing }) =>
    burst(thing.place, thing.pos, {
      kind: 'puff',
      n: 5,
      colour: '#f2e6cf',
      size: 0.022,
      speed: 0.3,
      up: 0.05,
      weight: 0,
      drag: 5,
      life: 0.5,
    }),
  )
  g.on('boing', ({ thing }) =>
    burst(thing.place, thing.pos, {
      kind: ['star', 'sparkle'],
      n: 10,
      colour: party,
      size: 0.024,
      speed: 0.6,
      up: 0.4,
    }),
  )
  g.on('make', ({ thing, fresh }) => {
    const p = thing.place
    top(thing)
    burst(p, at, {
      kind: 'puff',
      n: 16,
      colour: ['#fffdf4', '#ffe9c7', '#e9f7ff'],
      size: 0.055,
      speed: 0.5,
      up: 0.12,
      weight: 0,
      drag: 4.5,
      life: 0.75,
      spread: 0.03,
    })
    burst(p, at, {
      kind: ['star', 'sparkle', 'star'],
      n: fresh ? 34 : 14,
      colour: party,
      size: 0.026,
      speed: 0.95,
      up: 0.5,
      weight: 1.1,
      life: 1.2,
      spin: 5,
    })
    p.sparks.emit({ at, kind: 'ring', colour: '#fff1b8', size: 0.17, life: 0.5, power: 0.55 })
    p.sparks.emit({ at, kind: 'glow', colour: '#ffe9a8', size: 0.22, life: 0.35, power: 0.6 })
    g.rig.shake(0.22)
  })
  g.on('give', ({ thing }) => {
    top(thing)
    burst(thing.place, at, {
      kind: ['star', 'sparkle'],
      n: 26,
      colour: party,
      size: 0.026,
      speed: 0.8,
      up: 0.5,
      weight: 1,
      spin: 5,
      life: 1.1,
    })
    thing.place.sparks.emit({ at, kind: 'ring', colour: '#fff1b8', size: 0.16, life: 0.5, power: 0.55 })
  })
  g.on('orbit', ({ thing }) => {
    burst(thing.place, thing.pos, {
      kind: 'sparkle',
      n: 14,
      colour: '#aef6ff',
      size: 0.02,
      speed: 0.4,
      up: 0,
      weight: 0,
    })
    thing.place.sparks.emit({ at: thing.pos, kind: 'ring', colour: '#aef6ff', size: 0.13, life: 0.6 })
  })
  g.on('catch', ({ thing }) => {
    burst(thing.place, thing.pos, {
      kind: ['star', 'sparkle'],
      n: 12,
      colour: party,
      size: 0.026,
      speed: 0.7,
      up: 0,
      weight: 0,
      drag: 2,
      life: 0.7,
    })
    thing.place.sparks.emit({ at: thing.pos, kind: 'ring', colour: '#fff1b8', size: 0.17, life: 0.45 })
    // It was going at quite a speed.
    g.saucer.jolt.kick(7)
    thing.squash.kick(-6)
  })
  g.on('refuse', ({ thing }) => {
    v.copy(thing.pos).addScaledVector(thing.dir, thing.size * 1.1)
    thing.place.sparks.emit({
      at: v,
      vel: w.copy(thing.dir).multiplyScalar(0.12),
      kind: 'bang',
      colour: '#ffffff',
      size: 0.026,
      life: 0.6,
    })
  })
  g.on('poke', ({ place, part }) => {
    const L = place.living
    const [lon, lat] =
      part === 'nose'
        ? [0, L.who.face.nose.y]
        : part === 'mouth'
          ? [0, L.who.face.mouth.y]
          : [(part === 'eyeL' ? -1 : 1) * L.who.face.eye.x, L.who.face.eye.y]
    const world = L.face.point(lon, lat, part === 'nose' ? 0.12 : 0.05)
    L.ground.worldToLocal(at.copy(world))
    burst(place, at, { kind: ['star', 'sparkle'], n: 8, colour: party, size: 0.026, speed: 0.5, up: 0.3 })
  })
  g.on('sing', ({ thing, kind }) => {
    if (kind !== 'lap' || thing.place !== g.place) return
    if (Math.random() < 0.5)
      thing.place.sparks.emit({
        at: thing.pos,
        vel: v.copy(thing.dir).multiplyScalar(0.12),
        kind: 'note',
        colour: '#bff8ff',
        size: 0.022,
        life: 0.8,
        delay: 0.12,
      })
  })
}
