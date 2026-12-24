/** Orientation. A perfectly ordinary game about drilling a planet. */
import * as T from 'three'
import { clamp, drip, ease, hash, into, lerp } from '../core/util'
import { skip } from '../play/day'
import type { Flotsam } from '../play/flotsam'
import type { Place } from '../play/place'
import type { Thing } from '../play/thing'
import { geometryOf } from '../play/models'
import { fling } from '../play/crate'
import { burst } from '../play/effects'
import { fromLonLat } from '../world/sculpt'
import type { Old } from '../ui/old'
import { scissors, Title } from './title'
import { decal } from '../render/decal'
import { pilotGeometry } from '../play/pilot'
import { meanwhile, you } from './beep'
import { DAY, portrait, type Director } from './director'
import { over, race, type Beat } from './runner'

const v = new T.Vector3(),
  w = new T.Vector3()
/** Where we stand while it still looks like any old planet: upside down. */
export const survey = {
  yaw: 0.42,
  pitch: 0.02,
  roll: 2.3,
  dist: 3.75,
  fov: 38,
  aim: [0, 0, 0] as [number, number, number],
  aperture: 0.05,
}

/** A sheep has been standing on his eyelid for some centuries. */
export function perch(d: Director) {
  const p = d.place('bram')
  const f = p.living.face
  const sheep = p.spawn('sheep', new T.Vector3(...fromLonLat(-0.27, 0.2)), { awake: true })
  sheep.grow.set(1)
  sheep.solo = sheep.mute = true
  sheep.state = 'hung'
  f.burden({ lidL: -0.36 })
  sheep.behave = () => {
    if (sheep.state !== 'hung') {
      sheep.behave = null
      f.burden({})
      return
    }
    p.living.ground.worldToLocal(f.lid(-1, 0.62, sheep.pos))
    sheep.dir.copy(sheep.pos).normalize()
    sheep.up
      .copy(sheep.dir)
      .lerp(w.set(0, 1, 0), 0.55)
      .normalize()
  }
  sheep.behave(0, 0)
  return sheep
}

/** Ten thousand years is long enough for a wood to grow on anybody. */
function overgrow(p: Place) {
  const f = p.living.face
  const wood: Thing[] = []
  const c = new T.Vector3()
  for (const side of [-1, 1] as const)
    for (let i = 0; i < 18; i++) {
      const a = i * 2.4 + side,
        r = 0.15 + 0.185 * Math.sqrt(i)
      const above = 0.5 + Math.sin(a) * r * 0.85,
        across = Math.cos(a) * r * 1.15
      if (side < 0 && Math.hypot(above - 0.62, across) < 0.34) continue
      const t = p.spawn(
        ['tree', 'pine', 'tree', 'bush'][i % 4] === 'bush' ? 'flower' : ['tree', 'pine', 'tree'][i % 3],
        c.set(0, 0, 1),
      )
      t.fixed = t.solo = t.mute = true
      t.state = 'hung'
      t.grow.set(0.42 + 0.3 * hash(i + side * 40))
      t.behave = () => {
        if (t.state !== 'hung') return
        p.living.ground.worldToLocal(f.lid(side, above, t.pos, across))
        f.eyes[side < 0 ? 0 : 1].root.getWorldPosition(c)
        p.living.ground.worldToLocal(c)
        t.up.copy(t.pos).sub(c).normalize()
        t.dir.copy(t.pos).normalize()
      }
      t.behave(0, 0)
      wood.push(t)
    }
  /** Off they come. */
  return function* shed(side: -1 | 1): Beat {
    for (const t of wood.splice(0)) {
      const mine = t.pos.x * side > 0
      if (!mine) {
        wood.push(t)
        continue
      }
      t.state = 'air'
      t.vel
        .copy(t.up)
        .multiplyScalar(0.75 + Math.random() * 0.5)
        .add(w.randomDirection().multiplyScalar(0.35))
      t.vel.y += 0.25
      t.grow.to = 0
      t.grow.k = 24
      t.leanZ.kick(9)
      burst(p, t.pos, {
        kind: ['leaf', 'puff'],
        n: 5,
        colour: ['#8fce54', '#d9b98a', '#5fae4a'],
        size: 0.018,
        speed: 0.4,
        up: 0.5,
        weight: 1.2,
        spin: 6,
      })
      setTimeout(() => p.things.includes(t) && p.remove(t), 1500)
    }
    yield 0.05
  }
}

export function* opening(d: Director, old: Old, flotsam: Flotsam): Beat {
  const g = d.game,
    p = d.place('bram'),
    f = p.living.face,
    s = g.saucer,
    sound = d.sound
  const nose = new T.Vector3(...fromLonLat(0, p.living.who.face.nose.y))
  const sheep = perch(d)
  sheep.fixed = true
  const shed = overgrow(p)
  d.ui?.root.classList.add('v1')
  f.snap('asleep')
  f.liveliness = 0
  skip(p, DAY)
  const gust = p.living.view.uniforms.uGust.value
  p.hungry = false
  g.rig.locked = true
  g.rig.cut(survey)
  g.hand.enabled = false
  s.away = true
  s.group.visible = false
  d.talk.scene++
  d.music('hold', 0.6)
  if (sound) sound.score.wantLevel = 0.8

  yield 1.1
  yield d.say('o1')
  // ---- the badge
  let colour = ''
  const shots = new Map<string, string>()
  const photo = (c: string) => {
    if (!shots.has(c))
      shots.set(c, d.ui!.studio.pose(pilotGeometry(c), 0.32, 0.1).toDataURL('image/webp', 0.9))
    return shots.get(c)!
  }
  if (d.ui) {
    g.input.el.classList.add('busy')
    old.badge(photo, (c) => {
      colour = c
      sound?.tick('open')
      sound?.engine.play('tom', { gain: 0.8, bus: 'effects' })
    })
  } else colour = g.save.colour
  d.asking = {
    who: 'M',
    text: 'badge',
    done: () => !!colour,
    solve: () => document.querySelectorAll<HTMLButtonElement>('#old .swatches button')[1]?.click(),
  }
  // Behind the paperwork, somebody is cutting out letters.
  d.runner.run(scissors())
  const said = d.say('o2')
  yield (dt) => said(dt) || !!colour
  if (!colour) {
    const more = d.say('o3')
    yield (dt) => more(dt) && !!colour
    yield () => !!colour
  }
  d.asking = null
  g.save.colour = colour
  s.paint(colour)
  d.ui?.options()
  yield 0.4
  yield d.say('o4')
  yield d.say('o5')
  old.closeDialog()
  g.input.el.classList.remove('busy')
  sound?.tick('close')
  yield 0.4
  yield d.say('o6')
  // ---- flying
  s.position.copy(g.stage.camera.position).add(v.set(0, 2.4, 0).applyQuaternion(g.stage.camera.quaternion))
  s.group.visible = true
  s.away = false
  sound?.beep('hi')
  old.mission('Fly about a bit.')
  g.rig.tether = { yaw: g.rig.yaw.x, pitch: g.rig.pitch.x, reach: 0.4 }
  g.rig.locked = false
  let travel = 0
  const last = g.input.pointer.clone()
  const flying = d.say('o7')
  let t = 0
  d.asking = { who: 'M', text: 'fly', done: () => travel > 3, solve: () => (travel = 9) }
  yield (dt) => {
    t += dt
    travel += Math.min(0.3, last.distanceTo(g.input.pointer)) + Math.abs(g.input.turnX) * 1.5
    last.copy(g.input.pointer)
    return flying(dt) && t > 3 && (travel > 3 || t > 14)
  }
  // ---- the crate
  g.rig.locked = true
  g.rig.frame({ ...survey, pace: 0.9 })
  const spot = p.dry(0.62, 0.36)
  p.clear(spot, 0.11)
  const crate = p.spawn('crate', spot, { drop: 0.9 })
  crate.solo = crate.mute = true
  g.hand.enabled = true
  g.hand.allow = (h) => h.kind === 'thing' && h.thing === crate
  old.mission('Pick up the crate. Hold to grab it.')
  let drill: Thing | null = null
  const off = g.on('grab', ({ thing }) => {
    if (thing !== crate) return
    // It is always a drill.
    const at = crate.pos.clone()
    g.hand.lose()
    fling(crate, (loud) =>
      sound?.engine.play('wood', { gain: 0.3 * loud, rate: 0.5 + 0.3 * Math.random(), bus: 'effects' }),
    )
    p.remove(crate)
    drill = p.spawn('drill', at.clone().normalize(), { awake: false })
    drill.solo = drill.mute = true
    drill.pos.copy(at)
    drill.grow.x = 0.3
    drill.grow.to = 1.25
    g.hand.take(drill, false)
    burst(p, at, {
      kind: ['puff', 'paper'],
      n: 22,
      colour: ['#d79a5e', '#f3dcb5', '#fff3dc'],
      size: 0.03,
      speed: 0.8,
      up: 0.5,
      weight: 1.6,
      spin: 6,
    })
    sound?.engine.play('smash', { gain: 0.35, rate: 0.6, bus: 'effects' })
  })
  d.asking = {
    who: 'M',
    text: 'crate',
    done: () => !!drill,
    solve: () => g.hand.take(crate, false),
  }
  const crateLine = d.say('o8')
  yield (dt) => crateLine(dt) || !!drill
  yield race(14, () => !!drill)
  if (!drill) yield race(d.say('o12'), () => !!drill)
  yield () => !!drill
  off()
  d.asking = null
  g.hand.allow = (h) => h.kind === 'thing' && h.thing === drill
  old.tool('Drill', d.ui ? d.ui.studio.portrait('drill') : '', true)
  yield d.say('o9')
  // ---- the X
  const x = decal(p, nose, 0.088, cross)
  p.living.ground.add(x)
  old.mission('Place the free Drill on the X.')
  sound?.engine.play('dink', { gain: 0.4, bus: 'effects' })
  let down = false,
    missed = 0
  const land = g.on('land', ({ thing }) => {
    if (thing !== drill) return
    if (thing.dir.distanceTo(nose) < 0.17) down = true
    else missed++
  })
  d.asking = {
    who: 'M',
    text: 'nose',
    done: () => down,
    solve: () => {
      if (!drill || drill.state === 'air') return
      if (g.hand.held === drill) g.hand.lose()
      drill.pos.copy(nose).multiplyScalar(1.3)
      p.release(drill, null)
    },
  }
  const place = d.say('o10')
  let nagged = 0,
    dither = 0
  yield (dt) => place(dt) || down
  while (!down) {
    if ((missed > nagged || (dither += 0.1) > 18) && !d.talk.now) {
      nagged = missed + 1
      dither = 0
      const nag = d.say('o13')
      yield (dt) => nag(dt) || down
    } else yield 0.1
  }
  land()
  d.asking = null
  // ---- business as usual
  const dr = drill as unknown as Thing
  g.hand.allow = () => false
  dr.fixed = true
  dr.stand(nose)
  x.visible = false
  dr.pos.multiplyScalar(0.986)
  old.mission('Extracting…')
  old.tool('Extracting', d.ui ? d.ui.studio.portrait('drill') : '')
  let running = true,
    spin = 0,
    dig = 0,
    paid = 0
  sound?.drill(true)
  dr.behave = (dt, time) => {
    if (!running) return
    spin = lerp(spin, 1, ease(3, dt))
    dr.leanX.x = Math.sin(time * 71) * 0.05 * spin
    dr.leanZ.x = Math.cos(time * 63) * 0.05 * spin
    dr.lift.x = Math.abs(Math.sin(time * 57)) * 0.12 * spin
    if ((dig -= dt) < 0) {
      dig = 0.05
      burst(p, dr.pos, {
        kind: ['puff', 'leaf'],
        n: 2,
        colour: ['#a98254', '#8fce54', '#d9b98a'],
        size: 0.018,
        speed: 0.4,
        up: 0.45,
        weight: 2.2,
        spin: 6,
        life: 0.6,
      })
    }
    if ((paid -= dt) < 0) {
      paid = 0.19
      old.earn(1)
      sound?.engine.play('dink', { gain: 0.1, rate: 1.5, bus: 'effects' })
    }
  }
  yield d.say('o11', { tail: 0.05 })

  // ---- "Ow."
  running = false
  sound?.drill(false)
  sound?.windDown(1.1)
  dr.leanX.set(0)
  dr.leanZ.set(0)
  dr.lift.set(0)
  old.mission('')
  old.tool('Not extracting', d.ui ? d.ui.studio.portrait('drill') : '')
  yield 0.35
  d.talk.rest.B = 'asleep'
  yield d.say('ow1', { tail: 0.85 })
  const b = s.pilot
  yield meanwhile(
    d,
    p,
    function* () {
      b.do('stare', { seconds: 9 })
      yield 1.1
      b.blink()
      yield 0.6
      const asks = d.runner.run(d.say('ow2'))
      yield 1.25
      b.do('shake', { seconds: 1.3 })
      yield () => asks.done
      yield 0.35
      // Then who was it?
      b.do('stare', { seconds: 9 })
      you(d, 3)
      yield 1.1
      // It is a very nice hill, the one behind it. It opens.
      delete d.talk.rest.B
      f.burden({ lidL: -1.6 })
      f.looking = true
      f.lookAt.copy(s.position)
      f.express('sleepy', { lid: 0.1 })
      g.rig.shake(0.16)
      sound?.engine.play('boom', { gain: 0.32, rate: 0.42, bus: 'effects', room: 0.85 })
      sound?.engine.play('guiro', { gain: 0.12, rate: 0.34, bus: 'effects', room: 0.6 })
      sound?.engine.play('strings', { note: 50, len: 4.4, attack: 1.6, release: 1, gain: 0.2, room: 0.7 })
      yield shed(1)
      yield 1.55
      // Oh no.
      b.turned = false
      yield 0.75
      f.blink()
      yield 0.95
    },
    { side: 0.05, off: 1.62, yaw: -0.12, pitch: 0.02, dist: 3.3, soft: 0.2 },
  )
  // Come round to the front, slowly, in case it goes away.
  g.rig.cut({ yaw: 0.3, pitch: 0.16, roll: 0.5, dist: 3.9, fov: 38, shift: [0, 0.2], aperture: 0.2 })
  g.rig.frame({
    yaw: 0,
    pitch: 0.08,
    roll: 0,
    dist: 3.3,
    fov: 36,
    shift: [0, 0.27],
    pace: 0.42,
    aperture: 0.2,
  })
  g.hand.post = [-0.58, -0.1]
  yield 1.2
  // And the other one. He goes cross-eyed.
  f.burden({ lidL: -0.36 })
  f.express('sleepy')
  yield shed(-1)
  yield 0.5
  dr.root.updateWorldMatrix(true, false)
  f.lookAt.setFromMatrixPosition(dr.root.matrixWorld).add(v.set(0, 0, 0.12))
  yield 1.2
  f.blink()
  yield d.say('ow3', { mood: 'sleepy', tail: 0.5 })
  f.express('worried')
  yield d.say('ow4', { tail: 0.5 })
  f.lookAt.copy(g.stage.camera.position)
  const title = new Title(g, sound, colour).ready()
  yield d.say('ow5', { mood: 'shy' })

  // ---- the build-up
  const m = p.living.who.face.mouth
  const mouth = f.point(0, m.y, 0.02)
  const at = g.stage.project(mouth, new T.Vector3())
  const breath = new T.Vector3(...fromLonLat(0, m.y)).multiplyScalar(1.12)
  g.rig.frame({ dist: 2.8, fov: 42, shift: [0, 0.22], pace: 0.5 })
  f.looking = false
  f.express('sneeze')
  const build = d.say('ow6', { mood: 'sneeze', tail: 0 })
  sound?.engine.play('timproll', { gain: 0.5, attack: 2.2, bus: 'effects' })
  sound?.engine.whoosh({ from: 300, to: 2400, time: 3.6, gain: 0.35, attack: 3, room: 0.4 })
  let k = 0
  // The whole landscape leans in, and so does everything written on the screen.
  const loose = drip()
  const inhale = (dt: number, much: number) => {
    k = Math.min(1, k + dt / 4.4)
    const pull = into(k)
    g.stage.project(mouth, at)
    old.inhale(pull, at.x * innerWidth, (1 - at.y) * innerHeight)
    gust.set(breath.x, breath.y, breath.z, pull * much)
    g.rig.shake(0.3 * pull)
    for (let i = loose(180 * pull, dt); i > 0; i--) {
      const what = Math.floor(Math.random() * 3)
      v.copy(breath).multiplyScalar(1.5).add(w.randomDirection().multiplyScalar(0.75))
      if (v.length() > 1.08)
        p.sparks.emit({
          at: v,
          vel: w.copy(breath).sub(v).multiplyScalar(2.4),
          kind: ['leaf', 'petal', 'puff'][what] as 'leaf',
          colour: ['#8fce54', '#ffe27a', '#fff6e2'][what],
          size: 0.02,
          life: 0.38,
          spin: 5,
          weight: 0,
          drag: 0,
        })
    }
  }
  yield (dt) => {
    inhale(dt, 1.1)
    return build(dt)
  }
  const choo = d.say('ow7', { mood: 'sneeze' })
  let held = 0
  yield (dt) => {
    held += dt
    inhale(dt, 1.3)
    p.living.squash.to = -0.07 * Math.min(1, held)
    choo(dt)
    return d.talk.clock > 1.7 || !d.talk.now
  }

  // ---- CHOO
  d.ui?.root.classList.remove('v1')
  f.express('choo')
  sound?.choo()
  old.blow(at.x * innerWidth, (1 - at.y) * innerHeight)
  const st = g.stage
  st.flash = 1
  st.shockAt.set(at.x, at.y)
  g.rig.shake(1.4)
  p.living.squash.to = 0
  p.living.squash.kick(6)
  p.living.hop.kick(-7)
  dr.root.updateWorldMatrix(true, false)
  s.away = true
  g.hand.post = null
  const from = new T.Vector3().setFromMatrixPosition(dr.root.matrixWorld)
  const cam = st.camera
  const forward = w.copy(cam.position).sub(from).normalize().clone()
  const side = new T.Vector3(1, 0, 0).applyQuaternion(cam.quaternion)
  const above = new T.Vector3(0, 1, 0).applyQuaternion(cam.quaternion)
  p.remove(dr)
  flotsam.throw(
    geometryOf('drill'),
    from,
    forward.clone().multiplyScalar(4.6).addScaledVector(side, 0.62).addScaledVector(above, 0.28),
    { size: 0.17, spin: 9, life: 22 },
  )
  // And that is where the title was.
  title.sneeze(from)
  s.velocity.copy(forward).multiplyScalar(5.4).addScaledVector(side, -1.5).addScaledVector(above, 1.25)
  s.tumbling = 3.4
  x.removeFromParent()
  // Blown backwards, with everything else.
  g.rig.frame({ yaw: 0, pitch: 0.1, dist: 3.6, fov: 62, shift: [0, 0], aim: [0, 0, 0], pace: 3.2 })
  let puffed = 0,
    blown = 0
  // Straight at you.
  const jet = p.living.ground
    .worldToLocal(cam.position.clone().addScaledVector(above, -0.12))
    .sub(breath)
    .normalize()
  yield over(0.62, (t, dt) => {
    st.flash = (1 - t) ** 2
    st.shock = t * 1.9
    st.shockPower = 1.6 * (1 - t)
    blown = Math.min(1, blown + dt * 9)
    gust.set(breath.x, breath.y, breath.z, lerp(1.3, -2.1, blown))
    g.rig.shake(1.2)
    for (puffed += dt * 760; puffed > 1; puffed--) {
      const i = Math.floor(Math.random() * 6)
      v.copy(breath).add(w.randomDirection().multiplyScalar(0.05))
      p.sparks.emit({
        at: v,
        vel: w
          .randomDirection()
          .multiplyScalar(0.5 + Math.random() * 0.9)
          .addScaledVector(jet, 2.4 + Math.random() * 3.8),
        kind: (['puff', 'leaf', 'petal', 'leaf', 'puff', 'paper'] as const)[i],
        colour: ['#fff6e2', '#8fce54', '#f7e3a0', '#cfeaa0', '#e9d9b6', '#ffffff'][i],
        size: (0.02 + Math.random() * 0.035) * (i % 4 ? 1 : 1.9),
        life: 1 + Math.random() * 1.6,
        spin: (Math.random() - 0.5) * 12,
        weight: 0,
        drag: 0.35,
      })
    }
    s.update(dt, g.time, s.position, above, forward, null, 0.1)
  })
  st.flash = st.shockPower = 0
  g.rig.frame({ dist: 8.4, fov: 44, pitch: 0.14, yaw: 0, aim: [0, 0, 0], pace: 1.25 })
  yield over(1.5, (t, dt) => {
    gust.w = -2.1 * (1 - t) ** 2 * Math.cos(t * 19)
    s.update(dt, g.time, s.position, above, forward, null, 0.1)
  })
  gust.w = 0
  f.express('surprise', { smile: -0.1 })
  yield over(1.1, (_, dt) => s.update(dt, g.time, s.position, above, forward, null, 0.1))

  // ---- a title
  d.chapter('bram')
  // From just over the top of somebody.
  g.rig.frame({ dist: 3.9, yaw: 0, pitch: 0.06, aim: [0, 0, 0], shift: [0, -0.86], fov: 42, pace: 0.75 })
  if (sound) {
    sound.score.wantLevel = sound.score.level = 1
    g.song.position = Math.ceil(g.song.position / 40) * 40 - 0.3
    g.song.follow(() => sound.engine.ctx.currentTime)
    sound.score.energy = 0.6
  }
  d.music('bram', 0.62)
  sound?.score.flourish('big')
  title.gather()
  f.looking = true
  const look = d.runner.run(() => {
    f.lookAt.copy(cam.position).addScaledVector(above, 3.2)
    return false
  })
  yield over(1.6, (_, dt) => {
    if (s.tumbling > 0) s.update(dt, g.time, s.position, above, forward, null, 0.1)
  })
  f.express('delight')
  yield 2.9
  title.under = { at: p.position, radius: p.living.size }
  let hits = 0
  title.onBonk = (hard, x) => {
    if (!hits++) f.express('wince')
    p.living.squash.kick(-1.1 * Math.min(1, hard))
    p.living.hop.kick(-1.2 * Math.min(1, hard))
    const e = sound?.engine
    e?.play('bongo', { gain: 0.3 * Math.min(1, hard), rate: 0.6 + 0.3 * Math.random(), dark: 1500, bus: 'effects', room: 0.3, pan: clamp(x, -0.8, 0.8) }) // prettier-ignore
  }
  title.loosen()
  yield 0.35
  f.express('surprise')
  yield 1.55
  look.stop()
  f.looking = false
  d.energy(0.3)
  s.tumbling = 0
  s.away = false
  yield 0.5

  // ---- introductions
  g.rig.frame({ ...portrait, pace: 0.9 })
  g.hand.post = [-0.6, -0.34]
  f.liveliness = 1
  yield 0.8
  yield d.say('a1')
  yield d.say('a2')
  sound?.beep('ask')
  yield 0.75
  yield d.say('a3')
  yield d.say('a4')
  sheep.fixed = false
  g.hand.post = null
  g.hand.allow = null
  g.hand.enabled = true
  d.talk.scene--
  d.mark('met')
}

/** Painted on, in a hurry. */
export function cross(c: CanvasRenderingContext2D, n: number) {
  c.strokeStyle = '#ff3d2a'
  c.lineCap = 'round'
  c.lineWidth = n * 0.17
  for (const s of [1, -1]) {
    c.beginPath()
    c.moveTo(n * (0.5 - 0.31 * s), n * 0.19)
    c.quadraticCurveTo(n * (0.5 + 0.03 * s), n * 0.48, n * (0.5 + 0.31 * s), n * 0.81)
    c.stroke()
  }
}
