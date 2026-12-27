import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { getConnInfo } from '@hono/node-server/conninfo';
import { bodyLimit } from 'hono/body-limit';
import { serveStatic } from '@hono/node-server/serve-static';
import { accounts } from './accounts.ts';
import { AI_PER_DAY, CONTACT, KEEP_DAYS, NAMES, PUBLIC, visitorOf } from './host.ts';
import { readKeep } from './keep.ts';
import { openRecords } from './records.ts';
import { AiError, aiReady, generate, speech } from './gemini.ts';
import { TASK_NAMES, analysePrompt, analyseSchema, assistantPrompt, decidePrompt, decideSchema, eyesPrompt, eyesSchema, prescriptionPrompt, prescriptionSchema } from './prompts.ts';

export const app = new Hono();
/** Null until the owner has set up the panel: then no check can be saved at all. */
export const records = await openRecords().catch((e) => { console.error(`Saved checks are off: ${e.message}`); return null; });
let onSaved = () => {};
export const whenSaved = (f: () => void) => { onSaved = f; };

/** Another site can point its own name at this computer (DNS rebinding), but it cannot pose as localhost or as a bare address. A hosted site answers to its own name only. */
const known = (host: string) => { const name = host.toLowerCase().replace(/:\d+$/, ''); if (PUBLIC) return NAMES.includes(name); return name === 'localhost' || /^\d{1,3}(\.\d{1,3}){3}$/.test(name) || /^\[[\da-f:.]+\]$/.test(name) || NAMES.includes(name); };

app.use('*', async (c, next) => {
  const host = c.req.header('host') ?? '';
  if (known(host)) await next(); else c.res = c.text('Unknown address', 421);
  if (c.req.path.startsWith('/api/')) c.header('Cache-Control', 'no-store');
  c.header('Cross-Origin-Opener-Policy', 'same-origin');
  c.header('Cross-Origin-Resource-Policy', 'same-origin');
  // Only for a public name: on this computer it would also force https on the plain local address.
  if (NAMES.includes(host.toLowerCase().replace(/:\d+$/, ''))) c.header('Strict-Transport-Security', 'max-age=31536000');
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('X-Frame-Options', 'DENY');
  c.header('Referrer-Policy', 'no-referrer');
  c.header('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
  // 'wasm-unsafe-eval' is needed by MediaPipe and Tesseract, both served from this origin. No inline script or style is allowed.
  c.header('Content-Security-Policy', "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self'; font-src 'self' data:; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; object-src 'none'; frame-src 'none'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
});

/** Requests of the last minute: a share for each visitor, a limit for all together, and a lower one that protects the AI quota. */
// On a host many phones of one mobile network share an address, so a visitor's share is larger there.
const PER_VISITOR = PUBLIC ? 60 : 15, ALL_AI = 30, ALL = 300, AI = /^\/api\/(chat|prescription|eyes|speak|examiner)$/;
let hits: { t: number; who: string; ai: boolean }[] = [], today = { day: '', n: 0 };
/** Behind a proxy (TRUST_PROXY=1) every visitor has the proxy's address, so the one it wrote down itself is used. */
const visitor = (c: any) => visitorOf((process.env.TRUST_PROXY === '1' && c.req.header('x-forwarded-for')?.split(',').at(-1)?.trim()) || (() => { try { return getConnInfo(c).remote.address; } catch { return ''; } })() || 'unknown');
const sameSite = (origin: string | undefined, host: string | undefined) => { try { const o = new URL(origin!); return o.host === host && (!PUBLIC || o.protocol === 'https:'); } catch { return false; } };
app.use('/api/*', async (c, next) => {
  if (c.req.method !== 'POST') return next();
  // Another website must not be able to spend the quota through the visitor's browser.
  if (!sameSite(c.req.header('origin'), c.req.header('host'))) return c.json({ error: 'origin' }, 403);
  if (!/^application\/json\b/i.test(c.req.header('content-type') ?? '')) return c.json({ error: 'bad' }, 415);
  const now = Date.now(), who = visitor(c), ai = AI.test(c.req.path);
  hits = hits.filter((h) => h.t > now - 60000);
  const day = new Date(now).toISOString().slice(0, 10); if (today.day !== day) today = { day, n: 0 };
  if (hits.length >= ALL || (ai && (hits.filter((h) => h.ai).length >= ALL_AI || today.n >= AI_PER_DAY)) || hits.filter((h) => h.who === who).length >= PER_VISITOR) return c.json({ error: 'quota' }, 429, { 'Retry-After': '60' });
  hits.push({ t: now, who, ai }); if (ai && aiReady()) today.n++;
  await next();
});

/** The page learns only whether to try later. The exact cause is written in the server's own window. */
const fail = (e: unknown) => { const code = e instanceof AiError ? e.code : 'network'; if (code === 'key') console.warn('AI key refused'); return { error: code === 'key' ? 'network' : code }; };
app.onError((e, c) => { if (e instanceof HTTPException) return c.json({ error: 'bad' }, e.status); console.error(e); return c.json({ error: 'network' }, 500); });
/** The first bytes of the file itself, because a name or a declared type can lie. */
const START: Record<string, RegExp> = { 'image/jpeg': /^\xff\xd8\xff/, 'image/png': /^\x89PNG\r\n\x1a\n/, 'image/webp': /^RIFF[\s\S]{4}WEBP/ };
const isPhoto = (type: string, base64: string) => !!START[type]?.test(Buffer.from(base64.slice(0, 32), 'base64').toString('latin1'));
/** The assistant is told not to name its supplier; this catches a slip. */
const NAMED = /gemini|google|deepmind|جيميناي|جيمناي|جوجل|غوغل|قوقل/i;
const about = { ar: 'أنا مساعد البصريات في Smart Vision AI. أستعين بخدمة ذكاء اصطناعي خارجية لكتابة الإجابات، ولا تكتب فيها بيانات شخصية.', fr: "Je suis l'assistant optique de Smart Vision AI. Un service d'IA externe m'aide à rédiger les réponses ; n'y écrivez aucune donnée personnelle." };

/** Services that no page uses while the check stays on the device. They answer only after EXAM_AI=1 in .env. */
for (const p of ['/api/eyes', '/api/speak', '/api/examiner']) app.use(p, async (c, next) => { if (process.env.EXAM_AI !== '1') return c.json({ error: 'notfound' }, 404); await next(); });

/** `accounts`: can an account be made from here? */
app.get('/api/status', (c) => c.json({ ai: aiReady(), accounts: open(c), hosted: PUBLIC, contact: CONTACT, days: KEEP_DAYS }));
const { user, open } = accounts(app, records, visitor);

/** Checks saved in the last hour, by visitor. A check takes 20 minutes, so real people never meet these limits; without them one program could fill the disk. */
let saved: { t: number; who: string }[] = []; const PER_DAY = 6, PER_HOUR = PUBLIC ? 100 : 20;

/** Saves the check in the account of this browser, with the agreement given before the camera was turned on. The answer holds only the word with which the person can take it back; nothing can be read here. */
app.post('/api/keep', bodyLimit({ maxSize: 14 * 1024 * 1024 }), async (c) => {
  if (!records) return c.json({ error: 'notfound' }, 404); const u = user(c); if (!u) return c.json({ error: 'account' }, 401);
  const now = Date.now(), who = visitor(c); saved = saved.filter((s) => s.t > now - 36e5);
  if (saved.filter((s) => s.who === who).length >= PER_HOUR || records.since(u.id, now - 864e5) >= PER_DAY) return c.json({ error: 'wait' }, 429, { 'Retry-After': '3600' });
  const b: any = await c.req.json().catch(() => null), x = readKeep(b); if (!x) return c.json({ error: 'bad' }, 400);
  const r = records.add(u.id, b.consent, x); if (typeof r === 'string') return c.json({ error: r }, r === 'full' ? 507 : 403);
  saved.push({ t: now, who }); onSaved(); return c.json(r);
});
app.post('/api/keep/undo', bodyLimit({ maxSize: 1024 }), async (c) => {
  if (!records) return c.json({ error: 'notfound' }, 404); const u = user(c); if (!u) return c.json({ error: 'account' }, 401);
  const b: any = await c.req.json().catch(() => null); if (typeof b?.undo !== 'string') return c.json({ error: 'bad' }, 400);
  // Already deleted by the owner is the same good news for the person.
  if (records.takeBack(u.id, b.undo)) records.note('taken-back'); return c.json({ ok: true });
});

app.post('/api/chat', bodyLimit({ maxSize: 64 * 1024 }), async (c) => {
  if (!aiReady()) return c.json({ error: 'network' }, 503);
  const b: any = await c.req.json().catch(() => null);
  if (b?.consent !== true) return c.json({ error: 'bad' }, 400);
  const lang = b.lang === 'fr' ? 'fr' : 'ar';
  const msgs = (Array.isArray(b?.messages) ? b.messages : []).slice(-10)
    .filter((m: any) => typeof m?.text === 'string' && m.text.trim())
    .map((m: any) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.text.slice(0, 1500) }] }));
  while (msgs[0]?.role === 'model') msgs.shift();
  if (msgs.at(-1)?.role !== 'user') return c.json({ error: 'bad' }, 400);
  try {
    const text = await generate({
      systemInstruction: { parts: [{ text: assistantPrompt(lang) }] },
      contents: msgs,
      generationConfig: { temperature: 0.3, maxOutputTokens: 2048 },
    });
    return c.json({ text: NAMED.test(text) ? about[lang] : text });
  } catch (e) { return c.json(fail(e), 502); }
});

app.post('/api/prescription', bodyLimit({ maxSize: 6 * 1024 * 1024 }), async (c) => {
  if (!aiReady()) return c.json({ error: 'network' }, 503);
  const b: any = await c.req.json().catch(() => null);
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(b?.image ?? '');
  if (b?.consent !== true || !m || !isPhoto(m[1], m[2])) return c.json({ error: 'bad' }, 400);
  try {
    const text = await generate({
      contents: [{ role: 'user', parts: [{ inlineData: { mimeType: m[1], data: m[2] } }, { text: prescriptionPrompt }] }],
      generationConfig: { temperature: 0, maxOutputTokens: 2048, responseMimeType: 'application/json', responseSchema: prescriptionSchema },
    });
    return c.json(JSON.parse(text));
  } catch (e) { return c.json(fail(e), 502); }
});
/**
 * Describes photos of the eyes. The page calls this only after the person ticked the separate consent. The requested
 * direction is not told to the AI, so that its reading is an independent check. Nothing is kept here.
 */
app.post('/api/eyes', bodyLimit({ maxSize: 4 * 1024 * 1024 }), async (c) => {
  if (!aiReady()) return c.json({ error: 'network' }, 503);
  const b: any = await c.req.json().catch(() => null);
  const list = (Array.isArray(b?.photos) ? b.photos : []).slice(0, 14).map((p: any) => ({ eye: p?.eye === 'l' ? 'LEFT' : 'RIGHT', m: /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(p?.url ?? '')?.[1] }));
  if (b?.consent !== true || !list.length || list.some((p: any) => !p.m || !isPhoto('image/jpeg', p.m))) return c.json({ error: 'bad' }, 400);
  try {
    const out = await generate({
      systemInstruction: { parts: [{ text: eyesPrompt }] },
      contents: [{ role: 'user', parts: list.flatMap((p: any, i: number) => [{ text: `Photo ${i + 1}: the person's ${p.eye} eye` }, { inlineData: { mimeType: 'image/jpeg', data: p.m } }]) }],
      generationConfig: { temperature: 0, maxOutputTokens: 2048, responseMimeType: 'application/json', responseSchema: eyesSchema },
    });
    return c.json(JSON.parse(out));
  } catch (e) { return c.json(fail(e), 502); }
});
/** Speech for an answer written by the AI. The fixed lines of the guide are recorded files. */
app.post('/api/speak', bodyLimit({ maxSize: 8 * 1024 }), async (c) => {
  if (!aiReady()) return c.json({ error: 'network' }, 503);
  const b: any = await c.req.json().catch(() => null);
  if (typeof b?.text !== 'string' || !b.text.trim()) return c.json({ error: 'bad' }, 400);
  try { return c.body(await speech(b.text.slice(0, 500), b.lang === 'fr' ? 'fr' : 'ar'), 200, { 'Content-Type': 'audio/wav' }); } catch (e) { return c.json(fail(e), 502); }
});
/** The examiner: chooses the next step of the check, or writes the analysis. Gets answers and measurements, never a picture. */
app.post('/api/examiner', bodyLimit({ maxSize: 48 * 1024 }), async (c) => {
  if (!aiReady()) return c.json({ error: 'network' }, 503);
  const b: any = await c.req.json().catch(() => null), lang = b?.lang === 'fr' ? 'fr' : 'ar';
  const options = (Array.isArray(b?.options) ? b.options : []).filter((o: any) => TASK_NAMES.includes(o)), analyse = b?.task === 'analyse';
  if (b?.consent !== true || typeof b?.case !== 'object' || !b.case || (!analyse && !options.length)) return c.json({ error: 'bad' }, 400);
  try {
    const out = await generate({
      systemInstruction: { parts: [{ text: analyse ? analysePrompt(lang) : decidePrompt(lang, options) }] },
      contents: [{ role: 'user', parts: [{ text: JSON.stringify(b.case) }] }],
      generationConfig: { temperature: 0.2, maxOutputTokens: analyse ? 4096 : 1024, responseMimeType: 'application/json', responseSchema: analyse ? analyseSchema : decideSchema(options) },
    });
    return c.json(JSON.parse(out));
  } catch (e) { return c.json(fail(e), 502); }
});
app.all('/api/*', (c) => c.json({ error: 'notfound' }, 404));

const cache = (path: string, c: any) =>
  // The page itself is never stored, so that a restored tab cannot show an older version of the site.
  c.header('Cache-Control', /[\\/](assets|vendor|models)[\\/]/.test(path) ? 'public, max-age=604800' : /index\.html$/.test(path) ? 'no-store' : 'no-cache');
app.use('*', serveStatic({ root: './dist', precompressed: true, onFound: cache }));
// A tab opened before the last build asks for a part that is gone: it opens the current site instead.
app.get('/assets/*', (c) => c.req.path.endsWith('.js') ? c.body("const k='sv.reload',t=+sessionStorage[k]||0;if(Date.now()-t>10000){sessionStorage[k]=Date.now();location.reload()}export default ()=>null;", 200, { 'Content-Type': 'text/javascript', 'Cache-Control': 'no-store' }) : c.notFound());
app.get('*', serveStatic({ path: './dist/index.html', onFound: cache }));
