/** Mouse, finger, keyboard and gamepad, boiled down to: a pointer, a press, a turn and a zoom. */
import * as T from 'three'
import { held } from '../core/device'
import { clamp } from '../core/util'
import { Fingers, STILL, type Told } from './fingers'

export type Action = 'skip' | 'guide' | 'options' | 'photo' | 'map' | 'hint' | 'fill'
const keys: Record<string, Action> = {
  Space: 'skip',
  Enter: 'skip',
  Tab: 'guide',
  KeyG: 'guide',
  Escape: 'options',
  KeyP: 'photo',
  KeyM: 'map',
  KeyF: 'fill',
  KeyH: 'hint',
}
/** A letter goes by what is printed on the key, wherever that is. Anything else goes by where it is. */
const named = (e: KeyboardEvent) => (/^[a-z]$/i.test(e.key) ? 'Key' + e.key.toUpperCase() : e.code)

const nothing: ReadonlySet<string> = new Set()

export class Input {
  /** -1..1, y up. */
  readonly pointer = new T.Vector2(0, -0.2)
  readonly speed = new T.Vector2()
  down = false
  /** Radians asked for this frame, already scaled by time. */
  turnX = 0
  turnY = 0
  zoom = 0
  touch = held()
  pad = false
  /** Has the player moved at all yet? */
  moved = false
  onPress: () => void = () => {}
  onRelease: (tap: boolean) => void = () => {}
  onAction: (a: Action) => void = () => {}
  /** A gamepad, while there is something on the desk. */
  onNudge: (x: number, y: number) => void = () => {}
  /** True if whatever it was has been dealt with. */
  onSelect: () => boolean = () => false
  private space = false
  private flicked = false
  /** Decides what a press on this spot means: true grabs, false turns the camera. */
  wants: () => boolean = () => false
  enabled = true
  /** The same for fingers, which take a while to say what they mean. */
  told: Omit<Told, 'turn' | 'pinch' | 'fling'> | null = null
  /** Radians a second. */
  onFling: (x: number, y: number) => void = () => {}
  /** Every press is meant, wherever it is. */
  all = false
  readonly fingers = new Fingers({
    land: () => (this.all ? 0 : (this.told?.land() ?? Infinity)),
    grab: () => {
      this.down = true
      if (!this.all) this.told?.grab()
    },
    lead: () => this.told?.lead(),
    drop: (carried, quick) => {
      this.down = false
      this.told?.drop(carried, quick)
    },
    tap: () => this.told?.tap(),
    pass: () => this.told?.pass(),
    lose: () => {
      this.down = false
      this.told?.lose()
    },
    turn: (dx, dy) => this.drag(dx, dy),
    fling: (vx, vy) => {
      const k = this.grain()
      this.onFling(-vx * k, vy * k)
    },
    pinch: (by) => void (this.zoom -= (by / 320) * 1.2),
  })
  /** The pointer is this far above a finger, or there would be nothing to see but finger. Pixels. */
  over = 0
  /** And this far off to one side, or up, for as long as it is holding whatever it is holding. */
  readonly aside = new T.Vector2()
  /** The pointer stays where it is, whatever the fingers are up to. */
  pinned = false
  /** How far round a pixel goes, in radians. */
  grain: () => number = () => 3.4 / Math.min(this.el.clientWidth || 800, this.el.clientHeight || 600)

  private held = new Set<string>()
  /** Mouse buttons, really. */
  private presses = new Map<number, { x: number; y: number }>()
  private mode: 'none' | 'act' | 'turn' = 'none'
  private startX = 0
  private startY = 0
  private startAt = 0
  /** How long the button has been down, by the game's own clock. */
  private pressed = 0
  private far = 0
  private last = new T.Vector2()
  private pads = new Set<number>()

  constructor(readonly el: HTMLElement) {
    const at = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      this.aim(e.clientX - r.left, e.clientY - r.top)
    }
    /** Where on the canvas, for anything that is not a mouse. */
    const on = (e: PointerEvent): [number, number] => {
      const r = el.getBoundingClientRect()
      return [e.clientX - r.left, e.clientY - r.top]
    }
    el.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return
      el.focus?.()
      this.touch = e.pointerType !== 'mouse'
      this.pad = false
      this.moved = true
      try {
        el.setPointerCapture(e.pointerId)
      } catch {
        // A pointer that has already gone.
      }
      if (this.touch) {
        this.fingers.down(e.pointerId, ...on(e))
        this.follow()
        return
      }
      this.pinned = false
      this.presses.set(e.pointerId, { x: e.clientX, y: e.clientY })
      at(e)
      this.startX = e.clientX
      this.startY = e.clientY
      this.startAt = performance.now()
      this.pressed = this.far = 0
      if (e.button === 0 && !e.altKey && (this.all || this.wants())) this.begin()
      else this.mode = 'turn'
      if (e.button !== 0) this.far = 99
    })
    el.addEventListener('pointermove', (e) => {
      if (this.fingers.has(e.pointerId)) {
        this.fingers.move(e.pointerId, ...on(e))
        this.follow()
        return
      }
      if (e.pointerType === 'touch') return
      if (e.pointerType === 'mouse') this.touch = this.pinned = false
      const f = this.presses.get(e.pointerId)
      const dx = f ? e.clientX - f.x : 0,
        dy = f ? e.clientY - f.y : 0
      if (f) {
        f.x = e.clientX
        f.y = e.clientY
      }
      this.far = Math.max(this.far, Math.hypot(e.clientX - this.startX, e.clientY - this.startY))
      if (this.mode === 'turn' && f) this.drag(dx, dy)
      else {
        at(e)
        this.moved = true
        this.pad = false
      }
    })
    const up = (e: PointerEvent) => {
      if (this.fingers.has(e.pointerId)) return this.fingers.up(e.pointerId, e.type === 'pointercancel')
      if (!this.presses.delete(e.pointerId)) return
      if (this.mode === 'act') this.finish(this.isTap())
      else if (this.mode === 'turn' && this.isTap()) {
        // A tap on nothing in particular still counts as a tap.
        at(e)
        this.onPress()
        this.onRelease(true)
      }
      this.mode = 'none'
    }
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    el.addEventListener('contextmenu', (e) => e.preventDefault())
    el.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault()
        const k = e.deltaMode === 1 ? 24 : 1
        this.zoom += clamp(e.deltaY * k * (e.ctrlKey ? 0.006 : 0.0011), -0.25, 0.25)
      },
      { passive: false },
    )
    addEventListener('keydown', (e) => {
      const t = e.target as HTMLElement
      if (e.metaKey || e.ctrlKey) return
      // A slider wants its arrows, and nothing else.
      if (t?.matches?.('input') && /^(Arrow|Home|End|Page)/.test(e.code)) return
      const onButton = t?.matches?.('button,a,[role=button]')
      if (onButton && (e.code === 'Space' || e.code === 'Enter' || e.code === 'Tab')) return
      if (e.code === 'Space') this.space = true
      const does = keys[named(e)]
      if (!e.repeat && does) {
        if (e.code === 'Tab' && !this.enabled) return
        e.preventDefault()
        this.onAction(does)
      }
      if (/^(Arrow|Key[WASDQE]|Equal|Minus)/.test(e.code)) {
        this.held.add(e.code)
        if (e.code.startsWith('Arrow')) e.preventDefault()
      }
    })
    addEventListener('keyup', (e) => {
      if (e.code === 'Space') this.space = false
      this.held.delete(e.code)
    })
    addEventListener('blur', () => {
      this.space = false
      this.held.clear()
      this.fingers.clear()
      this.presses.clear()
      if (this.mode === 'act') this.finish(false)
      this.mode = 'none'
    })
  }
  /** How long somebody has been pressing on one spot, and nothing has come of it. Seconds. */
  get resting() {
    if (this.touch) return this.fingers.resting
    return this.mode === 'none' || this.far >= 8 ? 0 : this.pressed
  }
  /** Somebody is pressing, and on their way somewhere. */
  get going() {
    const f = this.fingers
    if (this.touch) return f.count > 1 || (f.count > 0 && f.far > STILL)
    return this.mode !== 'none' && this.far >= 8
  }
  /** Something has come to whoever is waiting for it: they have hold of it now. False if they have gone. */
  catch() {
    if (this.touch ? !this.fingers.catch() : this.mode === 'none') return false
    if (!this.touch) this.mode = 'act'
    this.down = true
    return true
  }
  private isTap() {
    return this.far < 8 && performance.now() - this.startAt < 320
  }
  private begin() {
    this.mode = 'act'
    this.down = true
    this.onPress()
  }
  private finish(tap: boolean) {
    this.down = false
    this.mode = 'none'
    this.onRelease(tap)
  }
  private drag(dx: number, dy: number) {
    const k = this.grain()
    this.turnX -= dx * k
    this.turnY += dy * k
  }
  /** Point at somewhere on the canvas. */
  private aim(x: number, y: number) {
    this.at(x, y, this.pointer)
  }
  /** The same place, the way a camera would say it. */
  at(x: number, y: number, out: T.Vector2) {
    return out.set((x / (this.el.clientWidth || 1)) * 2 - 1, 1 - (y / (this.el.clientHeight || 1)) * 2)
  }
  /** The pointer goes where the finger goes. */
  private follow() {
    if (this.fingers.count && !this.pinned)
      this.aim(this.fingers.x + this.aside.x, this.fingers.y + this.aside.y - this.over)
  }

  /** Somebody would like this to go a bit faster. */
  get leaning() {
    return this.space || this.pads.has(2)
  }

  /** Once a frame, before anything reads it. */
  poll(dt: number) {
    this.fingers.tick(dt)
    this.pressed += Math.min(dt, 0.1)
    this.follow()
    const h = this.enabled ? this.held : nothing
    const on = (...c: string[]) => (c.some((k) => h.has(k)) ? 1 : 0)
    const k = 1.7 * dt
    this.turnX += (on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft')) * k
    this.turnY += (on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown')) * k
    this.zoom += (on('KeyQ', 'Minus') - on('KeyE', 'Equal')) * dt * 0.9
    const pad = navigator.getGamepads?.().find((p) => p && p.connected && p.mapping === 'standard')
    if (pad) this.gamepad(pad, dt)
    this.speed.copy(this.pointer).sub(this.last).divideScalar(Math.max(dt, 1e-3))
    this.last.copy(this.pointer)
  }
  private gamepad(p: Gamepad, dt: number) {
    const dead = (v: number) => (Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84)
    const [lx, ly, rx, ry] = [0, 1, 2, 3].map((i) => dead(p.axes[i] ?? 0))
    const w = this.el.clientWidth || 1,
      ht = this.el.clientHeight || 1
    if (!this.enabled) {
      // Through a menu, a step at a time.
      const big = Math.max(Math.abs(lx), Math.abs(ly)) > 0.5
      const across = Math.abs(lx) > Math.abs(ly)
      if (big && !this.flicked) this.onNudge(across ? Math.sign(lx) : 0, across ? 0 : Math.sign(ly))
      this.flicked = big
    } else if (lx || ly) {
      this.pad = this.moved = true
      this.touch = this.pinned = false
      const k = 1.5 * dt
      this.pointer.x = clamp(this.pointer.x + (lx * Math.abs(lx) * k * ht) / w, -0.98, 0.98)
      this.pointer.y = clamp(this.pointer.y - ly * Math.abs(ly) * k, -0.98, 0.98)
    }
    if (this.enabled) {
      this.turnX += rx * 2.2 * dt
      this.turnY += -ry * 1.8 * dt
      this.zoom += ((p.buttons[6]?.value ?? 0) - (p.buttons[7]?.value ?? 0)) * dt * 0.9
    }
    const now = new Set<number>()
    p.buttons.forEach((b, i) => b.pressed && now.add(i))
    const hit = (i: number) => now.has(i) && !this.pads.has(i)
    const let_ = (i: number) => !now.has(i) && this.pads.has(i)
    if (!this.enabled) {
      if (hit(12)) this.onNudge(0, -1)
      if (hit(13)) this.onNudge(0, 1)
      if (hit(14)) this.onNudge(-1, 0)
      if (hit(15)) this.onNudge(1, 0)
      if (hit(0)) this.onSelect()
      if (hit(1)) this.onAction('options')
      this.pads = now
      return
    }
    if (hit(0)) {
      this.pad = true
      this.touch = this.pinned = false
      this.startAt = performance.now()
      this.pressed = this.far = 0
      this.begin()
    }
    if (let_(0) && this.mode === 'act') this.finish(performance.now() - this.startAt < 320)
    if (hit(1)) this.onAction('map')
    if (hit(2)) this.onAction('skip')
    if (hit(3)) this.onAction('guide')
    if (hit(9)) this.onAction('options')
    if (hit(8)) this.onAction('photo')
    this.pads = now
  }
  /** Forget this frame's turning, once it has been used. */
  clear() {
    this.turnX = this.turnY = this.zoom = 0
  }
}
