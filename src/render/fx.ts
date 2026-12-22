/** Small bright things that do not last: notes, hearts, puffs, sparkles, drops. */
import * as T from 'three'
import { TAU } from '../core/util'

export const kinds = [
  'glow',
  'sparkle',
  'note',
  'notes',
  'heart',
  'puff',
  'drop',
  'star',
  'petal',
  'z',
  'ask',
  'bang',
  'ring',
  'leaf',
  'flake',
  'paper',
] as const
export type Kind = (typeof kinds)[number]
/** These add light; the rest are paint. */
const light = new Set<Kind>(['glow', 'sparkle', 'ring'])

let sheet: T.Texture | null = null
function atlas() {
  if (sheet) return sheet
  const S = 128
  const c = document.createElement('canvas')
  c.width = S * 16
  c.height = S
  const g = c.getContext('2d')!
  g.lineCap = g.lineJoin = 'round'
  const cell = (k: Kind, draw: () => void) => {
    g.save()
    g.translate(kinds.indexOf(k) * S + S / 2, S / 2)
    g.fillStyle = g.strokeStyle = '#fff'
    draw()
    g.restore()
  }
  const radial = (r: number, stops: [number, string][]) => {
    const q = g.createRadialGradient(0, 0, 0, 0, 0, r)
    for (const [a, col] of stops) q.addColorStop(a, col)
    g.fillStyle = q
    g.beginPath()
    g.arc(0, 0, r, 0, TAU)
    g.fill()
  }
  cell('glow', () => radial(58, [[0, 'rgba(255,255,255,1)'], [0.18, 'rgba(255,255,255,.75)'], [0.45, 'rgba(255,255,255,.2)'], [1, 'rgba(255,255,255,0)']])) // prettier-ignore
  cell('sparkle', () => {
    for (const s of [1, 0.55]) {
      g.save()
      g.rotate(s === 1 ? 0 : Math.PI / 4)
      g.globalAlpha = s
      g.beginPath()
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU
        const r = 56 * s
        g.lineTo(Math.cos(a) * r, Math.sin(a) * r)
        g.quadraticCurveTo(0, 0, Math.cos(a + TAU / 4) * r, Math.sin(a + TAU / 4) * r)
      }
      g.fill()
      g.restore()
    }
    radial(30, [[0, 'rgba(255,255,255,1)'], [1, 'rgba(255,255,255,0)']]) // prettier-ignore
  })
  const head = (x: number, y: number) => {
    g.beginPath()
    g.ellipse(x, y, 17, 12.5, -0.42, 0, TAU)
    g.fill()
  }
  cell('note', () => {
    head(-10, 30)
    g.fillRect(1, -42, 7.5, 70)
    g.lineWidth = 11
    g.beginPath()
    g.moveTo(6, -38)
    g.bezierCurveTo(10, -18, 34, -16, 24, 12)
    g.stroke()
  })
  cell('notes', () => {
    head(-28, 32)
    head(22, 24)
    g.fillRect(-18, -34, 7.5, 64)
    g.fillRect(32, -42, 7.5, 64)
    g.beginPath()
    g.moveTo(-18, -34)
    g.lineTo(39.5, -44)
    g.lineTo(39.5, -26)
    g.lineTo(-18, -16)
    g.fill()
  })
  cell('heart', () => {
    g.beginPath()
    g.moveTo(0, 44)
    g.bezierCurveTo(-70, 0, -46, -48, -20, -44)
    g.bezierCurveTo(-8, -43, 0, -32, 0, -24)
    g.bezierCurveTo(0, -32, 8, -43, 20, -44)
    g.bezierCurveTo(46, -48, 70, 0, 0, 44)
    g.fill()
  })
  cell('puff', () => {
    for (const [x, y, r] of [
      [-18, 8, 28],
      [16, 12, 26],
      [0, -12, 32],
      [26, -8, 20],
      [-28, -10, 18],
    ]) {
      // prettier-ignore
      g.save()
      g.translate(x, y)
      radial(r, [[0, 'rgba(255,255,255,.95)'], [0.7, 'rgba(255,255,255,.75)'], [1, 'rgba(255,255,255,0)']]) // prettier-ignore
      g.restore()
    }
  })
  cell('drop', () => {
    g.beginPath()
    g.moveTo(0, -46)
    g.bezierCurveTo(10, -20, 28, -4, 28, 16)
    g.arc(0, 16, 28, 0, Math.PI)
    g.bezierCurveTo(-28, -4, -10, -20, 0, -46)
    g.fill()
  })
  cell('star', () => {
    g.lineWidth = 14
    g.beginPath()
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU - Math.PI / 2,
        r = i % 2 ? 21 : 46
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r)
    }
    g.closePath()
    g.fill()
    g.stroke()
  })
  cell('petal', () => {
    g.rotate(0.5)
    g.beginPath()
    g.moveTo(0, 44)
    g.bezierCurveTo(-40, 14, -30, -42, -4, -40)
    g.lineTo(0, -30)
    g.lineTo(5, -41)
    g.bezierCurveTo(32, -40, 38, 14, 0, 44)
    g.fill()
  })
  const letter = (t: string, size: number) => {
    g.font = `${size}px "Lilita One", sans-serif`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(t, 0, 5)
  }
  cell('z', () => letter('z', 128))
  cell('ask', () => letter('?', 112))
  cell('bang', () => letter('!', 112))
  cell('ring', () => {
    g.lineWidth = 7
    g.beginPath()
    g.arc(0, 0, 50, 0, TAU)
    g.stroke()
  })
  cell('leaf', () => {
    g.rotate(0.6)
    g.beginPath()
    g.moveTo(0, -46)
    g.quadraticCurveTo(38, -4, 0, 46)
    g.quadraticCurveTo(-38, -4, 0, -46)
    g.fill()
  })
  cell('flake', () => {
    g.lineWidth = 8
    for (let i = 0; i < 3; i++) {
      g.rotate(Math.PI / 3)
      g.beginPath()
      g.moveTo(0, -44)
      g.lineTo(0, 44)
      for (const s of [-1, 1]) for (const q of [-1, 1]) (g.moveTo(0, s * 26), g.lineTo(q * 13, s * 40)) // prettier-ignore
      g.stroke()
    }
  })
  cell('paper', () => g.fillRect(-34, -22, 68, 44))
  sheet = new T.CanvasTexture(c)
  sheet.generateMipmaps = true
  sheet.minFilter = T.LinearMipmapLinearFilter
  sheet.anisotropy = 4
  return sheet
}

export interface Spark {
  at: T.Vector3
  vel?: T.Vector3
  life?: number
  size?: number
  kind?: Kind
  colour?: T.ColorRepresentation
  /** Pull towards the middle of the world. Negative floats. */
  weight?: number
  spin?: number
  /** Air resistance. */
  drag?: number
  delay?: number
  /** Brightness multiplier for things that glow. */
  power?: number
}

const tint = new T.Color()
const zero = new T.Vector3()

export class Sparks extends T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial> {
  private next = 0
  private clock = 0
  private a: T.InstancedBufferAttribute
  private b: T.InstancedBufferAttribute
  private c: T.InstancedBufferAttribute
  private d: T.InstancedBufferAttribute
  private lo = Infinity
  private hi = -1
  private until = 0

  constructor(
    readonly capacity: number,
    /** 1: gravity points at the origin. 0: down is -y. */
    round = 1,
  ) {
    const g = new T.InstancedBufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
    g.setIndex([0, 1, 2, 0, 2, 3])
    const at = (n: number) => {
      const q = new T.InstancedBufferAttribute(new Float32Array(capacity * n), n)
      q.setUsage(T.DynamicDrawUsage)
      return q
    }
    const a = at(4),
      b = at(4),
      c = at(4),
      d = at(4)
    g.setAttribute('aPos', a)
    g.setAttribute('aVel', b)
    g.setAttribute('aTint', c)
    g.setAttribute('aMore', d)
    g.instanceCount = capacity
    super(
      g,
      new T.ShaderMaterial({
        name: 'Sparks',
        uniforms: {
          uTime: { value: 0 },
          uMap: { value: atlas() },
          uRound: { value: round },
          uSize: { value: 1 },
        },
        vertexShader: /* glsl */ `
          attribute vec4 aPos, aVel, aTint, aMore;
          uniform float uTime, uRound, uSize;
          varying vec2 vUv; varying vec4 vC; varying float vGlow;
          void main() {
            float t = uTime - aPos.w;
            float life = aVel.w;
            if (t < 0.0 || t > life || life <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
            float kind = floor(aMore.x);
            float drag = max(aMore.w, 0.001);
            float run = (1.0 - exp(-drag * t)) / drag;
            vec3 p = aPos.xyz + aVel.xyz * run;
            vec3 down = uRound > 0.5 ? -normalize(aPos.xyz + aVel.xyz * 0.2) : vec3(0.0, -1.0, 0.0);
            p += down * aMore.y * (t * t) * 0.5 / (1.0 + drag * t);
            float k = t / life;
            float size = aTint.w * uSize;
            float fade = smoothstep(0.0, 0.08, k) * (1.0 - smoothstep(0.62, 1.0, k));
            float grow = smoothstep(0.0, 0.14, k) * (1.0 + 0.25 * (1.0 - smoothstep(0.1, 0.3, k)));
            if (kind == 12.0) grow = 0.25 + 1.1 * (1.0 - pow(1.0 - k, 3.0));
            if (kind == 5.0) grow = 0.5 + 0.9 * sqrt(k);
            float a = aMore.z * t + aPos.w * 7.0 * step(0.001, abs(aMore.z));
            if (kind == 2.0 || kind == 3.0) a = sin(t * 3.0 + aPos.w * 9.0) * 0.28;
            vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy;
            if (kind == 15.0) q.x *= cos(t * 9.0 + aPos.w * 20.0);
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            float s = length(vec3(modelMatrix[0]));
            mv.xy += q * size * grow * s;
            gl_Position = projectionMatrix * mv;
            vUv = vec2((kind + position.x * 0.49 + 0.5) / 16.0, position.y * 0.49 + 0.5);
            vGlow = fract(aMore.x) > 0.25 ? 1.0 : 0.0;
            vC = vec4(aTint.rgb, fade);
          }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D uMap; varying vec2 vUv; varying vec4 vC; varying float vGlow;
          void main() {
            float a = texture2D(uMap, vUv).a * vC.a;
            if (a < 0.004) discard;
            gl_FragColor = vec4(vC.rgb * a, a * (1.0 - vGlow));
          }`,
        transparent: true,
        depthWrite: false,
        blending: T.CustomBlending,
        blendSrc: T.OneFactor,
        blendDst: T.OneMinusSrcAlphaFactor,
        side: T.DoubleSide,
      }),
    )
    this.a = a
    this.b = b
    this.c = c
    this.d = d
    this.frustumCulled = false
    this.renderOrder = 8
    this.visible = false
  }

  emit(s: Spark) {
    const i = this.next
    this.next = (this.next + 1) % this.capacity
    const life = s.life ?? 1
    const born = this.clock + (s.delay ?? 0)
    const v = s.vel ?? zero
    const kind = s.kind ?? 'glow'
    const glow = light.has(kind)
    tint.set(s.colour ?? '#ffffff').multiplyScalar(s.power ?? (glow ? 1.6 : 0.95))
    this.a.setXYZW(i, s.at.x, s.at.y, s.at.z, born)
    this.b.setXYZW(i, v.x, v.y, v.z, life)
    this.c.setXYZW(i, tint.r, tint.g, tint.b, s.size ?? 0.03)
    this.d.setXYZW(i, kinds.indexOf(kind) + (glow ? 0.5 : 0), s.weight ?? 0, s.spin ?? 0, s.drag ?? 1.2)
    this.lo = Math.min(this.lo, i)
    this.hi = Math.max(this.hi, i)
    this.until = Math.max(this.until, born + life)
  }

  update(dt: number) {
    this.clock += dt
    this.material.uniforms.uTime.value = this.clock
    this.visible = this.clock < this.until
    if (this.hi >= 0) {
      for (const q of [this.a, this.b, this.c, this.d]) {
        // The renderer clears these once they have been sent.
        q.addUpdateRange(this.lo * 4, (this.hi - this.lo + 1) * 4)
        q.needsUpdate = true
      }
      this.lo = Infinity
      this.hi = -1
    }
  }
  wipe() {
    for (let i = 0; i < this.capacity; i++) this.b.setW(i, 0)
    this.lo = 0
    this.hi = this.capacity - 1
    this.until = 0
  }
}

/** A circle on the ground under whatever is about to land there. */
export function reticle() {
  const m = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      name: 'Reticle',
      uniforms: {
        uTime: { value: 0 },
        uOn: { value: 0 },
        uTint: { value: new T.Color('#fff6d8') },
        uWish: { value: 0 },
      },
      vertexShader:
        'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        varying vec2 vP; uniform float uTime, uOn, uWish; uniform vec3 uTint;
        void main() {
          float r = length(vP);
          float a = atan(vP.y, vP.x) + uTime * 0.7;
          float dash = smoothstep(0.15, 0.3, abs(fract(a / 6.2832 * 10.0) - 0.5) * 2.0);
          float w = fwidth(r) * 1.4;
          float line = (1.0 - smoothstep(0.035, 0.035 + w, abs(r - 0.82))) * mix(dash, 1.0, uWish);
          float fill = (1.0 - smoothstep(0.0, 0.82, r)) * 0.10 + (1.0 - smoothstep(0.80, 0.83, r)) * 0.05;
          float k = (line * 0.95 + fill * (1.0 + uWish * 2.0)) * uOn;
          if (k < 0.004) discard;
          gl_FragColor = vec4(uTint * k * 1.25, k * 0.35);
        }`,
      transparent: true,
      depthWrite: false,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      side: T.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    }),
  )
  m.renderOrder = 3
  return m
}

/** The path something takes round a world, with a bead for every eighth. */
export function lane() {
  const m = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      name: 'Lane',
      uniforms: {
        uTime: { value: 0 },
        uOn: { value: 0 },
        uBeads: { value: 8 },
        uAt: { value: 0 },
        uTint: { value: new T.Color('#9ff4ff') },
        uFull: { value: 0 },
        uR: { value: 1.4 },
      },
      vertexShader:
        'varying vec2 vP; uniform float uR; void main(){ vP = position.xy * uR * 1.06; gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy * uR * 1.06, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
        varying vec2 vP; uniform float uTime, uOn, uBeads, uAt, uFull, uR; uniform vec3 uTint;
        void main() {
          float r = length(vP);
          float a = atan(vP.y, vP.x) / 6.2832;
          float w = fwidth(r);
          float line = (1.0 - smoothstep(w * 0.6, w * 1.8, abs(r - uR))) * (0.35 + 0.25 * uFull);
          float bead = fract(a * uBeads + 0.5) - 0.5;
          float d = length(vec2(bead / uBeads * 6.2832 * uR, r - uR));
          line += (1.0 - smoothstep(0.018, 0.018 + w * 1.5, d)) * (0.6 + 0.4 * uFull);
          // A little comet where the music is.
          float behind = fract(uAt - a);
          line += exp(-behind * 9.0) * (1.0 - smoothstep(w, w * 4.0 + 0.006, abs(r - uR))) * 0.9;
          float k = line * uOn;
          if (k < 0.004) discard;
          gl_FragColor = vec4(uTint * k * 1.3, 0.0);
        }`,
      transparent: true,
      depthWrite: false,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneFactor,
      side: T.DoubleSide,
    }),
  )
  m.renderOrder = 3
  return m
}
