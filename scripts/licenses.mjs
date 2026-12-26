// Collects the licence texts of everything the site delivers into public/licenses.
// Run "npm run licenses" after adding or updating a package, then build.
import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';

const lock = JSON.parse(readFileSync('package-lock.json', 'utf8')).packages;
// Packages with everything they depend on, then build tools that leave a small helper in the output.
const ROOTS = ['react', 'react-dom', 'react-router-dom', 'lucide-react', '@mediapipe/tasks-vision', 'tesseract.js', '@tesseract.js-data/fra',
  '@fontsource-variable/alexandria', '@fontsource/ibm-plex-sans-arabic', 'tailwindcss', 'hono', '@hono/node-server', 'selfsigned'];
const HELPERS = ['vite', 'rolldown'];
// Packages published without a licence file.
const NO_FILE = {
  '@tesseract.js-data/fra': 'The package declares MIT; the language data comes from tesseract-ocr/tessdata_best (Apache-2.0, text below under "tessdata_best").',
  tr46: 'The package declares MIT and names Sebastian Mayr as author. It has no licence file. Used by the server-side install only, not delivered to browsers.',
};
const found = new Map();
function add(name, from, deep) {
  let base = from, path;
  for (;;) {
    path = `${base ? base + '/' : ''}node_modules/${name}`;
    if (lock[path]) break;
    if (!base) return;
    base = base.includes('/node_modules/') ? base.slice(0, base.lastIndexOf('/node_modules/')) : '';
  }
  if (found.has(path)) return;
  found.set(path, name);
  if (deep) for (const d of Object.keys(lock[path].dependencies ?? {})) add(d, path, true);
}
ROOTS.forEach((n) => add(n, '', true));
HELPERS.forEach((n) => add(n, '', false));

const read = (f) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n').trim();
const rule = '='.repeat(80);
const out = [read('docs/licenses/face-mesh-NOTICE.txt') + '\n\n' + read('docs/licenses/face-mesh-MIT.txt'),
  read('docs/licenses/fovea-NOTICE.txt') + '\n\n' + read('docs/licenses/fovea-Apache-2.0.txt'),
  'Face Landmarker model (face_landmarker.task)\nGoogle, Apache License 2.0 according to its model card:\nhttps://storage.googleapis.com/mediapipe-assets/Model%20Card%20MediaPipe%20Face%20Mesh%20V2.pdf\nUsed unmodified. Licence text: see @mediapipe/tasks-vision below.'];
for (const [path, name] of [...found].sort((a, b) => a[1].localeCompare(b[1]))) {
  // MediaPipe's NOTICE is 1.4 MB, so it is a file of its own.
  const files = readdirSync(path).filter((f) => /^(licen[cs]e|copying|copyrightnotice)/i.test(f));
  if (!files.length && !NO_FILE[name]) throw new Error(`No licence file in ${path}`);
  const extra = name === '@mediapipe/tasks-vision' ? '\nNotices of its components: mediapipe-NOTICE.txt in this folder.' : '';
  const licence = lock[path].license ?? JSON.parse(read(`${path}/package.json`)).license;
  out.push(`${name} ${lock[path].version} (${licence})${extra}\n\n${files.length ? files.map((f) => read(`${path}/${f}`)).join('\n\n') : NO_FILE[name]}`);
}
// Libraries compiled into the Tesseract engine and its worker; their packages do not carry these texts.
for (const f of readdirSync('docs/licenses/bundled').sort()) out.push(`${f.replace('.txt', '')} (compiled into Tesseract.js or its data)\n\n${read('docs/licenses/bundled/' + f)}`);

mkdirSync('public/licenses', { recursive: true });
writeFileSync('public/licenses/THIRD-PARTY.txt', `Smart Vision AI - third-party licences and notices\n\n${rule}\n${out.join(`\n\n${rule}\n`)}\n`);
copyFileSync('node_modules/@mediapipe/tasks-vision/NOTICE', 'public/licenses/mediapipe-NOTICE.txt');
console.log(`licences: ${out.length} sections, ${found.size} packages`);
