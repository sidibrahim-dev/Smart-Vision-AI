/**
 * Records the guide's lines (src/voice/lines.ts) with Gemini speech and saves them as MP3 in public/voice.
 * Only missing or changed lines are recorded. Needs GEMINI_API_KEY in .env and, once: npm i --no-save @breezystack/lamejs
 * Usage: node scripts/voice.mjs            then: node scripts/voice.mjs --check   (writes down each recording and compares)
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
process.loadEnvFile('.env');
const { LINES, written } = await import('../src/voice/lines.ts');
const { generate, speech, VOICE } = await import('../server/gemini.ts');
const MODEL = process.env.VOICE_MODEL || 'gemini-3.8-flash-tts', SIZE = Number(process.env.VOICE_BATCH) || 8;
const file = 'public/voice/manifest.json', done = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
const all = Object.keys(LINES).flatMap((id) => ['ar', 'fr'].map((lang) => ({ id, lang, key: `${lang}/${id}`, text: LINES[id][lang], hash: createHash('sha1').update(VOICE + LINES[id][lang]).digest('hex').slice(0, 12) })));
const until = Date.now() + (Number(process.env.VOICE_SECONDS) || 100) * 1000; // stop in time; run again to continue
async function pool(list, n, job) { let bad = 0; await Promise.all(Array.from({ length: n }, async () => { while (list.length && Date.now() < until) { const x = list.shift(); try { await job(x); } catch (e) { bad++; if (e.message === 'quota') { list.push(x); await new Promise((r) => setTimeout(r, 15000)); } else console.log('failed', x.key, e.message); } } })); return bad; }

if (process.argv.includes('--check')) {
  const fold = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u064b-\u0655]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/œ/g, 'oe').replace(/(?:ez|er)(?=[^a-z]|$)/g, 'e') /* these sound alike */.replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ');
  await pool(all.filter((x) => done[x.key]?.hash === x.hash && !done[x.key].heard), 3, async (x) => {
    const heard = await generate({ contents: [{ parts: [{ inlineData: { mimeType: 'audio/mp3', data: readFileSync(`public/voice/${x.key}.mp3`).toString('base64') } }, { text: 'Write down exactly what is said, in its language. Only the words.' }] }], generationConfig: { temperature: 0 } });
    const a = fold(written(x.id, x.lang)), b = new Set(fold(heard)), same = a.filter((w) => b.has(w)).length / a.length;
    done[x.key].heard = Math.round(same * 100); if (same < 0.85) done[x.key].hash = 'wrong'; // recorded again next time
    console.log(String(done[x.key].heard).padStart(3) + '%', x.key, same < 0.9 ? `| ${heard}` : '');
  });
} else {
  const { Mp3Encoder } = await import('@breezystack/lamejs');
  const todo = all.filter((x) => done[x.key]?.hash !== x.hash || !existsSync(`public/voice/${x.key}.mp3`)), batches = [];
  // The free plan allows few requests, so several lines share one recording, which is cut at the long pauses.
  for (const lang of ['ar', 'fr']) { const l = todo.filter((x) => x.lang === lang); for (let i = 0; i < l.length; i += SIZE) batches.push({ key: `${lang} ${i}`, lang, lines: l.slice(i, i + SIZE) }); }
  await pool(batches, 3, async ({ lang, lines }) => {
    const note = lang === 'ar' ? 'اترك صمتاً طويلاً، ثلاث ثوانٍ كاملة، بين كل فقرة والتي تليها، ولا تقرأ هذه الملاحظة' : 'Laisse un long silence, trois secondes entières, entre chaque paragraphe, et ne lis pas cette consigne';
    const wav = new DataView(await speech(`(${note})\n\n${lines.map((x) => x.text).join('\n\n[long pause]\n\n')}`, lang, [MODEL], 90000));
    let at = 12, rate = 24000, channels = 1, pcm = null;
    while (at + 8 <= wav.byteLength) { const id = String.fromCharCode(...new Uint8Array(wav.buffer, at, 4)), n = Math.min(wav.getUint32(at + 4, true), wav.byteLength - at - 8); if (id === 'fmt ') { channels = wav.getUint16(at + 10, true); rate = wav.getUint32(at + 12, true); } if (id === 'data') pcm = new Int16Array(wav.buffer.slice(at + 8, at + 8 + (n & ~1))); at += 8 + n + (n & 1); }
    if (channels > 1) pcm = pcm.filter((_, i) => i % channels === 0);
    const block = rate / 100, loud = []; for (let i = 0; i + block <= pcm.length; i += block) { let v = 0; for (let k = 0; k < block; k++) v += pcm[i + k] ** 2; loud.push(Math.sqrt(v / block)); }
    const speaks = loud.map((v) => v > 250), first = speaks.indexOf(true), last = speaks.lastIndexOf(true), gaps = [];
    for (let i = first; i < last; i++) if (!speaks[i]) { let j = i; while (!speaks[j]) j++; gaps.push([i, j]); i = j; }
    gaps.sort((p, q) => (q[1] - q[0]) - (p[1] - p[0]));
    const cuts = gaps.slice(0, lines.length - 1), least = cuts.length ? cuts.at(-1)[1] - cuts.at(-1)[0] : 999, rest = gaps[lines.length - 1] ? gaps[lines.length - 1][1] - gaps[lines.length - 1][0] : 0;
    if (cuts.length < lines.length - 1 || least < rest * 1.5) throw new Error(`cannot be cut safely: ${least} against ${rest}`);
    cuts.sort((p, q) => p[0] - q[0]);
    lines.forEach((x, i) => {
      const from = i ? cuts[i - 1][1] : first, to = i < cuts.length ? cuts[i][0] : last + 1, on = loud.slice(from, to).filter((v) => v > 250);
      let part = pcm.slice(Math.max(0, from - 8) * block, (to + 12) * block);
      // The same loudness for every line.
      const gain = Math.min(3300 / Math.sqrt(on.reduce((m, v) => m + v * v, 0) / on.length), 31000 / part.reduce((m, v) => Math.max(m, Math.abs(v)), 0));
      part = part.map((v) => v * gain);
      const enc = new Mp3Encoder(1, rate, 48), out = []; for (let k = 0; k < part.length; k += 1152) out.push(Buffer.from(enc.encodeBuffer(part.subarray(k, k + 1152)))); out.push(Buffer.from(enc.flush()));
      mkdirSync(`public/voice/${lang}`, { recursive: true }); writeFileSync(`public/voice/${x.key}.mp3`, Buffer.concat(out));
      done[x.key] = { hash: x.hash, model: MODEL, seconds: Math.round((part.length / rate) * 10) / 10 };
    });
    console.log('recorded', lines.map((x) => x.key).join(' '), `(shortest cut ${least * 10} ms, longest kept pause ${rest * 10} ms)`);
  });
  if (!existsSync('public/voice/silence.mp3')) { const enc = new Mp3Encoder(1, 24000, 32), out = [Buffer.from(enc.encodeBuffer(new Int16Array(4800))), Buffer.from(enc.flush())]; writeFileSync('public/voice/silence.mp3', Buffer.concat(out)); }
}
writeFileSync(file, JSON.stringify(done, null, 1));
const left = all.filter((x) => (process.argv.includes('--check') ? done[x.key]?.heard === undefined : done[x.key]?.hash !== x.hash)).length;
console.log(left ? `${left} left: run again` : 'all done');
process.exit(0);
