/**
 * What an ordinary camera picture shows of the visible parts of one eye: the white, the iris and the pupil.
 * These are measurements of a picture. They depend on light and camera, so they compare the two eyes of one person in
 * one sitting; they are not clinical values. The inside of the eye is never visible to this camera.
 */
export interface Point { x: number; y: number }
export interface Anatomy {
  /** Width of the iris in camera pixels. */ iris: number;
  /** Share of the visible eye opening that is white, in percent, and how reddish that white is; null when too little of it shows. */
  white: { share: number; red: number } | null;
  /** Pupil width as a share of the iris width, in percent; null when it cannot be told from the iris (dark iris, weak light, small picture). */
  pupil: number | null;
}
const inside = (p: Point, poly: Point[]) => { let is = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) is = !is; } return is; };

/** `px` is RGBA. `lid` is the outline of the opening and `iris` its circle, all in the same pixels. */
export function anatomy(px: ArrayLike<number>, w: number, h: number, lid: Point[], iris: Point & { r: number }): Anatomy {
  const cx = lid.reduce((a, p) => a + p.x, 0) / lid.length, cy = lid.reduce((a, p) => a + p.y, 0) / lid.length;
  const inner = lid.map((p) => ({ x: cx + (p.x - cx) * 0.86, y: cy + (p.y - cy) * 0.8 })); // away from lashes and lid shadow
  let open = 0, white = 0, red = 0, seen = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = { x: x + 0.5, y: y + 0.5 }; if (!inside(p, inner)) continue;
    open++; if (Math.hypot(p.x - iris.x, p.y - iris.y) < iris.r * 1.15) continue;
    white++; const i = (y * w + x) * 4, [r, g, b] = [px[i], px[i + 1], px[i + 2]], sum = r + g + b;
    if (sum < 180 || sum > 750) continue; // shadow, or a reflection of a lamp
    seen++; red += (r - (g + b) / 2) / sum;
  }
  // Brightness from the centre of the iris outwards, sideways only: above and below the lids get in the way.
  const N = 16, ring = Array.from({ length: N }, () => ({ s: 0, n: 0 }));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = x + 0.5 - iris.x, dy = y + 0.5 - iris.y, k = Math.floor((Math.hypot(dx, dy) / iris.r) * N); if (k >= N || Math.abs(dy) > Math.abs(dx) * 0.7 + iris.r * 0.12) continue;
    const i = (y * w + x) * 4, l = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]; if (l > 200) continue; // lamp reflection
    ring[k].s += l; ring[k].n++;
  }
  const v = ring.map((r) => (r.n ? r.s / r.n : NaN)), mean = (a: number, b: number) => { const l = v.slice(a, b).filter((x) => !Number.isNaN(x)); return l.length ? l.reduce((x, y) => x + y, 0) / l.length : NaN; };
  let pupil: number | null = null, step = 0;
  if (iris.r * 2 >= 30 && mean(9, 13) - mean(0, 3) >= 18) for (let k = 3; k <= 11; k++) { const d = mean(k, k + 2) - mean(k - 2, k); if (d > step) { step = d; pupil = Math.round((k / N) * 100); } }
  if (step < 10) pupil = null;
  return { iris: Math.round(iris.r * 2), white: seen >= 60 && open ? { share: Math.round((white / open) * 100), red: Math.round((red / seen) * 1000) / 10 } : null, pupil };
}
export const LIDS = { r: [33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7], l: [362, 398, 384, 385, 386, 387, 388, 466, 263, 249, 390, 373, 374, 380, 381, 382] } as const;
