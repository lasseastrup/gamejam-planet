import {
  createElement,
  ArrowRight,
  ArrowLeft,
  ArrowLeftRight,
  Plus,
  Play,
  Pause,
  Settings,
  Volume2,
  VolumeX,
  X,
  LocateFixed,
  EyeOff,
  ChevronRight,
  LockKeyhole,
  Check,
  Crosshair,
  Shield,
  RotateCcw,
  Save,
  Download,
  ChevronsUp,
  Trash2,
  Orbit,
  Trophy,
} from 'lucide'
const glyphs = {
  ArrowRight,
  ArrowLeft,
  ArrowLeftRight,
  Plus,
  Play,
  Pause,
  Settings,
  Volume2,
  VolumeX,
  X,
  LocateFixed,
  EyeOff,
  ChevronRight,
  LockKeyhole,
  Check,
  Crosshair,
  Shield,
  RotateCcw,
  Save,
  Download,
  ChevronsUp,
  Trash2,
  Orbit,
  Trophy,
}
export type Glyph = keyof typeof glyphs
export function icon(name: Glyph) {
  return createElement(glyphs[name], { 'stroke-width': 2.5, 'aria-hidden': 'true' }).outerHTML
}

const sprites = {
  coin: '<circle r="24" cx="32" cy="34" fill="#cb6514"/><circle r="24" cx="32" cy="30" fill="#ffc325" stroke="#ffe879" stroke-width="3"/><circle r="18" cx="32" cy="30" fill="#ffb315" stroke="#e98a1e" stroke-width="2.5"/><path d="m32 14 5 10 11 2-8 8 2 11-10-5-10 5 2-11-8-8 11-2Z" fill="#fff69d"/>',
  nectar:
    '<path d="M31 4 54 16 58 39 40 57 17 55 6 35 12 16Z" fill="#e86812"/><path d="M31 4 54 16 41 24 24 22 12 16" fill="#ffda55"/><path d="m12 16 12 6-7 33L6 35Z" fill="#ffa329"/><path d="m24 22 17 2 3 16-14 8-11-7Z" fill="#ffb31b"/><path d="m54 16 4 23-14 1-3-16" fill="#ff8d0b"/><path d="m16 18 11-6 6 3-10 6Z" fill="#fff6ae"/>',
  dew: '<path d="M32 3C25 16 10 26 10 38a22 22 0 1 0 44 0C54 26 39 16 32 3" fill="#1675ca"/><path d="M31 4C24 19 11 26 11 36c0 25 36 23 37-1 0-9-9-19-17-31" fill="#32d9ff"/><path d="M35 10q5 10-4 22t-19 4Q13 27 35 10" fill="#73f5fe"/><ellipse cx="21" cy="32" rx="4" ry="7" fill="white" transform="rotate(32 21 32)"/>',
  silk: '<g transform="rotate(24 32 32)"><path d="M14 11H50V54H14Z" fill="#973981"/><rect x="7" y="46" width="50" height="13" rx="6" fill="#da8344"/><rect x="10" y="13" width="44" height="36" rx="10" fill="#f453aa"/><path stroke="#ff94d6" stroke-width="5" d="m14 22 36 6m-36 4 36 6m-36 4 29 4"/><rect x="7" y="5" width="50" height="12" rx="6" fill="#ffe2a5"/><ellipse cx="32" cy="8" rx="9" ry="4" fill="#964869"/></g>',
  wisp: '<path fill="#3fd3a7" d="M31 60C-3 47 8 19 26 12L37 1Q36 17 50 25T31 60"/><path fill="#94ffbd" d="M12 32Q13 18 30 9L37 1C33 18 52 21 46 36 44 53 12 55 12 32"/><ellipse cx="31" cy="36" rx="15" ry="10" fill="#175161"/><path stroke="#baffe2" stroke-width="5" stroke-linecap="round" d="M25 34v4m12-4v4"/><path d="m53 7 2 6 6 2-6 2-2 6-2-6-6-2 6-2" fill="#fff7a8"/>',
  seed: '<path fill="#ec7d20" d="M32 2 49 20 53 39 32 61 11 39 15 20Z"/><path fill="#ffe147" d="M32 2 49 20 32 54 11 39 15 20Z"/><path fill="#fffadb" d="M32 2 40 26 32 54 24 26Z"/>',
  power:
    '<path d="M29 4h25L38 25h15L20 62l7-25H10Z" fill="#f59b27" stroke="#ffb71f" stroke-linejoin="round" stroke-width="3"/><path fill="#ffe660" d="M29 2h24L35 24h18L20 58l7-25H10Z"/>',
  map: '<g transform="rotate(-28 32 32)"><circle cx="32" cy="32" r="23" fill="#e3602e"/><circle cx="32" cy="28" r="20" fill="#ff9442"/><path d="M12 22q16-10 37-2l-5-7q-17-7-28 1" fill="#ffca63"/><path d="M10 26C-28 51 86 47 54 27" stroke="#ffd854" stroke-width="6" fill="none"/><path d="M25 25h22M23 49h17" stroke="#ffba59" stroke-width="4" stroke-linecap="round"/></g><path fill="#fff7ae" d="m51 3 2 6 6 2-6 2-2 6-2-6-6-2 6-2Z"/>',
  research:
    '<path fill="#d0edff" d="M22 8h20v15l15 25q4 10-8 10H15Q3 58 7 48l15-25Z"/><path d="m21 33 23 1 9 15q1 5-6 5H17q-7 1-6-5Z" fill="#04b581"/><path d="m20 33q8-6 24 1l4 10q-17 8-36 4Z" fill="#66ed9a"/><path stroke="#77abc8" stroke-linecap="round" stroke-width="8" d="M21 7h22"/><g fill="#eaffea"><circle cx="26" cy="41" r="4"/><circle cx="34" cy="32" r="3"/></g><path stroke="white" stroke-width="4" d="M27 14v10l-6 10"/>',
  stats:
    '<path fill="#2687ce" d="M6 57V34h13v23Z"/><path fill="#77cffe" d="M6 52V31h13v21Z"/><path fill="#17bf9b" d="M25 57V25h13v32Z"/><path fill="#6ef5c0" d="M25 52V22h13v30Z"/><path fill="#db8129" d="M44 57V12h13v45Z"/><path fill="#ffcf51" d="M44 52V9h13v43Z"/>',
  guide:
    '<g transform="rotate(12 32 32)"><rect x="9" y="7" width="45" height="52" rx="7" fill="#9060cb"/><rect x="12" y="43" width="41" height="12" rx="4" fill="#fdecce"/><rect x="9" y="5" width="45" height="42" rx="6" fill="#b68bef"/><path stroke="#8047b7" stroke-width="5" d="M17 5v41"/><path fill="#ffdc79" d="m36 13 4 9 9 2-7 6 1 9-7-5-8 5 2-9-7-6 9-2Z"/></g>',
  task: '<rect x="10" y="10" height="50" width="44" rx="6" fill="#d68739"/><rect x="14" y="12" width="36" height="43" rx="4" fill="#fff3cd"/><rect x="21" y="4" width="22" height="13" rx="5" fill="#ffbf3b"/><path d="m22 34 8 8 14-16" stroke="#22ad8d" stroke-linecap="round" stroke-linejoin="round" stroke-width="6" fill="none"/>',
}
export type Sprite = keyof typeof sprites
export const art = (name: Sprite) =>
  '<svg class="art" viewBox="0 0 64 64" aria-hidden="true">' + sprites[name] + '</svg>'
export const model = (kind: string) => '<img src="./art/' + kind + '.webp" alt="">'
