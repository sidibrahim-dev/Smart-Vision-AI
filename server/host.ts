/**
 * Hosting. Without PUBLIC=1 the site is the owner's own, on this computer and its network, exactly as before.
 * With it the site stands behind an https server on a rented computer. Two things then stay off until the owner says so,
 * because they need a permission that no program can give: the check itself (PUBLIC_CHECK=1: pictures of faces are kept)
 * and the outside AI service (PUBLIC_AI=1: its terms). Everything else works from the first day.
 */
import { isLocal } from './local.ts';
const on = (k: string) => process.env[k] === '1', days = (k: string, otherwise: number) => { const n = Number(process.env[k]); return Number.isInteger(n) && n > 0 && n <= 3650 ? n : otherwise; };
export const PUBLIC = on('PUBLIC'), CHECK = PUBLIC && on('PUBLIC_CHECK'), AI_ALLOWED = !PUBLIC || on('PUBLIC_AI');
export const NAMES = (process.env.HOSTS ?? '').toLowerCase().split(',').map((x) => x.trim()).filter(Boolean);
/** Shown next to the agreement: whom to ask for a deletion once the browser has forgotten the account. */
export const CONTACT = (process.env.CONTACT ?? '').trim().slice(0, 120);
/** On a host: checks are deleted by themselves after this many days, and a daily copy of the database is kept for a week. */
export const KEEP_DAYS = PUBLIC ? days('KEEP_DAYS', 365) : 0, BACKUP_DAYS = PUBLIC ? days('BACKUP_DAYS', 7) : 0;
export const AI_PER_DAY = days('AI_PER_DAY', 1000);

/** What is missing before a hosted site may start. Empty: nothing. */
export function missing(ready: { records: boolean; password: boolean }): string[] {
  if (!PUBLIC) return [];
  return [
    !NAMES.length && 'HOSTS: the name of the site, for example HOSTS=vision.example.com',
    process.env.TRUST_PROXY !== '1' && 'TRUST_PROXY=1: the https server in front of the site',
    !ready.records && 'DATA_KEY and the database: run scripts/ready.mjs',
    ready.records && !ready.password && 'the password of the panel: run scripts/admin.mjs',
    CHECK && !CONTACT && 'CONTACT: a number or an address where people can ask for a deletion',
  ].filter((x): x is string => !!x);
}
/** One visitor: an address, or for IPv6 the whole home network, which has countless addresses. */
export const visitorOf = (ip: string) => { const a = ip.replace(/^::ffff:(?=\d+\.)/i, ''); if (!a.includes(':') || isLocal(a)) return a; const [head, tail = ''] = a.toLowerCase().split('::'), h = head.split(':').filter(Boolean), t = tail.split(':').filter(Boolean); return a.includes('::') ? [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t].slice(0, 4).join(':') : h.slice(0, 4).join(':'); };
