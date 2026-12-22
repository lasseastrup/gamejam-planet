/** The old game decides how big its planet is and where, and this is how. (See `resize` in src/classic/planet.ts.) */
export function seat(w: number, h: number) {
  const mobile = w < 760 && (w < h || h > 510)
  const top = mobile ? 164 : h < 510 ? 55 : 90,
    bottom = mobile ? 174 : h < 510 ? 74 : 145
  return {
    r: Math.min(w * (mobile ? 0.4 : 0.269), Math.max(95, (h - top - bottom) * 0.401)),
    y: (h + top - bottom) / 2,
  }
}
/** How much of public/art/through.webp, from side to side, is planet. The rest is air. */
export const PLANET = 0.73544
