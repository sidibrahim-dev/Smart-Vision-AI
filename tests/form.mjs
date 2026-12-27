// The page before the check, in the engines of Safari and Chrome, as iPhone, Android and Facebook's own browser. Every account it makes is a test one and is deleted at the end.
// Usage: node tests/form.mjs http://localhost:5180 [part of a browser's name]      Safari's engine: npx playwright-core install webkit
import { chromium, webkit } from 'playwright-core';
const [, , S, only = ''] = process.argv; let bad = 0;
const check = (n, ok, x = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${x !== '' ? '  | ' + String(x).slice(0, 260) : ''}`); if (!ok) bad++; };
const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)', DROID = 'Mozilla/5.0 (Linux; Android 14; SM-A155F';
const FB_I = `${IOS} Mobile/22E240 [FBAN/FBIOS;FBAV/491.1.0.62.114;FBDV/iPhone15,4;FBSN/iOS;FBSV/18.4]`, FB_A = `${DROID}; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/520.0.0.0;]`;
const ALL = [
  ['iPhone Safari', webkit, `${IOS} Version/18.4 Mobile/15E148 Safari/604.1`, 393, false], ['iPhone Facebook', webkit, FB_I, 393, true], ['iPhone small', webkit, `${IOS} Version/18.4 Mobile/15E148 Safari/604.1`, 320, false], ['Android small', chromium, `${DROID}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36`, 320, false],
  ['Android Chrome', chromium, `${DROID}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36`, 412, false], ['Android Facebook', chromium, FB_A, 360, true], ['Desktop', chromium, undefined, 1366, false],
].filter((x) => x[0].includes(only));
const chrome = await chromium.launch({ channel: 'msedge', args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] }), safari = ALL.some((x) => x[1] === webkit) ? await webkit.launch() : null;
async function one([name, engine, userAgent, width, app]) {
  const phone = width < 700, c = await (engine === webkit ? safari : chrome).newContext({ userAgent, viewport: { width, height: phone ? 780 : 768 }, ...(phone ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}), ...(engine === chromium ? { permissions: ['camera'] } : {}) });
  const errors = [], failed = []; c.setDefaultTimeout(20000);
  await c.addInitScript(() => localStorage.setItem('sv.lang', '"ar"'));
  // Some phones never answer the wish to keep the screen on; the check must go on all the same.
  if (name === 'Android Facebook') await c.addInitScript(() => Object.defineProperty(navigator, 'wakeLock', { value: { request: () => new Promise(() => {}) } }));
  const watch = (p) => { p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && !/^INFO:/.test(m.text()) && errors.push(m.text())); p.on('response', (r) => r.status() >= 400 && failed.push(`${r.status()} ${new URL(r.url()).pathname}`)); return p; };
  const enter = async (p) => { await p.goto(S); await p.getByRole('button', { name: 'ابدأ الفحص الذكي الشامل' }).first().click(); const f = p.getByTestId('info'); await f.waitFor(); await p.waitForLoadState('networkidle'); return f; };
  try {
    const p = watch(await c.newPage()), f = await enter(p), go = f.locator('button.btn-main'), sent = []; p.on('request', (r) => r.method() === 'POST' && sent.push(r.url()));
    check(`${name}: the button can be pressed`, await go.isEnabled());
    check(`${name}: advice to open the real browser ${app ? 'is shown' : 'is not shown'}`, (await p.getByTestId('inapp').count()) === (app ? 1 : 0));
    check(`${name}: nothing wider than the screen`, await p.evaluate((w) => document.documentElement.scrollWidth <= w + 1, width));
    await go.click(); const said = () => f.locator('[role=alert]').allInnerTexts(); check(`${name}: empty form: each missing thing is named`, (await said()).length === 5, (await said()).length);
    const put = async (n, x) => f.locator(`[name=${n}]`).fill(x), wrong = async (n) => (await f.locator(`#bad-${n}`).count()) === 1;
    const seen = []; for (const [n, x, no] of [['name', 'محمد', 1], ['name', 'محمد 5', 1], ['name', 'محمد أحمد', 0], ['phone', '1234567', 1], ['phone', 'abcdefgh', 1], ['phone', '٢٢٠٠٠٠٠١', 0], ['phone', '+222 22 00 00 01', 0], ['age', '0', 1], ['age', '121', 1], ['age', '٣٠', 0], ['age', '30', 0]]) { await put(n, x); if ((await wrong(n)) !== !!no) seen.push(`${n}=${x}`); }
    check(`${name}: name, phone and age are judged correctly, Arabic digits included`, !seen.length, seen.join());
    await go.click(); check(`${name}: without the sex nothing is sent`, (await wrong('sex')) && !sent.length); await f.locator('label', { hasText: 'ذكر' }).first().click();
    await go.click(); check(`${name}: without the agreement nothing is sent`, (await p.getByText('لا تعمل الكاميرا ولا يُحفظ شيء دون موافقتك.').count()) === 1 && !sent.length);
    await put('name', 'اختبار تجريبي'); await f.locator('label', { hasText: 'أوافق على تصوير' }).click();
    const goes = p.waitForRequest(/\/voice\/ar\/sRight/, { timeout: 60000 }).then(() => true, () => false); const [r] = await Promise.all([p.waitForResponse((x) => x.url().endsWith('/api/account/start')), go.click()]); check(`${name}: complete form: the server accepts it`, r.status() === 200, r.status());
    if (engine === chromium) { await p.locator('[role=progressbar]').waitFor({ timeout: 45000 }); check(`${name}: the camera opens (stand-in picture)`, await p.evaluate(() => document.querySelector('video').videoWidth > 0)); if (app) check(`${name}: the check goes on after the welcome, also when the phone does not answer about the screen`, await goes); }
    else { const alert = p.locator('main [role=alert]').first(), run = p.locator('[role=progressbar]'); await alert.or(run).first().waitFor({ timeout: 45000 }); check(`${name}: this test engine has no camera; the page says so and the button stays usable`, (await run.count()) > 0 || (await go.isEnabled()), (await alert.innerText().catch(() => 'running')).slice(0, 110)); }
    const gone = await p.evaluate(() => fetch('/api/account/delete', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"what":"account"}' }).then((x) => x.status)); check(`${name}: the test account is deleted`, gone === 200, gone);
    await p.close();
    // The first answer of the server gets lost, as on a weak mobile network.
    const q = await c.newPage(); await q.route('**/api/status', (x) => x.abort()); check(`${name}: a lost connection at the start does not switch the button off`, await (await enter(q)).locator('button.btn-main').isEnabled()); await q.close();
    check(`${name}: no error in the console, no failed request`, !errors.length && !failed.length, [...errors, ...failed].join(' ; '));
  } catch (e) { check(name, false, e.message); }
  await c.close();
}
await Promise.all(ALL.map(one)); await chrome.close(); await safari?.close(); console.log(bad ? `${bad} FAILED` : 'ALL PASSED'); process.exit(bad ? 1 : 0);
