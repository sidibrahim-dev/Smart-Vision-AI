/**
 * Eye metrics computed in the browser from MediaPipe's 478 landmarks.
 * MODIFIED third-party code, translated from Python. Notices and licence texts: docs/licenses.
 * Eye aspect ratio, gaze ratio, 1-Euro smoothing, head pose and quality gating are ported from
 * ATemova/face-mesh (MIT, Copyright (c) 2026). Blink timing follows the BlinkDetector of
 * Wega-Labs/fovea (Apache-2.0), changed to an adaptive threshold with duration limits.
 */
export interface Pt { x: number; y: number; z?: number }

// [corner, top-a, top-b, corner, bottom-b, bottom-a]; left/right are the SUBJECT's eyes.
export const EAR_LEFT = [362, 385, 387, 263, 373, 380];
export const EAR_RIGHT = [33, 160, 158, 133, 153, 144];
export const IRIS_LEFT = { center: 473, ring: [474, 475, 476, 477] };
export const IRIS_RIGHT = { center: 468, ring: [469, 470, 471, 472] };
const TOP = 10, BOTTOM = 152;

const dist = (a: Pt, b: Pt, w: number, h: number) => Math.hypot((a.x - b.x) * w, (a.y - b.y) * h);

export function eyeAspectRatio(lm: Pt[], idx: number[], w: number, h: number): number {
  const p = idx.map((i) => lm[i]);
  const width = dist(p[0], p[3], w, h);
  return width > 0 ? (dist(p[1], p[5], w, h) + dist(p[2], p[4], w, h)) / (2 * width) : 0;
}

/** Iris position of each of the person's eyes between its corners: 0 = image left, 0.5 = centred, 1 = image right. */
export function irisPosition(lm: Pt[]): { r: number; l: number } {
  const one = (iris: number, a: number, b: number) => {
    const lo = Math.min(lm[a].x, lm[b].x), hi = Math.max(lm[a].x, lm[b].x);
    return hi > lo ? (lm[iris].x - lo) / (hi - lo) : 0.5;
  };
  return { r: one(468, 133, 33), l: one(473, 362, 263) };
}
export function gazeHorizontal(lm: Pt[]): number { const p = irisPosition(lm); return (p.r + p.l) / 2; }
/** Nose tip between both sides of the face: 0.5 = facing the camera, smaller = turned to the person's right. */
export function headTurn(lm: Pt[]): number { const a = lm[234].x, b = lm[454].x, lo = Math.min(a, b), hi = Math.max(a, b); return hi > lo ? (lm[1].x - lo) / (hi - lo) : 0.5; }

/** Rough distance from the eye to the camera in metres. The iris is about 11.7 mm wide in nearly everyone; the lens of
 * the camera is unknown, so this is only good enough to notice a clearly wrong distance. */
export function irisDistance(lm: Pt[], w: number, h: number) {
  const px = [IRIS_LEFT, IRIS_RIGHT].map(({ ring: [a, , b] }) => Math.hypot((lm[a].x - lm[b].x) * w, (lm[a].y - lm[b].y) * h));
  return (0.75 * Math.max(w, h) * 0.0117) / Math.max(...px, 1);
}
export type Gaze = 'center' | 'left' | 'right' | 'up' | 'down';

/** Direction from the user's own point of view (the camera image is not mirrored). */
export function gazeDirection(h: number, lookUp: number, lookDown: number): Gaze {
  if (h < 0.42) return 'right';
  if (h > 0.58) return 'left';
  if (lookUp > 0.35 && lookUp > lookDown) return 'up';
  if (lookDown > 0.6) return 'down';
  return 'center';
}

/** Adapts to each person's open-eye ratio; counts closures of 40–600 ms that reopen. */
export class BlinkDetector {
  count = 0;
  closed = false;
  private open: { t: number; v: number }[] = [];
  private since = 0;
  private events: number[] = [];

  update(ear: number, t: number): boolean {
    const base = this.baseline();
    if (this.closed) {
      if (t - this.since > 4000) { this.closed = false; this.open = [{ t, v: ear }]; return false; }
      if (ear < base * 0.8) return false;
      this.closed = false;
      const ms = t - this.since;
      if (ms < 40 || ms > 600) return false;
      this.count++;
      this.events.push(t);
      return true;
    }
    if (this.open.length >= 8 && ear < base * 0.68) { this.closed = true; this.since = t; return false; }
    this.open.push({ t, v: ear });
    while (this.open.length > 8 && this.open[0].t < t - 5000) this.open.shift();
    return false;
  }
  /** Drop an unfinished closure when tracking is lost, so a gap is never counted as a blink. */
  interrupt() { this.closed = false; }
  lastMinute(t: number) { this.events = this.events.filter((e) => e > t - 60000); return this.events.length; }
  private baseline() {
    if (!this.open.length) return 0;
    const s = this.open.map((o) => o.v).sort((a, b) => a - b);
    return s[Math.floor(s.length * 0.7)];
  }
}

/** Vectorised 1-Euro filter over all landmarks (x, y normalised to the frame). */
export class LandmarkSmoother {
  private s: Float32Array | null = null;
  private d: Float32Array | null = null;
  private t = 0;
  private readonly minCutoff: number;
  private readonly beta: number;
  constructor(minCutoff = 2, beta = 25) { this.minCutoff = minCutoff; this.beta = beta; }

  apply(lm: Pt[], t: number): Pt[] {
    const n = lm.length;
    if (!this.s || !this.d || this.s.length !== n * 2 || t - this.t > 400) {
      this.s = new Float32Array(n * 2); this.d = new Float32Array(n * 2);
      lm.forEach((p, i) => { this.s![i * 2] = p.x; this.s![i * 2 + 1] = p.y; });
      this.t = t;
      return lm.map((p) => ({ x: p.x, y: p.y }));
    }
    const dt = Math.max((t - this.t) / 1000, 1e-3);
    this.t = t;
    const alpha = (c: number) => 1 / (1 + 1 / (2 * Math.PI * c * dt));
    const ad = alpha(1);
    const out: Pt[] = new Array(n);
    for (let i = 0; i < n; i++) {
      const v = [lm[i].x, lm[i].y];
      for (let k = 0; k < 2; k++) {
        const j = i * 2 + k;
        const dx = (v[k] - this.s[j]) / dt;
        this.d[j] = ad * dx + (1 - ad) * this.d[j];
        const a = alpha(this.minCutoff + this.beta * Math.abs(this.d[j]));
        this.s[j] = a * v[k] + (1 - a) * this.s[j];
      }
      out[i] = { x: this.s[i * 2], y: this.s[i * 2 + 1] };
    }
    return out;
  }
  reset() { this.s = null; }
}

export type QualityReason = 'far' | 'pose' | 'dark' | 'bright' | 'uneven';
export interface Light { mean: number; imbalance: number }

/** Pitch and yaw in degrees from MediaPipe's column-major 4×4 face matrix. */
export function headPose(m: ArrayLike<number>) {
  const deg = 180 / Math.PI;
  const r = (row: number, col: number) => m[col * 4 + row];
  const sy = Math.hypot(r(0, 0), r(1, 0));
  return { pitch: Math.atan2(r(2, 1), r(2, 2)) * deg, yaw: Math.atan2(-r(2, 0), sy) * deg };
}

export function quality(lm: Pt[], pose: { pitch: number; yaw: number } | null, light: Light | null): QualityReason[] {
  const out: QualityReason[] = [];
  if (Math.abs(lm[BOTTOM].y - lm[TOP].y) < 0.3) out.push('far');
  if (pose && (Math.abs(pose.yaw) > 22 || Math.abs(pose.pitch) > 25)) out.push('pose');
  if (light) {
    if (light.mean < 0.2) out.push('dark');
    else if (light.mean > 0.92) out.push('bright');
    if (light.imbalance > 0.25) out.push('uneven');
  }
  return out;
}
