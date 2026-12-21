import { destinations } from './network'
import { icon, art, model } from './art'
import {
  goods,
  kinds,
  labels,
  machines,
  orders,
  realms,
  studies,
  type Item,
  type Kind,
  type Cost,
} from './catalog'
import {
  current,
  crafts,
  craftAvailable,
  entries,
  grid,
  missing,
  rate,
  objective,
  unlocked,
  unlockHint,
  upgradeCost,
  studyCost,
  find,
  afford,
  type Game,
  type Building,
} from './sim'

export const $ = (id: string) => document.getElementById(id)!
export type Tool = Kind | 'belt' | 'bulldoze'
// The one-time landing tool hands its key to the first factory.
export const tools: Tool[] = ['apiary', 'pump', 'mill', 'wind', 'hatchery', 'spire', 'belt', 'bulldoze']
export function visibleTools(g: Game): Tool[] {
  const { sites } = current(g)
  if (!sites.length) return ['hub']
  return tools.filter((k) => {
    if (k === 'belt') return sites.some((b) => machines[b.kind].output)
    if (k === 'bulldoze') return sites.length > 1
    return unlocked(g, k)
  })
}
export function name(k: Tool) {
  return k === 'belt' ? 'Belt' : k === 'bulldoze' ? 'Recycle' : machines[k].name
}
export function num(n: number) {
  return n >= 1e6
    ? (n / 1e6).toFixed(1) + 'm'
    : n >= 10000
      ? (n / 1000).toFixed(1) + 'k'
      : Math.floor(n).toLocaleString('en-US')
}
export const clock = (s: number) => Math.floor(s / 60) + 'm ' + Math.floor(s % 60) + 's'
export const planetName = (id: number) => realms[id]?.name || 'Sprout ' + String(id - 4).padStart(2, '0')
export const btn = (action: string, content: string, css = '') =>
  '<button class="' + css + '" data-do="' + action + '">' + content + '</button>'
export const item = (k: Item, n: number, red = false) =>
  '<span class="cost ' + (red ? 'bad' : '') + '">' + art(k) + num(n) + '</span>'
const total = (k: Item, g: Game) =>
  '<span class="cost">' + art(k) + '<span data-total="' + k + '">' + num(g.bag[k]) + '</span></span>'
export const costs = (c: Cost, g?: Game) =>
  entries(c)
    .map(
      ([k, n]) =>
        '<span class="cost" data-item="' +
        k +
        '" data-price="' +
        n +
        '">' +
        item(k, n, !!g && g.bag[k] < n) +
        '</span>',
    )
    .join('')
export const progress = (a: number, b: number) =>
  '<div class="progress"><div><span style="width:' +
  Math.min(100, (a / b) * 100) +
  '%"></span></div><b>' +
  Math.min(a, b) +
  ' / ' +
  b +
  '</b></div>'
const actions: Partial<Record<Kind, string>> = {
  apiary: 'Gather nectar',
  pump: 'Collect dew',
  mill: 'Spin silk',
  hatchery: 'Raise a wisp',
  spire: 'Grow a Worldseed',
}
export function workshop(g: Game) {
  const recipes = crafts.filter((k) => craftAvailable(g, k))
  const next = crafts.find((k) => !recipes.includes(k))
  return (
    '<p>Make one by hand to learn its machine. Your goods go into the vault. Belt deliveries to the Starport earn crowns and count toward orders.</p><div class="row flow">' +
    goods
      .slice(1)
      .map((k) => total(k, g))
      .join('') +
    '</div>' +
    recipes
      .map((k) => {
        const { output, needs } = machines[k]
        const learned = unlocked(g, k)
        const recipe = costs(needs, g) || 'Gather by hand'
        return (
          '<div class="craft">' +
          btn(
            'make-' + k,
            art(output!) +
              '<section>' +
              actions[k] +
              '<small>' +
              recipe +
              '</small></section>' +
              icon('Plus'),
            'tile',
          ) +
          (learned
            ? btn('plan-' + k, model(k) + 'Build ' + name(k), 'plan')
            : '<div class="plan">' + model(k) + '<br>' + name(k) + '</div>') +
          '</div>'
        )
      })
      .join('') +
    (next
      ? '<small>' +
        icon('LockKeyhole') +
        ' ' +
        (next === 'hatchery'
          ? 'Deliver 3 silk by belt'
          : next === 'spire'
            ? 'Settle Honeyvale'
            : next === 'pump'
              ? 'Gather nectar'
              : 'Collect dew') +
        ' to learn the next recipe.</small>'
      : '')
  )
}
const tutorial = [
  'Place a Silk mill on land. Leave room for an Apiary near trees and a Dew pump on water.',
  'Draw belts from an Apiary and a Dew pump to the Silk mill. Run a belt from the mill to your Starport. Only deliveries count. One spool unlocks Windmills and three teach you how to raise a wisp.',
  'Build a Windmill to expand the grid, then place a Hatchery on land. You can share your existing pump by splitting its belt.',
  'Draw a branch from the dew belt to the Hatchery. Connect the Silk mill to the Hatchery, then the Hatchery to the Starport.',
  'Zoom all the way out and choose Lagoon. Spend four wisps to settle it.',
  'Place a free Starport on Lagoon, then build three machines. Each planet has its own power grid. Starports share the vault.',
  'Open Research. All studies benefit every planet, including future settlements.',
  'Save 10 wisps to settle Honeyvale. It doubles nectar production.',
  'Connect an Apiary and a Hatchery to your Seed spire, or enable imports to use your stockpile. Run a belt from the spire to the Starport.',
  'Raise 18 wisps to settle the ice world. Switch off imports at the Seed spire to save up wisps.',
  'Settle Rosewood with 32 wisps. Hatcheries here work twice as fast.',
  'Spend five Worldseeds on the star map to germinate your own planet. Each new world makes production 15% faster everywhere.',
]
// Teach the first production loop within the first field order, so existing
// campaigns keep their order numbers and rewards.
export function foundingStep(
  g: Game,
): { title: string; hint: string; detail: string; action?: Tool | 'workshop' } | undefined {
  const { sites } = current(g)
  if (!sites.length)
    return {
      title: 'Landfall',
      hint: 'Place a free Starport on land.',
      detail:
        'Choose a permanent home for your Starport. It supplies four power and connects this planet to your vault. A spot near trees and water leaves room for your first belts.',
      action: 'hub',
    }
  const kind = crafts.find((k) => craftAvailable(g, k) && !unlocked(g, k))
  if (
    kind &&
    ((g.order === 0 && kind !== 'hatchery' && kind !== 'spire') ||
      (kind === 'hatchery' && g.order === 2) ||
      (kind === 'spire' && g.order === 8))
  )
    return {
      title: actions[kind]!,
      hint: 'Learn the ' + name(kind) + ' in the workshop.',
      detail:
        'Open your Starport workshop and choose “' +
        actions[kind] +
        '”. Make one by hand, then build the ' +
        name(kind) +
        ' to automate it. Connect its output by belt to start production.',
      action: 'workshop',
    }
}

function beltHint(g: Game) {
  const product = g.order === 1 ? 'mill' : g.order === 3 ? 'hatchery' : null
  if (!product) return
  const c = current(g)
  const sites = c.sites.filter((b) => b.kind === product)
  if (!sites.length) return
  const line = sites.find((b) => destinations(c, b).some((d) => !d.id)) ?? sites[0]
  if (!line.importStock) {
    const input = missing(c, line)[0]
    if (input) {
      const source = kinds.find((k) => machines[k].output === input)!
      if (!c.sites.some((b) => b.kind === source))
        return 'Build ' + name(source) + (source === 'pump' ? ' on water.' : ' on land.')
      if (
        !c.sites.some((b) => b.kind === source && b.target === null) &&
        input === 'dew' &&
        product === 'hatchery'
      )
        return 'Split a dew belt to the Hatchery.'
      return 'Draw · ' + name(source) + ' → ' + name(product)
    }
  }
  if (!destinations(c, line).some((d) => !d.id)) return 'Draw · ' + name(product) + ' → Starport'
}

export function orderContent(g: Game) {
  const step = foundingStep(g)
  if (step)
    return (
      '<div class="kicker">' +
      art('task') +
      'Field orders ' +
      icon('ChevronRight') +
      '</div><h2>' +
      step.title +
      '</h2><p>' +
      step.hint +
      '</p>'
    )
  const order = orders[g.order]
  if (!order)
    return (
      '<div class="kicker">' +
      icon('Trophy') +
      'Campaign complete</div><h2>World gardener</h2><p>Grow your constellation.</p>'
    )
  const [title, desc, goal, reward] = order,
    done = objective(g) >= goal
  return (
    '<div class="kicker">' +
    art('task') +
    'Field orders ' +
    icon('ChevronRight') +
    '</div><h2>' +
    title +
    '</h2>' +
    (done
      ? '<span class="claim">Claim ' + item('coin', reward) + '</span>'
      : '<p>' +
        (beltHint(g) ?? desc).replace('Silk mill', '<b>Silk mill</b>') +
        '</p>' +
        progress(objective(g), goal))
  )
}
export function ordersPage(g: Game) {
  const step = foundingStep(g)
  if (step)
    return (
      '<div class="feature">' +
      (step.action && step.action !== 'workshop' ? model(step.action) : art('task')) +
      '<h2>' +
      step.title +
      '</h2></div><p>' +
      step.detail +
      '</p>' +
      (step.action === 'workshop'
        ? btn('workshop', 'Open workshop', 'primary')
        : step.action
          ? btn(
              'plan-' + step.action,
              step.action === 'belt' ? 'Draw belt' : 'Place ' + name(step.action),
              'primary',
            )
          : btn('close', 'Back to work', 'primary'))
    )
  const o = orders[g.order]
  if (!o)
    return (
      '<p>All five worlds are settled. Grow new planets and power a larger industry.</p>' +
      btn('map', 'Grow worlds', 'primary')
    )
  return (
    '<div class="feature">' +
    art('task') +
    '<section><div class="kicker">Order ' +
    (g.order + 1) +
    ' of ' +
    orders.length +
    '</div><h2>' +
    o[0] +
    '</h2></section></div>' +
    '<p>' +
    tutorial[g.order] +
    '</p>' +
    progress(objective(g), o[2]) +
    (objective(g) >= o[2]
      ? btn('claim', 'Claim ' + item('coin', o[3]), 'primary')
      : beltHint(g)?.startsWith('Draw')
        ? btn('belts', 'Build belts', 'primary')
        : btn('close', 'Back to work', 'primary')) +
    (g.order < orders.length - 1 ? '<div class="kicker">Coming up</div>' : '') +
    orders
      .slice(g.order + 1, g.order + 4)
      .map((o) => '<div class="row"><b>' + o[0] + '</b>' + item('coin', o[3]) + '</div>')
      .join('')
  )
}
export function tray(available: Tool[]) {
  return (
    (available.includes('hub')
      ? ''
      : '<button data-do="workshop" aria-label="Workshop">' +
        icon('Hammer') +
        '<span>Workshop</span></button>') +
    available
      .map(
        (k) =>
          '<button data-do="tool-' +
          k +
          '" aria-label="' +
          name(k) +
          '"><kbd>' +
          (k === 'hub' ? 1 : tools.indexOf(k) + 1) +
          '</kbd>' +
          model(k) +
          '<span>' +
          name(k) +
          '</span></button>',
      )
      .join('')
  )
}
export function tip(g: Game, k: Tool) {
  if (k === 'belt')
    return '<h3>Route cargo</h3><p>Drag onto a belt to merge or from a belt to split. Longer lines cost more crowns. Lift on open terrain to continue later.</p>'
  if (k === 'bulldoze')
    return '<h3>Recycle</h3><p>Remove a belt section or recover the cost of a building and its upgrades.</p>'
  if (k === 'hub')
    return '<h3>Starport · Free</h3><p>Place once on land. Provides four power and access to your vault. Its location is permanent.</p>'
  const spec = machines[k]
  return (
    '<div class="row"><h3>' +
    name(k) +
    '</h3>' +
    costs({ coin: spec.gold }, g) +
    '</div><p>' +
    spec.text +
    '</p>' +
    (unlocked(g, k)
      ? '<div class="row">' +
        (spec.output
          ? '<span>' + costs(spec.needs) + icon('ArrowRight') + item(spec.output, 1) + '</span>'
          : '') +
        '<small>' +
        art('power') +
        (spec.draw > 0 ? '−' : '+') +
        Math.abs(spec.draw) +
        '</small></div>'
      : '<b class="gold">' + unlockHint(g, k) + '</b>')
  )
}
function routeLabel(c: ReturnType<typeof current>, b: Building) {
  const ends = destinations(c, b)
  return ends.length === 1 ? name(ends[0].kind) : ends.length + ' destinations'
}
export function inspect(g: Game, s: Building) {
  const c = current(g),
    spec = machines[s.kind]
  const needs = missing(c, s)
  const speed = rate(g, c, s) * grid(c).efficiency
  const destination = s.target !== null
  const count = entries(spec.needs)
    .map(
      ([item, n]) =>
        '<span class="cost">' +
        art(item) +
        '<b id="buffer-' +
        item +
        '">' +
        s.inputs[item] +
        '</b> / ' +
        n +
        '</span>',
    )
    .join('')
  return (
    '<div class="row"><div class="feature">' +
    model(s.kind) +
    '<section><small>Level ' +
    s.level +
    '</small><h3>' +
    spec.name +
    '</h3></section></div>' +
    btn('cancel', icon('X'), 'close') +
    '</div>' +
    (spec.output
      ? '<div class="row ingredients">' +
        count +
        icon('ArrowRight') +
        item(spec.output, 1) +
        '<small>' +
        (spec.period / speed).toFixed(1) +
        's</small></div><div class="progress"><div><span id="processing"></span></div></div>'
      : '<p>' + spec.text + '</p>') +
    (s.bonus ? '<small class="good">+30% location bonus</small>' : '') +
    (needs.length && !s.importStock
      ? '<small class="gold">Missing supplier · ' + needs.map((k) => labels[k]).join(', ') + '</small>'
      : '') +
    (count
      ? btn(
          'import',
          icon('ArrowLeftRight') + 'Vault imports ' + (s.importStock ? 'on' : 'off'),
          s.importStock ? 'good' : '',
        )
      : '') +
    (spec.output
      ? '<div class="row">' +
        btn(
          'reroute',
          model('belt') + (destination ? 'To ' + routeLabel(c, s) : 'Build belt') + icon('ChevronRight'),
          'link',
        ) +
        (destination
          ? '<button data-do="unlink" class="danger" title="Remove belt" aria-label="Remove belt">' +
            icon('X') +
            '</button>'
          : '') +
        '</div>'
      : '') +
    (destination && (find(c, s.target!) || s.longArc)
      ? btn(
          'arc',
          icon('Orbit') + (s.longArc ? 'Long route on' : 'Long route') + ' · 2× cargo, +4 power',
          s.longArc ? 'good arc' : 'arc',
        )
      : '') +
    (s.kind === 'hub'
      ? btn('workshop', icon('Hammer') + 'Workshop') +
        btn('tap', 'Collect ' + item('coin', s.level), 'primary')
      : '') +
    (s.level < 6
      ? '<small>' +
        (spec.output
          ? 'Upgrade adds 50% of base speed and draws 1 more power.'
          : s.kind === 'hub'
            ? 'Upgrade adds 4 power and 1 crown per tap.'
            : 'Upgrade adds 6 power.') +
        '</small>'
      : '') +
    '<div class="row">' +
    (s.level < 6
      ? btn('upgrade', icon('ChevronsUp') + 'Upgrade ' + costs({ coin: upgradeCost(s) }, g), 'upgrade')
      : '<small>Maximum level</small>') +
    (s.id ? btn('remove', icon('Trash2'), 'danger') : '') +
    '</div>'
  )
}

export function production(g: Game) {
  const c = current(g),
    power = grid(c)
  return (
    '<p>All Starports share one vault. Production continues on every settled world.</p>' +
    '<div class="row flow">' +
    goods.map((k) => total(k, g)).join('') +
    '</div>' +
    '<div class="row"><b>' +
    planetName(g.here) +
    '</b><span>' +
    art('power') +
    power.load +
    ' / ' +
    power.power +
    '</span></div>' +
    (!c.sites.length ? '<p>Place your free Starport on land to start the local grid.</p>' : '') +
    (power.efficiency < 1
      ? '<p class="bad">Grid at ' +
        Math.floor(100 * power.efficiency) +
        (unlocked(g, 'wind')
          ? '%. Build a Windmill to restore full speed.</p>'
          : '%. Recycle unused machines or upgrade the Starport.</p>')
      : '') +
    c.sites
      .map((s) => {
        const spec = machines[s.kind],
          needs = missing(c, s)
        const status = !spec.output
          ? '+' + -spec.draw * s.level + ' power'
          : s.target === null
            ? 'Idle · Build an output belt'
            : needs.length && !s.importStock
              ? 'Needs ' + needs.map((k) => labels[k]).join(', ')
              : ((60 * rate(g, c, s) * power.efficiency * (s.longArc ? 2 : 1)) / spec.period).toFixed(1) +
                '/min → ' +
                routeLabel(c, s)
        return btn(
          'site-' + s.id,
          model(s.kind) +
            '<section>' +
            spec.name +
            ' · Lv ' +
            s.level +
            '<small>' +
            status +
            '</small></section>' +
            icon('Crosshair'),
          'tile',
        )
      })
      .join('') +
    '<small>Rates show capacity with full inputs. Select a building to locate it.</small>'
  )
}
export function research(g: Game) {
  return (
    '<p>Permanent improvements for all worlds. Each study has five levels.</p><div class="row flow">' +
    goods
      .slice(0, 4)
      .map((k) => total(k, g))
      .join('') +
    '</div>' +
    studies
      .map((s, i) => {
        const level = g.research[i],
          price = studyCost(g, i)
        return btn(
          'study-' + i,
          art(s.icon) +
            '<section>' +
            s.name +
            ' · ' +
            level +
            '/5<small>' +
            s.text +
            '</small><div class="flow">' +
            (level === 5 ? 'Complete' : costs(price, g)) +
            '</div></section>' +
            (level === 5 ? icon('Check') : icon('Plus')),
          'tile ' + (afford(g.bag, price) && level < 5 ? 'available' : ''),
        )
      })
      .join('')
  )
}
export function guide() {
  return (
    '<p>Start each world by placing a free Starport on land. This permanent building powers your first machines and connects your world to the shared vault.</p>' +
    '<h3>Building from orbit</h3><p>Drag or use the arrow keys to orbit the planet. Pinch or scroll to zoom. Press R to reset the camera. Pick a tool, then tap a site. Hold Shift to build again. Select a building to upgrade it or change its output.</p>' +
    '<h3>Aligning factories</h3><p>Place one building anywhere it fits. Pick a nearby dot for the second building to set the grid direction. The dots follow the planet as you orbit. Hold Alt or tap Snap on to place freely.</p>' +
    '<h3>Building rows</h3><p>With a machine selected, drag on the planet to lay out a row. Start on an existing building to extend it, or start on a dot beside it for a parallel row. Drag from space to orbit while building.</p><p>Release to check the total cost. Red crosses mark blocked sites. Drag again to adjust, choose Build or press Enter to confirm, or cancel with × or Esc. You only pay when you confirm. Draw each output belt yourself.</p>' +
    kinds
      .map(
        (k) =>
          '<div class="tile">' +
          model(k) +
          '<section>' +
          name(k) +
          '<small>' +
          machines[k].text +
          '</small></section></div>',
      )
      .join('') +
    '<h3>Moving goods</h3><p>Select Belt, then drag from a supplier or its label to a highlighted destination. Curve around villages and bays. Longer belts take more time to deliver. To cross the horizon, lift on open terrain, orbit by dragging elsewhere, then continue from the gold dot.</p><p>You can also tap the supplier, tap the ground to add one or more bends, then tap the destination. Press Esc to discard your drawing.</p><p>Longer belts cost more crowns. Drag onto an existing line to merge. Drag from a belt to add a branch. Junctions alternate between compatible destinations with space. A full line pauses its suppliers. Connect spare machines directly to the Starport for crowns and shared stock. Vault imports can supply ingredients from any world.</p><p>Draw from the same supplier to reroute, or tap the × beside a machine’s route to disconnect it. Recycle removes individual sections. Belt costs are permanent. Cargo already on a belt finishes its journey.</p>' +
    '<h3>The long way round</h3><p>Switch on Long route at a supplier to send its belt around the far side. Starlight doubles every shipment. Mint rails mark these routes. They draw four extra power each and take longer to reach the destination. Switch Long route off to return to the path you drew.</p>' +
    '<h3>Starport workshop</h3><p>Gather two nectar, collect dew and spin silk by hand. Each first craft unlocks a machine. You can always make more for your vault. Deliver silk by belt to unlock Windmills and the wisp recipe. Settle Honeyvale to learn Worldseeds. Older settlements keep all the machines they already unlocked.</p>' +
    '<h3>Explore the system</h3><p>Zoom out or tap Star map to pull back from your planet. Drag to orbit the system, then choose a planet to fly there. Zoom in or press Esc to return. Spend wisps to settle new worlds in order. All your factories keep running while you travel.</p>' +
    '<h3>While away</h3><p>Production continues for up to two hours. Deep roots research extends that time. Longer absences use estimated output based on the first three minutes.</p>' +
    '<h3>Shortcuts</h3><p>1 Starport or Apiary · 2–6 buildings · 7 Belt · 8 Recycle · Arrows orbit · R center · H hide controls · M audio · Space pause · Esc cancel</p>'
  )
}
export function settings(g: Game) {
  return (
    '<p>Progress saves in this browser. Download a copy before switching devices.</p><div class="row"><b>Rendering</b><div class="flow">' +
    ['auto', 'high', 'low'].map((k) => btn('quality-' + k, k, g.quality === k ? 'chosen' : '')).join('') +
    '</div></div>' +
    '<small>High enables sun shadows. Low bakes terrain colors for lighter devices.</small>' +
    btn('save', icon('Download') + 'Download save', 'secondary') +
    btn('load', icon('Save') + 'Restore from file', 'secondary') +
    btn('reset', icon('RotateCcw') + 'New game', 'danger') +
    '<small>Pocket Industries · ' +
    clock(g.clock) +
    ' in production</small>'
  )
}
