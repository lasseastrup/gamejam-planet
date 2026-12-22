import './style.css'
import { construct, gridSlots, placementAt, planConstruction, type Plan } from './construction'
import { sampleStroke, smoothBends } from './belts'
import { collectPort, harvest, inReach, regrow, nextPick, sourceFor, sources, type Source } from './forage'
import type { Blossom } from './garden'
import { Globe } from './planet'
import { art, icon, type Glyph } from './art'
import {
  goods,
  machines,
  orders,
  realms,
  stock,
  labels,
  tint,
  studies,
  type Direction,
  type Item,
  type Kind,
} from './catalog'
import {
  fresh,
  craftAvailable,
  entries,
  settle,
  colony,
  current,
  grid,
  tick,
  recycle,
  route,
  find,
  collect,
  unlockHint,
  legacyStart,
  spend,
  studyCost,
  upgradeCost,
  catchUp,
  afford,
  type Building,
  type Game,
} from './sim'
import { connect, isBuilding, isTap, beltPrice, removeSection, type Port } from './network'
import { StarSystem } from './system'
import { OrbitSky } from './sky'
import { beltPort, burst, floating, paintFX, resizeEffects, type ConstructionOverlay } from './effects'
import { enable, wake, tone, flourish } from './audio'
import { backup, decode, read, save } from './storage'
import {
  $,
  name,
  num,
  btn,
  item,
  planetName,
  orderContent,
  foundingStep,
  ordersPage,
  production,
  guide,
  settings,
  tray,
  tip,
  tools,
  visibleTools,
  research,
  inspect,
  clock,
  type Tool,
} from './screens'

const dialog = $('dialog') as HTMLDialogElement
const stage = $('stage')
let g = fresh()
let storageError = false
let uncommitted: Game | undefined
let away = 0
let earnings = 0
let paused = false
let speed = 1
let building: Building | undefined
let tool: Tool | undefined
let supplier: Port | undefined
let stroke: Direction[] = []
let drawing: number | undefined
let snapEnabled = true,
  altHeld = false
let overlay: ConstructionOverlay | undefined
let row: { kind: Kind; start: Direction; pointer?: number; plan?: Plan } | undefined
let rowMarkup = ''
let menu = ''
let orderBody = ''
let elapsed = 0,
  bank = 0,
  lastSaved = 0,
  nextHud = 0
let messageTimer = 0,
  lastFloat = 0
let rates = stock()
let past: { time: number; bag: typeof rates }[] = []

function notify(text: string) {
  const box = $('message')
  if (dialog.open) dialog.append(box)
  box.textContent = text
  box.hidden = false
  clearTimeout(messageTimer)
  messageTimer = window.setTimeout(() => (box.hidden = true), 2800)
}
function persist() {
  if (storageError) return
  try {
    save(g)
  } catch {
    storageError = true
    notify('Storage unavailable. Download a save from Settings.')
  }
}
function returned() {
  const before = g.bag.coin
  away = catchUp(g, Date.now())
  regrow(g, away)
  earnings = g.bag.coin - before
  past = []
}
try {
  const loaded = read()
  if (loaded) {
    g = loaded
    returned()
  } else g.planets.push(colony(0))
} catch {
  storageError = true
  g = fresh()
  g.planets.push(colony(0))
}

function setup() {
  try {
    const v = new Globe($('planet') as HTMLCanvasElement)
    v.load(current(g), g.quality)
    return v
  } catch (error) {
    $('boot').textContent = 'The planet could not load. Check WebGL 2 support and reload.'
    throw error
  }
}
resizeEffects()
let view = setup()
const system = new StarSystem(view, chooseWorld)
system.prime(g)
const sky = new OrbitSky($('sky') as HTMLCanvasElement)
enable(g.sound)
function round(action: string, glyph: Glyph, title: string) {
  return (
    '<button class="round" data-do="' +
    action +
    '" aria-label="' +
    title +
    '" title="' +
    title +
    '">' +
    icon(glyph) +
    '</button>'
  )
}
function header() {
  $('location').innerHTML = art('map') + '<span>' + planetName(g.here) + '</span>' + icon('ChevronRight')
  $('controls').innerHTML =
    '<button data-do="research" id="research" aria-label="Research" title="Research">' +
    art('research') +
    '</button>' +
    '<button id="speed" data-do="speed" aria-label="Change game speed" title="Game speed">' +
    speed +
    '×</button>' +
    round('pause', 'Pause', 'Pause') +
    round('settings', 'Settings', 'Settings')
  $('inventory').innerHTML = goods
    .map(
      (k) =>
        '<button data-do="goods-' +
        k +
        '" aria-label="' +
        labels[k] +
        '">' +
        art(k) +
        '<b id="num-' +
        k +
        '"></b></button>',
    )
    .join('')
  hud()
}

function html(el: HTMLElement, value: string) {
  if (el.dataset.content !== value) {
    el.dataset.content = value
    el.innerHTML = value
  }
}
let shownTools: Tool[] = []
let boundFlowers: Blossom[] | undefined
function updateTray() {
  const available = visibleTools(g)
  if ($('tools').dataset.tools === available.join(',')) return
  const fresh = shownTools.length
    ? available.filter((k) => !shownTools.includes(k) && k !== 'bulldoze' && k !== 'belt')
    : []
  shownTools = available
  const bar = $('tools')
  bar.dataset.tools = available.join(',')
  bar.innerHTML = tray(available)
  bar.style.setProperty('--count', String(bar.children.length))
  if (tool) bar.querySelector('[data-do="tool-' + tool + '"]')?.classList.add('active')
  for (const k of fresh) bar.querySelector('[data-do="tool-' + k + '"]')?.classList.add('unlocked')
  if (fresh.includes('wind')) flourish()
}
function hud() {
  const time = g.clock
  if (!past.length || time - past.at(-1)!.time >= 0.49) past.push({ time, bag: { ...g.delivered } })
  while (past.length > 1 && time - past[0].time > 15) past.shift()
  const first = past[0]
  for (const k of goods) {
    rates[k] = (g.delivered[k] - first.bag[k]) / Math.max(3, time - first.time)
    const display = num(g.bag[k])
    $('num-' + k).textContent = display
    const source = sourceFor(k)
    const button = $('num-' + k).parentElement!
    button.ariaLabel =
      labels[k] +
      ' · ' +
      display +
      ' · ' +
      (source && craftAvailable(g, source) ? 'Find ' + sources[source].name : 'Production')
    button.hidden = k !== 'coin' && !g.learned.includes(k) && !g.bag[k] && !g.delivered[k]
  }
  const step = foundingStep(g)
  if (boundFlowers !== view.garden.flowers) {
    boundFlowers = view.garden.flowers
    view.garden.bind($('forage'), gather)
  }
  view.garden.update(g, step?.gather)
  html($('order'), orderContent(g))
  $('order').title = step?.gather ? 'Find ' + sources[step.gather].name : 'Field orders'
  const { load, power } = grid(current(g))
  $('power').hidden = !load
  $('power').classList.toggle('bad', load > power)
  html($('power'), art('power') + '<b>' + load + '/' + power + '</b>' + (load > power ? ' Low power' : ''))
  $('speed').hidden = !current(g).sites.length
  $('research').hidden = current(g).sites.length < 2 && !g.learned.length
  updateTray()
  if (row?.plan) showRowCost(row.plan)
  $('research').classList.toggle(
    'ready',
    studies.some((_, i) => g.research[i] < 5 && afford(g.bag, studyCost(g, i))),
  )
  $('location').classList.toggle('ready', g.bag.wisp >= realms[g.planets.length]?.cost)
  if (building && !$('inspect').hidden) {
    const s = building
    if ($('processing')) $('processing').style.width = s.progress * 100 + '%'
    for (const k of goods) if ($('buffer-' + k)) $('buffer-' + k).textContent = String(s.inputs[k])
  }
  if (dialog.open) {
    dialog
      .querySelectorAll<HTMLElement>('[data-total]')
      .forEach((x) => (x.textContent = num(g.bag[x.dataset.total as Item])))
    if (menu === 'research')
      dialog.querySelectorAll<HTMLElement>('[data-do^="study-"]').forEach((button) => {
        const i = Number(button.dataset.do!.split('-')[1])
        button.classList.toggle('available', g.research[i] < 5 && afford(g.bag, studyCost(g, i)))
      })
    if (menu === 'order') {
      const content = ordersPage(g)
      if (content !== orderBody) show('order', 'Field orders', content)
    }
  }
  if (dialog.open || building)
    document.querySelectorAll<HTMLElement>('[data-price]').forEach((x) => {
      x.firstElementChild?.classList.toggle('bad', g.bag[x.dataset.item as Item] < Number(x.dataset.price))
    })
  if (system.active) system.update(g)
}

function cancel() {
  stopControls()
  view.pilot.stop()
  row = overlay = undefined
  rowMarkup = ''
  tool = undefined
  supplier = undefined
  stroke = []
  drawing = undefined
  building = undefined
  view.highlight()
  stage.classList.remove('build')
  $('tools').querySelector('.active')?.classList.remove('active')
  $('mode').hidden = $('inspect').hidden = $('help').hidden = true
  $('mode').replaceChildren()
  $('inspect').replaceChildren()
}
function mode(text: string) {
  $('mode').hidden = false
  $('mode').innerHTML = text + btn('cancel', icon('X'), 'close')
}
function chooseSupplier() {
  supplier = undefined
  stroke = []
  drawing = undefined
  view.highlight()
  $('message').hidden = true
  $('mode').hidden = false
  $('mode').innerHTML = 'Drag from a machine or belt' + btn('cancel', 'Done', 'belt-done')
}
function select(k: Tool) {
  if (tool === k) {
    cancel()
    return
  }
  if ((k === 'belt' || k === 'bulldoze') && !visibleTools(g).includes(k)) return
  if (k !== 'belt' && k !== 'bulldoze') {
    const hint = unlockHint(g, k)
    if (hint) {
      notify(hint + ' to unlock ' + name(k))
      return
    }
  }
  cancel()
  tool = k
  stage.classList.add('build')
  document.querySelector('[data-do="tool-' + k + '"]')?.classList.add('active')
  if (k === 'belt') chooseSupplier()
  else if (k === 'hub') mode('Free Starport · Choose a permanent site on land')
  else if (k === 'bulldoze') mode('Choose a building or belt section')
  else {
    cursor = undefined
    $('message').hidden = true
    showBuildTool(k)
    previewPlacement()
  }
}

function showBuildTool(kind: Kind) {
  rowMarkup = ''
  const snap = snapEnabled && !altHeld
  const label = kind === 'pump' ? 'Water' : kind === 'wind' ? 'Anywhere' : 'Land'
  mode(
    '<span class="build-info"><b>' +
      name(kind) +
      '</b><small>' +
      label +
      ' · Drag for a row</small></span>' +
      item('coin', machines[kind].gold) +
      '<button data-do="snap" class="snap" aria-pressed="' +
      snap +
      '" title="Toggle grid snapping · Hold Alt for free placement">' +
      (snap ? 'Snap on' : 'Free') +
      '</button>',
  )
}

function showRowCost(plan: Plan) {
  const short = Math.ceil(plan.cost - g.bag.coin)
  const issue = plan.error || (short > 0 ? 'Need ' + num(short) + ' more crowns' : '')
  const moving = row?.pointer !== undefined
  const markup =
    '<span class="build-info"><b>' +
    plan.lots.length +
    ' × ' +
    name(plan.kind) +
    '</b><small class="' +
    (issue ? 'bad' : '') +
    '">' +
    (issue || (moving ? 'Release to review' : 'Drag again to adjust')) +
    '</small></span>' +
    item('coin', plan.cost, short > 0) +
    (moving
      ? ''
      : '<button data-do="construct" class="belt-done" ' + (issue ? 'disabled' : '') + '>Build</button>')
  if (markup === rowMarkup) return
  rowMarkup = markup
  mode(markup)
}

function showInspector(b: Building) {
  cancel()
  building = b
  view.highlight(b.at)
  $('inspect').innerHTML = inspect(g, b)
  $('inspect').hidden = false
  hud()
}
function reroute(b: Port) {
  if (isBuilding(b) && !machines[b.kind].output) {
    notify('Choose a building with an output')
    return
  }
  if (tool !== 'belt') select('belt')
  supplier = b
  stroke = []
  $('message').hidden = true
  view.highlight(b.at)
  mode(
    !isBuilding(b)
      ? 'Split belt · Draw to a target'
      : name(b.kind) + ' ' + art(machines[b.kind].output!) + ' · Draw to a target',
  )
}

function beltAt(x: number, y: number) {
  return beltPort(view, x, y)
}

function endStroke(x: number, y: number, dragged: boolean) {
  const b = beltAt(x, y)
  const at = view.surfaceAt(x, y)
  if (!supplier) {
    if (b) reroute(b)
    else notify('Start on a supplier or belt')
    return
  }
  if (b === supplier || (!at && !b)) {
    chooseSupplier()
    return
  }
  if (!b && at) {
    sampleStroke(stroke, at)
    const price = beltPrice(g, supplier.at, at, smoothBends(supplier.at, stroke, at))
    mode(
      'Continue from the dot' +
        item('coin', price, price > g.bag.coin) +
        btn('restart', 'Redraw', 'belt-done'),
    )
    return
  }
  if (!b) return
  if (!dragged && stroke.length === 0) {
    notify('Drag a path or tap the ground to add a bend')
    return
  }
  const bends = smoothBends(supplier.at, stroke, b.at)
  const split = !isBuilding(supplier),
    merge = !isBuilding(b)
  const before = g.bag.coin
  const error = connect(g, supplier, b, bends)
  if (error) {
    if (dragged) chooseSupplier()
    notify(error)
    return
  }
  view.refreshBelts()
  tone(520, 780)
  burst(x, y, '#8cffd7', 6)
  chooseSupplier()
  notify(
    (split && merge ? 'Belts joined' : split ? 'Belt split' : merge ? 'Belts merged' : 'Belt built') +
      ' · −' +
      (before - g.bag.coin) +
      ' crowns',
  )
  hud()
  persist()
}

function show(id: string, title: string, body: string) {
  stopControls()
  const scroll = menu === id ? dialog.scrollTop : 0
  if (dialog.contains($('message'))) document.body.append($('message'))
  menu = id
  if (menu === 'order') orderBody = body
  $('help').hidden = true
  dialog.innerHTML =
    '<header><h2>' +
    title +
    '</h2>' +
    btn('close', icon('X'), 'close') +
    '</header><article>' +
    body +
    '</article>'
  dialog.setAttribute('aria-label', title)
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = scroll
}
function close() {
  if (dialog.contains($('message'))) document.body.append($('message'))
  menu = ''
  dialog.close()
  uncommitted = undefined
  paused = false
}
function changeWorld() {
  cancel()
  view.load(current(g), g.quality)
  system.prime(g)
  shownTools = []
  header()
}
function openSystem() {
  if (system.active) return
  if (dialog.open) close()
  cancel()
  cursor = undefined
  contacts.clear()
  stage.classList.remove('drag')
  $('message').hidden = true
  system.open(g)
}
function chooseWorld(id: number) {
  if (!system.ready) return
  if (!g.planets[id]) {
    system.select(g, id)
    return
  }
  if (dialog.open) close()
  const changed = g.here !== id
  g.here = id
  view = system.land(g)
  if (changed) {
    shownTools = []
    header()
    persist()
  }
  tone(280, 510)
}
function placement(plan: Plan, repeat = false) {
  const { kind: k, lots } = plan
  if (plan.error) return notify(plan.error)
  if (!construct(g, view.land, plan)) {
    notify(g.bag.coin < plan.cost ? 'Need more crowns. Tap your Starport to collect.' : 'Choose another site')
    return
  }
  view.rebuild()
  for (const lot of lots) {
    const p = view.screen(lot.at, 0.025)
    if (p) burst(p.x, p.y, '#ffde77', lots.length > 1 ? 6 : 16)
  }
  tone(330, 615)
  if (!repeat || k === 'hub') cancel()
  else clearRow()
  if (k === 'hub' && !g.learned.length)
    notify(
      matchMedia('(pointer:coarse)').matches
        ? 'Drag the saucer to steer · Tap a flower to harvest'
        : 'Steer with WASD · Tap a flower or press E nearby',
    )
  else if (grid(current(g)).efficiency < 1)
    notify(unlockHint(g, 'wind') ? 'Low power · Upgrade your Starport' : 'Low power · Build a Windmill')
  else if (k !== 'hub')
    notify(
      (lots.length > 1 ? lots.length + ' × ' : '') +
        name(k) +
        ' built' +
        (lots.length === 1 && lots[0].bonus ? ' · +30% yield' : '') +
        (machines[k].output ? ' · Connect with Belt' : ''),
    )
  hud()
  persist()
}
function visitPort(b: Building) {
  const wait = current(g).portWait
  if (wait) return notify('Next Starport pickup in ' + Math.ceil(wait) + 's')
  view.pilot.fly({ kind: 'hub', at: b.at })
}
function workNearby() {
  const c = current(g)
  const flower = view.garden.flowers.find((f) => f.available && inReach(c, f.at))
  if (flower) return gather(flower)
  const hub = c.sites[0]
  if (hub && inReach(c, hub.at)) return visitPort(hub)
  notify('Drag the saucer to steer · Tap a plant to fly there')
}
function locate(kind: Source) {
  if (dialog.open) close()
  cancel()
  view.garden.locate(kind, elapsed, view)
}

function gather(f: Blossom) {
  if (
    tool ||
    system.active ||
    paused ||
    dialog.open ||
    $('hud').hidden ||
    !f.available ||
    !view.garden.flowers.includes(f)
  )
    return
  if (f.wait) {
    view.garden.indicate(f.kind, elapsed)
    return notify('Ready in ' + Math.ceil(f.wait) + 's · ' + name(f.kind) + ' automates this')
  }
  if (!afford(g.bag, machines[f.kind].needs)) return showMissing(f)
  if (view.pilot.target === f) return
  cancel()
  $('message').hidden = true
  view.pilot.fly(f)
  tone(385, 570, 0, 0.04)
}
function showMissing(f: Blossom) {
  const { needs } = machines[f.kind]
  const missing = entries(needs)
    .filter(([k, n]) => n > g.bag[k])
    .map(([k, n]) => n - g.bag[k] + ' ' + k)
    .join(' + ')
  const required = nextPick(g, f.kind)
  view.garden.indicate(required, elapsed)
  notify('Need ' + missing + ' · Tap the ' + sources[required].name)
  tone(260, 175)
}
function finishPickup(f: Blossom) {
  const output = machines[f.kind].output!
  const first = !g.learned.includes(output)
  if (!harvest(g, f)) {
    if (!afford(g.bag, machines[f.kind].needs)) showMissing(f)
    return
  }
  const p = view.screen(f.at, 0.055)
  view.garden.harvest(f, elapsed)
  const label = output === 'wisp' ? 'Wisp' : output === 'seed' ? 'Worldseed' : labels[output]
  if (p) {
    floating(p.x, p.y - 12, '+1 ' + label, tint[output])
    burst(p.x, p.y, tint[output], 10)
  }
  if (first) flourish()
  else tone(520, 730)
  hud()
  persist()
}
function tap(x: number, y: number, repeat: boolean) {
  if ($('hud').hidden) {
    $('hud').hidden = false
    return
  }
  if (tool === 'belt') return endStroke(x, y, false)
  if (tool && tool !== 'bulldoze') {
    if (row) return clearRow()
    const at = view.surfaceAt(x, y, true)
    if (at) placement(planConstruction(view.land, tool, siteAt(tool, at).origin), repeat)
    else notify('Choose a spot on the planet')
    return
  }
  const { building: b } = view.pick(x, y)
  if (!tool) {
    const flower = view.garden.pick(x, y, view)
    if (flower) {
      const site = b && view.screen(b.at, 0.025)
      const petal = view.screen(flower.at, 0.04)!
      if (!site || Math.hypot(x - petal.x, y - petal.y) < Math.hypot(x - site.x, y - site.y))
        return gather(flower)
    }
  }
  if (tool === 'bulldoze') {
    const hit = view.beltHit(x, y, true)
    if (hit && isTap(hit) && (!b || beltAt(x, y) !== b)) {
      show(
        'cut',
        'Remove belt section?',
        '<p>Disconnected branches will also be removed. Moving cargo will finish its trip. Belt costs are permanent.</p>' +
          btn('cut-' + hit.segment.from + '-' + hit.segment.to, 'Remove section', 'danger') +
          btn('close', 'Cancel'),
      )
      return
    }
    if (!b?.id) {
      notify('Choose a belt or a machine other than the Starport')
      return
    }
    building = b
    act('remove')
  } else if (b) {
    if (!b.id && view.pilot.target?.kind === 'hub' && building === b) return
    showInspector(b)
    if (!b.id) visitPort(b)
  } else {
    if (touchesShip(x, y)) return workNearby()
    cancel()
    const at = view.surfaceAt(x, y, true)
    if (at) view.pilot.fly({ kind: 'flight', at })
  }
}
function claim() {
  const step = foundingStep(g)
  if (step) {
    if (step.gather) return locate(step.gather)
    if (tool !== 'hub') select('hub')
    return
  }
  if (collect(g)) {
    close()
    flourish()
    burst(innerWidth * 0.14, innerHeight * 0.24)
    hud()
    notify('Order complete · +' + orders[g.order - 1][3] + ' crowns')
    persist()
    if (g.order === orders.length) show('complete', 'A living constellation', ordersPage(g))
  } else show('order', 'Field orders', ordersPage(g))
}
function startGame(next: Game) {
  g = next
  storageError = false
  speed = 1
  if (!g.planets.length) g.planets.push(colony(0))
  returned()
  close()
  enable(g.sound)
  changeWorld()
  persist()
}
function openSave() {
  const picker = document.createElement('input')
  picker.type = 'file'
  picker.accept = '.json'
  picker.onchange = async () => {
    const file = picker.files?.[0]
    if (!file) return
    try {
      if (file.size > 5000000) throw Error()
      uncommitted = decode(await file.text())
      show(
        'restore',
        'Replace this game?',
        '<p>The file contains ' +
          uncommitted.planets.length +
          ' planets. Restoring it will replace your local progress.</p>' +
          btn('restore', 'Restore game', 'primary') +
          btn('close', 'Cancel'),
      )
    } catch {
      notify('Could not read that save file.')
    }
  }
  picker.click()
}
function act(action: string) {
  const [cmd, arg] = action.split('-'),
    n = Number(arg)
  const c = current(g)
  const b = building
  $('help').hidden = true
  switch (cmd) {
    case 'snap':
      if (isMachine(tool) && !row) {
        snapEnabled = !snapEnabled
        showBuildTool(tool)
        previewPlacement()
      }
      break
    case 'construct':
      if (row?.plan && row.pointer === undefined) placement(row.plan)
      break
    case 'cancel':
      cancel()
      break
    case 'close':
      close()
      break
    case 'pause':
      paused = true
      show(
        'pause',
        'Paused',
        '<p>Your factories are standing still.</p>' +
          btn('close', icon('Play') + 'Resume', 'primary') +
          btn('save', 'Download save'),
      )
      break
    case 'speed':
      speed = speed === 1 ? 2 : speed === 2 ? 4 : 1
      $('speed').textContent = speed + '×'
      break
    case 'sound':
      g.sound = !g.sound
      enable(g.sound)
      wake()
      if (menu === 'settings') act('settings')
      persist()
      break
    case 'hide':
      if (dialog.open) close()
      cancel()
      $('hud').hidden = !$('hud').hidden
      break
    case 'settings':
      show('settings', 'Settings', settings(g))
      break
    case 'quality':
      g.quality = arg as Game['quality']
      changeWorld()
      persist()
      act('settings')
      break
    case 'save':
      backup(g)
      break
    case 'load':
      openSave()
      break
    case 'restore':
      if (uncommitted) startGame(uncommitted)
      break
    case 'reset':
      show(
        'reset',
        'Start over?',
        '<p>This replaces your progress on this device. Download a save first if you want to keep it.</p>' +
          btn('save', 'Download save') +
          btn('erase', 'Replace with new game', 'danger') +
          btn('close', 'Cancel'),
      )
      break
    case 'erase':
      startGame(fresh())
      break
    case 'home':
      if (dialog.open) close()
      cancel()
      view.camera.home()
      break
    case 'research':
      show('research', 'Research', research(g))
      break
    case 'study':
      if (g.research[n] >= 5) {
        notify('Study complete')
        break
      }
      if (!spend(g.bag, studyCost(g, n))) {
        notify('Not enough resources')
        break
      }
      g.research[n]++
      flourish()
      act('research')
      persist()
      break
    case 'guide':
      show('guide', 'Field guide', guide())
      break
    case 'goods': {
      const kind = sourceFor(arg as Item)
      if (kind && craftAvailable(g, kind)) locate(kind)
      else show('stats', 'Production', production(g))
      break
    }
    case 'stats':
      show('stats', 'Production', production(g))
      break
    case 'site': {
      close()
      const s = find(c, n)!
      view.camera.focusOn(s.at)
      showInspector(s)
      break
    }
    case 'cut':
      removeSection(c, n, Number(action.split('-')[2]))
      close()
      cancel()
      view.refreshBelts()
      hud()
      persist()
      break
    case 'map':
      openSystem()
      break
    case 'world':
      chooseWorld(n)
      break
    case 'settle':
      if (system.ready && settle(g, n, system.planet(n))) {
        flourish()
        chooseWorld(n)
      } else notify('Raise more wisps first')
      break
    case 'garden':
      show(
        'garden',
        'Grow a planet',
        '<p>Plant five Worldseeds to grow a new landscape. Pick a climate for its local bonus. All worlds gain 15% production.</p>' +
          realms
            .slice(1)
            .map((r, i) =>
              btn(
                'grow-' + (i + 1),
                '<img src="./worlds/' +
                  r.name +
                  '.webp" alt=""><section>' +
                  r.type +
                  '<small>' +
                  r.bonus +
                  '</small></section>' +
                  item('seed', 5),
                'planet tile',
              ),
            )
            .join(''),
      )
      break
    case 'grow': {
      if (g.planets.length < 5 || !spend(g.bag, { seed: 5 })) {
        notify('Deliver five Worldseeds first')
        break
      }
      const seed = crypto.getRandomValues(new Uint32Array(1))[0]
      g.planets.push(colony(g.planets.length, seed, n))
      system.populate(g)
      chooseWorld(g.planets.length - 1)
      flourish()
      break
    }
    case 'order':
    case 'claim':
      claim()
      break
    case 'tool':
      select(arg as Tool)
      break
    case 'belts':
      close()
      cancel()
      select('belt')
      break
    case 'restart':
      if (supplier) reroute(supplier)
      break
    case 'unlink':
      if (b && route(c, b, null)) {
        view.refreshBelts()
        showInspector(b)
        notify('Belt removed')
        persist()
      }
      break
    case 'reroute':
      if (b) reroute(b)
      break
    case 'arc':
      if (b && b.target !== null && machines[b.kind].output) {
        b.longArc = !b.longArc
        view.refreshBelts()
        showInspector(b)
        notify(
          b.longArc
            ? 'Starlight doubles deliveries on the far side'
            : b.bends
              ? 'Drawn route restored'
              : 'Taking the short route',
        )
        persist()
      }
      break
    case 'import':
      if (b) {
        b.importStock = !b.importStock
        showInspector(b)
        persist()
      }
      break
    case 'upgrade':
      if (!b || b.level >= 6) break
      if (!spend(g.bag, { coin: upgradeCost(b) })) {
        notify('Not enough crowns')
        break
      }
      b.paid += upgradeCost(b)
      b.level++
      view.rebuild()
      tone(590, 980)
      showInspector(b)
      persist()
      break
    case 'remove':
      if (b?.id)
        show(
          'remove',
          'Recycle ' + name(b.kind) + '?',
          '<p>Returns ' +
            b.paid +
            ' crowns. Attached belts will be removed. Remaining goods return to the vault.</p>' +
            btn('recycle', 'Recycle', 'primary') +
            btn('close', 'Cancel'),
        )
      break
    case 'recycle':
      if (b?.id) {
        recycle(g, b)
        close()
        cancel()
        view.rebuild()
        hud()
        persist()
      }
      break
  }
}
document.addEventListener('pointerdown', wake)
document.addEventListener('click', (e) => {
  const button = (e.target as Element).closest<HTMLElement>('[data-do]')
  if (button?.dataset.do) {
    if ((e as MouseEvent).detail > 0) button.blur()
    tone(414, 360, 0, 0.026)
    act(button.dataset.do)
  }
  if (e.target === dialog) {
    const r = dialog.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close()
  }
})
dialog.oncancel = (e) => {
  e.preventDefault()
  close()
}
const controls = new Set<string>()
let stick: { pointer: number; x: number; y: number } | undefined
const shipButton = $('saucer')
function stopControls() {
  controls.clear()
  stick = undefined
}
function touchesShip(x: number, y: number) {
  const p = view.pilotScreen()
  return p && Math.hypot(p.x - x, p.y - y) < Math.max(19, view.radius * 0.095)
}
function findShip() {
  view.camera.focusOn(view.pilot.up.toArray())
}
shipButton.onclick = (event) => {
  if (!event.detail && !shipButton.hidden) {
    if (shipButton.classList.contains('lost')) findShip()
    else workNearby()
  }
}
function positionShipButton() {
  const p = view.pilotScreen()
  const lost = !p || p.x < 12 || p.x > innerWidth - 12 || p.y < 12 || p.y > innerHeight - 12
  const wasLost = shipButton.classList.contains('lost')
  if (lost !== wasLost || !shipButton.ariaLabel) {
    shipButton.classList.toggle('lost', lost)
    shipButton.ariaLabel = shipButton.title = lost ? 'Find saucer (F)' : 'Drag to steer · Harvest nearby (E)'
  }
  const x = lost ? Math.min(innerWidth - 24, view.center.x + view.radius + 27) : p.x
  const y = lost ? view.center.y : p.y
  shipButton.style.left = x + 'px'
  shipButton.style.top = y + 'px'
  shipButton.toggleAttribute('data-flying', !!view.pilot.target || view.pilot.throttle > 0)
}
function fly(dt: number) {
  if (tool || system.active || dialog.open || $('hud').hidden) return false
  const x = stick?.x ?? +controls.has('KeyD') - +controls.has('KeyA')
  const y = stick?.y ?? +controls.has('KeyW') - +controls.has('KeyS')
  const arrived = view.pilot.advance(dt, view.camera.quaternion, x, y)
  if (arrived?.kind === 'hub' && collectPort(g)) {
    const port = current(g).sites[0]
    const p = view.screen(port.at, 0.04)
    if (p) {
      floating(p.x, p.y - 22, '+' + port.level, '#ffde6e')
      burst(p.x, p.y)
    }
    tone(700, 915)
    hud()
    persist()
  } else if (arrived) {
    const f = view.garden.flowers.find((f) => f === arrived)
    if (f) finishPickup(f)
  }
  return !!(x || y) && (!contacts.size || !!stick)
}

type Contact = {
  x: number
  y: number
  steer?: { x: number; y: number }
  find?: boolean
  moved: boolean
  port?: Port
  from?: Direction
}
const contacts = new Map<number, Contact>()
let cursor: { x: number; y: number } | undefined

function pinchDistance() {
  const [a, b] = contacts.values()
  return Math.hypot(a.x - b.x, a.y - b.y)
}

function isMachine(k: Tool | undefined): k is Exclude<Kind, 'hub'> {
  return !!k && k !== 'hub' && k !== 'belt' && k !== 'bulldoze'
}
function siteAt(k: Kind, at: Direction, dragging = false) {
  return placementAt(
    current(g).sites,
    view.land,
    k,
    at,
    view.screenRight(),
    k !== 'hub' && (!snapEnabled || altHeld),
    dragging,
  )
}

function clearRow() {
  row = overlay = cursor = undefined
  view.highlight()
  if (isMachine(tool)) {
    showBuildTool(tool)
    previewPlacement()
  }
}

function previewPlacement() {
  if (!tool || tool === 'belt' || tool === 'bulldoze' || row) return
  const at = cursor && view.surfaceAt(cursor.x, cursor.y, true)
  if (!at) {
    view.highlight()
    overlay = undefined
    // A touchscreen has no hover. Reveal the nearest visible patches
    // of grid when a tool is picked, without blanketing the whole world.
    if (!cursor && snapEnabled && !altHeld && tool !== 'hub' && !contacts.size) {
      const dots: Direction[] = []
      const right = view.screenRight()
      const front = view.camera.position.clone().normalize()
      const score = (b: Building) => front.x * b.at[0] + front.y * b.at[1] + front.z * b.at[2]
      const visible = current(g)
        .sites.filter((b) => score(b) > 0.26)
        .sort((a, b) => score(b) - score(a))
      for (const site of visible.slice(0, 4)) {
        for (const slot of gridSlots(site, right)) {
          if (!view.land.preview(tool, slot.at).error) dots.push(slot.at)
        }
        if (dots.length >= 30) break
      }
      overlay = { dots }
    }
    return
  }
  const { origin, dots } = siteAt(tool, at)
  const plan = planConstruction(view.land, tool, origin)
  overlay = { dots, plan }
  view.previewLots(tool, plan.lots)
}

function previewRow(x: number, y: number) {
  if (!row) return
  const end = view.surfaceAt(x, y, true)
  if (!end) {
    overlay = row.plan = undefined
    rowMarkup = ''
    view.highlight()
    mode('Return to the planet to continue')
    return
  }
  const { origin } = siteAt(row.kind, row.start, true)
  const plan = planConstruction(view.land, row.kind, origin, end)
  row.plan = plan
  showRowCost(plan)
  overlay = { dots: [], plan, row: true }
  view.previewLots(row.kind, plan.lots)
}

function setAlt(held: boolean) {
  if (altHeld === held) return
  altHeld = held
  if (!isMachine(tool)) return
  if (row) {
    const point = row.pointer !== undefined && contacts.get(row.pointer)
    if (point) previewRow(point.x, point.y)
  } else {
    showBuildTool(tool)
    previewPlacement()
  }
}

// The globe uses pointer events for every gesture. Suppress the browser's
// synthetic touch clicks here so a swipe can't swallow the next HUD tap
// or activate an inspector which just opened under the finger.
stage.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false })
stage.onpointerdown = (e) => {
  if (e.button || paused || system.active || contacts.size >= 2) return
  stage.setPointerCapture(e.pointerId)
  if (!contacts.size) view.camera.stop()
  const x = e.clientX,
    y = e.clientY
  const touch: Contact = { x, y, moved: false }
  if (!tool && !contacts.size && !$('hud').hidden) {
    if (e.target === shipButton && shipButton.classList.contains('lost')) touch.find = true
    else if (touchesShip(x, y)) {
      // A low pass can project the saucer over a stem. Keep a swipe
      // starting closer to the plant than the ship a camera gesture.
      const bloom = view.garden.pick(x, y, view)
      const petal = bloom && view.screen(bloom.at, 0.04)
      const pilot = view.pilotScreen()!
      if (!petal || Math.hypot(x - pilot.x, y - pilot.y) < Math.hypot(x - petal.x, y - petal.y))
        touch.steer = { x, y }
    }
  }
  if (isMachine(tool) && !contacts.size) {
    setAlt(e.altKey)
    touch.from = view.surfaceAt(x, y, true)
  }
  if (tool === 'belt' && contacts.size === 0) {
    const port = beltAt(x, y)
    const tip = stroke.at(-1) ?? supplier?.at
    const dot = tip && view.screen(tip, 0.013)
    if (supplier && dot && Math.hypot(dot.x - x, dot.y - y) < (stroke.length ? 23 : 10)) touch.port = supplier
    else if (port && (!isBuilding(port) || machines[port.kind].output) && (!supplier || port === supplier))
      touch.port = port
  }
  contacts.set(e.pointerId, touch)
  if (contacts.size === 2) {
    if (drawing !== undefined) chooseSupplier()
    if (row?.pointer !== undefined) clearRow()
    // Lifting either finger after a pinch must never place a building.
    stick = undefined
    for (const point of contacts.values()) {
      point.moved = true
      point.steer = undefined
    }
    cursor = undefined
    previewPlacement()
  }
}
stage.onpointermove = (e) => {
  const point = contacts.get(e.pointerId)
  if (system.active) return
  const x = e.clientX,
    y = e.clientY
  if (isMachine(tool)) setAlt(e.altKey)
  if (!point) {
    if (!contacts.size && e.pointerType !== 'touch') {
      cursor = { x, y }
      previewPlacement()
    }
    return
  }
  const dx = x - point.x,
    dy = y - point.y
  if (!point.moved && Math.hypot(dx, dy) < 4) return
  if (point.steer && !tool && contacts.size === 1) {
    if (!point.moved) cancel()
    point.moved = true
    point.x = x
    point.y = y
    const sx = x - point.steer.x,
      sy = point.steer.y - y
    const scale = Math.hypot(sx, sy) < 5 ? 0 : 1 / 50
    stick = { pointer: e.pointerId, x: sx * scale, y: sy * scale }
    stage.classList.add('drag')
    return
  }
  if (!point.moved && point.from && isMachine(tool)) {
    point.moved = true
    row = { kind: tool, start: point.from, pointer: e.pointerId }
    $('message').hidden = true
    cursor = undefined
  }
  if (row?.pointer === e.pointerId) {
    point.x = x
    point.y = y
    previewRow(x, y)
    return
  }
  if (!point.moved && point.port && tool === 'belt') {
    point.moved = true
    if (!supplier) reroute(point.port)
    drawing = e.pointerId
    $('message').hidden = true
    mode('Release on a highlighted target')
  }
  if (drawing === e.pointerId) {
    point.x = x
    point.y = y
    cursor = { x, y }
    const samples = e.getCoalescedEvents?.() ?? []
    for (const sample of samples.length ? samples : [e]) {
      const at = view.surfaceAt(sample.clientX, sample.clientY)
      if (at) sampleStroke(stroke, at)
    }
    if (supplier) {
      const target = beltAt(x, y)
      const at = target?.at ?? stroke.at(-1)
      if (at) {
        const price = beltPrice(g, supplier.at, at, smoothBends(supplier.at, stroke, at))
        const action = target && !isBuilding(target) ? 'Merge' : isBuilding(supplier) ? 'Draw belt' : 'Split'
        mode(action + ' ' + item('coin', price, price > g.bag.coin))
      }
    }
    return
  }
  if (!point.moved) {
    point.moved = true
    cursor = undefined
    previewPlacement()
  }
  stage.classList.add('drag')
  const pinch = contacts.size === 2 ? pinchDistance() : 0
  point.x = x
  point.y = y
  view.camera.orbit(dx / contacts.size, dy / contacts.size, stage.clientHeight)
  if (pinch > 0) {
    const distance = pinchDistance()
    if (distance > 0 && view.camera.dolly(distance / pinch)) openSystem()
  }
}
function release(e: PointerEvent) {
  if (!contacts.delete(e.pointerId)) return
  if (stick?.pointer === e.pointerId) stick = undefined
  if (row?.pointer === e.pointerId) clearRow()
  if (drawing === e.pointerId) chooseSupplier()
  if (!contacts.size) {
    stage.classList.remove('drag')
    if (isMachine(tool) && !row && e.pointerType === 'touch') previewPlacement()
  }
}
stage.onpointerup = (e) => {
  const point = contacts.get(e.pointerId)
  if (isMachine(tool)) setAlt(e.altKey)
  if (row?.pointer === e.pointerId) {
    previewRow(e.clientX, e.clientY)
    if (!row.plan || !row.plan.lots.length || paused || dialog.open) clearRow()
    else {
      row.pointer = undefined
      showRowCost(row.plan)
    }
  }
  if (drawing === e.pointerId) {
    drawing = undefined
    cursor = undefined
    if (!paused && !dialog.open) endStroke(e.clientX, e.clientY, true)
    else chooseSupplier()
  }
  release(e)
  if (point && !point.moved && !paused) {
    if (point.find) findShip()
    else tap(e.clientX, e.clientY, e.shiftKey)
  }
}
stage.onpointercancel = stage.onlostpointercapture = release
stage.onpointerleave = () => {
  cursor = undefined
  previewPlacement()
}
stage.oncontextmenu = (e) => {
  e.preventDefault()
  cancel()
}
stage.onwheel = (e) => {
  if (paused) return
  e.preventDefault()
  if (system.active) {
    if (e.deltaY) system.redirect(g, e.deltaY > 0)
    return
  }
  const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? stage.clientHeight : 1
  if (drawing !== undefined || row?.pointer !== undefined) return
  if (view.camera.dolly(0.95 ** (e.deltaY * unit * 0.009))) openSystem()
}
window.addEventListener('blur', () => {
  setAlt(false)
  stopControls()
})
document.addEventListener('keyup', (e) => {
  controls.delete(e.code)
  if (e.key === 'Alt') setAlt(false)
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Alt' && isMachine(tool) && !dialog.open) {
    e.preventDefault()
    setAlt(true)
    return
  }
  if (e.metaKey || e.ctrlKey || e.altKey || (e.repeat && !e.key.startsWith('Arrow'))) return
  if (dialog.open) {
    if (paused && e.code === 'Space') {
      e.preventDefault()
      close()
    }
    return
  }
  wake()
  if (system.active) {
    if (e.key === 'Escape') {
      if (system.ready) chooseWorld(g.here)
      else system.redirect(g, false)
    }
    return
  }
  if (
    e.key === 'Enter' &&
    row?.plan &&
    row.pointer === undefined &&
    !(e.target instanceof HTMLButtonElement)
  ) {
    e.preventDefault()
    placement(row.plan, e.shiftKey)
    return
  }
  if (e.key === 'Escape') {
    $('hud').hidden = false
    cancel()
  }
  if (!tool && !$('hud').hidden) {
    if (/^Key[WASD]$/.test(e.code)) {
      if (building) cancel()
      controls.add(e.code)
      return
    }
    if (e.code === 'KeyF') return findShip()
    if (e.code === 'KeyE') return workNearby()
  }
  if (e.key === 'h' || e.key === 'H') act('hide')
  if (e.key === 'r' || e.key === 'R') act('home')
  if (e.key === 'm' || e.key === 'M') act('sound')
  if (e.code === 'Space' && !(e.target instanceof HTMLButtonElement && e.target.matches(':focus-visible'))) {
    e.preventDefault()
    act('pause')
  }
  if (/^[1-8]$/.test(e.key) && !$('hud').hidden) {
    const k = e.key === '1' && !current(g).sites.length ? 'hub' : tools[Number(e.key) - 1]
    if (shownTools.includes(k)) select(k)
  }
  if (drawing !== undefined || row?.pointer !== undefined) return
  if (e.key === 'ArrowLeft') view.camera.orbit(-24, 0, stage.clientHeight)
  if (e.key === 'ArrowRight') view.camera.orbit(24, 0, stage.clientHeight)
  if (e.key === 'ArrowUp') view.camera.orbit(0, -24, stage.clientHeight)
  if (e.key === 'ArrowDown') view.camera.orbit(0, 24, stage.clientHeight)
})
document.onmouseover = (e) => {
  if (!matchMedia('(hover:hover)').matches) return
  const b = (e.target as Element).closest<HTMLElement>('button[data-do]')
  const box = $('help')
  const [cmd, arg] = (b?.dataset.do || '').split('-')
  if (!b || !['tool', 'goods'].includes(cmd)) {
    box.hidden = true
    return
  }
  const kind = sourceFor(arg as Item)
  const hint = kind && craftAvailable(g, kind) ? 'Find ' + sources[kind].name : 'Production'
  box.innerHTML =
    cmd === 'tool'
      ? tip(g, arg as Tool)
      : '<b>' + labels[arg as Item] + '</b> · +' + Number(rates[arg as Item].toFixed(1)) + '/s · ' + hint
  const r = b.getBoundingClientRect()
  box.hidden = false
  box.style.left =
    Math.max(9, Math.min(innerWidth - box.offsetWidth - 9, r.x + (r.width - box.offsetWidth) / 2)) + 'px'
  box.style.top = (cmd === 'tool' ? r.y - box.offsetHeight - 23 : r.bottom + 19) + 'px'
}
window.onresize = () => {
  resizeEffects()
  sky.resize()
  system.resize()
}
let last = performance.now()
document.onvisibilitychange = () => {
  if (document.hidden) {
    stopControls()
    persist()
    return
  }
  last = performance.now()
  if (!paused && !storageError) {
    returned()
    if (away > 60 && earnings > 0) notify('While away · +' + num(earnings) + ' crowns')
  }
}
window.onpagehide = persist

function frame(now: number) {
  const dt = Math.max(0, Math.min(0.8, (now - last) / 1000))
  last = now
  if (!paused && !document.hidden) {
    regrow(g, dt)
    const follow = fly(dt)
    if (view.advanceCamera(dt, follow) && (cursor || (isMachine(tool) && !contacts.size))) previewPlacement()
    elapsed += dt
    bank += dt * speed
    const oldCoins = g.delivered.coin
    while (bank >= 0.1) {
      tick(g, 0.1)
      bank -= 0.1
    }
    if (
      !dialog.open &&
      !system.active &&
      !$('hud').hidden &&
      g.planets.length === 1 &&
      current(g).sites.length > 0 &&
      g.delivered.coin > oldCoins &&
      elapsed - lastFloat > 0.85
    ) {
      const hub = view.screen(current(g).sites[0].at, 0.06)
      if (hub) {
        floating(
          hub.x,
          hub.y - Math.max(12, view.radius * 0.055),
          '+' + num(g.delivered.coin - oldCoins),
          '#ffe475',
        )
        lastFloat = elapsed
      }
    }
    if (elapsed > nextHud) {
      hud()
      nextHud = elapsed + 0.24
    }
    if (system.active) system.draw(g, elapsed, dt, bank)
    sky.draw(system.active ? system.sky : view.camera.quaternion)
    shipButton.hidden = system.active || !!tool || dialog.open || $('hud').hidden
    if (!system.active) {
      view.constructing = !!tool
      view.garden.interactive = !tool && !dialog.open && !$('hud').hidden
      view.draw(elapsed, dt, bank)
      if (!shipButton.hidden) positionShipButton()
    }
    if (!system.ready) {
      paintFX(
        elapsed,
        dt,
        view,
        tool === 'belt' ? { supplier, cursor, stroke, drawing: drawing !== undefined } : undefined,
        overlay,
      )
    }
    if (elapsed - lastSaved > 5) {
      persist()
      lastSaved = elapsed
    }
  }
  requestAnimationFrame(frame)
}
header()
const explainLanding = legacyStart(g) && !g.landingNoticeSeen
if (storageError) notify('Save unavailable. Use Settings to download your progress.')
else {
  if (explainLanding) g.landingNoticeSeen = true
  if (explainLanding || (away >= 90 && earnings > 0))
    show(
      'welcome',
      'Welcome back',
      (explainLanding
        ? '<p>This saved game started with a Starport and machines. In a new game you choose where every building goes.</p>'
        : '') +
        (earnings > 0
          ? '<p>Your factories ran for ' +
            clock(away) +
            '. The Starports earned ' +
            num(earnings) +
            ' crowns while you were away.</p>'
          : '') +
        btn('close', 'Continue', 'primary') +
        (explainLanding ? btn('reset', 'Start on an empty planet', 'secondary') : ''),
    )
  persist()
}
$('boot').hidden = true
requestAnimationFrame(frame)
