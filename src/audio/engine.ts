/** Speakers, microphones, a room to stand in, and a cupboard full of instruments. */
import bank from './bank.json'
import voices from '../story/voice.json'

export interface Clip {
  /** MIDI note, if it has one. */
  n?: number
  /** Where it starts in its file, and how long it is. */
  t: number
  d: number
  /** Loop points, seconds from the start of the clip. */
  l?: number[]
}
type Bank = Record<string, { pack: string; notes: Clip[] }>
const shelf = bank as unknown as Bank
const ROOT = import.meta.env.BASE_URL
export type Bus = 'music' | 'things' | 'voices' | 'effects'
export type Through = 'plain' | 'radio' | 'water' | 'giant' | 'far'

export interface Play {
  /** Audio clock; now if left out. */
  at?: number
  note?: number
  gain?: number
  /** Seconds it is held; samples without loops ring out regardless unless `choke`. */
  len?: number
  attack?: number
  release?: number
  pan?: number
  bus?: Bus
  /** How much room, 0..1. */
  room?: number
  /** Hz. */
  dark?: number
  bright?: number
  rate?: number
  /** Which recording, when there are several. */
  take?: number
  choke?: boolean
  detune?: number
  /** Seconds into the clip to start. */
  from?: number
}
interface Pack {
  buffer: AudioBuffer
  /** Seconds the decoder shifted everything by. */
  lag: number
}
export interface Sounding {
  stop: (release?: number) => void
  gain: GainNode
  ends: number
}
const none: Sounding = { stop: () => {}, gain: null as unknown as GainNode, ends: 0 }

export class Engine {
  readonly ctx: AudioContext | OfflineAudioContext
  readonly bus: Record<Bus, GainNode>
  /** Separate from the bus so ducking never fights the volume sliders. */
  readonly duck: Record<Bus, GainNode>
  readonly room: GainNode
  readonly out: GainNode
  readonly analyser: AnalyserNode | null = null
  private packs = new Map<string, Pack>()
  private loading = new Map<string, Promise<void>>()
  private voiceBuffers = new Map<string, Promise<AudioBuffer | null>>()
  private noiseBuffer: AudioBuffer | null = null
  private turn = new Map<string, number>()
  private live = 0
  private filters = new Map<Through, AudioNode>()

  constructor(ctx?: AudioContext | OfflineAudioContext) {
    this.ctx = ctx ?? new AudioContext({ latencyHint: 'interactive' })
    const c = this.ctx
    this.out = c.createGain()
    const glue = c.createDynamicsCompressor()
    glue.threshold.value = -20
    glue.knee.value = 14
    glue.ratio.value = 2.2
    glue.attack.value = 0.018
    glue.release.value = 0.22
    const wall = c.createDynamicsCompressor()
    wall.threshold.value = -3
    wall.knee.value = 0
    wall.ratio.value = 20
    wall.attack.value = 0.002
    wall.release.value = 0.12
    const trim = c.createGain()
    trim.gain.value = 1.25
    // The library was recorded close and dark. Open the curtains.
    const eq = (type: BiquadFilterType, f: number, gain: number) => {
      const b = c.createBiquadFilter()
      b.type = type
      b.frequency.value = f
      b.gain.value = gain
      b.Q.value = 0.7
      return b
    }
    const floor = eq('highpass', 36, 0),
      mud = eq('lowshelf', 190, -3.5),
      air = eq('highshelf', 2900, 5)
    // What the wall lets through before it has noticed.
    const spare = c.createGain()
    spare.gain.value = 0.88
    this.out.connect(floor).connect(glue).connect(trim).connect(wall).connect(spare).connect(c.destination)
    if (c instanceof AudioContext) {
      const a = c.createAnalyser()
      a.fftSize = 512
      wall.connect(a)
      this.analyser = a
    }
    const bus = (via?: AudioNode[]) => {
      const g = c.createGain()
      const d = c.createGain()
      let n: AudioNode = g
      for (const f of via ?? []) n = n.connect(f)
      n.connect(d).connect(this.out)
      return [g, d] as const
    }
    const b = { music: bus([mud, air]), things: bus(), voices: bus(), effects: bus() }
    this.bus = { music: b.music[0], things: b.things[0], voices: b.voices[0], effects: b.effects[0] }
    this.duck = { music: b.music[1], things: b.things[1], voices: b.voices[1], effects: b.effects[1] }
    // A warm hall.
    this.room = c.createGain()
    const hall = c.createConvolver()
    hall.buffer = this.hall(2.6, 2.1, 5200)
    const wet = c.createGain()
    wet.gain.value = 0.9
    const low = c.createBiquadFilter()
    low.type = 'highpass'
    low.frequency.value = 170
    this.room.connect(low).connect(hall).connect(wet).connect(this.out)
  }

  private hall(seconds: number, decay: number, bright: number) {
    const c = this.ctx
    const n = Math.floor(seconds * c.sampleRate)
    const b = c.createBuffer(2, n, c.sampleRate)
    let seed = 7
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch)
      let lp = 0
      for (let i = 0; i < n; i++) {
        const t = i / c.sampleRate
        const cut = Math.exp((-2 * Math.PI * (700 + bright * Math.exp(-t * 2.6))) / c.sampleRate)
        lp = rnd() * (1 - cut) + lp * cut
        d[i] = lp * Math.exp((-6.9 * t) / decay) * Math.min(1, t / 0.012) * 2.6
      }
      // A few walls.
      for (const [t, g] of [[0.013, 0.5], [0.021, -0.4], [0.034, 0.34], [0.047, -0.26], [0.063, 0.2]]) d[Math.floor((t + ch * 0.0031) * c.sampleRate)] += g // prettier-ignore
    }
    return b
  }

  // ---------------------------------------------------------------- cupboard

  /** Networks have hiccups, and an evening without a trombone is a long one. */
  private async fetchBuffer(url: string, tries = 3): Promise<AudioBuffer> {
    try {
      const r = await fetch(url)
      if (!r.ok) throw new Error(`${r.status} ${url}`)
      return await this.ctx.decodeAudioData(await r.arrayBuffer())
    } catch (e) {
      if (tries < 2) throw e
      await new Promise((r) => setTimeout(r, 900))
      return this.fetchBuffer(url, tries - 1)
    }
  }
  load(...names: string[]) {
    return Promise.all(
      names.map((name) => {
        let p = this.loading.get(name)
        if (!p) {
          p = this.fetchBuffer(`${ROOT}audio/${name}.mp3`)
            .then((buffer) => {
              // Every file has a click 50 ms in.
              const d = buffer.getChannelData(0)
              let at = 0
              for (let i = 0; i < Math.min(d.length, 0.25 * buffer.sampleRate); i++)
                if (d[i] > 0.35) {
                  at = i
                  break
                }
              this.packs.set(name, { buffer, lag: at ? at / buffer.sampleRate - 0.05 : 0 })
            })
            .catch(() => void this.loading.delete(name))
          this.loading.set(name, p)
        }
        return p
      }),
    )
  }
  has(name: string) {
    return !!shelf[name] && this.packs.has(shelf[name].pack)
  }
  clips(name: string) {
    return shelf[name]?.notes ?? []
  }

  // ---------------------------------------------------------------- playing

  play(name: string, p: Play = {}): Sounding {
    const s = shelf[name]
    const pack = s && this.packs.get(s.pack)
    const c = this.ctx
    if (!pack || (this.live > 110 && c instanceof AudioContext)) return none
    let clip: Clip
    let rate = p.rate ?? 1
    if (p.note !== undefined && s.notes[0].n !== undefined) {
      clip = s.notes.reduce((a, b) => (Math.abs(b.n! - p.note!) < Math.abs(a.n! - p.note!) ? b : a))
      rate *= 2 ** ((p.note - clip.n!) / 12)
    } else {
      const k = p.take ?? this.turn.get(name) ?? 0
      this.turn.set(name, k + 1)
      clip = s.notes[k % s.notes.length]
    }
    if (p.detune) rate *= 2 ** (p.detune / 1200)
    const at = Math.max(c.currentTime, p.at ?? 0)
    const src = c.createBufferSource()
    src.buffer = pack.buffer
    src.playbackRate.value = rate
    const g = c.createGain()
    const level = p.gain ?? 1
    const attack = p.attack ?? 0
    if (attack > 0) {
      g.gain.setValueAtTime(0, at)
      g.gain.linearRampToValueAtTime(level, at + attack)
    } else g.gain.setValueAtTime(level, at)
    const start = clip.t + pack.lag + (p.from ?? 0)
    let life = (clip.d - (p.from ?? 0)) / rate
    const release = p.release ?? 0.12
    if (clip.l && p.len !== undefined) {
      src.loop = true
      src.loopStart = clip.t + pack.lag + clip.l[0]
      src.loopEnd = clip.t + pack.lag + clip.l[1]
      life = p.len + release * 4
    } else if (p.choke && p.len !== undefined) life = Math.min(life, p.len + release * 4)
    if ((clip.l || p.choke) && p.len !== undefined)
      g.gain.setTargetAtTime(0, at + Math.max(attack, p.len), release)
    src.start(at, start)
    src.stop(at + life)
    this.live++
    src.onended = () => {
      this.live--
      g.disconnect()
    }
    this.wire(src, g, p)
    return {
      gain: g,
      ends: at + life,
      stop: (r = 0.05) => {
        const t = c.currentTime
        g.gain.cancelScheduledValues(t)
        g.gain.setTargetAtTime(0, t, r)
        try {
          src.stop(t + r * 6)
        } catch {
          // Already over.
        }
      },
    }
  }

  /** Filters, panning, room, bus. */
  private wire(src: AudioNode, g: GainNode, p: Play) {
    const c = this.ctx
    let n: AudioNode = src
    if (p.dark) {
      const f = c.createBiquadFilter()
      f.type = 'lowpass'
      f.frequency.value = p.dark
      f.Q.value = 0.4
      n = n.connect(f)
    }
    if (p.bright) {
      const f = c.createBiquadFilter()
      f.type = 'highpass'
      f.frequency.value = p.bright
      n = n.connect(f)
    }
    n.connect(g)
    let tail: AudioNode = g
    if (p.pan) {
      const q = c.createStereoPanner()
      q.pan.value = Math.max(-1, Math.min(1, p.pan))
      tail = g.connect(q)
    }
    const bus = this.bus[p.bus ?? 'music']
    tail.connect(bus)
    if (p.room) {
      const r = c.createGain()
      r.gain.value = p.room * bus.gain.value
      tail.connect(r).connect(this.room)
    }
  }

  /** A plain tone with a shape: sweeps, blips, boings. */
  tone(o: {
    from: number
    to?: number
    time: number
    type?: OscillatorType
    gain?: number
    at?: number
    attack?: number
    bus?: Bus
    room?: number
    pan?: number
    dark?: number
    wobble?: [number, number]
    curve?: 'exp' | 'lin'
  }) {
    const c = this.ctx
    const at = Math.max(c.currentTime, o.at ?? 0)
    const osc = c.createOscillator()
    osc.type = o.type ?? 'sine'
    osc.frequency.setValueAtTime(o.from, at)
    if (o.to)
      osc.frequency[o.curve === 'lin' ? 'linearRampToValueAtTime' : 'exponentialRampToValueAtTime'](
        o.to,
        at + o.time,
      )
    if (o.wobble) {
      const l = c.createOscillator(),
        d = c.createGain()
      l.frequency.value = o.wobble[0]
      d.gain.value = o.wobble[1]
      l.connect(d).connect(osc.frequency)
      l.start(at)
      l.stop(at + o.time + 0.1)
    }
    const g = c.createGain()
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(o.gain ?? 0.2, at + (o.attack ?? 0.006))
    g.gain.exponentialRampToValueAtTime(0.0004, at + o.time)
    osc.start(at)
    osc.stop(at + o.time + 0.05)
    osc.onended = () => g.disconnect()
    this.wire(osc, g, { bus: o.bus ?? 'effects', room: o.room, pan: o.pan, dark: o.dark })
  }
  get noise() {
    if (!this.noiseBuffer) {
      const n = this.ctx.sampleRate * 2
      const b = this.ctx.createBuffer(1, n, this.ctx.sampleRate)
      const d = b.getChannelData(0)
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1
      this.noiseBuffer = b
    }
    return this.noiseBuffer
  }
  /** Air: a filtered whoosh. */
  whoosh(o: {
    from: number
    to: number
    time: number
    q?: number
    gain?: number
    at?: number
    attack?: number
    type?: BiquadFilterType
    bus?: Bus
    room?: number
    pan?: number
  }) {
    const c = this.ctx
    const at = Math.max(c.currentTime, o.at ?? 0)
    const s = c.createBufferSource()
    s.buffer = this.noise
    s.loop = true
    const f = c.createBiquadFilter()
    f.type = o.type ?? 'bandpass'
    f.Q.value = o.q ?? 1.2
    f.frequency.setValueAtTime(o.from, at)
    f.frequency.exponentialRampToValueAtTime(o.to, at + o.time)
    const g = c.createGain()
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(o.gain ?? 0.2, at + (o.attack ?? o.time * 0.3))
    g.gain.exponentialRampToValueAtTime(0.0004, at + o.time)
    s.connect(f)
    s.start(at, Math.random())
    s.stop(at + o.time + 0.05)
    s.onended = () => g.disconnect()
    this.wire(f, g, { bus: o.bus ?? 'effects', room: o.room, pan: o.pan })
  }

  // ---------------------------------------------------------------- speech

  private through(kind: Through): AudioNode {
    const had = this.filters.get(kind)
    if (had) return had
    const c = this.ctx,
      out = this.bus.voices
    const biquad = (type: BiquadFilterType, f: number, q = 0.7, gain = 0) => {
      const b = c.createBiquadFilter()
      b.type = type
      b.frequency.value = f
      b.Q.value = q
      b.gain.value = gain
      return b
    }
    const send = (from: AudioNode, amount: number) => {
      const s = c.createGain()
      s.gain.value = amount
      from.connect(s).connect(this.room)
    }
    let head: AudioNode
    if (kind === 'radio') {
      const a = biquad('highpass', 420, 0.8),
        b = biquad('lowpass', 3300, 0.9),
        m = biquad('peaking', 1700, 1, 5)
      const shape = c.createWaveShaper()
      const curve = new Float32Array(1024)
      for (let i = 0; i < 1024; i++) curve[i] = Math.tanh(((i / 512 - 1) * 2.2) / 1) * 0.72
      shape.curve = curve
      const g = c.createGain()
      g.gain.value = 0.92
      a.connect(shape).connect(b).connect(m).connect(g).connect(out)
      send(g, 0.03)
      head = a
    } else if (kind === 'water') {
      const a = biquad('lowpass', 520, 2.5)
      const l = c.createOscillator(),
        d = c.createGain()
      l.frequency.value = 3.1
      d.gain.value = 210
      l.connect(d).connect(a.frequency)
      l.start()
      const g = c.createGain()
      g.gain.value = 1.9
      a.connect(g).connect(out)
      send(g, 0.35)
      head = a
    } else if (kind === 'giant') {
      const a = biquad('lowshelf', 180, 0.7, 7)
      const g = c.createGain()
      g.gain.value = 1.15
      a.connect(g).connect(out)
      send(g, 0.95)
      head = a
    } else if (kind === 'far') {
      const a = biquad('lowpass', 2600, 0.5)
      const g = c.createGain()
      g.gain.value = 0.6
      a.connect(g).connect(out)
      send(g, 0.7)
      head = a
    } else {
      const a = biquad('lowshelf', 160, 0.7, 2.5)
      a.connect(out)
      send(a, 0.12)
      head = a
    }
    this.filters.set(kind, head)
    return head
  }

  /** Fetch the recording a line lives in, early enough. */
  prepare(id: string) {
    const v = (voices as unknown as Record<string, { g: string }>)[id]
    if (!v) return Promise.resolve(null)
    let p = this.voiceBuffers.get(v.g)
    if (!p) {
      p = this.fetchBuffer(`${ROOT}voice/${v.g}.mp3`).catch(() => {
        this.voiceBuffers.delete(v.g)
        return null
      })
      this.voiceBuffers.set(v.g, p)
    }
    return p
  }
  /** Say a line. Resolves to a clock that follows it, or null if there is no recording to be had. */
  async say(id: string, how: Through = 'plain', gain = 1) {
    const v = (voices as unknown as Record<string, { g: string; t: number; d: number }>)[id]
    const buffer = v && (await this.prepare(id))
    if (!v || !buffer) return null
    const c = this.ctx
    const src = c.createBufferSource()
    src.buffer = buffer
    const g = c.createGain()
    g.gain.value = gain
    src.connect(g).connect(this.through(how))
    const at = c.currentTime + 0.02
    src.start(at, v.t, v.d + 0.12)
    let over = false
    src.onended = () => {
      over = true
      g.disconnect()
    }
    return {
      time: () => c.currentTime - at,
      get over() {
        return over
      },
      stop: () => {
        g.gain.setTargetAtTime(0, c.currentTime, 0.03)
        src.stop(c.currentTime + 0.15)
      },
    }
  }
  /** Connect something to the voice chain, for singing. */
  sung(name: string, at: number, gain: number, how: Through, from = 0) {
    const s = shelf[name]
    const pack = s && this.packs.get(s.pack)
    if (!pack) return null
    const clip = s.notes[0]
    const c = this.ctx
    const src = c.createBufferSource()
    src.buffer = pack.buffer
    const g = c.createGain()
    g.gain.value = gain
    src.connect(g).connect(this.through(how))
    src.start(Math.max(c.currentTime, at), clip.t + pack.lag + from, clip.d - from)
    src.onended = () => g.disconnect()
    return g
  }

  /** Lean out of the way of whoever is talking. */
  lean(bus: Bus, to: number, time = 0.18) {
    const p = this.duck[bus].gain
    p.setTargetAtTime(to, this.ctx.currentTime, time)
  }
  volume(bus: Bus, to: number) {
    this.bus[bus].gain.setTargetAtTime(to, this.ctx.currentTime, 0.05)
  }
  get now() {
    return this.ctx.currentTime
  }
  resume() {
    return this.ctx instanceof AudioContext ? this.ctx.resume() : Promise.resolve()
  }
}
