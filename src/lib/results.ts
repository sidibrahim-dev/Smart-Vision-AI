/**
 * Health data (report, photos of the eyes, results) lives only as long as this tab: the next person who opens the
 * browser finds nothing. Whoever wants to keep the report saves the PDF.
 */
function store<T>(key: string, value?: T): T | null {
  try {
    if (value === null) { sessionStorage.removeItem(key); return null; }
    if (value !== undefined) { sessionStorage.setItem(key, JSON.stringify(value)); return value; }
    return JSON.parse(sessionStorage.getItem(key) ?? 'null');
  } catch { return null; }
}
const KEYS = ['sv.exam', 'sv.photos', 'sv.results', 'sv.face', 'sv.kept', 'sv.owner'];
// Versions up to 0.3 kept these in the browser for good. They move to this tab once and leave nothing behind.
try { for (const k of KEYS) { const old = localStorage.getItem(k); if (old !== null) { if (sessionStorage.getItem(k) === null) sessionStorage.setItem(k, old); localStorage.removeItem(k); } } } catch { /* storage is switched off */ }
import type { ExamReport } from './exam';
import type { Photo } from './photos';
export type TestId = 'acuity' | 'color' | 'astig' | 'amsler' | 'near' | 'contrast';
export interface AcuityEye { level: number | null; floor: boolean }
export type Pair<T> = { od: T; os: T };
export interface Results {
  acuity?: { date: string; distance: number; eyes: Pair<AcuityEye>; refer: boolean };
  near?: { date: string; distance: number; eyes: Pair<AcuityEye>; refer: boolean };
  contrast?: { date: string; eyes: Pair<number | null>; refer: boolean };
  color?: { date: string; correct: number; total: number; verdict: 'invalid' | 'clear' | 'refer' };
  astig?: { date: string; eyes: Pair<number | null> };
  amsler?: { date: string; eyes: Pair<boolean> };
}
export const loadResults = (): Results => store<Results>('sv.results') ?? {};
export const saveResult = <K extends TestId>(k: K, v: Results[K]) => store('sv.results', { ...loadResults(), [k]: v });
export const clearResults = () => { for (const k of KEYS) store(k, null); };
/** Did a finished screen test itself advise a visit? */
export const refers = (r: Results) => !!(r.acuity?.refer || r.near?.refer || r.contrast?.refer || r.color?.verdict === 'refer' || (r.astig && (r.astig.eyes.od !== null || r.astig.eyes.os !== null)) || (r.amsler && (r.amsler.eyes.od || r.amsler.eyes.os)));
/** Only results made during or after this check belong in its report; an older one must not pass for a new measurement. */
export const resultsOf = (e: ExamReport, all: Results): Results => (e.tests ? (Object.fromEntries(Object.entries(all).filter(([, v]) => v && v.date >= e.date)) as Results) : all);
/** Photos of the eyes, in this tab only. */
export const loadPhotos = () => store<Photo[]>('sv.photos') ?? [];
export const savePhotos = (p: Photo[]) => store('sv.photos', p.length ? p : null);
/** One picture of the face, for the person's file. */
export const loadFace = () => store<string>('sv.face');
export const saveFace = (url: string | null) => store('sv.face', url);
/** Whose report this tab holds. Somebody else who signs in here must not find it. */
export const claim = (who: string) => { let h = 5381; for (const c of who) h = (Math.imul(h, 33) ^ c.codePointAt(0)!) >>> 0; const mark = h.toString(36); if (store<string>('sv.owner') !== mark) { clearResults(); store('sv.owner', mark); } }; // a short mark, never the name or number itself
/** The word that takes the saved copy back; empty once that was done. */
export const loadKept = () => store<{ date: string; undo: string }>('sv.kept');
export const saveKept = (k: { date: string; undo: string } | null) => store('sv.kept', k);
export const loadExam = () => store<ExamReport>('sv.exam');
export const saveExam = (r: ExamReport | null) => store('sv.exam', r);
