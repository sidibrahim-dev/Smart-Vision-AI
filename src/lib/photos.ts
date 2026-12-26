/** Photos of each eye, cut out of the camera picture during the check. Real pictures only: without the mesh, not mirrored, never enlarged. */
import { LIDS, anatomy, type Anatomy } from './anatomy.ts';
import { IRIS_LEFT, IRIS_RIGHT, type Pt } from './eye.ts';
import type { AiEyes, Seen } from './exam.ts';

export type Pose = 'center' | 'up' | 'down' | 'right' | 'left' | 'closed' | 'white' | 'iris';
export const POSES: Pose[] = ['center', 'up', 'down', 'right', 'left', 'closed', 'white', 'iris'];
/** Close-ups made from the straight look; they are not positions of their own. */
export const isPart = (p: Pose) => p === 'white' || p === 'iris';
export interface Photo { eye: 'r' | 'l'; pose: Pose; url: string; /** Width of the eye in camera pixels. */ px: number; sharp: number; light: number }

/** How strongly neighbouring pixels differ (variance of the Laplacian): low means blurred. `g` is grey, 0 to 255. */
export function sharpness(g: ArrayLike<number>, w: number, h: number) {
  let sum = 0, sq = 0, n = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, v = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w]; sum += v; sq += v * v; n++; }
  return n ? sq / n - (sum / n) ** 2 : 0;
}
/** The middle of the picture, where the eye itself is: hair and brows must not count as sharpness. */
const inner = (g: Float32Array, w: number, h: number) => { const out: number[] = []; for (let y = h / 4 | 0; y < (h / 4 | 0) + h / 2; y++) for (let x = w / 4; x < w * 0.75; x++) out.push(g[y * w + x]); return out; };
/** Is the photo good enough to say anything about it? The limits are ours, not a medical standard. */
export const clear = (p: Pick<Photo, 'px' | 'sharp' | 'light'>) => p.px >= 40 && p.sharp >= 25 && p.light > 0.15 && p.light < 0.95;

const CORNERS = { r: [33, 133], l: [362, 263] } as const;
/** The part of the picture around one eye, twice as wide as the eye. */
export function eyeBox(lm: Pt[], eye: 'r' | 'l', W: number, H: number, ratio = 0.5) {
  const [a, b] = CORNERS[eye].map((i) => lm[i]), w = Math.hypot((a.x - b.x) * W, (a.y - b.y) * H) * 2, h = w * ratio;
  return { x: ((a.x + b.x) / 2) * W - w / 2, y: ((a.y + b.y) / 2) * H - h * 0.5, w, h };
}
/** Keeps the sharpest picture of each eye in each position. */
export class Shooter {
  private best = new Map<string, Photo & { rank: number }>(); private last = new Map<string, number>();
  private spot = new Map<string, { x: number; y: number; still: number }>();
  /** The face from the best straight picture, small. Kept in the person's file, as agreed before the check. */
  face: string | null = null; private faceRank = 0;
  /** Measured on the best straight picture of each eye. */
  readonly parts: Partial<Record<'r' | 'l', Anatomy>> = {};
  private readonly cut = document.createElement('canvas'); private readonly probe = document.createElement('canvas');
  /** `open`: how open the eye is now; a half-closed lid makes a worse photo. */
  offer(v: HTMLVideoElement, lm: Pt[], eye: 'r' | 'l', pose: Pose, open: number, now: number) {
    const key = `${eye}-${pose}`, [a, b] = CORNERS[eye].map((i) => lm[i]), W = v.videoWidth, H = v.videoHeight;
    const px = Math.hypot((a.x - b.x) * W, (a.y - b.y) * H), mx = ((a.x + b.x) / 2) * W, my = ((a.y + b.y) / 2) * H, was = this.spot.get(eye);
    // In the first moments the mesh still slides into place, and a moving head blurs: wait until the eye stays put.
    const still = was && Math.hypot(mx - was.x, my - was.y) < px * 0.05 ? was.still + 1 : 0;
    this.spot.set(eye, { x: mx, y: my, still });
    if (still < 5 || now - (this.last.get(key) ?? -1e9) < 110) return;
    this.last.set(key, now);
    const w = Math.round(px * 2), h = Math.round(px * 1.3);
    const x = Math.round(((a.x + b.x) / 2) * W - w / 2), y = Math.round(((a.y + b.y) / 2) * H - h * 0.52);
    if (px < 12 || x < 0 || y < 0 || x + w > W || y + h > H) return;
    const p = this.probe, pw = 120, ph = 80; p.width = pw; p.height = ph;
    const c = p.getContext('2d', { willReadFrequently: true })!; c.drawImage(v, x, y, w, h, 0, 0, pw, ph);
    const d = c.getImageData(0, 0, pw, ph).data, g = new Float32Array(pw * ph); let sum = 0;
    for (let i = 0; i < g.length; i++) { g[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]; sum += g[i]; }
    const sharp = sharpness(inner(g, pw, ph), pw / 2, ph / 2), rank = sharp * (pose === 'closed' ? 1 : Math.max(0.05, open) ** 2);
    if (rank <= (this.best.get(key)?.rank ?? 0)) return;
    const s = Math.min(1, 420 / w); this.cut.width = Math.round(w * s); this.cut.height = Math.round(h * s);
    this.cut.getContext('2d')!.drawImage(v, x, y, w, h, 0, 0, this.cut.width, this.cut.height);
    this.best.set(key, { eye, pose, url: this.cut.toDataURL('image/jpeg', 0.88), px: Math.round(px), sharp: Math.round(sharp), light: Math.round((sum / g.length / 255) * 100) / 100, rank });
    if (pose === 'center') { this.closeUps(v, lm, eye, this.best.get(key)!); if (rank > this.faceRank) { this.faceRank = rank; this.portrait(v, lm); } }
  }
  private portrait(v: HTMLVideoElement, lm: Pt[]) {
    const W = v.videoWidth, H = v.videoHeight, xs = lm.map((p) => p.x * W), ys = lm.map((p) => p.y * H), fh = Math.max(...ys) - Math.min(...ys), h = Math.min(H, fh * 1.6), w = Math.min(W, h);
    const x = Math.max(0, Math.min(W - w, (Math.min(...xs) + Math.max(...xs)) / 2 - w / 2)), y = Math.max(0, Math.min(H - h, Math.min(...ys) - fh * 0.35)), s = Math.min(1, 480 / h);
    this.cut.width = Math.round(w * s); this.cut.height = Math.round(h * s); this.cut.getContext('2d')!.drawImage(v, x, y, w, h, 0, 0, this.cut.width, this.cut.height); this.face = this.cut.toDataURL('image/jpeg', 0.85);
  }
  /** The iris with the pupil on its own, and the white of the eye with everything else dimmed. Cut from the same picture, not enlarged with invented detail. */
  private closeUps(v: HTMLVideoElement, lm: Pt[], eye: 'r' | 'l', from: Photo) {
    const b = eyeBox(lm, eye, v.videoWidth, v.videoHeight, 0.6), w = Math.round(b.w), h = Math.round(b.h), at = (i: number) => ({ x: lm[i].x * v.videoWidth - b.x, y: lm[i].y * v.videoHeight - b.y });
    const I = eye === 'r' ? IRIS_RIGHT : IRIS_LEFT, c = at(I.center), ring = I.ring.map(at), r = Math.max(...ring.map((p) => Math.hypot(p.x - c.x, p.y - c.y))), lid = LIDS[eye].map(at);
    const cut = this.cut, g = cut.getContext('2d', { willReadFrequently: true })!; cut.width = w; cut.height = h; g.drawImage(v, b.x, b.y, b.w, b.h, 0, 0, w, h);
    const a = anatomy(g.getImageData(0, 0, w, h).data, w, h, lid, { ...c, r }); this.parts[eye] = a;
    const { url: _, ...rest } = from, put = (pose: Pose, ok: boolean) => (ok ? this.best.set(`${eye}-${pose}`, { ...rest, pose, url: cut.toDataURL('image/jpeg', 0.92), rank: 1 }) : this.best.delete(`${eye}-${pose}`));
    g.save(); g.beginPath(); g.rect(0, 0, w, h); lid.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath(); g.fillStyle = 'rgba(14,27,51,.82)'; g.fill('evenodd');
    g.beginPath(); g.arc(c.x, c.y, r * 1.02, 0, 7); g.fill(); g.restore(); put('white', !!a.white && a.iris >= 24);
    const s = Math.round(r * 2.5); cut.width = Math.round(s * 1.54); cut.height = s; g.drawImage(v, b.x + c.x - cut.width / 2, b.y + c.y - s / 2, cut.width, s, 0, 0, cut.width, s); put('iris', a.iris >= 26);
  }
  has(eye: 'r' | 'l', pose: Pose) { const p = this.best.get(`${eye}-${pose}`); return !!p && clear(p); }
  /** Only photos that passed the quality check: a blurred or dark one is never kept. */
  photos(): Photo[] { return [...this.best.values()].filter(clear).map(({ rank: _, ...p }) => p).sort((a, b) => POSES.indexOf(a.pose) - POSES.indexOf(b.pose)); }
}

const LOOK: Record<string, Pose> = { straight: 'center', up: 'up', down: 'down', closed: 'closed', picture_left: 'right', picture_right: 'left' };
const seen = (x: unknown): Seen => (x === 'seen' || x === 'not_seen' ? x : 'unclear');
/** Compares the AI's own reading of each photo with what the camera had measured. Anything malformed is a failure, not a result. */
export function readAi(photos: Photo[], j: any): AiEyes | 'failed' {
  if (!Array.isArray(j?.photos) || j.photos.length !== photos.length || !j.right || !j.left) return 'failed';
  const usable = photos.map((p, i) => ({ p, a: j.photos[i] })).filter((x) => x.a?.usable === true && x.a.look in LOOK);
  // Nothing is said about an eye without at least one photo that both we and the AI find clear enough.
  const eye = (e: 'r' | 'l', o: any) => (usable.some((x) => x.p.eye === e && clear(x.p)) ? { redness: seen(o.redness), swelling: seen(o.swelling) } : { redness: 'unclear' as const, swelling: 'unclear' as const });
  return { total: usable.length, agree: usable.filter((x) => LOOK[x.a.look] === x.p.pose).length, unusable: photos.length - usable.length, r: eye('r', j.right), l: eye('l', j.left) };
}
export async function describe(all: Photo[]): Promise<AiEyes | 'failed'> {
  const photos = all.filter((p) => !isPart(p.pose)); if (!photos.length) return 'failed';
  try {
    const r = await fetch('/api/eyes', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ consent: true, photos: photos.map(({ eye, url }) => ({ eye, url })) }) });
    return r.ok ? readAi(photos, await r.json()) : 'failed';
  } catch { return 'failed'; }
}
