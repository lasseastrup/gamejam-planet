/** The same advice, for whatever somebody has in their hands. */

/** What to do with a mouse, with a finger, and with a gamepad if that is different again. */
export type Advice = string | readonly [mouse: string, finger: string, pad?: string]

export const advise = (a: Advice, by: { touch: boolean; pad: boolean }) =>
  typeof a === 'string' ? a : by.touch ? a[1] : (by.pad && a[2]) || a[0]

/** How to get to the map, which is most of what anybody ever needs to be told. */
export const map: Advice = [
  'Scroll out, or press M, to see the neighbourhood.',
  'Pinch, or press the map button, to see the neighbourhood.',
  'Press B to see the neighbourhood.',
]
/** And then what to do there. */
export const pick = (title: string): Advice => [
  `Then point at ${title}, and click.`,
  `Then tap ${title}.`,
  `Then point at ${title}, and press A.`,
]
