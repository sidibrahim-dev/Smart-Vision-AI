// Copies the MediaPipe and Tesseract runtime files into public/vendor so nothing is loaded from a CDN.
import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const MODEL = 'public/models/face_landmarker.task';
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const MODEL_SHA256 = '64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff';

mkdirSync('public/vendor/mediapipe', { recursive: true });
mkdirSync('public/vendor/tesseract', { recursive: true });
mkdirSync('public/models', { recursive: true });
for (const f of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm'])
  cpSync(`node_modules/@mediapipe/tasks-vision/wasm/${f}`, `public/vendor/mediapipe/${f}`);
cpSync('node_modules/tesseract.js/dist/worker.min.js', 'public/vendor/tesseract/worker.min.js');
for (const f of readdirSync('node_modules/tesseract.js-core').filter((n) => n.endsWith('-lstm.wasm.js')))
  cpSync(`node_modules/tesseract.js-core/${f}`, `public/vendor/tesseract/${f}`);
cpSync('node_modules/@tesseract.js-data/fra/4.0.0_best_int/fra.traineddata.gz', 'public/vendor/tesseract/fra.traineddata.gz');

if (!existsSync(MODEL)) {
  const r = await fetch(MODEL_URL);
  if (!r.ok) throw new Error(`Face model download failed: ${r.status}`);
  writeFileSync(MODEL, Buffer.from(await r.arrayBuffer()));
}
if (createHash('sha256').update(readFileSync(MODEL)).digest('hex') !== MODEL_SHA256)
  throw new Error(`Checksum mismatch: delete ${MODEL} and run again`);
console.log('assets ready');
