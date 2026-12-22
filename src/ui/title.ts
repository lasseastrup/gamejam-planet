/** The name of the game, cut out of felt and sewn on. */
import { h } from './dom'

const NS = 'http://www.w3.org/2000/svg'
const el = (tag: string, a: Record<string, string | number>, ...c: Node[]) => {
  const e = document.createElementNS(NS, tag)
  for (const [k, v] of Object.entries(a)) e.setAttribute(k, String(v))
  e.append(...c)
  return e
}
/** Letters in felt: a backing, a row of stitches, and the letter itself. */
export function felt(
  text: string,
  o: { size?: number; colours: string[]; backing?: string; thread?: string; gap?: number },
) {
  const size = o.size ?? 150,
    pad = size * 0.2
  const c = document.createElement('canvas').getContext('2d')!
  c.font = `400 ${size}px 'Lilita One'`
  let x = pad
  const letters = [...text].map((ch, i) => {
    const w = ch === ' ' ? size * 0.28 : c.measureText(ch).width
    const at = x
    x += w + (o.gap ?? size * 0.045)
    return { ch, at, w, colour: o.colours[i % o.colours.length], i }
  })
  const W = x + pad,
    H = size * 1.22
  const text_ = (l: (typeof letters)[0], a: Record<string, string | number>) => {
    const t = el('text', {
      x: l.at,
      y: size * 0.94,
      'font-family': "'Lilita One'",
      'font-size': size,
      'stroke-linejoin': 'round',
      ...a,
    })
    t.textContent = l.ch
    return t
  }
  const back = o.backing ?? '#fff3d6'
  const svg = el('svg', {
    viewBox: `0 0 ${W} ${H}`,
    class: 'felt',
    'aria-hidden': 'true',
    style: `aspect-ratio: ${W} / ${H}`,
  })
  // All the backings first, so letters overlap like patches on one cloth.
  for (const l of letters.filter((l) => l.ch !== ' ')) {
    svg.append(
      el(
        'g',
        { class: 'l', style: `--i:${l.i};transform-origin:${l.at + l.w / 2}px ${size * 0.7}px` },
        text_(l, { fill: back, stroke: back, 'stroke-width': size * 0.19 }),
        text_(l, {
          fill: 'none',
          stroke: o.thread ?? '#c8743a',
          'stroke-width': size * 0.135,
          'stroke-dasharray': `${size * 0.045} ${size * 0.036}`,
        }),
        text_(l, { fill: back, stroke: back, 'stroke-width': size * 0.098 }),
        text_(l, { fill: l.colour }),
        text_(l, { fill: 'url(#felt-light)' }),
      ),
    )
  }
  const g = el(
    'linearGradient',
    { id: 'felt-light', x1: 0, y1: 0, x2: 0, y2: 1 },
    el('stop', { offset: 0, 'stop-color': '#fff', 'stop-opacity': 0.34 }),
    el('stop', { offset: 0.5, 'stop-color': '#fff', 'stop-opacity': 0 }),
    el('stop', { offset: 1, 'stop-color': '#200a30', 'stop-opacity': 0.2 }),
  )
  svg.prepend(el('defs', {}, g))
  return svg as SVGSVGElement
}

export class Title {
  readonly root: HTMLElement
  constructor(colour: string) {
    this.root = h('div', { id: 'title', role: 'heading', 'aria-label': 'Pocket Industries' })
    this.root.append(
      felt('POCKET', { colours: [colour], size: 170 }),
      felt('INDUSTRIES', { colours: ['#2f3a78'], size: 110 }),
    )
    document.body.append(this.root)
  }
  drop() {
    this.root.classList.add('on')
  }
  lift() {
    this.root.classList.add('off')
    setTimeout(() => this.root.remove(), 1200)
  }
}
