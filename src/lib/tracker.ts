import { FaceLandmarker } from '@mediapipe/tasks-vision';
import type { Light, Pt } from './eye';

const files = { wasmLoaderPath: '/vendor/mediapipe/vision_wasm_internal.js', wasmBinaryPath: '/vendor/mediapipe/vision_wasm_internal.wasm' };
let ready: Promise<FaceLandmarker> | undefined;

/** Loaded once, from this site only. Falls back to the CPU when the graphics driver is not usable. */
export function loadTracker(): Promise<FaceLandmarker> {
  const make = (delegate: 'GPU' | 'CPU') => FaceLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: '/models/face_landmarker.task', delegate },
    runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true,
  });
  ready ??= make('GPU').catch(() => make('CPU'));
  ready.catch(() => { ready = undefined; });
  return ready;
}

type Pair = { start: number; end: number };
export const MESH = {
  tess: FaceLandmarker.FACE_LANDMARKS_TESSELATION as Pair[],
  oval: FaceLandmarker.FACE_LANDMARKS_FACE_OVAL as Pair[],
  lips: FaceLandmarker.FACE_LANDMARKS_LIPS as Pair[],
  eyes: [...FaceLandmarker.FACE_LANDMARKS_LEFT_EYE, ...FaceLandmarker.FACE_LANDMARKS_RIGHT_EYE] as Pair[],
  brows: [...FaceLandmarker.FACE_LANDMARKS_LEFT_EYEBROW, ...FaceLandmarker.FACE_LANDMARKS_RIGHT_EYEBROW] as Pair[],
};
/** Rings of the face mesh around each eye, from the lids outwards. */
const AROUND = new Set([
  33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246, 130, 25, 110, 24, 23, 22, 26, 112, 243, 190, 56, 28, 27, 29, 30, 247, 226, 31, 228, 229, 230, 231, 232, 233, 244, 189, 221, 222, 223, 224, 225, 113,
  263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466, 359, 255, 339, 254, 253, 252, 256, 341, 463, 414, 286, 258, 257, 259, 260, 467, 446, 261, 448, 449, 450, 451, 452, 453, 464, 413, 441, 442, 443, 444, 445, 342,
]);
export const EYE_NET = MESH.tess.filter((c) => AROUND.has(c.start) && AROUND.has(c.end));
export const EYE_POINTS = [...AROUND];

const probe = document.createElement('canvas');
probe.width = 32; probe.height = 32;
const pctx = probe.getContext('2d', { willReadFrequently: true })!;
/** Mean face brightness and left/right imbalance, read from a 32×32 copy of the face area. Modified from ATemova/face-mesh (MIT). */
export function readLight(v: HTMLVideoElement, lm: Pt[]): Light | null {
  let x0 = 1, y0 = 1, x1 = 0, y1 = 0;
  for (const p of lm) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
  x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(1, x1); y1 = Math.min(1, y1);
  if (x1 - x0 < 0.02 || y1 - y0 < 0.02) return null;
  pctx.drawImage(v, x0 * v.videoWidth, y0 * v.videoHeight, (x1 - x0) * v.videoWidth, (y1 - y0) * v.videoHeight, 0, 0, 32, 32);
  const d = pctx.getImageData(0, 0, 32, 32).data;
  let l = 0, r = 0;
  for (let i = 0; i < 1024; i++) { const g = (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 765; if (i % 32 < 16) l += g; else r += g; }
  return { mean: (l + r) / 1024, imbalance: Math.abs(l - r) / Math.max(l + r, 1e-6) };
}
