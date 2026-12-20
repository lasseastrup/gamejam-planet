let audio: AudioContext | undefined
let enabled = true
export function enable(on: boolean) {
  enabled = on
}
export function wake() {
  if (!enabled || !window.AudioContext) return
  audio ??= new AudioContext()
  if (audio.state === 'suspended') void audio.resume()
}
export function tone(frequency = 530, end = frequency, delay = 0, volume = 0.05) {
  if (!audio || !enabled) return
  const t = audio.currentTime + delay
  const osc = audio.createOscillator(),
    env = audio.createGain()
  osc.type = 'sine'
  osc.frequency.setValueAtTime(frequency, t)
  osc.frequency.exponentialRampToValueAtTime(end, t + 0.17)
  env.gain.setValueAtTime(0.0001, t)
  env.gain.exponentialRampToValueAtTime(volume, t + 0.012)
  env.gain.exponentialRampToValueAtTime(0.0001, t + 0.32)
  osc.connect(env).connect(audio.destination)
  osc.start(t)
  osc.stop(t + 0.34)
}
export function flourish() {
  for (const [i, hz] of [392, 494, 587, 784, 988].entries()) tone(hz, hz, i * 0.08, 0.075)
}
