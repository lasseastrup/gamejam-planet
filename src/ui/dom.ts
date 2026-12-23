/** Just enough to build a page without a framework. */
import {
  BookOpen,
  Camera,
  Check,
  ChevronRight,
  createElement,
  Download,
  Hand,
  Lightbulb,
  Map as MapIcon,
  Pause,
  Play,
  RotateCcw,
  Settings,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from 'lucide'

const glyphs = {
  BookOpen,
  Camera,
  Check,
  ChevronRight,
  Download,
  Hand,
  Lightbulb,
  Map: MapIcon,
  Pause,
  Play,
  RotateCcw,
  Settings,
  SkipForward,
  Volume2,
  VolumeX,
  X,
}
export type Glyph = keyof typeof glyphs
export const icon = (name: Glyph) =>
  createElement(glyphs[name], { 'aria-hidden': 'true', 'stroke-width': 2.4 })

type Child = Node | string | null | undefined | false
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Record<string, unknown> | null = null,
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const [name, ...classes] = tag.split('.') as [K, ...string[]]
  const e = document.createElement(name)
  if (classes.length) e.className = classes.join(' ')
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null || v === false) continue
    if (k.startsWith('on')) e.addEventListener(k.slice(2).toLowerCase(), v as EventListener)
    else if (k === 'class') e.className = [e.className, v].filter(Boolean).join(' ')
    else if (k === 'style')
      for (const [a, b] of Object.entries(v as Record<string, string>))
        a.startsWith('--')
          ? e.style.setProperty(a, b)
          : ((e.style as unknown as Record<string, string>)[a] = b)
    else if (k in e && k !== 'list') (e as unknown as Record<string, unknown>)[k] = v
    else e.setAttribute(k, String(v))
  }
  e.append(...(children.filter((c) => c || c === '') as (Node | string)[]))
  return e
}
/** Is that the whole screen? */
export const filled = () => !!document.fullscreenElement
/** Browsers take a moment over this, and some will not hear of it. */
export async function fill(on = !filled()) {
  if (!document.fullscreenEnabled) return
  try {
    if (!on) return await document.exitFullscreen()
    await document.documentElement.requestFullscreen()
    // Esc closes a book here. It should not throw the whole room out as well, unless somebody leans on it.
    await (navigator as { keyboard?: { lock?(keys: string[]): Promise<void> } }).keyboard?.lock?.(['Escape'])
  } catch {
    // Then not.
  }
}
/** Start a CSS animation again from the top. */
export function again(e: HTMLElement, cls: string) {
  e.classList.remove(cls)
  void e.offsetWidth
  e.classList.add(cls)
}
