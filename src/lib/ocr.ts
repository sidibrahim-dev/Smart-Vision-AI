/** Prescription photo → text. Everything here runs in the browser; Tesseract files are served by this site. */
import type { Worker } from 'tesseract.js';
import { FIELDS, parseRx, type Parsed } from './rx';

export async function loadImage(file: File): Promise<ImageBitmap> {
  if (file.size > 30 * 1024 * 1024 || !/^image\/(?!svg)/.test(file.type)) throw new Error('image');
  return createImageBitmap(file, { imageOrientation: 'from-image' });
}
export function toCanvas(img: ImageBitmap, target: number, upscale: boolean): HTMLCanvasElement {
  const long = Math.max(img.width, img.height), k = upscale ? Math.min(3, target / long) : Math.min(1, target / long);
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  const x = c.getContext('2d', { willReadFrequently: true })!;
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height);
  return c;
}

/** Divides each pixel by the local paper brightness, which removes shadows and uneven light. */
export function flatten(c: HTMLCanvasElement): HTMLCanvasElement {
  const x = c.getContext('2d', { willReadFrequently: true })!, { width: w, height: h } = c, im = x.getImageData(0, 0, w, h), d = im.data;
  const g = new Float32Array(w * h), sum = new Float64Array((w + 1) * (h + 1));
  for (let i = 0; i < g.length; i++) g[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
  for (let y = 0; y < h; y++) { let row = 0; for (let i = 0; i < w; i++) { row += g[y * w + i]; sum[(y + 1) * (w + 1) + i + 1] = sum[y * (w + 1) + i + 1] + row; } }
  const r = Math.round(Math.max(w, h) / 40);
  for (let y = 0; y < h; y++) for (let i = 0; i < w; i++) {
    const x0 = Math.max(0, i - r), x1 = Math.min(w, i + r), y0 = Math.max(0, y - r), y1 = Math.min(h, y + r);
    const mean = (sum[y1 * (w + 1) + x1] - sum[y0 * (w + 1) + x1] - sum[y1 * (w + 1) + x0] + sum[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0));
    const v = Math.min(255, Math.max(0, ((g[y * w + i] / Math.max(mean, 1)) - 0.45) * 480)), j = (y * w + i) * 4;
    d[j] = d[j + 1] = d[j + 2] = v;
  }
  x.putImageData(im, 0, 0);
  return c;
}

let worker: Promise<Worker> | undefined;
function getWorker() {
  worker ??= import('tesseract.js').then(({ createWorker, OEM }) => createWorker('fra', OEM.LSTM_ONLY, {
    workerPath: '/vendor/tesseract/worker.min.js', corePath: '/vendor/tesseract', langPath: '/vendor/tesseract', workerBlobURL: false, gzip: true,
  }));
  worker.catch(() => { worker = undefined; });
  return worker;
}
export const countValues = (p: Parsed) => (['od', 'os'] as const).reduce((n, e) => n + FIELDS.filter((f) => p.rx[e][f] !== null).length, 0);

export async function readLocal(img: ImageBitmap): Promise<Parsed & { text: string }> {
  const w = await getWorker(), canvas = flatten(toCanvas(img, 2000, true));
  let best: (Parsed & { text: string }) | null = null;
  // 6 = one block of text (keeps table rows together), 4 = columns of varied sizes, 11 = scattered text.
  for (const psm of ['6', '4', '11']) {
    await w.setParameters({ tessedit_pageseg_mode: psm as never, preserve_interword_spaces: '1' });
    const { data } = await w.recognize(canvas), p = { ...parseRx(data.text), text: data.text.trim() };
    if (!best || countValues(p) > countValues(best)) best = p;
    if (p.rx.od.sph !== null && p.rx.os.sph !== null) break;
  }
  return best!;
}

export async function readWithAi(img: ImageBitmap): Promise<Parsed | 'notRx'> {
  // Re-encoding also strips EXIF data such as the GPS position.
  const image = toCanvas(img, 1600, false).toDataURL('image/jpeg', 0.85);
  const r = await fetch('/api/prescription', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ image, consent: true }) });
  if (!r.ok) throw new Error('ai');
  const j = await r.json();
  if (!j.isPrescription) return 'notRx';
  const eye = (e: Record<string, unknown> | undefined) => Object.fromEntries(FIELDS.map((f) => [f, typeof e?.[f] === 'number' ? e[f] : null])) as Parsed['rx']['od'];
  return { rx: { od: eye(j.od), os: eye(j.os) }, unsure: Array.isArray(j.unsure) ? j.unsure.map(String) : [], hasNear: false };
}
