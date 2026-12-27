/** Live camera, face tracking and drawing, shared by the free scanner and the guided check. Everything stays in the browser. */
import { insideApp } from './inapp';
import { EAR_LEFT, EAR_RIGHT, IRIS_LEFT, IRIS_RIGHT, LandmarkSmoother, eyeAspectRatio, headPose, quality, type Light, type Pt, type QualityReason } from './eye';

export type CameraError = 'denied' | 'none' | 'busy' | 'insecure' | 'model' | 'left' | 'app';
export type Lid = 'open' | 'closed' | 'unclear';
export interface Frame { now: number; raw: Pt[]; reasons: QualityReason[]; pose: { pitch: number; yaw: number } | null; earL: number; earR: number; score: (name: string) => number; od: Lid; os: Lid }
const GLOW = '#39ff9c';

/** `sharp`: ask for full HD, so that the photos of the eyes hold more detail; cameras that cannot do it give what they have. */
export async function openCamera(face: 'user' | 'environment', sharp = false): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) throw (insideApp() ? 'app' : 'insecure') satisfies CameraError;
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: face, width: { ideal: sharp ? 1920 : 1280 }, height: { ideal: sharp ? 1080 : 720 }, frameRate: { ideal: 30 } } });
  } catch (e) {
    const n = (e as DOMException).name;
    throw (n === 'NotAllowedError' ? (insideApp() ? 'app' : 'denied') : n === 'NotReadableError' || n === 'AbortError' ? 'busy' : 'none') satisfies CameraError;
  }
}

interface Options {
  mirror: boolean; eyesOnly: () => boolean; labels: () => { r: string; l: string };
  /** Called for every camera picture; null when no face is found. */
  onFrame: (f: Frame | null, now: number) => void;
}
/** Tracks the face in the playing video and draws the mesh. Returns the function that stops it. */
export async function trackFace(v: HTMLVideoElement, c: HTMLCanvasElement, o: Options): Promise<() => void> {
  const tr = await import('./tracker'), model = await tr.loadTracker();
  const ctx = c.getContext('2d')!, smooth = new LandmarkSmoother();
  let raf = 0, lastFrame = -1, lastLight = 0, light: Light | null = null, dead = false;
  const loop = () => {
    if (dead) return;
    raf = requestAnimationFrame(loop);
    if (v.readyState < 2 || v.currentTime === lastFrame) return;
    lastFrame = v.currentTime;
    const w = v.videoWidth, h = v.videoHeight, now = performance.now();
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const r = model.detectForVideo(v, now), raw = r.faceLandmarks[0] as Pt[] | undefined;
    ctx.clearRect(0, 0, w, h);
    if (!raw) { smooth.reset(); o.onFrame(null, now); return; }
    if (now - lastLight > 500) { lastLight = now; light = tr.readLight(v, raw); }
    const m = r.facialTransformationMatrixes?.[0]?.data, pose = m ? headPose(m) : null;
    const reasons = quality(raw, pose, light);
    const earL = eyeAspectRatio(raw, EAR_LEFT, w, h), earR = eyeAspectRatio(raw, EAR_RIGHT, w, h);
    const shape = new Map(r.faceBlendshapes?.[0]?.categories.map((x) => [x.categoryName, x.score]));
    const score = (n: string) => shape.get(n) ?? 0;
    const eyePx = Math.hypot((raw[33].x - raw[133].x) * w, (raw[33].y - raw[133].y) * h);
    const clear = eyePx > 22 && !reasons.includes('dark') && !reasons.includes('pose');
    const lid = (ear: number, sc: number): Lid => (ear < 0.13 || sc > 0.6 ? 'closed' : clear ? 'open' : 'unclear');
    const os = lid(earL, score('eyeBlinkLeft')), od = lid(earR, score('eyeBlinkRight'));
    draw(smooth.apply(raw, now), w, h, od, os);
    o.onFrame({ now, raw, reasons, pose, earL, earR, score, od, os }, now);
  };

  function draw(lm: Pt[], w: number, h: number, od: Lid, os: Lid) {
    const X = (i: number) => (o.mirror ? 1 - lm[i].x : lm[i].x) * w, Y = (i: number) => lm[i].y * h, u = Math.max(1, w / 900);
    const lines = (set: { start: number; end: number }[], alpha: number, width: number) => { ctx.globalAlpha = alpha; ctx.lineWidth = width * u; ctx.beginPath(); for (const e of set) { ctx.moveTo(X(e.start), Y(e.start)); ctx.lineTo(X(e.end), Y(e.end)); } ctx.stroke(); };
    const dots = (idx: Iterable<number>, alpha: number, rad: number) => { ctx.globalAlpha = alpha; ctx.beginPath(); for (const i of idx) { ctx.moveTo(X(i) + rad * u, Y(i)); ctx.arc(X(i), Y(i), rad * u, 0, 7); } ctx.fill(); };
    ctx.strokeStyle = ctx.fillStyle = GLOW; ctx.shadowColor = GLOW; ctx.shadowBlur = 0;
    if (!o.eyesOnly()) { lines(tr.MESH.tess, 0.34, 0.8); dots(Array.from({ length: 468 }, (_, i) => i), 0.9, 1.5); lines([...tr.MESH.oval, ...tr.MESH.lips, ...tr.MESH.brows], 0.55, 1.1); }
    lines(tr.EYE_NET, 0.55, 0.9); dots(tr.EYE_POINTS, 0.95, 1.5);
    ctx.shadowBlur = 8 * u; lines(tr.MESH.eyes, 1, 1.8);
    const labels = o.labels();
    for (const [iris, st, name, brow] of [[IRIS_RIGHT, od, 'r', 105], [IRIS_LEFT, os, 'l', 334]] as const) {
      const cx = X(iris.center), cy = Y(iris.center);
      if (st === 'open') {
        const rad = iris.ring.reduce((a, i) => a + Math.hypot(X(i) - cx, Y(i) - cy), 0) / 4;
        ctx.globalAlpha = 1; ctx.lineWidth = 1.6 * u; ctx.beginPath(); ctx.arc(cx, cy, rad, 0, 7); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx, cy, Math.max(1.6 * u, rad * 0.16), 0, 7); ctx.fill(); ctx.fillStyle = GLOW;
      }
      // Name each eye above its brow, on a dark chip so it stays readable on any background.
      const label = labels[name], ly = Y(brow) - 24 * u;
      ctx.shadowBlur = 0; ctx.font = `600 ${15 * u}px "IBM Plex Sans Arabic", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const tw = ctx.measureText(label).width + 16 * u;
      ctx.globalAlpha = 0.75; ctx.fillStyle = '#0e1b33'; ctx.beginPath(); ctx.roundRect(X(brow) - tw / 2, ly - 12 * u, tw, 24 * u, 12 * u); ctx.fill();
      ctx.globalAlpha = 1; ctx.fillStyle = GLOW; ctx.fillText(label, X(brow), ly + u);
      ctx.shadowBlur = 8 * u;
    }
    ctx.globalAlpha = 1; ctx.shadowBlur = 0;
  }
  loop();
  return () => { dead = true; cancelAnimationFrame(raf); };
}
