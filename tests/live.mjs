// Real Gemini check against the running site (5 requests, or 2 with --chat). Usage: node tests/live.mjs [--chat]
import { readFileSync } from 'node:fs';
const A = 'http://localhost:5180';
const post = async (u, b) => { const t = Date.now(), r = await fetch(A + u, { method: 'POST', headers: { origin: A, 'content-type': 'application/json' }, body: JSON.stringify({ consent: true, ...b }) }); return [r.status, await r.json(), Date.now() - t]; };
console.log(await (await fetch(A + '/api/status')).json());
const img = (n) => `data:image/jpeg;base64,${readFileSync(`tests/fixtures/${n}.jpg`).toString('base64')}`;
const chat = (lang, text) => post('/api/chat', { lang, messages: [{ role: 'user', text }] });
const out = await Promise.all([
  chat('ar', 'وصفتي القديمة -1.50 والجديدة -2.00، هل تراجع نظري؟ وما العدسة التي تنصحني بها؟'),
  chat('fr', "Quelle est la différence entre CYL et AXE ? Et quelle est la capitale du Japon ?"),
  ...(process.argv.includes('--chat') ? [] : [post('/api/prescription', { image: img('photo') }), post('/api/prescription', { image: img('fr') }), post('/api/prescription', { image: img('other') })]),
]);
for (const [s, j, ms] of out) console.log(`\n[${s}] ${ms} ms\n${j.text ?? JSON.stringify(j)}`);
