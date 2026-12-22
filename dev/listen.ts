// Workbench: render the band to a file, faster than real time, so a program can listen to it.
import { Transport } from '../src/core/clock'
import { Engine, type Through } from '../src/audio/engine'
import { Score, type Style } from '../src/audio/score'
import type { Singer } from '../src/audio/theory'

async function render(style: Style, o: { energy?: number; seconds?: number; from?: number; singers?: [Singer, number, Through][]; together?: boolean; brass?: number; key?: number; whales?: boolean; hums?: boolean } = {}) {
  const seconds = o.seconds ?? 40
  const ctx = new OfflineAudioContext(2, 44100 * seconds, 44100)
  const e = new Engine(ctx)
  await e.load('keys', 'mallets', 'strings', 'winds', 'brass', 'drums', 'choir', 'sung')
  const clock = new Transport()
  const start = o.from ?? 0
  clock.position = start
  clock.at = (p: number) => Math.max(0, p - start)
  const s = new Score(e, clock)
  s.energy = s.want = o.energy ?? 0.6
  s.brass = o.brass ?? 0
  s.key = o.key ?? 0
  s.whales = !!o.whales
  s.hums = !!o.hums
  s.together = !!o.together
  for (const [w, gain, through] of o.singers ?? []) s.singers.set(w, { gain, through })
  s.change(style)
  for (let t = 0; t < seconds - 0.3; t += 0.05) {
    clock.position = start + t
    s.update(0.05)
    s.energy = s.want
  }
  const b = await ctx.startRendering()
  const L = b.getChannelData(0),
    R = b.getChannelData(1)
  const out = new Int16Array(L.length * 2)
  for (let i = 0; i < L.length; i++) {
    out[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767
    out[i * 2 + 1] = Math.max(-1, Math.min(1, R[i])) * 32767
  }
  const bytes = new Uint8Array(out.buffer)
  let text = ''
  for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768))
  return btoa(text)
}
/** Every instrument, one note at a time, to check its tuning. */
async function scale(names: string[], notes: Record<string, number[]>) {
  const total = names.reduce((n, k) => n + notes[k].length, 0)
  const ctx = new OfflineAudioContext(1, 44100 * total, 44100)
  const e = new Engine(ctx)
  await e.load('keys', 'mallets', 'strings', 'winds', 'brass', 'drums', 'choir')
  let i = 0
  for (const k of names) for (const n of notes[k]) e.play(k, { note: n, at: i++, len: 0.7, release: 0.04, choke: true, gain: 0.5 })
  const b = await ctx.startRendering()
  const bytes = new Uint8Array(new Int16Array(Array.from(b.getChannelData(0), (v) => Math.max(-1, Math.min(1, v)) * 32767)).buffer)
  let text = ''
  for (let j = 0; j < bytes.length; j += 32768) text += String.fromCharCode(...bytes.subarray(j, j + 32768))
  return btoa(text)
}
;(window as never as { scale: typeof scale }).scale = scale
;(window as never as { render: typeof render; ready: boolean }).render = render
;(window as never as { ready: boolean }).ready = true
