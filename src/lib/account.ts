import { useEffect, useState } from 'react';
import type { Person } from './person';
import { claim, clearResults, loadKept } from './results';

export interface Account extends Person { exams: { date: string; photos: boolean }[] }
/** undefined: not known yet; null: this browser has no account. The server decides; this only chooses which page to show. */
let now: Account | null | undefined, asking: Promise<void> | null = null;
const views = new Set<() => void>(), show = (a: Account | null) => { now = a; views.forEach((f) => f()); };

export class Refused extends Error { readonly code: string; constructor(code: string) { super(code); this.code = code; } }
export async function send<T = { ok: true }>(path: string, body: object): Promise<T> {
  let r: Response; try { r = await fetch(`/api/account/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); } catch { throw new Refused('network'); }
  const j = await r.json().catch(() => ({})); if (r.ok) return j as T;
  if (j.error === 'account') leave(); throw new Refused(r.status === 429 ? 'wait' : j.error ?? 'network');
}
/** Without an account a saved report leaves this tab too; one that could not be saved stays until another person comes. */
export const refresh = () => (asking ??= fetch('/api/account').then(async (r) => { const j = await r.json(); if (r.ok && j.name) { claim(`${j.name} ${j.phone}`); show(j); } else { if (r.ok && loadKept()) clearResults(); show(null); } }).catch(() => show(null)).finally(() => { asking = null; }));
/** The report in this tab belongs to the person who just left; the next one must not find it. */
export const leave = () => { clearResults(); show(null); };
export function useAccount() {
  const [, turn] = useState(0);
  useEffect(() => { const f = () => turn((n) => n + 1); views.add(f); if (now === undefined) void refresh(); return () => { views.delete(f); }; }, []);
  return now;
}
