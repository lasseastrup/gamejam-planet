/** What all this is running on. */

/** Something you hold, as opposed to something you sit at. A big tablet says it is a Mac, but no Mac can be tickled. */
export const held = () =>
  matchMedia('(pointer: coarse)').matches ||
  (/Mac|Android/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)

/** What to call it. */
export const device = () =>
  !held() ? 'computer' : Math.min(screen.width, screen.height) < 600 ? 'phone' : 'tablet'
