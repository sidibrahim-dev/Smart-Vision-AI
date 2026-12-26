// set-admin.bat: a page in Arabic where the owner chooses the password of the panel, or a new one when the old one is forgotten.
// It opens on this computer only, at an address nobody can guess. Only a salted hash of the password is kept, encrypted, in data/records.db.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
if (!process.env.ENV_FILE) process.chdir(dirname(dirname(fileURLToPath(import.meta.url))));
const { store, value } = await import('./env.mjs'), { databaseFile, openRecords } = await import('../server/records.ts');
const key = value('DATA_KEY');
if (key) process.env.DATA_KEY = key;
else if (existsSync(databaseFile())) { console.log('Saved data exists, but its DATA_KEY is missing from .env. Restore the old .env first; nothing was changed.'); process.exit(1); }

const token = randomBytes(24).toString('base64url'), nonce = randomBytes(16).toString('base64');
const page = `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>كلمة مرور اللوحة · Smart Vision AI</title>
<style>body{font:17px/1.8 "Segoe UI",Tahoma,sans-serif;color:#1c2433;max-width:34rem;margin:0 auto;padding:2rem 1rem}h1{color:#0f1b33;font-size:1.7rem;margin:0}label{display:block;font-weight:600;margin-top:1rem}input{box-sizing:border-box;width:100%;font:inherit;padding:.6rem .8rem;border:1px solid #c9cfda;border-radius:.6rem}input:focus{outline:3px solid #c9a96188;border-color:#0f1b33}small{color:#5b6475;display:block}button{font:inherit;font-weight:600;background:#0f1b33;color:#fff;border:0;border-radius:.6rem;padding:.8rem 1.6rem;margin-top:1.4rem;width:100%;cursor:pointer}button:disabled{opacity:.5}#msg{margin-top:1rem;font-weight:600}.bad{color:#a4161a}.good{background:#f4ecd8;padding:1rem;border-radius:.6rem}[hidden]{display:none}a{color:#7a5c14}li{margin:.5rem 0}ol{padding-inline-start:1.3rem}</style>
<h1>كلمة مرور لوحة التحكم</h1>
<form id="f" novalidate><label for="word">اختر كلمة مرور للوحة التحكم</label><input id="word" type="password" dir="ltr" autocomplete="new-password"><small>لك وحدك، 10 أحرف على الأقل. احفظها عندك.</small><button>حفظ</button></form><p id="msg" role="alert"></p>
<script nonce="${nonce}">const $=(i)=>document.getElementById(i),msg=(t,c)=>{$('msg').textContent=t||'';$('msg').className=c||''};
$('f').onsubmit=async(e)=>{e.preventDefault();const k=$('f').querySelector('button');k.disabled=true;msg('لحظة…');try{const r=await fetch(location.pathname+'/save',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(Object.fromEntries([...document.querySelectorAll('input')].map((x)=>[x.id,x.value])))}),j=await r.json();if(j.done){$('f').reset();$('f').hidden=true;msg(j.done,'good')}else msg(j.error,'bad')}catch{msg('أُغلقت الأداة. افتح set-admin.bat من جديد.','bad')}finally{k.disabled=false}}</script></html>`;

async function save(b) {
  const word = String(b.word ?? ''); if (word.length < 10 || word.length > 200) return { error: 'كلمة المرور قصيرة. اكتب 10 أحرف على الأقل.' };
  if (!value('DATA_KEY')) store({ DATA_KEY: randomBytes(32).toString('hex') }); process.env.DATA_KEY = value('DATA_KEY');
  const r = await openRecords(true); try { r.setPassword(word); r.note('password'); } finally { r.close(); }
  return { done: 'حُفظت كلمة المرور. تُفتح اللوحة بعد ثوانٍ إن كان الموقع يعمل، أو افتح open-admin.bat.' };
}
let busy = false;
const server = createServer(async (q, a) => {
  const here = `127.0.0.1:${server.address().port}`, out = (status, type, text) => { a.writeHead(status, { 'content-type': type, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY', 'x-content-type-options': 'nosniff', connection: 'close', 'content-security-policy': `default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'` }); a.end(text); }, json = (j) => out(200, 'application/json; charset=utf-8', JSON.stringify(j));
  if (q.headers.host !== here) return out(404, 'text/plain', ''); if (q.method === 'GET' && q.url === `/${token}`) return out(200, 'text/html; charset=utf-8', page);
  if (q.method !== 'POST' || q.url !== `/${token}/save` || q.headers.origin !== `http://${here}` || q.headers['content-type'] !== 'application/json') return out(404, 'text/plain', '');
  let t = ''; q.setEncoding('utf8'); for await (const d of q) if ((t += d).length > 4096) return out(413, 'text/plain', '');
  if (busy) return json({ error: 'لحظة…' }); busy = true; let j; try { j = await save(JSON.parse(t)); } catch (e) { j = { error: `خطأ: ${e.code ?? 'error'}` }; } busy = false;
  json(j); if (j.done) { console.log('\nDONE. You can close this window.'); setTimeout(() => server.close(), 500); }
});
server.listen(0, '127.0.0.1', () => {
  const url = `http://127.0.0.1:${server.address().port}/${token}`; console.log(`The page opens in your browser. Keep this window open until you are done.\n\n${url}\n`);
  if (!process.env.ENV_FILE) spawn('rundll32', ['url.dll,FileProtocolHandler', url], { stdio: 'ignore' }).on('error', () => {});
});
