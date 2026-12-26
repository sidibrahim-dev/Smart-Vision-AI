// Browser test on Microsoft Edge. Usage: node tests/e2e.mjs <camera.mjpeg> <screenshot dir>
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { makePlates } from '../src/lib/color.ts';
import { createServer as harness } from 'vite';
import { TECHNICAL } from './technical.ts';
// Optional third argument: comma-separated job names; E2E_PORT lets several runs work side by side.
const [cam, shots, only] = process.argv.slice(2);
const P = Number(process.env.E2E_PORT) || 5190;
let bad = 0;
const check = (n, ok, extra = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${extra ? '  | ' + extra : ''}`); if (!ok) bad++; };

// Stand-in for the Gemini service: proves our side of the exchange without a key.
const seen = [];
let talks = 0;
/** Stand-in examiner: asks one question, then always takes the last possible step, so its order differs from the fixed rules. */
const examine = (p, j) => { const o = p.choice?.enum; if (o) { const choice = o.includes('ask') ? (talks++ ? 'next' : 'ask') : o.filter((x) => x !== 'next').at(-1) ?? 'next'; return { choice, say: 'رد تجريبي.', question: choice === 'ask' ? 'سؤال تجريبي؟' : '', why: 'سبب تجريبي.', urgent: false, symptoms: ['far'] }; }
  if (p.summary) { const s = (eye, refs, text = 'تحليل تجريبي.') => ({ eye, text, refs }); return { summary: [s('both', ['F1'])], items: [s('both', ['F1']), s('both', ['F1'], 'لديك قصر نظر.')], reasons: [s('both', ['F1'])], when: 'soon' }; }
  return {}; };
const mock = createServer((q, r) => { let b = ''; q.on('data', (d) => (b += d)); q.on('end', () => { const j = JSON.parse(b); seen.push(j);
  const props = j.generationConfig.responseSchema?.properties, text = props?.choice || props?.summary ? JSON.stringify(examine(props, j)) : props?.photos ? JSON.stringify({ photos: j.contents[0].parts.filter((x) => x.inlineData).map(() => ({ look: 'straight', usable: true })), right: { redness: 'seen', swelling: 'not_seen' }, left: { redness: 'unclear', swelling: 'not_seen' } }) : j.generationConfig.responseSchema?.properties?.intent ? (() => { const [heard, intent] = hears.shift() ?? ['', 'unclear']; return JSON.stringify({ heard, intent, reply: intent === 'question' ? 'شرح السؤال' : '' }); })() : j.generationConfig.responseSchema ? JSON.stringify({ isPrescription: true, od: { sph: -3, cyl: -1, axis: 10, add: null }, os: { sph: -2.5, cyl: null, axis: null, add: null }, unsure: ['od.axis'] }) : 'رد **تجريبي**\n- نقطة <img src=x onerror=alert(1)>';
  r.setHeader('content-type', 'application/json'); r.end(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] })); }); }).listen(P + 2);
// DATA_DIR: the owner's saved checks are never opened by a test.
const env = (o) => ({ ...process.env, GEMINI_API_KEY: '', DATA_DIR: join(tmpdir(), 'sv-no-data'), ...o });
/** A site with its own throw-away database, panel and mail server. */
async function house(name, site, Q) {
  const dir = mkdtempSync(join(tmpdir(), `sv-${name}-`)), own = env({ ENV_FILE: join(dir, 'env'), DATA_DIR: join(dir, 'data') }), WORD = 'throw-away-1';
  await new Promise((ok) => { const c = spawn(process.execPath, ['scripts/admin.mjs'], { env: own }); c.on('close', ok); c.stdin.end(`${WORD}\n${WORD}\n`); });
  const DATA_KEY = readFileSync(own.ENV_FILE, 'utf8').match(/^DATA_KEY=(\w+)/m)[1], { Records } = await import('../server/records.ts'), { DatabaseSync } = await import('node:sqlite'), db = join(own.DATA_DIR, 'records.db'), R = new Records(new DatabaseSync(db), DATA_KEY);
  const run = (port, panel, more = {}) => { const c = spawn(process.execPath, ['server/index.ts'], { env: { ...own, DATA_KEY, PORT: String(port), ADMIN_PORT: String(panel), ...more } }); c.stderr.on('data', (d) => { if (!/Warning|trace-warnings/.test(d)) console.log('server:', String(d).trim()); }); return c; };
  const s = site ? run(site, Q) : null; if (s) for (let i = 0; i < 100; i++) { if (await Promise.all([site, Q].map((n) => fetch(`http://127.0.0.1:${n}/`))).then(() => true, () => false)) break; await new Promise((r) => setTimeout(r, 200)); }
  return { dir, db, R, site, Q, WORD, N: `http://127.0.0.1:${Q}`, run, end: async () => { if (s) await new Promise((r) => { s.on('close', r); s.kill(); }); R.close(); rmSync(dir, { recursive: true, force: true }); } };
}
// The groups that test the check itself use an account that exists already; how one is made is tested in `panel` and `account`.
const home = await house('all', 0, P + 9), SIGNED = home.R.startSession(home.R.addAccount({ name: 'مستخدم تجريبي', phone: '+22222000000', age: 34, sex: 'm' }));
const srv = [home.run(P, P + 10), home.run(P + 1, P + 11, { GEMINI_API_KEY: 'test', GEMINI_BASE_URL: `http://localhost:${P + 2}` })];
await new Promise((r) => setTimeout(r, 1800));
const A = `http://localhost:${P}`, B = `http://localhost:${P + 1}`;
// The screen tests are no longer pages of the site, so a page made for testing shows them one at a time.
const H = `http://localhost:${P + 3}`, wanted = only?.split(',');
const alone = !wanted || wanted.some((x) => ['acuity', 'sizes', 'color', 'other'].includes(x)) ? await harness({ root: 'tests/harness', configFile: 'vite.config.ts', cacheDir: join(tmpdir(), `sv-harness-${P}`), logLevel: 'error', server: { port: P + 3, strictPort: true, hmr: false, fs: { allow: ['../..'] } } }).then((s) => s.listen()) : null;
const browser = await chromium.launch({ channel: 'msedge', args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', ...(cam ? [`--use-file-for-fake-video-capture=${cam}`] : [])] });
const consoleErrors = [];
async function open(url, { mobile, lang, init, base = A, guest } = {}) {
  const ctx = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1366, height: 768 }, deviceScaleFactor: mobile ? 3 : 1, isMobile: !!mobile, hasTouch: !!mobile, permissions: ['camera', 'microphone'] });
  if (!guest) await ctx.addCookies([{ name: 'sv_user', value: SIGNED, domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Strict' }]);
  if (lang) await ctx.addInitScript((l) => localStorage.setItem('sv.lang', JSON.stringify(l)), lang);
  if (init) await ctx.addInitScript(init);
  const p = await ctx.newPage();
  p.setDefaultTimeout(20000);
  p.outside = []; p.own = []; // own: the agreement and the saving the person agreed to
  p.on('console', (m) => m.type() === 'error' && !/^(Estimating resolution|INFO: Created TensorFlow)|odml\.pa\.googleapis\.com/.test(m.text()) /* MediaPipe's usage statistics, blocked by our security policy */ && !/status of (502|40[0134])/.test(m.text()) /* the stand-in service has no voice; the page must carry on */ && consoleErrors.push(`${url}: ${m.text()}`));
  p.on('pageerror', (e) => consoleErrors.push(`${url}: ${e.message}`));
  p.on('request', (r) => { if (![A + '/', B + '/', H + '/', 'blob:', 'data:'].some((x) => r.url().startsWith(x))) p.outside.push(r.url()); if (r.method() === 'POST') (/\/api\/(account\/start|keep)$/.test(r.url()) ? p.own : p.outside).push('POST ' + r.url()); });
  await p.goto(base + url); await p.waitForLoadState('networkidle');
  return p;
}
const shot = (p, n, o = {}) => shots && p.screenshot({ path: `${shots}/${n}.png`, ...o });
const vals = (p) => p.locator('input.field').evaluateAll((l) => l.map((i) => i.value));

/*
 * The guided check with a DRAWN face: proves that the page follows a changing picture, not how accurate it is on people.
 * The browser's own speech recognition is removed, because it would open the computer's real microphone.
 */
const FACE = readFileSync(new URL('./face.js', import.meta.url), 'utf8');
const DRIVE = `delete window.SpeechRecognition; delete window.webkitSpeechRecognition;
  { const play = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { if (this instanceof HTMLAudioElement) this.playbackRate = this.defaultPlaybackRate = 8; return play.call(this); }; }
  if (window.speechSynthesis) { const s = speechSynthesis.speak.bind(speechSynthesis); speechSynthesis.speak = (u) => { u.rate = 8; s(u); }; }
  { let step = '', from = 0; window.pose = (t) => {
    const now = document.querySelector('[role=progressbar]')?.getAttribute('aria-label') ?? '', mode = document.querySelector('[data-testid=mode]')?.dataset.mode;
    if (now !== step) { step = now; from = t; }
    if (!window.obey || mode !== 'watching') return { x: 0.02 * Math.sin(t / 300) };
    if (/إغماض العين اليمنى/.test(now)) return { r: 0, l: 0.9 };
    if (/إغماض العين اليسرى/.test(now)) return { l: 0, r: 0.9 };
    if (/التبديل/.test(now)) { const w = document.querySelector('.bg-gold.text-lg')?.innerText ?? ''; return /اليمنى/.test(w) ? { r: 0, l: 0.9 } : w ? { l: 0, r: 0.9 } : {}; }
    if (/توجيه الوجه إلى اليمين/.test(now)) return { turn: -0.8 };
    if (/توجيه الوجه إلى اليسار/.test(now)) return { turn: 0.8 };
    if (/الأعلى/.test(now)) return { y: -1.2 };
    if (/اليمين/.test(now)) return { x: -1 };
    if (/اليسار/.test(now)) return { x: 1 };
    if (/متابعة/.test(now)) { const q = document.querySelector('[data-testid=follow] > div')?.style.transform.match(/([\\d.]+)px, ([\\d.]+)px/); return q ? { x: (q[1] / innerWidth - 0.5) * -1.5, y: (q[2] / innerHeight - 0.5) * 2 } : {}; }
    if (/الرمش/.test(now)) return (t - from) % 900 < 200 ? { r: 0, l: 0 } : {};
    return {}; }; }`;
const mode = (p, m, timeout = 40000) => p.locator(`[data-testid=mode][data-mode=${m}]`).waitFor({ timeout });
const stepNow = (p) => p.locator('[role=progressbar]').getAttribute('aria-label');
const onStep = (p, name, timeout = 40000) => p.locator(`[role=progressbar][aria-label="${name}"]`).waitFor({ timeout });
const stored = (p) => p.evaluate(() => JSON.parse(sessionStorage['sv.exam'] ?? 'null'));
async function guided(o = {}) { const p = await open('/', { lang: 'ar', init: FACE + ';' + DRIVE + `;window.obey=${!!o.obey};${SHARE(!!o.share)}`, ...o }); await p.getByRole('button', { name: /^ابدأ الفحص الذكي الشامل$/ }).click(); await fill(p); return p; }
/** The details page, with made-up details. */
const WHO = { name: 'مستخدم تجريبي', phone: '+222 ٢٢ 00 00 00', age: '٣٤' };
/** Reads and accepts the agreement before the camera. */
const agree = async (p) => { await p.getByTestId('agree').check(); await p.getByTestId('info').locator('button.btn-main').click(); };
/** The page before the check: the details, unless this browser still knows them, then the short agreement. */
const fill = async (p, o = {}, on = true) => { const f = p.getByTestId('info'); await f.waitFor(); if (!(await f.locator('[name=name]').inputValue()) || Object.keys(o).length) { for (const [k, v] of Object.entries({ ...WHO, ...o })) await f.locator(`[name=${k}]`).fill(v); await f.locator('[name=sex]').first().check(); } if (on) await agree(p); };
const KEYS = { right: 'ArrowRight', left: 'ArrowLeft', up: 'ArrowUp', down: 'ArrowDown' };
/** Does (or skips) every screen test as it comes, until the report is open. Returns the tests in their order. */
async function through(p, { skip, seen: watch } = {}) {
  const order = [], T = p.getByTestId('test'), until = Date.now() + 520000;
  while (!p.url().includes('/scanner/report')) {
    if (Date.now() > until) throw new Error('the check did not end; tests so far: ' + order.join());
    await watch?.(p);
    if (!(await T.count())) { await p.waitForTimeout(150); continue; }
    const id = await T.getAttribute('data-test').catch(() => null), eye = await T.getAttribute('data-eye').catch(() => null); const n = await T.getAttribute('data-n').catch(() => null); if (!id || !n) continue;
    order.push(`${eye ?? 'both'}-${id}`); if (shots && order.length <= 7 && !skip) await shot(p, `test-${id}`);
    const press = (name) => T.getByRole('button', { name }).first().click();
    if (skip) await press('تعذّر إكمال هذا الاختبار');
    else if (id === 'acuity' || id === 'near' || id === 'contrast') {
      if (id !== 'contrast' && await T.getByRole('button', { name: 'التالي' }).count()) await press('التالي'); await press('أنا جاهز');
      for (let q = 0; q < 60 && await p.getByTestId('optotype').count(); q++) { const d = await p.getByTestId('optotype').getAttribute('data-dir', { timeout: 500 }).catch(() => null); if (d) await p.keyboard.press(KEYS[d]); await p.waitForTimeout(40); }
    } else if (id === 'color') for (let n = 0; n < 9; n++) await press(/لا أرى/); else await T.getByRole('button').first().click();
    await p.waitForFunction((x) => { const t = document.querySelector('[data-testid=test]'); return !t || t.dataset.n !== x; }, n, { timeout: 20000 });
  }
  return order;
}

/** Records what would be handed to other apps, without opening any. */
const URLS = "window.files = {}; { const c = URL.createObjectURL, d = URL.revokeObjectURL; URL.createObjectURL = (b) => { const u = c.call(URL, b); window.files[u] = b.type; return u; }; URL.revokeObjectURL = (u) => { delete window.files[u]; d.call(URL, u); }; }";
const SHARE = (sheet) => `${URLS} window.given = []; window.open = (u) => { window.given.push(u); return null; }; Object.defineProperty(navigator, 'canShare', { value: () => ${sheet} }); Object.defineProperty(navigator, 'share', { value: async (x) => { window.given.push([x.files[0].name, x.files[0].type, x.files[0].size, new TextDecoder().decode((await x.files[0].arrayBuffer()).slice(0, 5)), new TextDecoder('latin1').decode(await x.files[0].arrayBuffer()).includes('/AESV3')]); } });`;
const made = (p) => p.getByRole('button', { name: 'تحميل التقرير PDF' }).and(p.locator(':enabled')).waitFor({ timeout: 60000 });
const jobs = {
  /** The whole way of a new visitor: account, agreement, check, the owner's panel, deleting. Throw-away database, stand-in mail server. */
  async panel() {
    const own_ = await house('panel', P + 4, P + 6), { R, site, Q, N, WORD } = own_;
    const p = await open('/', { lang: 'ar', init: FACE + ';' + DRIVE + ';window.obey=true;window.cams=0;{const g=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);navigator.mediaDevices.getUserMedia=(q)=>{if(q.video)window.cams++;return g(q)}}', base: `http://localhost:${site}`, guest: true });
    const cams = () => p.evaluate(() => window.cams), models = []; p.on('request', (r) => { if (/\/models\//.test(r.url())) models.push(r.url()); });
    await p.getByRole('button', { name: /^ابدأ الفحص الذكي الشامل$/ }).click(); const info = p.getByTestId('info'); await info.waitFor(); await p.waitForTimeout(400); await shot(p, 'info', { fullPage: true }); check('panel: the page with the details comes first, the agreement unticked, the camera off', !(await p.getByTestId('agree').isChecked()) && !(await cams()) && !models.length);
    await info.locator('button.btn-main').click(); check('panel: with nothing filled in everything missing is named and nothing starts', await info.getByRole('alert').count() === 5 && R.stats().people === 0 && !(await cams())); await shot(p, 'info-bad', { fullPage: true });
    await fill(p, {}, false); await info.locator('button.btn-main').click(); await p.waitForTimeout(800); check('panel: without the agreement: explained, no account, no camera, nothing saved', await info.getByRole('alert').count() === 1 && R.stats().people === 0 && !(await cams()) && !models.length && !(await stored(p)));
    await agree(p); await through(p, { skip: true }); const kept = p.getByTestId('keep'); await p.locator('[data-testid=keep][data-state=kept]').waitFor({ timeout: 60000 }); { const x = R.people()[0]; check('panel: the details typed once are in the account', x.name === WHO.name && x.phone === '+22222000000' && x.age === 34 && x.sex === 'm'); } await kept.scrollIntoViewIfNeeded(); await shot(p, 'kept');
    const mine = await p.evaluate(() => { const l = JSON.parse(sessionStorage['sv.photos']), e = (s) => l.find((x) => x.eye === s && x.pose === 'center').url; return { face: JSON.parse(sessionStorage['sv.face']), right: e('r'), left: e('l'), date: JSON.parse(sessionStorage['sv.exam']).date }; }); check('panel: after the agreement the check runs and is saved by itself', await cams() === 1 && models.length > 0 && R.stats().exams === 1 && await kept.locator('img').count() === 3);
    const id = R.people()[0].id; R.add(id, R.addConsent(id, 'test'), { date: new Date(Date.parse(mine.date) - 864e5).toISOString(), lang: 'ar', level: 'visit', complete: true, results: [{ title: 'x', lines: [{ label: 'a', value: 'b' }] }], files: [{ kind: 'right', type: 'image/jpeg', data: Buffer.from(mine.right.split(',')[1], 'base64') }] });
    const raw = readFileSync(own_.db); check('panel: the database file holds no readable name, number or photo', !raw.includes(Buffer.from(WHO.name)) && !raw.includes('22222000000') && !raw.includes(Buffer.from([0xff, 0xd8, 0xff, 0xe0])));

    const ctx = await browser.newContext({ viewport: { width: 1366, height: 800 }, acceptDownloads: true }), a = await ctx.newPage(); a.setDefaultTimeout(20000); const wrong = []; a.on('pageerror', (e) => wrong.push(e.message)); a.on('console', (m) => m.type() === 'error' && !/status of 40[134]/.test(m.text()) && wrong.push(m.text()));
    await a.bringToFront(); await a.goto(`${N}/people`); await a.waitForURL('**/login'); const closed = await a.evaluate(() => fetch('/api/people').then((r) => r.status));
    await a.locator('#word').fill('visitor-word-7'); await a.getByRole('button', { name: 'دخول' }).click(); await a.getByText('كلمة المرور غير صحيحة').waitFor(); await a.locator('#word').fill(WORD); await a.getByRole('button', { name: 'دخول' }).click(); await a.getByRole('heading', { name: 'الرئيسية' }).waitFor();
    check('panel: only the owner\'s password opens it, not that of a visitor', closed === 401 && (await ctx.cookies()).find((c) => c.name === 'sv_admin')?.httpOnly === true); const tile = (n) => a.locator(`[data-tile="${n}"] .text-3xl`).innerText(); await a.locator('[data-tile]').first().waitFor();
    check('panel: the figures are the real ones', await tile('الأشخاص') === '1' && await tile('الفحوصات المحفوظة') === '2'); await a.waitForTimeout(500); await shot(a, 'panel-home');
    await a.getByRole('link', { name: 'الأشخاص والفحوصات' }).click(); const rows = a.getByTestId('people'), find = a.getByRole('searchbox'); await rows.getByText(WHO.name).waitFor();
    await find.fill('لا أحد'); await rows.getByText('لا يوجد شخص').waitFor(); for (const q of ['تجريبى', '2200 0000']) { await find.fill(q); await a.waitForTimeout(500); await rows.getByText(WHO.name).waitFor(); } check('panel: search finds the person by name and WhatsApp number', await rows.getByText('+22222000000').isVisible()); await shot(a, 'panel-people');
    await rows.getByRole('link').click(); const exam = a.getByTestId('exam'); await exam.waitFor(); await a.waitForFunction(() => document.querySelectorAll('[data-testid=exam] img').length === 3 && [...document.querySelectorAll('[data-testid=exam] img')].every((i) => i.complete && i.naturalWidth > 60));
    check('panel: the account shows its details, the results and the history', await a.getByText('34 سنة').first().isVisible() && await a.getByText('+22222000000').first().isVisible() && await a.getByTestId('history').locator('button').count() === 2 && (await a.getByTestId('results').innerText()).length > 300); await shot(a, 'panel-person', { fullPage: true });
    const take = async (name) => { const [d] = await Promise.all([a.waitForEvent('download'), exam.getByRole('link', { name }).click()]); return readFileSync(await d.path()); }, same = []; for (const [n, k] of [['تنزيل صورة الوجه', 'face'], ['تنزيل العين اليمنى', 'right'], ['تنزيل العين اليسرى', 'left']]) same.push((await take(n)).equals(Buffer.from(mine[k].split(',')[1], 'base64'))); const [d] = await Promise.all([a.waitForEvent('download'), exam.locator('a[href*="download=1"]').last().click()]), pdf = readFileSync(await d.path());
    check('panel: face, right eye and left eye are byte for byte those of the camera; the report is a PDF', same.every(Boolean) && pdf.subarray(0, 5).toString() === '%PDF-' && !/تجريبي/.test(d.suggestedFilename()), `${same.join()} ${d.suggestedFilename()} ${pdf.length}`); if (shots) writeFileSync(join(shots, 'panel-report.pdf'), pdf);
    const sure = async (name) => { await a.getByRole('button', { name, exact: true }).click(); await a.getByRole('button', { name: 'حذف نهائي' }).click(); }, pic = await exam.locator('img').first().getAttribute('src');
    await a.getByRole('button', { name: 'حذف الصور' }).click(); await a.getByRole('button', { name: 'إلغاء' }).click(); check('panel: a deletion can be called off', R.person(id).exams[0].files.length === 4); await sure('حذف الصور'); await exam.getByText('حُذفت الصورة').first().waitFor(); check('panel: the photos and the report of one check are deleted, the results stay', await a.evaluate((u) => fetch(u).then((r) => r.status), pic) === 404 && R.person(id).exams[0].files.length === 0 && (await a.getByTestId('results').innerText()).length > 300); await shot(a, 'panel-cleared', { fullPage: true });
    await sure('حذف هذا الفحص'); await a.waitForFunction(() => document.querySelectorAll('[data-testid=history] button').length === 1); check('panel: one check is deleted, the other stays', R.stats().exams === 1);
    await sure('حذف الحساب كله'); await a.waitForURL('**/people'); await rows.getByText('لا يوجد أشخاص').waitFor(); check('panel: the account is deleted with everything', R.stats().people === 0 && R.stats().exams === 0);
    await p.bringToFront(); await p.goto(`http://localhost:${site}/account`); await p.getByTestId('info').waitFor(); check('panel: its browser loses the account at once, and the tab forgets the report', !(await stored(p)));
    await a.bringToFront(); await a.getByRole('link', { name: 'الإعدادات' }).click(); await a.locator('#to').fill('owner@example.com'); await a.getByRole('button', { name: 'حفظ', exact: true }).click(); await a.getByText('حُفظت الإعدادات').waitFor(); await a.reload(); await a.locator('#to').waitFor(); check('panel: settings are kept', await a.locator('#to').inputValue() === 'owner@example.com'); await shot(a, 'panel-settings', { fullPage: true });
    await a.setViewportSize({ width: 390, height: 844 }); await a.goto(N); await a.locator('[data-tile]').first().waitFor(); await a.waitForTimeout(400); check('panel: fits a narrow window', await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await a.setViewportSize({ width: 1366, height: 800 });
    await a.getByRole('button', { name: 'تسجيل الخروج' }).click(); await a.getByRole('button', { name: 'خروج', exact: true }).click(); await a.waitForURL('**/login'); check('panel: signing out closes it', await a.evaluate(() => fetch('/api/stats').then((r) => r.status)) === 401); check('panel: no errors in the page', !wrong.length, wrong.join(' ; ').slice(0, 300));
    await ctx.close(); await p.context().close(); await own_.end();
  },
  /** The account in French on a phone: made with a name and a number, another person at the same phone, deleting by the person. */
  async account() {
    const h = await house('account', P + 7, P + 8), { R, site } = h, base = `http://localhost:${site}`, jpg = readFileSync('tests/fixtures/fr.jpg'), check1 = (id) => R.add(id, R.addConsent(id, 'test'), { date: new Date().toISOString(), lang: 'fr', level: 'routine', complete: true, results: [], files: [{ kind: 'face', type: 'image/jpeg', data: jpg }] });
    const p = await open('/account', { lang: 'fr', mobile: true, base, guest: true, init: FACE + ';' + DRIVE + ';window.obey=false;' }), f = p.getByTestId('info'), make = async (name, phone) => { await fill(p, { name, phone }); await p.getByText('La caméra n’est pas là').or(p.getByRole('button', { name: 'Terminer' })).first().waitFor({ timeout: 60000 }); };
    await p.waitForTimeout(300); await shot(p, 'account-new', { fullPage: true }); await f.waitFor(); check('account: name, number, age and sex are asked, no e-mail, password or code', (await f.locator('input').evaluateAll((l) => [...new Set(l.map((i) => i.name))].join())) === 'name,phone,age,sex,agree' && !(await p.locator('[type=email],[type=password],[name=code]').count())); await make('Élodie Exemple', '22 00 00 00'); const id = R.people()[0].id; check1(id);
    await p.goto(base + '/account'); await p.getByTestId('mine').getByText('Résultats, photos et rapport').waitFor(); await p.reload(); await p.getByTestId('mine').waitFor(); await p.waitForTimeout(300); await shot(p, 'account-mine', { fullPage: true }); check('account: it stays after a reload, shows the own checks and fits a phone', (await p.getByTestId('who').innerText()).includes('Élodie Exemple') && await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await p.getByRole('button', { name: 'Commencer le contrôle' }).click(); await f.waitFor(); check('account: who comes back does not type anything again', (await f.locator('[name=name]').inputValue()) === 'Élodie Exemple' && (await f.locator('[name=age]').inputValue()) === '34' && !(await p.getByTestId('agree').isChecked())); await p.goto(base + '/account'); await p.getByRole('button', { name: 'Une autre personne' }).click(); await f.waitFor(); check('account: for another person the page is empty', (await f.locator('[name=name]').inputValue()) === ''); await make('Autre Personne', '22 00 00 00'); await p.goto(base + '/account'); await p.getByText('Aucun contrôle enregistré').waitFor(); check('account: another person at the same phone, even with the same number, gets an own empty account', R.stats().people === 2 && R.person(id).exams.length === 1);
    const id2 = R.people('autre')[0].id; check1(id2); await p.reload(); const e = p.getByTestId('erase'), sure = () => e.getByRole('button', { name: 'Supprimer définitivement' }).click(); await p.getByRole('button', { name: 'Supprimer mes photos et rapports' }).click(); await sure(); await p.getByText('Photos et rapports supprimés').waitFor(); check('account: the person deletes the own photos', R.person(id2).exams[0].files.length === 0 && R.person(id).exams[0].files.length === 1);
    await p.getByRole('button', { name: 'Supprimer mon compte et mes données' }).click(); await sure(); await p.getByText('ont été supprimés').waitFor(); check('account: the person deletes the whole account; the other one stays', R.stats().people === 1 && !!R.person(id)); await p.context().close(); await h.end();
  },
  async details() {
    for (const mobile of [false, true]) {
      const p = await open('/', { lang: 'ar', mobile, guest: true, init: "navigator.mediaDevices.getUserMedia = () => { window.asked = (window.asked ?? 0) + 1; return Promise.reject(new DOMException('x', 'NotAllowedError')); };" });
      await p.getByRole('button', { name: /^ابدأ الفحص الذكي الشامل$/ }).click(); const f = p.getByTestId('info'), asked = () => p.evaluate(() => window.asked ?? 0); await f.waitFor(); await p.waitForTimeout(400); await shot(p, `account-${mobile ? 'm' : 'd'}`, { fullPage: true });
      check('the details come first, the camera is not asked yet', (await p.locator('h1').innerText()) === 'معلومات صاحب الفحص' && !(await asked()));
      await f.locator('button.btn-main').click(); check('empty form: four fields and the agreement named, focus on the first, no start', (await f.getByRole('alert').count()) === 5 && (await p.evaluate(() => document.activeElement.name)) === 'name' && !(await asked()));
      await p.goBack(); check('the back button returns to the home page', await p.getByTestId('included').isVisible()); await p.goForward();
      for (const phone of ['12', '']) { await fill(p, { phone }); check(`WhatsApp number "${phone}" is not accepted`, (await f.getByRole('alert').count()) === 1 && !(await asked())); }
      await fill(p, WHO); await p.getByText('لم يُسمح باستخدام الكاميرا').waitFor(); await shot(p, `refused-camera-${mobile ? 'm' : 'd'}`, { fullPage: true }); check('camera refused: explained on the same page, and nothing has to be typed again', (await f.locator('[name=name]').inputValue()) === WHO.name && (await asked()) >= 1); const n = await asked(); await f.locator('button.btn-main').click(); await p.waitForFunction((x) => window.asked > x, n); check('and it can be tried again', true);
      const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); check('no sideways scroll', wide <= 0, String(wide)); await p.context().close();
    }
  },
  async examfull() {
    const p = await guided({ obey: true, share: false });
    const stages = []; let room = false;
    const order = await through(p, { seen: async () => { const s = await p.getByTestId('stages').getAttribute('data-stage', { timeout: 300 }).catch(() => null); if (s && s !== stages.at(-1)) stages.push(s);
      if (!room && Number(await p.getByTestId('eye-r').getAttribute('data-photos', { timeout: 300 }).catch(() => 0)) >= 3) { room = true; check('menus step aside; only the right eye has photos so far', !(await p.locator('.menu').first().isVisible()) && Number(await p.getByTestId('eye-l').getAttribute('data-photos')) === 0); await shot(p, 'room-right-eye'); } } });
    const r = await stored(p), done = (e) => r.steps.filter((s) => s.eye === e && s.status === 'seen').map((s) => s.id).join();
    check('one button: every part ran by itself, in order', [...new Set(stages)].join() === 'right,left,both,report', stages.join());
    check('each eye got every test this screen can show, then both eyes together', r.complete && ['r', 'l'].every((e) => r.brain.file.can.filter((t) => ['acuity', 'near', 'contrast', 'astig', 'amsler'].includes(t)).every((t) => order.includes(`${e}-${t}`))) && order.includes('both-color'), `${order.join()} | not possible here: ${r.brain.file.cannot.join() || 'none'}`);
    check('no question, no complaint and no consent in the record', !r.brain.file.qa.length && !Object.keys(r.answers).length && r.brain.mind === 'rules');
    check('camera: movements per eye; what was not seen is recorded after two tries', done('r').includes('closeRight') && done('l').includes('closeLeft') && r.steps.every((s) => s.status === 'seen' || s.tries <= 2), JSON.stringify(r.steps.map((s) => [s.eye ?? 'both', s.id, s.status])));
    check('both eyes: following, natural and asked blinking, head', ['follow', 'natural', 'blink', 'headRight', 'headLeft'].every((x) => r.steps.some((s) => s.id === x && s.status === 'seen')));
    check('visible parts measured for each eye (drawn picture)', !!r.brain.parts?.r?.iris && !!r.brain.parts?.l?.iris, JSON.stringify(r.brain.parts));
    const pics = await p.evaluate(() => JSON.parse(sessionStorage['sv.photos'])); check('photos of each eye, close-ups of white and iris included', ['r', 'l'].every((e) => ['center', 'right', 'left', 'closed', 'white', 'iris'].every((x) => pics.some((q) => q.eye === e && q.pose === x))), pics.map((x) => `${x.eye}-${x.pose} ${x.px}px`).join('; '));
    check('without the AI nothing is sent', !p.outside.filter((x) => !/odml/.test(x)).length, p.outside.join());
    await p.getByText('المقارنة بينهما').first().waitFor(); await p.waitForTimeout(400); await shot(p, 'exam-report', { fullPage: true });
    { const all = await p.locator('body').innerText(); check('the report has no technical words', !TECHNICAL.test(all), TECHNICAL.exec(all)?.[0] ?? ''); }
    const card = await p.getByTestId('person').innerText(); check('the report opens with the person\'s details', [WHO.name, '+22222000000', '34', 'ذكر', String(new Date().getFullYear())].every((x) => card.includes(x)), card.replace(/\s+/g, ' '));
    await made(p); check('computer without a share sheet: no share button', !(await p.getByRole('button', { name: 'مشاركة', exact: true }).count()));
    const [w] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'واتساب' }).click()]); check('computer: WhatsApp opens and the file is downloaded to be attached', w.suggestedFilename().endsWith('.pdf') && /^https:\/\/wa\.me\/\?text=/.test((await p.evaluate(() => window.given))[0]) && (await p.getByTestId('told').innerText()).includes('أرفقه'));
    const link = await p.getByRole('link', { name: 'فتح الملف' }).getAttribute('href'); check('the file can be opened again', (await p.evaluate((u) => window.files[u], link)) === 'application/pdf');
    for (const lang of ['ar', 'fr']) {
      if (lang === 'fr') await p.getByRole('button', { name: 'Français' }).click();
      const [d] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: /PDF/ }).click()]); const path = join(shots || tmpdir(), `report-${lang}.pdf`); await d.saveAs(path); const f = readFileSync(path), s = f.toString('latin1');
      check(`PDF ${lang}: real file with its pages inside, nothing sent`, s.startsWith('%PDF-') && s.includes('%%EOF') && (s.match(/DCTDecode/g) ?? []).length === Number(/\/Count (\d+)/.exec(s)?.[1]) && !p.outside.filter((x) => !/odml/.test(x)).length, `${Math.round(f.length / 1024)} KB, ${/\/Count (\d+)/.exec(s)?.[1]} pages`);
    }
    await p.getByRole('button', { name: 'العربية' }).click();     await p.reload(); await p.getByTestId('advice').waitFor(); check('report and photos stay after a reload', (await p.locator('[data-testid=photos] img').count()) === pics.length);
    await p.getByRole('button', { name: 'حذف التقرير' }).click(); check('deleting removes the report and the photos', (await stored(p)) === null && !(await p.evaluate(() => JSON.parse(sessionStorage['sv.photos'] ?? 'null')))); await p.context().close();
  },
  async examphone() {
    // A phone, with the external service switched on: the check still sends nothing.
    const p = await guided({ obey: true, base: B, mobile: true, share: true }), before = seen.length;
    const order = await through(p, { skip: true }), r = await stored(p);
    check('a phone does not offer the far test, and the report says so', r.brain.file.cannot.includes('acuity') && !order.some((x) => x.includes('acuity')) && await p.getByText('لا يستطيع هذا الجهاز').first().isVisible());
    check('the check sends nothing, although the external service is on', r.brain.mind === 'rules' && r.brain.analysis.by === 'rules' && seen.length === before && !p.outside.some((x) => !/odml/.test(x)), p.outside.join());
    await made(p); for (const n of ['مشاركة', 'واتساب', 'البريد الإلكتروني']) await p.getByRole('button', { name: n, exact: true }).click();
    await p.waitForFunction(() => window.given.length === 3, null, { timeout: 10000 }).catch(() => {}); const given = await p.evaluate(() => window.given); check('phone: share, WhatsApp and e-mail hand over the PDF file itself', given.length === 3 && given.every((x) => x[1] === 'application/pdf' && x[2] > 100000 && x[3] === '%PDF-'), JSON.stringify(given));
    await p.waitForTimeout(400); await shot(p, 'exam-report-ai-m', { fullPage: true }); await p.context().close();
  },
  // Name used as an attack, the password on the PDF, the camera when the page is hidden or left, and what stays behind.
  async privacy() {
    const evil = '<img src=x onerror=attack()> تجربة';
    const spy = "{ const g = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); window.streams = []; window.wanted = []; navigator.mediaDevices.getUserMedia = async (c) => { window.wanted.push(!!c.audio); const s = await g(c); window.streams.push(s); return s; }; window.recorders = 0; window.attack = () => { window.hacked = 1; }; window.MediaRecorder = class { constructor() { window.recorders++; } }; window.broken = []; document.addEventListener('securitypolicyviolation', (e) => window.broken.push(e.violatedDirective + ' ' + e.blockedURI)); }";
    const live = (p) => p.evaluate(() => window.streams.flatMap((s) => s.getTracks()).map((t) => `${t.kind} ${t.readyState} ${t.enabled}`).join()), hide = (p, on) => p.evaluate((h) => { Object.defineProperty(document, 'hidden', { value: h, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, on);
    const p = await open('/', { lang: 'ar', init: `${FACE};${DRIVE};window.obey=false;${URLS};${spy};if (!sessionStorage.seeded) { sessionStorage.seeded = 1; localStorage.setItem('sv.photos', '[]'); }`, guest: true });
    check('data that an older version left for good is moved out', await p.evaluate(() => localStorage.getItem('sv.photos') === null));
    await p.getByRole('button', { name: /^ابدأ الفحص الذكي الشامل$/ }).click(); check('camera and microphone untouched before the start', !(await p.evaluate(() => window.wanted.length)));
    await fill(p, { name: evil }); await p.locator('#bad-name').waitFor(); check('the form refuses a name with code in it', !(await p.evaluate(() => window.wanted.length)));
    await fill(p, WHO); await onStep(p, 'النظر إلى اليمين', 90000); check('during the check: one video track, no sound, no recorder', (await live(p)) === 'video live true' && !(await p.evaluate(() => window.wanted.some(Boolean) || window.recorders)), await live(p));
    await hide(p, true); const dark = await live(p); await hide(p, false); check('page hidden: no picture is taken; page back: the check goes on', dark === 'video live false' && (await live(p)) === 'video live true', dark);
    await p.getByRole('button', { name: 'إنهاء الفحص' }).click(); await p.waitForURL('**/scanner/report'); check('the camera is off as soon as the check ends', (await live(p)) === 'video ended true', await live(p));
    await p.evaluate((n) => { const r = JSON.parse(sessionStorage['sv.exam']); r.person.name = n; sessionStorage['sv.exam'] = JSON.stringify(r); }, evil); await p.reload(); await p.getByTestId('person').waitFor(); await p.waitForTimeout(500);
    check('even a stored report with code in the name shows it as plain text', (await p.getByTestId('person').innerText()).includes('<img src=x') && !(await p.evaluate(() => window.hacked)));
    check('nothing about the person is kept for good', (await p.evaluate(() => Object.keys(localStorage).join())) === 'sv.lang' && (await p.context().cookies()).every((c) => c.name === 'sv_user' && c.httpOnly && c.expires === -1), await p.evaluate(() => Object.keys(localStorage).join()));
    const other = await p.context().newPage(); await other.goto(A + '/scanner/report'); await other.getByTestId('included').waitFor(); check('another tab cannot open the report', new URL(other.url()).pathname === '/'); await other.close();
    await made(p); await p.getByTestId('lock').locator('summary').click(); await p.getByTestId('lock').locator('input').fill('Secret-word-123'); await p.getByRole('button', { name: 'حماية الملف', exact: true }).click(); await p.getByText('الملف محمي بكلمة مرور').waitFor(); await p.waitForTimeout(300); await made(p); await shot(p, 'report-locked');
    const [d] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'تحميل التقرير PDF' }).click()]), path = join(shots || tmpdir(), 'report-locked.pdf'); await d.saveAs(path); const s = readFileSync(path).toString('latin1');
    check('the protected PDF holds no readable picture', s.includes('/AESV3') && !/\xff\xd8\xff/.test(s) && !d.suggestedFilename().includes('img'), `${Math.round(s.length / 1024)} KB`);
    const blob = await p.getByRole('link', { name: 'فتح الملف' }).getAttribute('href'); await p.getByRole('button', { name: 'حذف التقرير' }).click(); await p.getByTestId('included').waitFor(); await p.goBack().catch(() => {}); await p.waitForTimeout(500);
    check('deleting leaves nothing: storage, file address, back button', !(await p.evaluate(() => Object.keys(sessionStorage).some((k) => k.startsWith('sv.') && k !== 'sv.reload' && k !== 'sv.owner') || /تجريبي|2200/.test(JSON.stringify(sessionStorage)))) && !(await p.evaluate((u) => window.files[u], blob)) && !(await p.getByTestId('person').count()));
    await p.goto(A + '/compare'); await p.locator('a[href="/"]').first().click(); await p.getByRole('button', { name: /^ابدأ الفحص الذكي الشامل$/ }).click(); await fill(p); await onStep(p, 'النظر إلى اليمين', 90000); await p.goBack(); await p.waitForTimeout(500); check('leaving the check with the back button turns the camera off and shows the home page', !/live/.test(await live(p)) && await p.getByTestId('included').isVisible(), await live(p));
    check('no rule of the security policy is broken by the site itself', !(await p.evaluate(() => window.broken)).filter((x) => !/odml/.test(x)).length, (await p.evaluate(() => window.broken)).join()); await p.context().close();
  },
  // The report after it was made: every way out carries the password, and what was downloaded belongs to the person.
  async files() {
    const dir = mkdtempSync(join(tmpdir(), 'sv-files-')), sum = (f) => createHash('sha256').update(readFileSync(f)).digest('hex'), list = () => readdirSync(dir).filter((f) => f.endsWith('.pdf')), until = async (n) => { for (let i = 0; i < 80 && list().length < n; i++) await new Promise((r) => setTimeout(r, 100)); };
    for (const phone of [false, true]) {
      const p = await guided({ mobile: phone, share: phone }); await p.getByTestId('stages').waitFor({ timeout: 90000 }); await p.waitForFunction(() => Number(document.querySelector('[data-testid=eye-r]')?.dataset.photos) > 0, null, { timeout: 90000 }); await p.getByRole('button', { name: 'إنهاء الفحص' }).click(); await p.waitForURL('**/scanner/report'); await made(p);
      const lock = async () => { await p.getByTestId('lock').locator('summary').click(); await p.getByTestId('lock').locator('input').fill('Secret-word-123'); await p.getByRole('button', { name: 'حماية الملف', exact: true }).click(); await p.getByText('الملف محمي بكلمة مرور').waitFor(); await p.waitForTimeout(300); await made(p); };
      if (phone) {
        await lock(); for (const x of ['مشاركة', 'واتساب', 'البريد الإلكتروني']) await p.getByRole('button', { name: x, exact: true }).click(); await p.waitForFunction(() => window.given.length === 3); const g = await p.evaluate(() => window.given);
        check('phone: with a password, share, WhatsApp and e-mail hand over only the protected file', g.length === 3 && g.every((x) => x[4] === true)); await p.context().close(); continue;
      }
      const c = await p.context().newCDPSession(p); await c.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dir, browserContextId: (await c.send('Target.getTargetInfo')).targetInfo.browserContextId });
      // This test browser overwrites a file of the same name, so each one gets its own name at once.
      const get = async (name, to) => { await p.getByRole('button', { name }).click(); await until(1); await p.waitForTimeout(500); const from = list()[0], at = join(dir, to); renameSync(join(dir, from), at); return [at, from]; };
      const [plain, given] = await get('تحميل التقرير PDF', 'plain.kept'), text = readFileSync(plain, 'latin1');
      check('plain PDF: photos inside carry no camera data or place, and the file name does not name the person', text.includes('DCTDecode') && !/Exif|GPS|http:\/\/ns\.adobe/.test(text) && /^Smart-Vision-AI-[\d-]+-ar\.pdf$/.test(given), given);
      await lock(); const locked = [(await get('تحميل التقرير PDF', 'locked.kept'))[0], (await get('واتساب', 'whatsapp.kept'))[0]];
      check('computer: with a password, both the download and the file for WhatsApp are protected', locked.length === 2 && locked.every((f) => readFileSync(f, 'latin1').includes('/AESV3')));
      const link = (await p.evaluate(() => window.given))[0]; check('the WhatsApp link itself holds no name and no result', !!link && !WHO.name.split(' ').some((x) => decodeURIComponent(link).includes(x)) && !/22000000/.test(link), decodeURIComponent(link));
      const all = [plain, ...locked], was = all.map(sum).join(); await p.getByRole('button', { name: 'حذف التقرير' }).click(); await p.getByTestId('included').waitFor(); const gone = await p.evaluate(() => !sessionStorage['sv.exam'] && !sessionStorage['sv.photos']);
      check('deleting the session leaves the downloaded files untouched', gone && all.map(sum).join() === was); await p.close(); await p.context().close(); await new Promise((r) => setTimeout(r, 500)); check('closing the tab leaves them untouched too', all.map(sum).join() === was, `${all.length} files`);
      if (shots) { copyFileSync(plain, join(shots, 'kept-plain.pdf')); copyFileSync(locked[0], join(shots, 'kept-locked.pdf')); }
    }
    rmSync(dir, { recursive: true });
  },
  async examstill() {
    const p = await guided({ obey: false, base: B });
    await onStep(p, 'النظر إلى اليمين', 90000); await onStep(p, 'النظر إلى اليسار', 90000); await p.getByRole('button', { name: 'إنهاء الفحص' }).click(); await p.waitForURL('**/scanner/report'); const r = await stored(p), s = r.steps.find((x) => x.id === 'right') ?? {};
    check('no movement: two tries, then recorded as not verified, and no photo claims it', !r.complete && !r.steps.some((x) => x.id === 'right' && x.status === 'seen') && (s.id ? s.tries === 2 : true) && !(await p.evaluate(() => JSON.parse(sessionStorage['sv.photos'] ?? '[]'))).some((x) => x.pose === 'right'), JSON.stringify(r.steps));
    check('without consent the examiner service is never called', !p.outside.some((x) => /POST|\/api\//.test(x)), p.outside.join()); await p.context().close();
  },
  async examstart() {
    // The words a visitor can read, from the home page until the tracking of the first eye.
    for (const [lang, mobile] of [['ar', false], ['fr', true]]) {
      const p = await open('/', { lang, mobile, base: B, init: FACE + ';' + DRIVE + ';window.obey=false;' }), read = []; const words = async () => read.push(await p.locator('body').innerText());
      const mic = await p.evaluate(() => { const g = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); window.asked = []; navigator.mediaDevices.getUserMedia = (c) => { window.asked.push(!!c.audio); return g(c); }; return true; });
      await words(); await p.getByRole('button', { name: lang === 'ar' ? 'ابدأ الفحص الذكي الشامل' : 'Commencer le contrôle intelligent complet' }).click(); await p.getByTestId('info').waitFor(); await words(); await shot(p, `start-info-${lang}`, { fullPage: true });
      const from = Date.now(); await fill(p); await p.getByTestId('stages').waitFor({ timeout: 60000 }); const stage = await p.getByTestId('stages').getAttribute('data-stage'); let asked = 0;
      while (!(await p.locator('[role=progressbar]').count()) && Date.now() - from < 60000) { await words(); asked += await p.locator('[data-testid=choices], [data-testid=open]').count(); await p.waitForTimeout(150); }
      await words(); const s = (Date.now() - from) / 1000; await shot(p, `start-${lang}`);
      check(`${lang}: the right eye starts at once after the agreement, without any question`, mic && stage === 'right' && !asked && s < 60, `first step after ${s.toFixed(0)} s (sound eight times faster)`);
      check(`${lang}: provider never named, microphone never asked`, !read.some((x) => /gemini|google|جوجل/i.test(x)) && !(await p.evaluate(() => window.asked)).some(Boolean)); await p.context().close();
    }
  },
  async words() {
    const bad = (s) => TECHNICAL.exec(s)?.[0], GONE = /اختبارات منفصلة|أدوات منفصلة|عن المشروع|عن الخدمة|Tests séparés|À propos/;
    for (const lang of ['ar', 'fr']) for (const base of [A, B]) {
      const p = await open('/', { lang, base }), found = []; let n = 0;
      for (const u of ['/', '/prescription', '/compare', '/assistant', '/nothing-here']) {
        await p.goto(base + u); await p.waitForLoadState('networkidle'); n++;
        const read = await p.evaluate(() => [document.title, document.body.innerText, ...[...document.querySelectorAll('[aria-label],[title],[placeholder],[alt]')].flatMap((e) => ['aria-label', 'title', 'placeholder', 'alt'].map((a) => e.getAttribute(a) ?? ''))].join('\n')); if (bad(read)) found.push(u + ': ' + bad(read));
        if (GONE.test(read) || (await p.locator('a[href^="/tests"], a[href="/about"], a[href="/scanner"], [name=send]').count())) found.push(u + ': a removed part is still there');
        if (u === '/' && !read.includes(lang === 'ar' ? 'أُنشئ وطُوّر بواسطة سيدي إبراهيم' : 'Créé et développé par Sidi Brahim')) found.push('no credit under the logo');
      }
      for (const u of ['/tests', '/tests/acuity', '/about', '/scanner']) { await p.goto(base + u); await p.getByTestId('included').waitFor(); if (new URL(p.url()).pathname !== '/') found.push(u + ' did not open the home page'); }
      check(`${lang}${base === B ? ', service on' : ''}: no technical word on ${n} pages`, !found.length, found.join('; ')); await p.context().close();
    }
    // Failures: a clear sentence, never a code.
    const p = await open('/assistant', { lang: 'ar', base: B }), said = [];
    for (const [i, [status, body]] of [[502, '{"error":"quota"}'], [502, '{"error":"key"}'], [500, 'Error: at server/app.ts:12'], [502, '{"error":"blocked"}']].entries()) {
      await p.unroute('**/api/chat').catch(() => {}); await p.route('**/api/chat', (r) => r.fulfill({ status, body, contentType: 'application/json' })); await p.locator('textarea').fill('ما هو الاستجماتيزم؟'); await p.keyboard.press('Enter'); if (!i) await p.getByRole('button', { name: 'أوافق، أرسل السؤال' }).click(); await p.getByTestId('answer').nth(i).waitFor(); said.push(await p.getByTestId('answer').nth(i).innerText());
    }
    check('assistant failures: a plain sentence and a prepared answer', said.every((x) => /المساعد/.test(x) && /القرنية/.test(x) && !bad(x) && !/Error|quota|key/.test(x)), said.map((x) => x.split('\n')[0]).join(' / '));
    await p.route('**/assets/Compare*', (r) => r.abort()); await p.goto(B + '/assistant'); await p.locator('a[href="/compare"]').first().click(); await p.getByRole('button', { name: 'إعادة فتح الصفحة' }).waitFor(); check('a page that breaks shows a polite message, menus included', /حدث خلل/.test(await p.locator('main').innerText()) && !bad(await p.locator('body').innerText())); await shot(p, 'words-crash');
    await p.locator('a[href="/prescription"]').first().click(); await p.getByRole('heading', { name: 'تحليل الوصفة' }).waitFor(); check('the other pages still open after it', true);
    await p.route('**/vendor/mediapipe/**', (r) => r.abort()); await p.route('**/models/**', (r) => r.abort()); await p.goto(B + '/'); await p.getByRole('button', { name: /^ابدأ الفحص الذكي الشامل$/ }).click(); await fill(p); const al = p.locator('[role=alert]').first(); await al.waitFor({ timeout: 40000 }); check('the check cannot be prepared: explained in plain words', /تعذّر تجهيز الفحص/.test(await al.innerText()), await al.innerText()); await p.context().close();
    for (let i = consoleErrors.length - 1; i >= 0; i--) if (/status of 50|ERR_FAILED|Failed to fetch dynamically|Failed to load resource/.test(consoleErrors[i])) consoleErrors.splice(i, 1); // caused on purpose above
    const r = await fetch(A + '/api/chat', { method: 'POST', headers: { origin: A, 'content-type': 'application/json' }, body: '{}' }).then((x) => x.text()); check('the server gives no reason away', r === '{"error":"network"}', r);
  },
  async fresh() {
    const p = await open('/', { lang: 'ar', guest: true }), load = () => p.evaluate(() => performance.timeOrigin), wake = () => p.evaluate(() => dispatchEvent(new Event('focus')));
    const was = await load(); await wake(); await p.waitForTimeout(800); check('the current version is not reloaded', (await load()) === was);
    await p.route(A + '/', async (r) => { if (r.request().resourceType() === 'document') return r.continue(); try { const x = await r.fetch(); await r.fulfill({ response: x, body: (await x.text()).replace(/index-[\w-]+\.js/, 'index-NEWER.js') }); } catch { /* the tab reloaded meanwhile */ } });
    await p.getByRole('button', { name: /^ابدأ الفحص الذكي الشامل$/ }).click(); await p.locator('[name=name]').fill('سيدي'); await wake(); await p.waitForTimeout(800); check('nothing is reloaded while details are being typed', (await load()) === was && (await p.locator('[name=name]').inputValue()) === 'سيدي');
    await p.goBack(); await p.getByTestId('included').waitFor(); await Promise.all([p.waitForEvent('load'), wake()]); check('an old tab opens the new version by itself', (await load()) !== was);
    const [h, c] = await Promise.all([fetch(A + '/'), fetch(A + '/assets/Tests-old.js')]); check('the page is never stored by the browser; a removed part reloads the site', h.headers.get('cache-control') === 'no-store' && /location\.reload/.test(await c.text())); await p.context().close();
  },
  async pages() {
    for (const lang of ['ar', 'fr']) for (const mobile of [false, true]) {
      const over = []; let credit = 0;
      for (const u of ['/', '/prescription', '/compare', '/assistant']) {
        const p = await open(u, { lang, mobile });
        const o = await p.evaluate(() => ({ w: document.documentElement.scrollWidth - innerWidth, dir: document.documentElement.dir, h1: document.querySelector('h1')?.textContent, img: [...document.images].every((i) => i.naturalWidth > 0) }));
        if (await p.getByText('Developed by Sidi Brahim').isVisible()) credit++;
        if (o.w > 0 || o.dir !== (lang === 'ar' ? 'rtl' : 'ltr') || !o.h1 || !o.img) over.push(`${u} ${JSON.stringify(o)}`);
        await p.waitForTimeout(400); await shot(p, `${lang}-${mobile ? 'm' : 'd'}-${u.slice(1).replace('/', '-') || 'home'}`, { fullPage: true });
        await p.context().close();
      }
      check(`developer credit on every page, ${lang}`, credit === 4, String(credit)); check(`pages ${lang} ${mobile ? 'phone' : 'desktop'}: direction, title, no sideways scroll`, !over.length, over.join('; '));
    }
    const p = await open('/', { lang: 'ar' });
    await p.getByRole('button', { name: 'Français' }).click();
    check('language switch', (await p.locator('h1').textContent()).includes('Voulez-vous') && (await p.evaluate(() => document.documentElement.dir)) === 'ltr');
  },
  async acuity() {
    for (const [mobile, limit] of [[false, 0.3], [true, 0]]) {
      const p = await open('/tests/acuity', { mobile, lang: 'fr', base: H });
      await p.getByRole('button', { name: 'Start' }).click(); await shot(p, `acuity-card-${mobile ? 'm' : 'd'}`);
      await p.getByRole('button', { name: 'Suivant' }).click();
      let n = 0, hidden = 0;
      for (let e = 0; e < 2; e++) {
        await p.getByRole('button', { name: 'Je suis prêt' }).click();
        const op = p.getByTestId('optotype');
        while (await op.count()) {
          const { dir, level } = await op.evaluate((x) => ({ ...x.dataset }));
          if (n === 0) hidden = await p.getByRole('button', { name: 'Bas', exact: true }).evaluate((b) => { const r = b.getBoundingClientRect(); return !b.contains(document.elementFromPoint(r.x + r.width / 2, r.bottom - 4)); });
          if (n === 2) await shot(p, `acuity-run-${mobile ? 'm' : 'd'}`);
          if (++n > 90) break;
          if (+level >= limit - 1e-9) await p.keyboard.press('Arrow' + dir[0].toUpperCase() + dir.slice(1)); else await p.getByRole('button', { name: 'Je ne distingue pas' }).click();
          await p.waitForTimeout(25);
        }
      }
      check(`acuity ${mobile ? 'phone' : 'desktop'}: arrows on screen`, !hidden);
      const r = await p.getByTestId('result').innerText();
      check(`acuity ${mobile ? 'phone' : 'desktop'}: simulated observer at ${limit}`, r.split(mobile ? '10/10' : '5/10').length === 3, `${r} (${n} answers)`);
      await shot(p, `acuity-result-${mobile ? 'm' : 'd'}`, { fullPage: true }); await p.context().close();
    }
  },
  // Measures the letters as really drawn: outer size against the angle formula, and arm thickness in screen pixels.
  // A screen can only draw whole pixels, so arms may differ by about one pixel (docs/VISION_TESTS.md).
  async sizes() {
    for (const { dpr, w, h, card } of [{ dpr: 1, w: 1366, h: 768, card: 85.6 }, { dpr: 1.25, w: 1536, h: 864, card: 85.6 }, { dpr: 3, w: 390, h: 844, card: 53.98 }]) for (const metres of [0.4, 1, 2, 3]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
      await ctx.addInitScript(() => localStorage.setItem('sv.lang', '"fr"')); const p = await ctx.newPage(); p.setDefaultTimeout(20000);
      await p.goto(H + '/tests/acuity', { timeout: 60000 }); await p.getByRole('button', { name: 'Start' }).click();
      await p.getByLabel("Calibrer l'écran").fill('300');
      const ppm = (await p.getByTestId('card').boundingBox()).width / card;
      await p.getByRole('button', { name: metres < 1 ? /^40\s*cm/ : new RegExp(`^${metres}\\s*m$`) }).click();
      const next = p.getByRole('button', { name: 'Suivant' }), tag = `sizes dpr ${dpr}, ${metres} m`;
      if (await next.isDisabled()) { console.log(`INFO  ${tag}: too few drawable sizes, test refused`); await ctx.close(); continue; }
      await next.click(); await p.getByRole('button', { name: 'Je suis prêt' }).click();
      const op = p.getByTestId('optotype'); let sizeErr = 0, armErr = 0, uneven = 0, offGrid = 0, n = 0, last;
      for (;;) {
        const { dir, level } = await op.evaluate((x) => ({ ...x.dataset }));
        if (level === last) break; last = level; n++;
        const b = await op.boundingBox(), want = 5000 * metres * Math.tan((10 ** level * Math.PI) / 10800) * ppm;
        sizeErr = Math.max(sizeErr, Math.abs(b.width - want) * dpr, Math.abs(b.height - want) * dpr);
        offGrid = Math.max(offGrid, ...[b.x, b.y].map((v) => Math.abs(v * dpr - Math.round(v * dpr))));
        // Amount of black in each of the three arms, in linear light, read across the arms at 60 % of their length.
        // Start on a multiple of 4 CSS px: a whole screen pixel at every density used here, so the picture is not resampled.
        const x0 = Math.floor(b.x / 4) * 4 - 4, y0 = Math.floor(b.y / 4) * 4 - 4;
        const png = (await p.screenshot({ clip: { x: x0, y: y0, width: Math.ceil(b.width) + 12, height: Math.ceil(b.height) + 12 } })).toString('base64');
        const arms = await p.evaluate(async ([png, dir, left, top, size]) => {
          const i = new Image(); i.src = 'data:image/png;base64,' + png; await i.decode();
          const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0);
          const d = g.getImageData(0, 0, c.width, c.height).data, flat = dir === 'right' || dir === 'left', far = dir === 'right' || dir === 'down' ? 0.6 : 0.4;
          const black = (x, y) => { const v = d[(y * c.width + x) * 4] / 255; return 1 - (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); };
          const along = Math.floor((flat ? left : top) + far * size), from = flat ? top : left, u = size / 5, out = [0, 0, 0];
          for (let k = 0; k < (flat ? c.height : c.width); k++) { const arm = Math.floor((k + 0.5 - from + u / 2) / (2 * u)); if (arm >= 0 && arm < 3) out[arm] += flat ? black(along, k) : black(k, along); }
          return out;
        }, [png, dir, (b.x - x0) * dpr, (b.y - y0) * dpr, b.width * dpr]);
        const ideal = (want * dpr) / 5;
        armErr = Math.max(armErr, ...arms.map((r) => Math.abs(r - ideal))); uneven = Math.max(uneven, Math.max(...arms) / Math.min(...arms));
        await p.keyboard.press('Arrow' + dir[0].toUpperCase() + dir.slice(1)); await p.waitForTimeout(40);
      }
      check(tag, sizeErr <= 0.55 && armErr <= 0.6 && uneven <= 1.02 && offGrid < 0.06 && n >= 4, `${n} sizes down to logMAR ${last}; size error ≤ ${sizeErr.toFixed(2)} px, off the pixel grid ≤ ${offGrid.toFixed(2)} px, arm error ≤ ${armErr.toFixed(2)} px, thickest/thinnest arm ${uneven.toFixed(2)}`);
      await ctx.close();
    }
  },
  async color() {
    const plates = makePlates(Math.floor(0.37 * 2 ** 31));
    for (const see of [true, false]) {
      const p = await open('/tests/color', { mobile: see, lang: 'ar', base: H, init: () => { Math.random = () => 0.37; } });
      await p.getByRole('button', { name: 'Start' }).click();
      for (const [i, pl] of plates.entries()) {
        await p.waitForTimeout(120);
        if (see) await shot(p, `plate-${i}-${pl.axis}-${pl.strength}-${pl.number}`);
        if (i && !see) await p.getByRole('button', { name: 'لا أرى رقماً' }).click();
        else { for (const c of pl.number) await p.getByRole('button', { name: c, exact: true }).click(); await p.getByRole('button', { name: 'التالي' }).click(); }
      }
      const r = await p.getByTestId('result').innerText();
      check(`colour test: ${see ? 'all read' : 'none read'}`, r.startsWith(see ? '8/8' : '0/8'), r); await p.context().close();
    }
  },
  async other() {
    let p = await open('/tests/astig', { mobile: true, lang: 'fr', base: H });
    await p.getByRole('button', { name: 'Start' }).click(); await shot(p, 'astig-m');
    await p.getByRole('button', { name: 'Toutes identiques' }).click(); await p.getByRole('button', { name: 'Certaines plus nettes' }).click();
    await p.locator('[data-testid=line-3] rect').click({ force: true, position: { x: 30, y: 12 } }); await p.getByRole('button', { name: 'Suivant' }).click();
    check('astigmatism', /3 – 9/.test(await p.getByTestId('result').innerText()), await p.getByTestId('result').innerText());
    await p.goto(H + '/tests/amsler'); await p.getByRole('button', { name: 'Start' }).click(); await shot(p, 'amsler-m');
    await p.getByRole('button', { name: 'Non, grille' }).click(); await p.getByRole('button', { name: 'Oui, je' }).click();
    check('amsler', /Ondulation/.test(await p.getByTestId('result').innerText()) && /ophtalmologue/.test(await p.getByTestId('verdict').innerText()));
    await p.context().close();
  },
  async rx() {
    const want = { fr: ['-2.25', '-0.75', '90', '+2.00', '-1.50', '-0.50', '85', '+2.00'], table: ['-2.00', '-1.25', '180', '+1.50', '-1.75', '-0.75', '175', '+1.50'], photo: ['+1.25', '-0.50', '100', '+2.25', '+1.50', '-0.75', '80', '+2.25'], other: Array(8).fill('') };
    const p = await open('/prescription', { lang: 'ar' });
    for (const [n, w] of Object.entries(want)) {
      const t0 = Date.now();
      await p.setInputFiles('input[type=file]', `tests/fixtures/${n}.jpg`);
      await p.getByText('جارٍ قراءة الصورة').waitFor().catch(() => {}); await p.getByText('جارٍ قراءة الصورة').waitFor({ state: 'detached', timeout: 60000 });
      const g = await vals(p); check(`OCR ${n}`, g.join() === w.join(), `${g.join(' ')} (${Date.now() - t0} ms)`);
      if (g.join() !== w.join()) console.log(await p.locator('pre').textContent().catch(() => ''));
      if (n === 'photo') { await p.getByRole('button', { name: /اشرحها/ }).click(); await p.waitForTimeout(400); await shot(p, 'rx-ocr', { fullPage: true }); }
    }
    check('photo stays on the device', !p.outside.length, p.outside.join());
    await p.locator('input[name="od.sph"]').fill('-2,3'); await p.keyboard.press('Tab');
    check('bad step refused', (await p.getByRole('button', { name: /اشرحها/ }).isDisabled()) && (await p.getByRole('alert').count()) === 1);
    await p.locator('input[name="od.sph"]').fill('−2,25'); await p.getByRole('button', { name: /اشرحها/ }).click();
    check('manual correction explained', /قصر النظر/.test(await p.getByTestId('meaning').innerText()));
    await p.context().close();
  },
  async compare() {
    const p = await open('/compare', { mobile: true, lang: 'fr' });
    const f = (i, n, v) => p.locator(`input[name="${n}"]`).nth(i).fill(v);
    await f(0, 'od.sph', '-3'); await f(0, 'od.cyl', '+1'); await f(0, 'od.axis', '180'); await f(0, 'os.sph', '-1');
    await f(1, 'od.sph', '-2.5'); await f(1, 'od.cyl', '-1'); await f(1, 'od.axis', '85'); await f(1, 'os.sph', '-1.5'); await f(1, 'os.add', '2');
    await p.getByRole('button', { name: 'Comparer' }).click();
    const cells = await p.locator('[data-testid=diff] tbody tr td:last-child').allInnerTexts();
    check('comparison', cells.join('|') === '−0.50|0.00|5°|Non comparable|−0.50|Non comparable|Non comparable|Non comparable', cells.join('|'));
    await p.waitForTimeout(400); await shot(p, 'compare-m', { fullPage: true }); await p.context().close();
  },
  async assistant() {
    let p = await open('/assistant', { lang: 'ar' });
    const ask = async (q) => { const n = await p.getByTestId('answer').count(); await p.locator('textarea').fill(q); await p.keyboard.press('Enter'); await p.getByTestId('answer').nth(n).waitFor(); return p.getByTestId('answer').nth(n).innerText(); };
    for (const [q, re] of [['ما هو الاستجماتيزم؟', /القرنية/], ['ما الفرق بين قصر النظر وطول النظر', /أمام الشبكية/], ['اشرح OD -2.25 (-0.75) 90°', /العين اليمنى/], ['ما عاصمة فرنسا؟', /لا أملك إجابة جاهزة/], ['فقدت البصر فجأة في عيني', /طوارئ/], ['ما معنى ADD', /للقراءة|القراءة/]]) { const a = await ask(q); check(`local answer: ${q}`, re.test(a), a.slice(0, 60).replace(/\n/g, ' ')); }
    check('ordinary question is not marked urgent', !/طوارئ العيون/.test(await p.getByTestId('answer').first().innerText()));
    await shot(p, 'chat-ar'); await p.context().close();
    p = await open('/assistant', { lang: 'fr', mobile: true });
    for (const [q, re] of [["C'est quoi l'axe ?", /orientation/], ["J'ai perdu la vue d'un coup", /urgences/], ['Quand consulter ?', /Consultez/]]) check(`local answer: ${q}`, re.test(await ask(q)));
    await shot(p, 'chat-fr-m'); await p.context().close();
    p = await open('/assistant', { lang: 'ar', base: B });
    const before = seen.length; await p.locator('textarea').fill('ما هو المحور؟'); await p.keyboard.press('Enter'); await p.getByTestId('consent').waitFor(); await shot(p, 'chat-consent'); await p.getByRole('button', { name: 'إجابة معدّة دون إرسال' }).click(); await p.getByTestId('answer').waitFor(); check('assistant: refused consent sends nothing and still answers', seen.length === before && !p.outside.some((x) => /POST/.test(x)));
    await p.locator('textarea').fill('ما هو SPH؟'); await p.keyboard.press('Enter'); await p.getByRole('button', { name: 'أوافق، أرسل السؤال' }).click(); await p.getByTestId('answer').nth(1).waitFor(); const a = await p.getByTestId('answer').nth(1).innerText();
    check('AI answer path (stand-in service)', /رد تجريبي/.test(a) && /ذكاء اصطناعي/.test(a) && (await p.locator('main img').count()) === 0 && JSON.stringify(seen.at(-1)).includes('Arabic'));
    await p.goto(B + '/prescription'); await p.getByText('قراءة أدق').click(); await p.setInputFiles('input[type=file]', 'tests/fixtures/fr.jpg');
    await p.getByText('هذه القيم قراءة آلية').waitFor(); check('AI prescription path (stand-in service)', (await vals(p)).join() === '-3.00,-1.00,10,,-2.50,,,', (await vals(p)).join()); await p.context().close();
    const post = (u, o) => fetch(u, { method: 'POST', body: '{}', headers: { origin: new URL(u).origin, 'content-type': 'application/json', ...o?.headers } }).then((r) => r.status);
    check('server: no key 503, foreign site 403, bad image 400', [await post(A + '/api/chat'), await post(B + '/api/chat', { headers: { origin: 'https://evil.example' } }), await post(B + '/api/prescription')].join() === '503,403,400');
    const leak = await Promise.all(['/.env', '/server/index.ts', '/..%2f.env'].map((u) => fetch(A + u).then((r) => r.text())));
    check('server: private files not served', leak.every((x) => x.startsWith('<!doctype')));
  },
};
const want = only?.split(',') ?? Object.keys(jobs);
await Promise.all(Object.entries(jobs).filter(([n]) => want.includes(n) && n !== 'rx').map(([n, f]) => f().catch((e) => check(n, false, e.message.slice(0, 1200)))));
for (const n of ['rx'].filter((x) => want.includes(x))) await jobs[n]().catch((e) => check(n, false, e.message.slice(0, 1200)));
check('no console errors', !consoleErrors.length, [...new Set(consoleErrors)].slice(0, 8).map((x) => x.slice(0, 250)).join('\n'));
await browser.close(); await alone?.close(); srv.forEach((s) => s.kill()); mock.close(); await new Promise((r) => setTimeout(r, 500)); await home.end();
console.log(bad ? `${bad} FAILED` : 'ALL PASSED'); process.exit(bad ? 1 : 0);
