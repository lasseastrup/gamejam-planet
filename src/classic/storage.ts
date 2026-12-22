import { portRecharge, regrowTime, slots } from './forage.ts'
import { node, validNetwork } from './network.ts'
import { maxBends } from './belts.ts'
import { goods, machines, kinds, orders, realms, studies, type Stock } from './catalog.ts'
import { canRoute, find, legacyStart, type Game } from './sim.ts'

const key = 'pocket-industries.save.v1'
const positive = (n: number) => Number.isFinite(n) && n >= 0
const whole = (n: number) => Number.isSafeInteger(n) && n >= 0
const validDirection = (v: unknown) =>
  Array.isArray(v) && v.length === 3 && v.every(Number.isFinite) && Math.abs(Math.hypot(...v) - 1) < 0.001
const validBends = (v: unknown) =>
  Array.isArray(v) && v.length > 0 && v.length <= maxBends && v.every(validDirection)
const stockOk = (s: Stock) => s && goods.every((k) => positive(s[k]))

// An imported save is untrusted. Check all graph edges before simulating it.
export function decode(text: string): Game {
  const g: Game = JSON.parse(text)
  const check = (ok: unknown) => {
    if (!ok) throw new Error('Invalid save')
  }
  check(g.version === 1 && stockOk(g.bag) && stockOk(g.delivered))
  check(g.learned === undefined || (Array.isArray(g.learned) && g.learned.every((k) => goods.includes(k))))
  check(whole(g.stamp) && positive(g.clock) && whole(g.order) && g.order <= orders.length)
  check(g.landingNoticeSeen === undefined || typeof g.landingNoticeSeen === 'boolean')
  check(typeof g.sound === 'boolean' && ['auto', 'high', 'low'].includes(g.quality))
  check(
    Array.isArray(g.research) &&
      g.research.length === studies.length &&
      g.research.every((n) => whole(n) && n <= 5),
  )
  check(Array.isArray(g.planets) && whole(g.here) && g.here < g.planets.length)
  for (const [id, c] of g.planets.entries()) {
    check(whole(c.climate) && c.climate < realms.length && c.id === id && whole(c.seed) && whole(c.nextId))
    check(Array.isArray(c.sites) && Array.isArray(c.cargo))
    check(c.pilot === undefined || validDirection(c.pilot))
    check(c.portWait === undefined || (positive(c.portWait) && c.portWait <= portRecharge))
    check(
      c.regrowth === undefined ||
        (Array.isArray(c.regrowth) &&
          c.regrowth.length === slots.length &&
          c.regrowth.every((v, i) => positive(v) && v <= regrowTime[slots[i]])),
    )
    if (c.junctions === undefined) c.junctions = []
    check(Array.isArray(c.junctions))
    for (const j of c.junctions) {
      check(
        whole(j.id) && j.id < c.nextId && validDirection(j.at) && Array.isArray(j.links) && j.links.length,
      )
      check(j.next && typeof j.next === 'object' && Object.values(j.next).every(whole))
      for (const l of j.links) check(whole(l.target) && (l.bends === undefined || validBends(l.bends)))
    }
    if (c.sites.length === 0) {
      check(c.nextId === 0 && c.cargo.length === 0 && !c.junctions.length)
      continue
    }
    check(c.sites[0]?.kind === 'hub' && c.sites[0]?.id === 0)
    check(new Set([...c.sites, ...c.junctions].map((s) => s.id)).size === c.sites.length + c.junctions.length)
    for (const s of c.sites) {
      check(
        whole(s.id) &&
          s.id < c.nextId &&
          kinds.includes(s.kind) &&
          whole(s.level) &&
          s.level >= 1 &&
          s.level <= 6,
      )
      check(validDirection(s.at))
      check(s.pole === undefined || validDirection(s.pole))
      check(s.bends === undefined || (s.target !== null && validBends(s.bends)))
      check(whole(s.paid) && stockOk(s.inputs) && positive(s.progress) && s.progress <= 1)
      // In saves predating this flag, the game placed every Starport.
      if (s.starter === undefined) s.starter = s.kind === 'hub' || s.paid === 0
      check(typeof s.starter === 'boolean')
      // Older saves used 0 even for windmills and the Starport itself.
      if (s.target === 0 && !machines[s.kind].output) s.target = null
      if (s.target !== null) {
        check(machines[s.kind].output && node(c, s.target))
      }
      check(s.kind !== 'hub' || !s.id)
      check(!s.longArc || (s.target !== null && machines[s.kind].output))
      check([s.importStock, s.longArc, s.bonus].every((v) => v === undefined || typeof v === 'boolean'))
    }
    check(validNetwork(c))
    for (const p of c.cargo) {
      const a = find(c, p.from)!,
        b = find(c, p.to)!
      check(a && b && canRoute(a, b) && machines[a.kind].output === p.item)
      check(positive(p.t) && p.t <= 1 && positive(p.duration) && p.duration > 0)
      if (p.path !== undefined) {
        check(
          Array.isArray(p.path) &&
            p.path.length >= 2 &&
            p.path[0].from === p.from &&
            p.path.at(-1)?.to === p.to,
        )
        for (const [i, l] of p.path.entries()) {
          check(
            whole(l.from) &&
              whole(l.to) &&
              l.from < c.nextId &&
              l.to < c.nextId &&
              validDirection(l.start) &&
              validDirection(l.end),
          )
          check(!i || p.path[i - 1].to === l.from)
          check((l.bends === undefined || validBends(l.bends)) && !l.longArc)
        }
      }
      check(p.bends === undefined || validBends(p.bends))
      check(p.longArc === undefined || typeof p.longArc === 'boolean')
    }
  }
  // Grandfather each previously unlocked recipe. Unlearned ones follow
  // the same manual progression as a new campaign.
  if (g.learned === undefined) {
    g.learned = []
    const established = legacyStart(g) || g.planets.length >= 2
    if (g.planets[0].sites.length) g.learned.push('nectar')
    if (established || g.delivered.nectar >= 1) g.learned.push('dew')
    if (established || g.delivered.dew >= 1) g.learned.push('silk')
    if (g.planets.length >= 2 || g.delivered.silk >= 3) g.learned.push('wisp')
    if (g.planets.length >= 3) g.learned.push('seed')
  }
  return g
}
export function read() {
  const raw = localStorage.getItem(key)
  return raw ? decode(raw) : null
}
export function save(g: Game) {
  g.stamp = Date.now()
  localStorage.setItem(key, JSON.stringify(g))
}
export function backup(g: Game) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(g)], { type: 'application/json' }))
  a.download = 'pocket-industries-' + new Date().toISOString().slice(0, 10) + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10000)
}
