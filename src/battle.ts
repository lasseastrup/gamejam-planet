import { realms } from './catalog.ts'

export interface Blight {
  angle: number
  distance: number
  spin: number
  hp: number
  max: number
  speed: number
  flash: number
}
export interface Beam {
  a: number
  distance: number
  remaining: number
}
export interface Siege {
  world: number
  wave: number
  shield: number
  kills: number
  wait: number
  timer: number
  cooldown: number
  fire: number
  blight: Blight[]
  beams: Beam[]
  power: number
}
export function siege(world: number, research: number): Siege {
  return {
    world,
    wave: 0,
    shield: 5,
    kills: 0,
    wait: 1,
    timer: 0,
    cooldown: 0,
    fire: 0,
    blight: [],
    beams: [],
    power: 1 + research * 0.25,
  }
}
function damage(s: Siege, b: Blight, amount: number) {
  b.hp -= amount
  b.flash = 0.1
  if (b.hp <= 0) {
    s.kills++
    s.blight.splice(s.blight.indexOf(b), 1)
  }
}
export function pulse(s: Siege) {
  if (s.cooldown > 0 || !s.blight.length) return false
  s.cooldown = 9
  for (const enemy of [...s.blight]) damage(s, enemy, 3 * s.power)
  return true
}
export function fight(s: Siege, dt: number, aim?: number) {
  s.timer += dt
  s.cooldown = Math.max(0, s.cooldown - dt)
  s.fire -= dt
  s.beams = s.beams.filter((b) => (b.remaining -= dt) > 0)
  if (!s.blight.length) {
    if (s.wave === realms[s.world].waves) return 'won'
    s.wait -= dt
    if (s.wait > 0) return
    s.wait = 1.5
    s.wave++
    const count = 3 + s.wave + s.world
    for (let i = 0; i < count; i++) {
      const heavy = s.wave > 1 && i % 4 === 0
      const hp = (heavy ? 5 : 2) + Math.floor((s.world - 1) * 0.7)
      s.blight.push({
        hp,
        max: hp,
        angle: (i * Math.PI * 2) / count + s.wave * 2.15,
        spin: i % 2 ? 0.13 : -0.13,
        distance: 1.75 + i * 0.075,
        flash: 0,
        speed: 0.085 + 0.012 * s.world + 0.01 * s.wave,
      })
    }
  }
  for (const b of [...s.blight]) {
    b.angle += b.spin * dt
    b.distance -= b.speed * dt
    b.flash = Math.max(0, b.flash - dt)
    if (b.distance < 1.04) {
      s.blight.splice(s.blight.indexOf(b), 1)
      if (--s.shield <= 0) return 'lost'
    }
  }
  if (s.fire <= 0 && s.blight.length) {
    const priority = (b: Blight) => (aim === undefined ? -b.distance : Math.cos(b.angle - aim))
    const b = s.blight.reduce((x, y) => (priority(x) > priority(y) ? x : y))
    const directed = aim !== undefined && priority(b) > 0.79
    s.fire = directed ? 0.135 : 0.62
    damage(s, b, s.power)
    s.beams.push({ a: b.angle, distance: b.distance, remaining: 0.1 })
  }
}
