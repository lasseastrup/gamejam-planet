/** What sort of computer is this? First by name, and if it will not say, by asking it to do some sums. */
import { held } from '../core/device.ts'
import { rank, type TierName } from './tiers.ts'

const known: [RegExp, TierName][] = [
  [/swiftshader|llvmpipe|basic render|software/i, 'A'],
  // Some browsers round everybody down to something from years ago.
  [/RTX\s*(3080|3090|40[789]0|50[6789]0)|RX\s*(69|78|79|90)\d0|M\d+ (Ultra|Max)/i, 'AAAAA'],
  [/RTX\s*[2-5]0\d0|RX\s*[5-9]\d{3}|M\d+ Pro|Arc.*[AB][57]|Apple M([3-9]|\d\d)\b/i, 'AAAA'],
  [/GTX\s*1\d{3}|RX\s*[45]\d0|Apple M[12]\b|Arc/i, 'AAA'],
  [/GTX\s*\d{3}\b|UHD|Iris|HD Graphics|Vega \d/i, 'AA'],
]
/** From what it calls itself; nothing if that does not mean much. */
export const byName = (name: string): TierName | null =>
  /or similar/i.test(name) ? null : (known.find(([r]) => r.test(name))?.[1] ?? null)
/** From how many billions of sums it gets through in a millisecond. */
export const byPace = (pace: number): TierName =>
  pace > 14 ? 'AAAAA' : pace > 5 ? 'AAAA' : pace > 1.7 ? 'AAA' : pace > 0.5 ? 'AA' : 'A'

const SIDE = 1024,
  ROUNDS = 256
/** Billions of sums a millisecond, which is about what the box calls teraflops. Takes a few milliseconds. */
export function pace(gl: WebGL2RenderingContext): number {
  const shader = (type: number, text: string) => {
    const s = gl.createShader(type)!
    gl.shaderSource(s, '#version 300 es\nprecision highp float;\n' + text)
    gl.compileShader(s)
    return s
  }
  const p = gl.createProgram()
  gl.attachShader(
    p,
    shader(
      gl.VERTEX_SHADER,
      'void main() { gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0, 1); }',
    ),
  )
  // Two sums, four at a time, over and over, each needing the one before.
  gl.attachShader(
    p,
    shader(
      gl.FRAGMENT_SHADER,
      `uniform vec2 k; out vec4 o; void main() { vec4 a = gl_FragCoord.xyxy * 1e-3, b = a.wzyx;
       for (int i = 0; i < ${ROUNDS}; i++) { a = a * k.x + b; b = b * k.y - a; } o = a + b; }`,
    ),
  )
  gl.linkProgram(p)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return 0
  gl.useProgram(p)
  gl.uniform2f(gl.getUniformLocation(p, 'k'), 0.5001, 0.4999)
  const t = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, t)
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, SIDE, SIDE)
  gl.bindFramebuffer(gl.FRAMEBUFFER, gl.createFramebuffer())
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0)
  gl.viewport(0, 0, SIDE, SIDE)
  const dot = new Uint8Array(4)
  const run = (times: number) => {
    const since = performance.now()
    for (let i = 0; i < times; i++) gl.drawArrays(gl.TRIANGLES, 0, 3)
    // Nothing is finished until somebody asks to see it.
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot)
    return performance.now() - since
  }
  const sums = (SIDE * SIDE * ROUNDS * 16) / 1e9
  // It may have been asleep.
  if (run(1) > 60) return sums / 60
  let best = 0
  for (let n = 2; n <= 128; n *= 2) {
    const ms = run(n)
    best = Math.max(best, (sums * n) / Math.max(ms, 0.05))
    if (ms > 10) break
  }
  return best
}

export function guessTier(gl: WebGL2RenderingContext): TierName {
  let name = ''
  try {
    const x = gl.getExtension('WEBGL_debug_renderer_info')
    name = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
  } catch {
    // Some browsers keep it to themselves.
  }
  const small = held(),
    named = byName(name)
  if (small && named !== 'A' && Math.min(screen.width, screen.height) < 900)
    return /Apple GPU|Adreno \(TM\) [78]\d\d/i.test(name) ? 'AA' : 'A'
  const guess = named ?? byPace(pace(gl))
  // Being quick is one thing. Being able to hold all of it is another.
  return small && rank(guess) > rank('AAA') ? 'AAA' : guess
}
