/**
 * The mark: a human eye. The upper lid runs out to a raised outer corner, the lower one is gold, and the iris carries a
 * ring in three parts, like the ring of a scanner. A shape is [path, colour on dark, colour on light, stroke width or 0].
 */
const ring = 'M37.23 25.05A9 9 0 0 1 39.02 39.69M34.87 41.8A9 9 0 0 1 24.66 36.37M24.09 31.75A9 9 0 0 1 31.75 24.09';
export const BOX = { x: 0, y: 11, w: 64, h: 44 };
export const MARK = [
  ['M1 37C9 21 20 12.5 32 12.5C44 12.5 53.5 18.5 63 25.5C53.5 22.5 44.5 19.5 34 19.5C21 19.5 11 26 1 37Z', '#ffffff', '#0e1b33', 0],
  ['M8 38.5C16 49 25 53.5 34 53.5C46.5 53.5 56 44 63 25.5C55 38.5 45.5 47 33.5 47C24 47 16 44 8 38.5Z', '#c9a961', '#c9a961', 0],
  ['M20 33a13 13 0 1 0 26 0a13 13 0 1 0 -26 0z', '#ffffff', '#0e1b33', 0],
  [ring, '#c9a961', '#c9a961', 2.3],
  ['M28.4 33a4.6 4.6 0 1 0 9.2 0a4.6 4.6 0 1 0 -9.2 0z', '#0e1b33', '#ffffff', 0],
] as const;
/** For places that need a picture, such as the PDF. */
export const markUrl = (dark: boolean) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${BOX.w * 8}" height="${BOX.h * 8}" viewBox="${BOX.x} ${BOX.y} ${BOX.w} ${BOX.h}">${MARK.map((m) => `<path d="${m[0]}" ${m[3] ? `fill="none" stroke-linecap="round" stroke-width="${m[3]}" stroke` : 'fill'}="${m[dark ? 1 : 2]}"/>`).join('')}</svg>`);
