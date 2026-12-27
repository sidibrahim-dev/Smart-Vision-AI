/**
 * The accounts of the visitors: a full name, a WhatsApp number, age and sex; nothing to confirm and nothing to sign in with. Neither is
 * proved, so an account is never found again by typing them: whoever types somebody else's number gets a new, empty account.
 * Only the browser that made an account reaches it, for some hours. Because anybody can make one, that works only on this
 * computer and in the owner's own network; a hosted site opens it only after PUBLIC_CHECK=1 (see host.ts).
 * Without an account, and an agreement given for this very check, the face model is not handed out and nothing can be saved:
 * the server decides this, not the page. The owner's panel is a different app with its own password; an account opens nothing there.
 */
import type { Context, Hono, Next } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { readPerson } from '../src/lib/person.ts';
import { TERMS } from '../src/lib/terms.ts';
import { CHECK, KEEP_DAYS, PUBLIC } from './host.ts';
import { isLocal } from './local.ts';
import type { Records } from './records.ts';

const COOKIE = 'sv_user', HOUR = 36e5;
/** New accounts in one hour, so that nobody on the Wi-Fi can fill the list. */
const MAX = { visitor: PUBLIC ? 150 : 20, all: PUBLIC ? 500 : 100 };
/** The text that was agreed to, with the time limit it named. */
const AGREED = KEEP_DAYS ? `${TERMS}/${KEEP_DAYS}d` : TERMS;

export function accounts(app: Hono, records: Records | null, visitor: (c: Context) => string) {
  let made: { at: number; by: string }[] = [];
  const mayMake = (by: string) => { made = made.filter((x) => x.at > Date.now() - HOUR); if (made.length >= MAX.all || made.filter((x) => x.by === by).length >= MAX.visitor) return false; made.push({ at: Date.now(), by }); return true; };
  const open = (c: Context) => !!records && (PUBLIC ? CHECK : process.env.TRUST_PROXY !== '1' && isLocal(visitor(c)));
  const user = (c: Context) => (open(c) ? records!.whoIs(getCookie(c, COOKIE) ?? '') : null);
  const body = async (c: Context): Promise<any> => (await c.req.json().catch(() => null)) ?? {};

  app.use('/api/account/*', bodyLimit({ maxSize: 4096 }), async (c, next) => { if (!open(c)) return c.json({ error: 'closed' }, 503); await next(); });
  app.get('/api/account', (c) => { const u = user(c); return c.json(u ? { name: u.name, phone: u.phone, age: u.age, sex: u.sex, exams: records!.examsOf(u.id) } : { name: null }); });
  /**
   * Everything the page before the check sends, in one step: who it is for, and the agreement. The same name and number in the same
   * browser are the same account; anything else is another person and gets an own one.
   */
  app.post('/api/account/start', async (c) => {
    const b = await body(c), s = (x: unknown) => (typeof x === 'string' ? x : ''), { person, bad } = readPerson({ name: s(b.name), phone: s(b.phone), age: s(b.age), sex: b.sex }); if (!person) return c.json({ error: bad[0] }, 400);
    if (b.agree !== true || b.terms !== TERMS) return c.json({ error: 'refused' }, 400);
    const me = user(c); let id = me?.id;
    if (id && me!.name === person.name && me!.phone === person.phone) records!.setPerson(id, person);
    else {
      if (!mayMake(visitor(c))) return c.json({ error: 'wait' }, 429);
      records!.endSession(getCookie(c, COOKIE) ?? ''); id = records!.addAccount(person); records!.note('account');
      setCookie(c, COOKIE, records!.startSession(id), { httpOnly: true, sameSite: 'Strict', path: '/', secure: PUBLIC || new URL(c.req.url).protocol === 'https:' });
    }
    return c.json({ consent: records!.addConsent(id, AGREED) });
  });
  /** This browser lets go of the account, for the next person. */
  app.post('/api/account/leave', (c) => { records!.endSession(getCookie(c, COOKIE) ?? ''); deleteCookie(c, COOKIE, { path: '/' }); return c.json({ ok: true }); });

  /** From here on only for the browser that holds the account. */
  const own = async (c: Context, next: Next) => { if (!user(c)) return c.json({ error: 'account' }, 401); await next(); };
  app.use('/api/account/delete', own);
  app.post('/api/account/delete', async (c) => {
    const b = await body(c), u = user(c)!; if (b.what !== 'photos' && b.what !== 'account') return c.json({ error: 'bad' }, 400);
    if (b.what === 'photos') { records!.removePhotos({ person: u.id }); records!.note('own-photos'); return c.json({ ok: true }); }
    records!.removePerson(u.id); records!.note('own-account'); deleteCookie(c, COOKIE, { path: '/' }); return c.json({ ok: true });
  });

  /** The model that finds the face, without which no check can run, goes only to someone who has an account and agreed. */
  app.use('*', async (c, next) => {
    let path = c.req.path; try { path = decodeURIComponent(path); } catch { /* stays as it is */ }
    if (!/models/i.test(path)) return next();
    const u = user(c); if (!u || !records!.hasConsent(u.id)) return c.json({ error: u ? 'consent' : 'account' }, u ? 403 : 401, { 'Cache-Control': 'no-store' });
    await next(); c.header('Cache-Control', 'private, no-store');
  });
  return { user, open };
}
