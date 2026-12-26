/**
 * The owner's panel. It is an app of its own on 127.0.0.1, so a phone or another computer has no way to reach it, and the
 * public site has no route to it. The address is 127.0.0.1 and not localhost, because a cookie of "localhost" would also
 * be sent to every other program that serves pages there.
 */
import { createHash, randomBytes } from 'node:crypto';
import { Hono, type Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { bodyLimit } from 'hono/body-limit';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { serveStatic } from '@hono/node-server/serve-static';
import { isEmail } from './keep.ts';
import { mailSettings, sendMail } from './mail.ts';
import type { MailSettings, Records } from './records.ts';

const IDLE = 30 * 60000, WHOLE = 12 * 36e5, TRIES = 5, PAUSE = 15 * 60000, COOKIE = 'sv_admin';
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; frame-src 'none'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'";
export const strongEnough = (s: unknown): s is string => typeof s === 'string' && s.length >= 10 && s.length <= 200;

export function adminApp(records: Records, port: number) {
  const app = new Hono(), home = `127.0.0.1:${port}`, sessions = new Map<string, { from: number; last: number }>(); let wrong: number[] = [];
  const id = (token: string) => createHash('sha256').update(token).digest('hex');
  const signedIn = (c: Context) => { const k = id(getCookie(c, COOKIE) ?? ''), s = sessions.get(k), now = Date.now(); if (!s) return false; if (now - s.last > IDLE || now - s.from > WHOLE) { sessions.delete(k); return false; } s.last = now; return true; };

  app.use('*', async (c, next) => {
    const host = c.req.header('host') ?? '';
    if (host === `localhost:${port}` && c.req.method === 'GET') return c.redirect(`http://${home}/`);
    if (host === home) await next(); else c.res = c.text('Unknown address', 421);
    if (c.req.path.startsWith('/api/')) c.header('Cache-Control', 'no-store');
    for (const [k, v] of [['Content-Security-Policy', CSP], ['X-Content-Type-Options', 'nosniff'], ['X-Frame-Options', 'DENY'], ['Referrer-Policy', 'no-referrer'], ['Cross-Origin-Opener-Policy', 'same-origin'], ['Cross-Origin-Resource-Policy', 'same-origin'], ['Permissions-Policy', 'camera=(), microphone=(), geolocation=()']]) c.header(k, v);
  });
  app.onError((e, c) => { if (e instanceof HTTPException) return c.json({ error: 'bad' }, e.status); console.error('panel:', e.message); return c.json({ error: 'server' }, 500); });
  app.use('/api/*', bodyLimit({ maxSize: 16 * 1024 }), async (c, next) => {
    if (c.req.method !== 'GET') { if (c.req.header('origin') !== `http://${home}`) return c.json({ error: 'origin' }, 403); if (c.req.method !== 'DELETE' && !/^application\/json\b/i.test(c.req.header('content-type') ?? '')) return c.json({ error: 'bad' }, 415); }
    // Everything except signing in needs a session. A new route is therefore closed unless it is named here.
    if (c.req.path !== '/api/login' && !signedIn(c)) return c.json({ error: 'signin' }, 401);
    await next();
  });
  const body = async (c: Context): Promise<any> => (await c.req.json().catch(() => null)) ?? {};
  /** Slows down guessing: after five wrong words nobody can try for a quarter of an hour. */
  const guess = (word: unknown) => { const now = Date.now(); wrong = wrong.filter((t) => t > now - PAUSE); if (wrong.length >= TRIES) return 'wait'; if (typeof word === 'string' && word.length <= 200 && records.isPassword(word)) { wrong = []; return 'ok'; } wrong.push(now); return 'no'; };

  app.post('/api/login', async (c) => {
    const r = guess((await body(c)).password); if (r !== 'ok') { records.note(r === 'wait' ? 'login-blocked' : 'login-wrong'); return c.json({ error: r }, r === 'wait' ? 429 : 401); }
    const token = randomBytes(32).toString('base64url'), now = Date.now(); for (const [k, s] of sessions) if (now - s.last > IDLE) sessions.delete(k); sessions.set(id(token), { from: now, last: now });
    setCookie(c, COOKIE, token, { httpOnly: true, sameSite: 'Strict', path: '/' }); records.note('login'); return c.json({ ok: true });
  });
  app.post('/api/logout', (c) => { sessions.delete(id(getCookie(c, COOKIE) ?? '')); deleteCookie(c, COOKIE, { path: '/' }); return c.json({ ok: true }); });
  app.get('/api/me', (c) => c.json({ ok: true }));
  app.get('/api/stats', (c) => c.json(records.stats()));
  app.get('/api/people', (c) => c.json(records.people((c.req.query('q') ?? '').slice(0, 100))));
  app.get('/api/people/:id', (c) => { const p = records.person(c.req.param('id')); return p ? c.json(p) : c.json({ error: 'notfound' }, 404); });
  app.delete('/api/people/:id', (c) => { if (!records.removePerson(c.req.param('id'))) return c.json({ error: 'notfound' }, 404); records.note('delete-person'); return c.json({ ok: true }); });
  app.delete('/api/exams/:id', (c) => { if (!records.removeExam(c.req.param('id'))) return c.json({ error: 'notfound' }, 404); records.note('delete-exam'); return c.json({ ok: true }); });
  app.delete('/api/exams/:id/photos', (c) => { if (!records.removePhotos({ exam: c.req.param('id') })) return c.json({ error: 'notfound' }, 404); records.note('delete-photos'); return c.json({ ok: true }); });
  app.get('/api/files/:id', (c) => {
    const f = records.file(c.req.param('id')); if (!f) return c.json({ error: 'notfound' }, 404);
    const save = c.req.query('download') === '1'; if (save) records.note(`download-${f.kind}`);
    // The file name does not say whose it is.
    return c.body(new Uint8Array(f.data), 200, { 'Content-Type': f.type, 'Content-Disposition': `${save ? 'attachment' : 'inline'}; filename="Smart-Vision-AI-${f.date.slice(0, 10)}-${f.kind}.${f.kind === 'pdf' ? 'pdf' : 'jpg'}"` });
  });

  const shown = () => { const { pass, ...m } = mailSettings(records); return { mail: { ...m, hasPass: !!pass }, mailError: records.setting<string>('mailError') || '', events: records.events(), bytes: records.bytes() }; };
  /** An empty password keeps the stored one; it is never sent back to the page. */
  const readMail = (b: any): MailSettings | null => { const old = mailSettings(records), port = Number(b.port), user = String(b.user ?? '').trim().slice(0, 120), host = String(b.host ?? '').trim().toLowerCase(), to = String(b.to ?? '').trim();
    if ((to || b.on) && !isEmail(to) || !/^[a-z\d.-]{1,200}$/.test(host) || !Number.isInteger(port) || port < 1 || port > 65535) return null;
    // The stored password goes only to the server it was typed for.
    const pass = typeof b.pass === 'string' && b.pass ? b.pass.slice(0, 200) : old.host === host && old.user === user ? old.pass : ''; return { on: b.on === true, to, host, port, user, pass }; };
  app.get('/api/settings', (c) => c.json(shown()));
  app.put('/api/settings', async (c) => { const m = readMail(await body(c)); if (!m) return c.json({ error: 'bad' }, 400); records.set('mail', m); records.set('mailError', ''); records.note('settings'); return c.json(shown()); });
  app.post('/api/settings/test', async (c) => { const m = mailSettings(records); if (!m.to) return c.json({ error: 'bad' }, 400);
    try { await sendMail(m, 'Smart Vision AI: رسالة تجريبية', 'وصلت هذه الرسالة، فإشعارات لوحة التحكم تعمل.'); records.set('mailError', ''); return c.json({ ok: true }); } catch (e) { const code = (e as { code?: string }).code ?? 'error'; records.set('mailError', code); return c.json({ error: code }, 502); } });
  app.post('/api/password', async (c) => { const b = await body(c); if (!strongEnough(b.next)) return c.json({ error: 'weak' }, 400); const r = guess(b.now); if (r !== 'ok') return c.json({ error: r }, r === 'wait' ? 429 : 403);
    records.setPassword(b.next); sessions.clear(); records.note('password'); deleteCookie(c, COOKIE, { path: '/' }); return c.json({ ok: true }); });
  app.all('/api/*', (c) => c.json({ error: 'notfound' }, 404));
  app.use('*', serveStatic({ root: './admin/dist', onFound: (path, c) => c.header('Cache-Control', /[\\/]assets[\\/]/.test(path) ? 'private, max-age=604800' : 'no-store') }));
  app.get('*', serveStatic({ path: './admin/dist/index.html', onFound: (_, c) => c.header('Cache-Control', 'no-store') }));
  return app;
}
