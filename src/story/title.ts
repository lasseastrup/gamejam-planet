/** The title. Somebody sneezes it, everybody admires it, and then it falls on his head. */
import * as T from 'three'
import type { Sound } from '../audio/sound'
import { chordAt, nearest } from '../audio/theory'
import { STEP } from '../core/clock'
import { clamp, hash, smooth, TAU } from '../core/util'
import type { Game } from '../game'
import { line, scrap, snip, type Letter } from '../render/letters'
import type { Beat } from './runner'

const SHELLS = { A: 6, AA: 9, AAA: 14, AAAA: 20, AAAAA: 28 }
const LINES = ['POCKET', 'INDUSTRIES']
/** Half as wide as the widest line, with some air round it. In half-heights of the picture. */
const HALF = 1.46

interface Flying extends Letter {
  pos: T.Vector3
  vel: T.Vector3
  turn: T.Vector3
  spin: T.Vector3
  born: number
  /** When it is wanted, and when nothing is holding it any more. */
  call: number
  loose: number
  there: boolean
}
const v = new T.Vector3(),
  w = new T.Vector3()

/** Cut the letters out beforehand. */
export function* cutting() {
  for (const ch of new Set(LINES.join(''))) yield* snip(ch)
}
/** If somebody came in before that was done, then it is one snip at a time while they do the paperwork. */
export function* scissors(): Beat {
  for (const _ of cutting()) yield 0.02
}

export class Title {
  private readonly root = new T.Group()
  private readonly letters: Flying[]
  private time = 0
  private sewing = Infinity
  private pull = -3.4
  private scale = 1
  private half = 1
  private readonly part
  /** Something round for them to land on, and what happens when they do. */
  under: { at: T.Vector3; radius: number } | null = null
  onBonk: ((hard: number, x: number) => void) | null = null
  /** Where it hangs, if not in the usual place: in half-heights of the picture. */
  layout: ((aspect: number) => { x: number; y: number; size: number } | null) | null = null

  constructor(
    private readonly game: Game,
    private readonly sound: Sound | null,
    colour: string,
  ) {
    const shells = SHELLS[game.tier.crowd]
    const cut = [
      ...line(LINES[0], { colour, size: 0.62, up: 0.4, shells }),
      ...line(LINES[1], { colour: '#2f3a78', size: 0.405, up: 0.035, shells }),
    ]
    this.letters = cut.map((l) => {
      const q: Flying = {
        ...l,
        pos: l.home.clone(),
        vel: new T.Vector3(),
        turn: new T.Vector3(),
        spin: new T.Vector3(),
        born: Infinity,
        call: Infinity,
        loose: Infinity,
        there: false,
      }
      l.group.visible = false
      this.root.add(l.group)
      return q
    })
    const st = game.stage
    if (!st.camera.parent) st.scene.add(st.camera)
    st.camera.add(this.root)
    this.part = { update: (dt: number) => this.update(dt) }
    game.parts.add(this.part)
    this.place()
  }

  /** So that nobody has to wait for the paint. */
  ready() {
    void this.game.stage.warm(this.root)
    return this
  }
  /** Always in front of whoever is watching, and always sharp. */
  private place() {
    const st = this.game.stage,
      cam = st.camera
    // Without any blur it can be anywhere, so nobody gets in front of it.
    const d = st.aperture > 0.01 ? Math.max(st.focus, cam.near * 3) : cam.near * 5,
      half = Math.tan((cam.fov * Math.PI) / 360) * d
    const fit = Math.min(1, cam.aspect / HALF)
    const at = this.layout?.(cam.aspect) ?? { x: 0, y: (1 - fit) * 0.42, size: fit }
    this.half = half
    this.scale = half * at.size
    this.root.position.set(half * at.x, half * at.y, -d)
    this.root.scale.setScalar(this.scale)
  }
  /** Where something in the world is, in the picture. */
  private seen(at: T.Vector3, out: T.Vector3) {
    out.copy(at).applyMatrix4(this.game.stage.camera.matrixWorldInverse)
    const k = -this.root.position.z / Math.max(-out.z, 1e-3)
    return out.set((out.x * k) / this.scale, (out.y * k - this.root.position.y) / this.scale, 0)
  }

  /** Out of there, with everything else. */
  sneeze(from: T.Vector3) {
    this.place()
    this.seen(from, v)
    for (const [i, l] of this.letters.entries()) {
      const a = -0.35 + (i / (this.letters.length - 1)) * (Math.PI + 0.7) + (hash(i * 3.3) - 0.5) * 0.5
      const far = 0.9 + 1.25 * hash(i + 4)
      l.pos.copy(v).setZ(-0.2)
      l.vel.set(-Math.cos(a) * far * 1.55, Math.sin(a) * far * 0.8 + 0.12, 0.5 * (hash(i + 9) - 0.6))
      l.turn.set(hash(i) * TAU, hash(i + 1) * TAU, hash(i + 2) * TAU)
      l.spin.set(hash(i + 5) - 0.5, hash(i + 6) - 0.5, hash(i + 7) - 0.5).multiplyScalar(13)
      l.born = this.time + i * 0.02
    }
  }
  /** It has been there for years. */
  hang() {
    for (const l of this.letters) {
      l.born = l.call = this.time - 9
      l.there = true
    }
    this.sewing = this.time - 9
  }
  /** A finger, there, going that way. Says which letter it was. */
  touch(at: T.Vector2, by: T.Vector2, press: boolean) {
    const { x, y } = this.root.position,
      k = this.half / this.scale,
      a = this.game.stage.camera.aspect
    const dx = by.x * a * k,
      dy = by.y * k
    let hit = -1
    for (const [i, l] of this.letters.entries()) {
      const u = (at.x * a * k - x / this.scale - l.pos.x) / l.size,
        w = (at.y * k - y / this.scale - l.pos.y) / l.size
      if (Math.abs(u) > l.width / 2 + 0.06 || Math.abs(w) > 0.42) continue
      hit = i
      if (press) {
        l.vel.z -= 2.2
        l.spin.x -= w * 26
        l.spin.y += u * 30
        l.spin.z += (hash(i + this.time) - 0.5) * 5
      } else {
        l.vel.x += clamp(dx * 7, -1.2, 1.2)
        l.vel.y += clamp(dy * 7, -1.2, 1.2)
        l.spin.x -= clamp(dy * 34, -7, 7)
        l.spin.y += clamp(dx * 34, -7, 7)
        l.spin.z += clamp((u * dy - w * dx) * 60, -6, 6)
      }
    }
    return hit
  }
  /** Where one of them is in the picture, -1..1. */
  spot(i: number) {
    const { x, y } = this.root.position,
      l = this.letters[i]
    return {
      x: (x + l.pos.x * this.scale) / (this.half * this.game.stage.camera.aspect),
      y: (y + l.pos.y * this.scale) / this.half,
    }
  }
  /** How far from hanging straight the worst of them is. */
  get lean() {
    return Math.max(...this.letters.map((l) => Math.hypot(l.turn.x, l.turn.y, l.turn.z)))
  }
  /** Let down from above, on nothing in particular. */
  drop() {
    for (const [i, l] of this.letters.entries()) {
      l.pos.set(l.home.x + 0.3 * (hash(i) - 0.5), 1.55 + 0.4 * hash(i + 3), 0.5 * hash(i + 6))
      l.vel.set(0, -0.6, 0)
      l.turn.set(0, 0, (hash(i + 2) - 0.5) * 2.2)
      l.spin.set(0, 0, 0)
      l.born = this.time - 1
    }
    this.gather()
  }
  /** Everybody to their places. */
  gather() {
    for (const [i, l] of this.letters.entries()) {
      l.call = this.time + (i < 6 ? i * 0.07 : 0.32 + (i - 6) * 0.05)
      // The short way round.
      for (const k of ['x', 'y', 'z'] as const) l.turn[k] -= Math.round(l.turn[k] / TAU) * TAU
    }
    this.sewing = this.time + 1.25
    const e = this.sound?.engine
    e?.play('ratchet', { at: e.now + 1.3, gain: 0.1, rate: 1.7, len: 1.05, bus: 'effects', room: 0.25 })
  }
  /** The end of the thread, and a good pull. */
  loosen() {
    this.pull = -3.6
    for (const [i, l] of this.letters.entries()) {
      l.loose = this.time + 0.5 * hash(i * 2.7 + 1)
      l.vel.set((hash(i + 1) - 0.5) * 0.7, 0.25 + 0.5 * hash(i + 2), 0)
      l.spin.set((hash(i + 3) - 0.5) * 5, (hash(i + 4) - 0.5) * 5, (hash(i + 5) - 0.5) * 7)
    }
    const e = this.sound?.engine
    e?.play('ratchet', { gain: 0.08, rate: 2.4, len: 0.3, bus: 'effects', room: 0.25 })
  }
  /** Back up again. */
  lift() {
    this.pull = 5
    for (const [i, l] of this.letters.entries()) {
      l.loose = this.time + i * 0.025
      l.vel.set(0, -0.5, 0)
      l.spin.set(0, 0, (hash(i + 5) - 0.5) * 2)
    }
  }

  private update(dt: number) {
    this.time += dt
    this.place()
    const { time } = this
    const disc = this.under && this.seen(this.under.at, w).clone()
    let round = 0
    if (disc && this.under) {
      const cam = this.game.stage.camera
      const far = this.under.at.distanceTo(cam.position)
      round = ((this.under.radius / far) * -this.root.position.z) / this.scale
    }
    let left = 0
    for (const [i, l] of this.letters.entries()) {
      const { pos, vel, turn, spin } = l
      const age = time - l.born
      l.group.visible = age > 0 && pos.y > -2.2 && pos.y < 2.4
      if (age <= 0) {
        left++
        continue
      }
      if (time > l.loose) {
        vel.y += this.pull * dt
        // Soft, but not that soft.
        const r = l.size * 0.3
        if (disc && this.pull < 0) {
          v.set(pos.x - disc.x, pos.y - disc.y, 0)
          const d = v.length()
          if (d < round + r) {
            v.divideScalar(d || 1)
            const into = vel.x * v.x + vel.y * v.y
            pos.addScaledVector(v, round + r - d)
            if (into < 0) {
              vel.addScaledVector(v, -into * 1.42)
              vel.x += (hash(i + time) - 0.5) * 0.3
              spin.z = -vel.x * 3 + (hash(i + time * 3) - 0.5) * 4
              if (into < -0.35) this.onBonk?.(-into, pos.x)
            }
          }
        }
        if (pos.y > -2.2 && pos.y < 2.4) left++
      } else {
        left++
        const c = clamp((time - l.call) / 0.45)
        if (c > 0) {
          const k = 62 * c,
            brake = 6.4
          vel.addScaledVector(v.copy(l.home).sub(pos), k * dt).multiplyScalar(Math.exp(-brake * dt))
          // It hangs there, rather than being there.
          v.set(
            0.05 * Math.sin(time * 1.1 + i),
            0.13 * Math.sin(time * 0.9 + i * 0.55),
            0.022 * Math.sin(time * 1.4 + i * 1.3),
          )
          spin.addScaledVector(v.sub(turn), 46 * c * dt).multiplyScalar(Math.exp(-5.6 * dt))
          if (!l.there && pos.distanceTo(l.home) < 0.09) {
            l.there = true
            this.land(i, l)
          }
        } else {
          vel.multiplyScalar(Math.exp(-1.35 * dt))
          spin.multiplyScalar(Math.exp(-0.5 * dt))
        }
      }
      pos.addScaledVector(vel, dt)
      turn.addScaledVector(spin, dt)
      l.group.position.copy(pos)
      l.group.rotation.set(turn.x, turn.y, turn.z)
      l.group.scale.setScalar(l.size * (0.12 + 0.88 * smooth(0, 0.55, age)))
      l.sewn.value = clamp((time - this.sewing - i * 0.05) / 0.42)
    }
    if (!left) this.away()
  }
  private land(i: number, l: Letter) {
    const e = this.sound?.engine,
      song = this.game.song
    if (!e) return
    const pan = clamp(l.home.x * 0.6, -0.8, 0.8)
    const note = nearest(chordAt(song.position / STEP), 67 + Math.floor(i * 1.4))
    e.play('bongo', { gain: 0.16, rate: 0.8 + 0.03 * i, dark: 1200, bus: 'effects', room: 0.3, pan })
    e.play('pizz', { note, gain: 0.2, bus: 'effects', room: 0.45, pan })
  }
  away() {
    if (!this.game.parts.delete(this.part)) return
    for (const l of this.letters) scrap(l)
    this.root.removeFromParent()
  }
}
