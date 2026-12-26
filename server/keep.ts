/** Checks everything a visitor sends to be saved. Whatever is not exactly as expected is refused, not repaired. */
import { isReport } from './pdf.ts';
import type { NewExam, Part } from './records.ts';

export const isEmail = (s: unknown): s is string => typeof s === 'string' && s.length <= 120 && /^[^\s@<>"',;:\\]+@[a-z\d-]+(\.[a-z\d-]+)+$/i.test(s);
const text = (x: unknown, max: number) => (typeof x === 'string' ? x.replace(/[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '').slice(0, max) : '');
const bytes = (x: unknown, head: string, first: RegExp, max: number) => { if (typeof x !== 'string' || !x.startsWith(head) || !/^[A-Za-z0-9+/]+={0,2}$/.test(x.slice(head.length))) return null; const b = Buffer.from(x.slice(head.length), 'base64'); return b.length <= max && first.test(b.subarray(0, 8).toString('latin1')) ? b : null; };

export function readKeep(b: any, now = Date.now()): NewExam | null {
  if (typeof b?.consent !== 'string') return null;
  const at = typeof b.date === 'string' && /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(b.date) ? Date.parse(b.date) : NaN;
  if (!(at <= now + 6e5 && at > now - 3 * 864e5) || !['urgent', 'visit', 'routine'].includes(b.level) || typeof b.complete !== 'boolean' || !Array.isArray(b.results) || b.results.length > 40) return null;
  const results: Part[] = b.results.map((s: any) => ({ title: text(s?.title, 200), lines: (Array.isArray(s?.lines) ? s.lines : []).slice(0, 80).map((l: any) => ({ label: text(l?.label, 400), value: text(l?.value, 1500) })) }));
  const files: NewExam['files'] = [];
  for (const kind of ['face', 'right', 'left'] as const) {
    if (b[kind] === undefined) continue;
    const data = bytes(b[kind], 'data:image/jpeg;base64,', /^\xff\xd8\xff/, 1024 * 1024); if (!data) return null; files.push({ kind, type: 'image/jpeg', data });
  }
  const pdf = bytes(b.pdf, 'data:application/pdf;base64,', /^%PDF-/, 8 * 1024 * 1024); if (!pdf || !isReport(pdf)) return null;
  files.push({ kind: 'pdf', type: 'application/pdf', data: pdf });
  return { date: new Date(at).toISOString(), lang: b.lang === 'fr' ? 'fr' : 'ar', level: b.level, complete: b.complete, results, files };
}
