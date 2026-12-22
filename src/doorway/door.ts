/** The other end of the hole. The old game knows nothing about any of this. */
import './door.css'
import { PLANET, seat } from './seat'

/** Whatever could be seen through the hole stays put until the real thing has grown. */
function arrive() {
  let through = false
  try {
    through = sessionStorage.getItem('through') === '1'
    sessionStorage.removeItem('through')
  } catch {
    // No memory, no trick.
  }
  const boot = document.getElementById('boot')
  if (!through || !boot || boot.hidden) return
  const cover = document.createElement('div')
  cover.id = 'arrival'
  cover.innerHTML = '<img src="./art/through.webp" alt="">'
  const img = cover.querySelector('img')!
  const fit = () => {
    const { r, y } = seat(innerWidth, innerHeight)
    img.style.width = (2 * r) / PLANET + 'px'
    img.style.top = y + 'px'
  }
  fit()
  addEventListener('resize', fit)
  document.body.append(cover)
  const lift = () => {
    if (!boot.hidden && !/could not/.test(boot.textContent ?? '')) return
    watch.disconnect()
    cover.classList.add('gone')
    removeEventListener('resize', fit)
    setTimeout(() => cover.remove(), 1200)
  }
  const watch = new MutationObserver(lift)
  watch.observe(boot, { attributes: true, childList: true, characterData: true, subtree: true })
  lift()
}

/** Somebody is keeping an eye on you. */
function wayBack() {
  const a = document.createElement('a')
  a.id = 'wayback'
  a.href = './?back'
  a.setAttribute('aria-label', 'Back through the hole')
  const spokes = Array.from({ length: 13 }, (_, i) => {
    const t = (i / 13) * Math.PI * 2 + 0.2,
      out = 47 + 3 * Math.sin(i * 5),
      into = 34 - 5 * Math.abs(Math.sin(i * 7))
    const p = (r: number, o = 0) =>
      `${(50 + Math.cos(t + o) * r).toFixed(1)} ${(50 + Math.sin(t + o) * r).toFixed(1)}`
    return `<path d="M${p(out)} Q${p(40, 0.09)} ${p(into, 0.16)}" />`
  }).join('')
  a.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true">
    <defs>
      <clipPath id="gap"><path d="M50 12C66 9 84 20 88 38 92 56 82 78 66 86 50 93 26 88 16 70 7 52 12 28 28 17 35 12 42 13 50 12Z"/></clipPath>
      <radialGradient id="amber"><stop offset=".25" stop-color="#ffb44a"/><stop offset="1" stop-color="#8a3f0a"/></radialGradient>
      <radialGradient id="grass" cx=".4" cy=".2"><stop offset="0" stop-color="#a5e23f"/><stop offset="1" stop-color="#2f8a2c"/></radialGradient>
    </defs>
    <path d="M50 4C70 1 92 14 96 36 100 60 88 86 68 94 48 101 18 95 7 74-3 52 5 22 24 9 33 3 42 5 50 4Z" fill="#33408f"/>
    <path d="M50 8C68 5 88 17 92 37 96 58 85 82 67 90 49 97 22 92 11 72 2 52 8 25 26 13 34 7 42 9 50 8Z" fill="none" stroke="#f2b04a" stroke-width="2.4" stroke-dasharray="6 5" stroke-linecap="round"/>
    <g clip-path="url(#gap)">
      <rect width="100" height="100" fill="#f6f4ee"/>
      <ellipse cx="50" cy="16" rx="60" ry="22" fill="#1b2456" opacity=".25"/>
      <g class="iris"><circle cx="50" cy="52" r="23" fill="url(#amber)"/><circle cx="50" cy="52" r="11.5" fill="#140a05"/><circle cx="42" cy="43" r="5" fill="#fff"/><circle cx="59" cy="61" r="2.2" fill="#fff" opacity=".8"/></g>
      <g class="lid top"><path d="M-10-60H110V34Q50 62-10 34Z" fill="url(#grass)"/><path d="M-10 34Q50 62 110 34" fill="none" stroke="#1f6424" stroke-width="3"/></g>
      <g class="lid low"><path d="M-10 160H110V66Q50 82-10 66Z" fill="url(#grass)"/></g>
      <path d="M50 12C66 9 84 20 88 38 92 56 82 78 66 86 50 93 26 88 16 70 7 52 12 28 28 17 35 12 42 13 50 12Z" fill="none" stroke="#0a1030" stroke-width="7" opacity=".45"/>
    </g>
    <g fill="none" stroke="#7f92e2" stroke-width="1.7" stroke-linecap="round">${spokes}</g>
  </svg><span>Coming back?</span>`
  document.body.append(a)
  const iris = a.querySelector<SVGGElement>('.iris')!
  addEventListener('pointermove', (e) => {
    const r = a.getBoundingClientRect()
    const x = e.clientX - r.left - r.width / 2,
      y = e.clientY - r.top - r.height / 2,
      far = Math.hypot(x, y)
    const k = Math.min(1, far / 160) / Math.max(far, 1)
    iris.style.transform = `translate(${(x * k * 15).toFixed(1)}px, ${(y * k * 13).toFixed(1)}px)`
  })
  const blink = () => {
    a.classList.add('shut')
    setTimeout(() => a.classList.remove('shut'), 150)
    setTimeout(blink, 1800 + Math.random() * 4200)
  }
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) setTimeout(blink, 2600)
}

arrive()
wayBack()
