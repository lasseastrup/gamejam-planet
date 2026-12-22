/** Everybody's face, small enough to sew on. */

const eye = (x: number, y: number, r: number, iris: string, lid = 0, skin = '#000') =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="#fffdf5"/><circle cx="${x}" cy="${y + r * 0.12}" r="${r * 0.58}" fill="${iris}"/><circle cx="${x}" cy="${y + r * 0.12}" r="${r * 0.3}" fill="#1a1030"/><circle cx="${x + r * 0.22}" cy="${y - r * 0.18}" r="${r * 0.16}" fill="#fff"/>` +
  (lid
    ? `<path d="M${x - r * 1.08} ${y - r * 1.1 + r * 2 * lid}A${r * 1.08} ${r * 1.08} 0 0 1 ${x + r * 1.08} ${y - r * 1.1 + r * 2 * lid}Z" fill="${skin}"/>`
    : '')
const lips = (x: number, y: number, w: number, c: string) =>
  `<path d="M${x - w} ${y}Q${x - w * 0.45} ${y - w * 0.42} ${x} ${y - w * 0.16}Q${x + w * 0.45} ${y - w * 0.42} ${x + w} ${y}Q${x} ${y + w * 0.75} ${x - w} ${y}Z" fill="${c}"/>`
const smile = (x: number, y: number, w: number, c: string, up = 0.6) =>
  `<path d="M${x - w} ${y}Q${x} ${y + w * up} ${x + w} ${y}" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round"/>`
const ball = (c: string, more = '') => `<circle cx="24" cy="24" r="20" fill="${c}"/>${more}`
const lash = (x: number, y: number, r: number, c: string) =>
  [-0.9, -0.3, 0.3, 0.9]
    .map(
      (a) =>
        `<path d="M${x + Math.sin(a) * r} ${y - Math.cos(a) * r}L${x + Math.sin(a) * r * 1.5} ${y - Math.cos(a) * r * 1.5}" stroke="${c}" stroke-width="1.5" stroke-linecap="round"/>`,
    )
    .join('')

const art: Record<string, string> = {
  bram: ball('#7fcf4e', '<path d="M10 11A20 20 0 0 1 38 11Q24 4 10 11Z" fill="#3b8f3f"/><path d="M41 14a20 20 0 0 1 2.600 14q-6-5-2.600-14" fill="#2f7fd6"/>')
    + eye(17, 20, 5.4, '#8a5424', 0.32, '#6fbd42') + eye(31, 20, 5.4, '#8a5424', 0.32, '#6fbd42')
    + '<circle cx="24" cy="26.500" r="3.200" fill="#6fbd42"/><path d="M12.500 33.500Q18 28.500 24 31Q30 28.500 35.500 33.500Q30 35.500 24 33.600Q18 35.500 12.500 33.500Z" fill="#2f6b4c"/>',
  home: ball('#c7683f', '<path d="M12 24 24 13.500 36 24V36H12Z" fill="#ffeccb"/><path d="M9.500 25.500 24 12 38.500 25.500" fill="none" stroke="#7a2f22" stroke-width="3.600" stroke-linecap="round" stroke-linejoin="round"/><path d="M21 36v-7a3 3 0 0 1 6 0v7Z" fill="#7a2f22"/><rect x="15" y="27" width="4" height="4" rx="1" fill="#ffc64d"/><rect x="29" y="27" width="4" height="4" rx="1" fill="#ffc64d"/>'),
  lagoon: ball('#4cc3d6', '<path d="M6 17q5-9 14-12.500 3 4-2 7-7 2-12 5.500" fill="#46a34a"/><path d="M34 40q5-3 7.500-8-6-2-9 2-1 4 1.500 6" fill="#f4dfa6"/>')
    + lash(17, 22, 5.6, '#0d5f77') + lash(31, 22, 5.6, '#0d5f77') + eye(17, 22, 5.6, '#1b9fd0', 0.24, '#3ab2c6') + eye(31, 22, 5.6, '#1b9fd0', 0.24, '#3ab2c6') + lips(24, 33, 5, '#ff8f8f'),
  honey: ball('#f2b13c', '<path d="M8 13q4 1 4 6M40 13q-4 1-4 6M24 4v5" stroke="#4d9a3a" stroke-width="2.200" stroke-linecap="round"/>')
    + '<path d="M12 15.500q4-3.500 8.500-1.500M27.500 14q4.500-2 8.500 1.500" stroke="#4d9a3a" stroke-width="2.200" fill="none" stroke-linecap="round"/>'
    + eye(17, 22, 5.4, '#c77a1c', 0.42, '#e09a2a') + eye(31, 22, 5.4, '#c77a1c', 0.42, '#e09a2a') + lips(25, 33, 6.4, '#e23b3b'),
  frost: '<path d="M10 17Q12 2 26 2.500T39 17Z" fill="#e2483d"/><path d="M11.500 11.500q13-4 26 0M13.500 7q10-3 21.500 0" stroke="#fff" stroke-width="1.800" fill="none"/><circle cx="31" cy="3.500" r="3.400" fill="#fff"/>'
    + '<circle cx="24" cy="27" r="18.500" fill="#dcecf8"/><rect x="7" y="13.500" width="34" height="6" rx="3" fill="#fff"/><path d="M11.500 23.500q6-2.600 12.500-.6 6.500-2 12.500.6" stroke="#5f7fa6" stroke-width="3" fill="none" stroke-linecap="round"/>'
    + eye(17, 28, 4.4, '#5aa6e0', 0.34, '#c3daee') + eye(31, 28, 4.4, '#5aa6e0', 0.34, '#c3daee') + '<circle cx="24" cy="32" r="3.800" fill="#c3daee"/>' + smile(24, 38, 5, '#6f8db3', -0.1),
  rose: ball('#f06aa0', '<path d="M6 19q9-3 11-14.500Q10 7 6 19M36 41q-6-2-5-9 6 0 9 2-1 4-4 7" fill="#8f7fe0"/>')
    + lash(17, 22, 5.4, '#a02a66') + lash(31, 22, 5.4, '#a02a66') + eye(17, 22, 5.4, '#9a55d6', 0.28, '#dd5790') + eye(31, 22, 5.4, '#9a55d6', 0.28, '#dd5790') + lips(24, 33, 4.6, '#d8264f'),
  mo: ball('#c9c0b4', '<circle cx="13" cy="33" r="3" fill="#b3a99c"/><circle cx="35" cy="13" r="2.400" fill="#b3a99c"/><circle cx="30" cy="38" r="2" fill="#b3a99c"/>')
    + eye(17, 22, 4.8, '#e0782a', 0.16, '#bdb3a6') + eye(31, 22, 4.8, '#e0782a', 0.16, '#bdb3a6') + '<g fill="none" stroke="#ef6f45" stroke-width="2.200"><circle cx="17" cy="22" r="6.400"/><circle cx="31" cy="22" r="6.400"/><path d="M23.400 21q.6-.8 1.200 0"/></g>' + smile(24, 33, 5, '#8a6f62'),
  tricks: '<path d="m24 4 5.800 12.200 13.400 1.700-9.900 9.200 2.600 13.300L24 33.900 12.100 40.400l2.600-13.300-9.900-9.200 13.400-1.700Z" fill="#ffd34d" stroke="#ffd34d" stroke-width="3" stroke-linejoin="round"/>' + eye(20, 22, 2.8, '#7a4a10') + eye(28, 22, 2.8, '#7a4a10') + smile(24, 28, 3.4, '#a35a10'),
  sun: Array.from({ length: 14 }, (_, i) => `<path d="M24 24L${24 + 23.5 * Math.cos((i / 7) * Math.PI)} ${24 + 23.5 * Math.sin((i / 7) * Math.PI)}" stroke="#ff8a1f" stroke-width="5.500" stroke-linecap="round"/>`).join('')
    + '<circle cx="24" cy="24" r="16.500" fill="#ffc23c"/>' + eye(18.500, 22.500, 4.4, '#e0701a', 0.2, '#f5a92a') + eye(29.500, 22.500, 4.4, '#e0701a', 0.2, '#f5a92a') + smile(24, 30, 5.4, '#b04a10') + '<circle cx="14.500" cy="28.500" r="2.200" fill="#ff8f4a"/><circle cx="33.500" cy="28.500" r="2.200" fill="#ff8f4a"/>',
  marble: ball('#a9dfe6', '<path d="M14 12C24 16 18 30 32 37C22 38 12 28 14 12Z" fill="#ff5230"/><path d="M34 11C30 20 38 24 22 34C34 34 40 22 34 11Z" fill="#2a8fd8"/><path d="M24 7C20 18 30 22 18 38C27 34 31 20 24 7Z" fill="#ffc33a"/><circle cx="24" cy="24" r="18.500" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="2.500"/><ellipse cx="16" cy="13.500" rx="4.500" ry="2.800" fill="#fff" transform="rotate(-38 16 13.500)"/>'),
  pals: '<circle cx="16.500" cy="27" r="14.500" fill="#7fcf4e"/>' + eye(12.500, 25, 3.6, '#8a5424', 0.2, '#6fbd42') + eye(21, 25, 3.6, '#8a5424', 0.2, '#6fbd42') + smile(17, 31, 4, '#2f6b4c') + '<circle cx="34" cy="18" r="11.500" fill="#f2b13c"/>' + eye(30.500, 16.500, 3, '#c77a1c', 0.3, '#e09a2a') + eye(37, 16.500, 3, '#c77a1c', 0.3, '#e09a2a') + smile(34, 21.500, 3.4, '#a3440f') + '<path d="M24 46C17 41 17 36 20.500 35.500Q23 35.200 24 38Q25 35.200 27.500 35.500C31 36 31 41 24 46Z" fill="#ff5d7a"/>',
  pocket: '<path d="M8 11H40V29Q40 40 24 42Q8 40 8 29Z" fill="#33479b"/><path d="M8 11H40V17H8Z" fill="#273879"/><path d="M11 20.500V29q0 8.500 13 10.200 13-1.700 13-10.200v-8.500M11 14H37" fill="none" stroke="#f6b651" stroke-width="1.700" stroke-dasharray="3 2.200" stroke-linecap="round"/><path d="m24 23 1.700 3.500 3.900.5-2.900 2.700.8 3.900-3.500-1.900-3.500 1.900.8-3.900-2.900-2.700 3.900-.5Z" fill="#fff0c9"/>',
} // prettier-ignore

export type Badge =
  | 'bram'
  | 'home'
  | 'lagoon'
  | 'honey'
  | 'frost'
  | 'rose'
  | 'mo'
  | 'tricks'
  | 'pocket'
  | 'sun'
  | 'marble'
  | 'pals'
export function badge(id: Badge) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  s.setAttribute('viewBox', '0 0 48 48')
  s.setAttribute('aria-hidden', 'true')
  s.innerHTML = art[id]
  return s
}
