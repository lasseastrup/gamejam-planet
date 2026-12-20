import './style.css'
import { construct, gridSlots, placementAt, planConstruction, type Plan } from './construction'
import { sampleStroke, smoothBends } from './belts'
import { Globe } from './planet'
import { art, icon, type Glyph } from './art'
import {
  goods,
  machines,
  orders,
  realms,
  stock,
  labels,
  studies,
  type Direction,
  type Item,
  type Kind,
} from './catalog'
import {
  fresh,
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
import { siege, pulse, fight, type Siege } from './battle'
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
  atlas,
  briefing,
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
let supplier: Building | undefined
let stroke: Direction[] = []
let drawing: number | undefined
let snapEnabled = true,
  altHeld = false
let overlay: ConstructionOverlay | undefined
let row: { kind: Kind; start: Direction; pointer?: number; plan?: Plan } | undefined
let rowMarkup = ''
let battle: Siege | undefined
let aim: number | undefined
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
const view = setup()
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
  $('controls').innerHTML =
    round('pause', paused ? 'Play' : 'Pause', paused ? 'Resume' : 'Pause') +
    round('sound', g.sound ? 'Volume2' : 'VolumeX', g.sound ? 'Mute' : 'Enable sound') +
    round('settings', 'Settings', 'Settings')
  $('side').innerHTML = (['map', 'research', 'stats', 'guide'] as const)
    .map((k, i) => btn(k, '<i>' + art(k) + '</i>' + ['Star map', 'Research', 'Production', 'Guide'][i]))
    .join('')
  $('location').innerHTML =
    '<img alt="" src="./worlds/' +
    realms[current(g).climate].name +
    '.webp"><span>' +
    planetName(g.here) +
    '<small>' +
    realms[current(g).climate].type +
    '</small></span>' +
    icon('ChevronRight')
  $('camera').innerHTML =
    btn('speed', speed + '×', 'round') +
    round('home', 'LocateFixed', 'Reset camera') +
    round('hide', 'EyeOff', 'Hide controls')
  $('camera').firstElementChild?.setAttribute('title', 'Change game speed')
  $('order').dataset.do = 'order'
  $('power').dataset.do = 'stats'
  $('location').dataset.do = 'map'
  $('inventory').innerHTML = goods
    .slice(0, 5)
    .map((k) =>
      btn(
        'goods-' + k,
        art(k) + '<span><b id="num-' + k + '"></b><small id="rate-' + k + '"></small></span>',
      ),
    )
    .join('')
  for (const k of goods.slice(0, 5))
    document.querySelector('[data-do="goods-' + k + '"]')?.setAttribute('aria-label', labels[k])
  hud()
}

function html(el: HTMLElement, value: string) {
  if (el.dataset.content !== value) {
    el.dataset.content = value
    el.innerHTML = value
  }
}
let shownTools: Tool[] = []
function updateTray() {
  const available = visibleTools(g)
  if (available.length === shownTools.length && available.every((k, i) => k === shownTools[i])) return
  const fresh = shownTools.length
    ? available.filter((k) => !shownTools.includes(k) && k !== 'bulldoze' && k !== 'belt')
    : []
  shownTools = available
  const bar = $('tools')
  bar.innerHTML = tray(available)
  bar.style.setProperty('--count', String(available.length))
  if (tool) bar.querySelector('[data-do="tool-' + tool + '"]')?.classList.add('active')
  for (const k of fresh) bar.querySelector('[data-do="tool-' + k + '"]')?.classList.add('unlocked')
  if (fresh.length === 1) {
    notify(name(fresh[0]) + ' unlocked')
    flourish()
  }
}
function hud() {
  const time = g.clock
  if (!past.length || time - past.at(-1)!.time >= 0.49) past.push({ time, bag: { ...g.delivered } })
  while (past.length > 1 && time - past[0].time > 15) past.shift()
  const first = past[0]
  for (const k of goods.slice(0, 5)) {
    rates[k] = (g.delivered[k] - first.bag[k]) / Math.max(3, time - first.time)
    $('num-' + k).textContent = num(g.bag[k])
    const r = $('rate-' + k)
    r.textContent = '+' + Number(rates[k].toFixed(1)) + '/s'
    r.classList.toggle('none', !rates[k])
  }
  html($('order'), orderContent(g))
  const { load, power } = grid(current(g))
  $('power').hidden = !current(g).sites.length
  $('power').classList.toggle('bad', load > power)
  html(
    $('power'),
    art('power') + '<b>' + load + ' / ' + power + '</b> ' + (load > power ? 'Low power' : 'Power'),
  )
  updateTray()
  if (row?.plan) showRowCost(row.plan)
  document.querySelector('#side [data-do="research"]')?.classList.toggle(
    'ready',
    studies.some((_, i) => g.research[i] < 5 && afford(g.bag, studyCost(g, i))),
  )
  document
    .querySelector('#side [data-do="map"]')
    ?.classList.toggle('ready', g.bag.wisp >= realms[g.planets.length]?.cost)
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
  if (battle) {
    const b = battle
    $('wave').textContent = 'Wave ' + Math.max(1, b.wave) + ' / ' + realms[b.world].waves
    $('health').textContent = 'Shield ' + b.shield + ' / 5'
    $('pulse').textContent = b.cooldown > 0 ? 'Pulse · ' + Math.ceil(b.cooldown) + 's' : 'Pulse'
    ;($('pulse') as HTMLButtonElement).disabled = b.cooldown > 0
  }
}

function cancel() {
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
  $('mode').innerHTML = 'Drag from a supplier' + btn('cancel', 'Done', 'belt-done')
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
  else if (k === 'bulldoze') mode('Choose a building to recycle')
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
function reroute(b: Building) {
  if (!machines[b.kind].output) {
    notify('Choose a building with an output')
    return
  }
  if (tool !== 'belt') select('belt')
  supplier = b
  stroke = []
  $('message').hidden = true
  view.highlight(b.at)
  mode(name(b.kind) + ' ' + art(machines[b.kind].output!) + ' · Draw to a target')
}

function beltAt(x: number, y: number) {
  return beltPort(x, y) ?? view.pick(x, y).building
}

function endStroke(x: number, y: number, dragged: boolean) {
  const b = beltAt(x, y)
  const at = view.surfaceAt(x, y)
  if (!supplier) {
    if (b) reroute(b)
    else notify('Start on a supplier or its name')
    return
  }
  if (b === supplier || (!at && !b)) {
    chooseSupplier()
    return
  }
  if (!b && at) {
    sampleStroke(stroke, at)
    mode('Continue from the dot' + btn('restart', 'Redraw', 'belt-done'))
    return
  }
  if (!b) return
  if (!dragged && stroke.length === 0) {
    notify('Drag a path or tap the ground to add a bend')
    return
  }
  const bends = smoothBends(supplier.at, stroke, b.at)
  if (!route(current(g), supplier, b, bends)) {
    const item = labels[machines[supplier.kind].output!]
    if (dragged) chooseSupplier()
    notify('Draw to a machine that uses ' + item + ' or the Starport')
    return
  }
  view.refreshBelts()
  tone(520, 780)
  burst(x, y, '#8cffd7', 6)
  chooseSupplier()
  hud()
  persist()
}

function show(id: string, title: string, body: string) {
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
function changeWorld(c = current(g)) {
  cancel()
  view.battle = !!battle
  view.load(c, g.quality)
  shownTools = []
  if (!battle) header()
}
function chooseWorld(id: number) {
  if (id > g.planets.length) {
    notify('Reclaim ' + planetName(g.planets.length) + ' first')
    return
  }
  if (id === g.planets.length) {
    show('brief', 'Orbital defense', briefing(id, g))
    return
  }
  close()
  g.here = id
  changeWorld()
  persist()
}
function startFight(id: number) {
  if (id !== g.planets.length || g.bag.wisp < realms[id].cost) {
    notify('Raise more wisps at a Hatchery')
    return
  }
  close()
  battle = siege(id, g.research[4])
  changeWorld(colony(id))
  $('hud').hidden = true
  $('battle').hidden = false
  $('battle').innerHTML =
    '<div class="fightTop pane">' +
    btn('retreat', icon('ArrowLeft') + 'Retreat') +
    '<b id="wave"></b><span id="health"></span></div><div class="fightBottom"><b>Hold to focus fire</b><button id="pulse" data-do="pulse" class="primary">Pulse</button></div>'
  hud()
  tone(280, 860)
}
function finishFight(result: 'won' | 'lost' | 'retreat') {
  if (!battle) return
  const { world, kills } = battle
  const r = realms[world]
  if (result === 'won') {
    g.bag.wisp -= r.cost
    g.planets.push(view.colony)
    g.here = world
    flourish()
    burst(innerWidth / 2, innerHeight / 2, '#83ffce', 44)
  } else tone(370, 140)
  aim = battle = undefined
  $('battle').hidden = true
  $('hud').hidden = false
  changeWorld()
  persist()
  if (result === 'won')
    show(
      'liberated',
      r.name + ' reclaimed',
      '<div class="feature planet"><img src="./worlds/' +
        r.name +
        '.webp" alt=""><h3>' +
        r.bonus +
        '</h3></div><p>Your wisps cleared ' +
        kills +
        ' spores. Place a free Starport to connect this world to your vault. Power is local to this world.</p>' +
        btn('close', 'Start building', 'primary'),
    )
  if (result === 'lost')
    show(
      'lost',
      'Shield broken',
      '<p>Your fleet returned safely. Research Prism lenses for stronger attacks or focus the nearest spore before it reaches the shield.</p>' +
        btn('fight-' + world, 'Try again', 'primary') +
        btn('research', 'Research'),
    )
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
  if (grid(current(g)).efficiency < 1)
    notify(unlockHint(g, 'wind') ? 'Low power · Upgrade your Starport' : 'Low power · Build a Windmill')
  else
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
function tapHub(b: Building) {
  g.bag.coin += b.level
  g.minted += b.level
  const p = view.screen(b.at, 0.04)
  if (p) floating(p.x, p.y - 22, '+' + b.level, '#ffde6e')
  tone(700, 915)
  hud()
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
  if (tool === 'bulldoze') {
    if (!b?.id) {
      notify('Choose a machine other than the Starport')
      return
    }
    building = b
    act('remove')
  } else if (b) {
    if (!b.id) {
      tapHub(b)
      burst(x, y)
    }
    showInspector(b)
  } else cancel()
}
function claim() {
  if (!foundingStep(g) && collect(g)) {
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
      $('camera').firstElementChild!.textContent = speed + '×'
      break
    case 'sound':
      g.sound = !g.sound
      enable(g.sound)
      wake()
      header()
      persist()
      break
    case 'hide':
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
    case 'goods':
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
    case 'map':
      show('map', 'Star map', atlas(g))
      break
    case 'world':
      chooseWorld(n)
      break
    case 'fight':
      startFight(n)
      break
    case 'pulse':
      if (battle && pulse(battle)) tone(720, 100)
      break
    case 'retreat':
      finishFight('retreat')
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
      chooseWorld(g.planets.length - 1)
      flourish()
      break
    }
    case 'order':
    case 'claim':
      claim()
      break
    case 'plan':
      close()
      cancel()
      select(arg as Tool)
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
    case 'tap':
      if (b) tapHub(b)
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
function aimAt(e: PointerEvent) {
  aim = Math.atan2(e.clientY - view.center.y, e.clientX - view.center.x)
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
type Contact = { x: number; y: number; moved: boolean; port?: Building; from?: Direction }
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
  if (e.button || paused || contacts.size >= (battle ? 1 : 2)) return
  stage.setPointerCapture(e.pointerId)
  if (!contacts.size) view.camera.stop()
  const x = e.clientX,
    y = e.clientY
  const touch: Contact = { x, y, moved: false }
  if (!battle && isMachine(tool) && !contacts.size) {
    setAlt(e.altKey)
    touch.from = view.surfaceAt(x, y, true)
  }
  if (!battle && tool === 'belt' && contacts.size === 0) {
    const port = beltAt(x, y)
    const tip = stroke.at(-1)
    const dot = tip && view.screen(tip, 0.013)
    if (supplier && dot && Math.hypot(dot.x - x, dot.y - y) < 23) touch.port = supplier
    else if (port && machines[port.kind].output && (!supplier || port === supplier)) touch.port = port
  }
  contacts.set(e.pointerId, touch)
  if (battle) aimAt(e)
  if (contacts.size === 2) {
    if (drawing !== undefined) chooseSupplier()
    if (row?.pointer !== undefined) clearRow()
    // Lifting either finger after a pinch must never place a building.
    for (const point of contacts.values()) point.moved = true
    cursor = undefined
    previewPlacement()
  }
}
stage.onpointermove = (e) => {
  const point = contacts.get(e.pointerId)
  if (battle) {
    if (point) aimAt(e)
    return
  }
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
    if (distance > 0) view.camera.dolly(distance / pinch)
  }
}
function release(e: PointerEvent) {
  if (!contacts.delete(e.pointerId)) return
  if (row?.pointer === e.pointerId) clearRow()
  if (drawing === e.pointerId) chooseSupplier()
  if (!contacts.size) {
    aim = undefined
    stage.classList.remove('drag')
    if (isMachine(tool) && !row && e.pointerType === 'touch') previewPlacement()
  }
}
stage.onpointerup = (e) => {
  const point = contacts.get(e.pointerId)
  if (isMachine(tool)) setAlt(e.altKey)
  if (row?.pointer === e.pointerId) {
    previewRow(e.clientX, e.clientY)
    if (!row.plan || !row.plan.lots.length || paused || battle || dialog.open) clearRow()
    else {
      row.pointer = undefined
      showRowCost(row.plan)
    }
  }
  if (drawing === e.pointerId) {
    drawing = undefined
    cursor = undefined
    if (!paused && !battle && !dialog.open) endStroke(e.clientX, e.clientY, true)
    else chooseSupplier()
  }
  release(e)
  if (point && !point.moved && !battle && !paused) tap(e.clientX, e.clientY, e.shiftKey)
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
  if (battle || paused) return
  e.preventDefault()
  const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? stage.clientHeight : 1
  if (drawing !== undefined || row?.pointer !== undefined) return
  view.camera.dolly(0.95 ** (e.deltaY * unit * 0.009))
}
window.addEventListener('blur', () => setAlt(false))
document.addEventListener('keyup', (e) => {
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
  if (battle) {
    if (e.code === 'Space') {
      e.preventDefault()
      act('pulse')
    }
    if (e.key === 'Escape') act('retreat')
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
  box.innerHTML =
    cmd === 'tool' ? tip(g, arg as Tool) : '<b>' + labels[arg as Item] + '</b> · Incoming per second'
  const r = b.getBoundingClientRect()
  box.hidden = false
  box.style.left =
    Math.max(9, Math.min(innerWidth - box.offsetWidth - 9, r.x + (r.width - box.offsetWidth) / 2)) + 'px'
  box.style.top = (cmd === 'tool' ? r.y - box.offsetHeight - 23 : r.bottom + 19) + 'px'
}
window.onresize = () => {
  resizeEffects()
  sky.resize()
  view.resize()
}
let last = performance.now()
document.onvisibilitychange = () => {
  if (document.hidden) {
    persist()
    return
  }
  last = performance.now()
  if (!paused && !battle && !storageError) {
    returned()
    if (away > 60 && earnings > 0) notify('While away · +' + num(earnings) + ' crowns')
  }
}
window.onpagehide = persist

function frame(now: number) {
  const dt = Math.max(0, Math.min(0.8, (now - last) / 1000))
  last = now
  if (!paused && !document.hidden) {
    if (view.advanceCamera(dt) && (cursor || (isMachine(tool) && !contacts.size))) previewPlacement()
    elapsed += dt
    bank += dt * (battle ? 1 : speed)
    // A Seed spire cannot import the fleet currently defending another world.
    const oldCoins = g.delivered.coin
    const reserved = battle ? realms[battle.world].cost : 0
    g.bag.wisp -= reserved
    while (bank >= 0.1) {
      tick(g, 0.1)
      bank -= 0.1
    }
    g.bag.wisp += reserved
    if (
      !battle &&
      !dialog.open &&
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
    if (battle) {
      const shield = battle.shield,
        kills = battle.kills
      const result = fight(battle, Math.min(dt, 0.1), aim)
      if (battle.shield < shield) tone(180, 60)
      if (battle.kills > kills) tone(600, 930)
      if (result) finishFight(result)
    }
    if (elapsed > nextHud) {
      hud()
      nextHud = elapsed + 0.24
    }
    sky.draw(view.camera.quaternion)
    view.draw(elapsed, dt, bank)
    paintFX(
      elapsed,
      dt,
      view,
      battle,
      aim,
      tool === 'belt' ? { supplier, cursor, stroke, drawing: drawing !== undefined } : undefined,
      overlay,
    )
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
