import { useEffect, useRef, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useI18n } from '../i18n';
import { advice, type ExamReport } from '../lib/exam';
import { loadFace, loadKept, refers, resultsOf, saveKept, type Results } from '../lib/results';
import type { Photo } from '../lib/photos';
import type { Section } from './reportModel';
import { reportPdf } from './reportPdf';

const asUrl = (b: Blob) => new Promise<string>((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result as string); f.onerror = no; f.readAsDataURL(b); });
const post = (path: string, body: object) => fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

/** Saves the check in the person's file, as agreed before the camera was turned on. It can be taken back right here. */
export function Keep({ data, photos, all, sections }: { data: ExamReport; photos: Photo[]; all: Results; sections: Section[] }) {
  const { t, lang } = useI18n(), k = t.exam.report.keep, me = data.person!, [face] = useState(loadFace), begun = useRef(false);
  const [kept, setKept] = useState(() => { const x = loadKept(); return x?.date === data.date ? x : null; }), [state, setState] = useState<'busy' | 'failed' | 'account' | ''>(kept ? '' : 'busy');
  const eye = (e: 'r' | 'l') => (photos.find((p) => p.eye === e && p.pose === 'center') ?? photos.find((p) => p.eye === e && p.pose !== 'closed'))?.url;
  const pictures = [['face', face], ['right', eye('r')], ['left', eye('l')]] as const;
  async function send() {
    setState('busy');
    try {
      const pdf = await asUrl(new Blob([await reportPdf(t, sections, me.name)], { type: 'application/pdf' }));
      const results = sections.map((s) => ({ title: s.title, lines: s.blocks.flatMap((b) => (b.kind === 'rows' ? b.rows.map((x) => ({ label: x.label, value: x.value })) : b.kind === 'text' ? [{ label: '', value: b.text }] : b.kind === 'list' ? b.items.map((x) => ({ label: '', value: x })) : [])) })).filter((s) => s.lines.length);
      const r = await post('/api/keep', { consent: data.consent, date: data.date, lang, level: advice(data, refers(resultsOf(data, all))), complete: data.complete, results, ...Object.fromEntries(pictures.filter((x) => x[1])), pdf });
      if (!r.ok) return setState(r.status === 401 ? 'account' : 'failed');
      const x = { date: data.date, undo: ((await r.json()) as { undo: string }).undo }; saveKept(x); setKept(x); setState('');
    } catch { setState('failed'); }
  }
  useEffect(() => { if (!kept && !begun.current) { begun.current = true; void send(); } }, []);
  async function takeBack() { setState('busy'); const r = await post('/api/keep/undo', { undo: kept!.undo }).catch(() => null); if (r?.ok) { const x = { date: data.date, undo: '' }; saveKept(x); setKept(x); setState(''); } else setState(r?.status === 401 ? 'account' : 'failed'); }

  const gone = kept?.undo === '';
  return (
    <section className="mt-10 rounded-xl border border-line p-5 print:hidden" data-testid="keep" data-state={state || (gone ? 'removed' : 'kept')}>
      <h2 className="flex items-center gap-2"><ShieldCheck className="size-6 shrink-0 text-gold-ink" aria-hidden />{gone ? k.removed : kept ? k.done : k.title}</h2>
      {state === 'busy' && <p role="status" className="mt-3">{k.busy}</p>}
      {(state === 'failed' || state === 'account') && <p role="alert" className="mt-3 text-red-700">{k[state]}</p>}
      {kept && !gone && <><p className="mt-3">{k.doneText}</p><ul className="mt-4 grid grid-cols-3 gap-3 max-w-lg">{pictures.map(([id, url]) => <li key={id}>{url ? <img src={url} alt={k.pictures[id]} className={`w-full aspect-[4/3] rounded-lg bg-mist ${id === 'face' ? 'object-contain' : 'object-cover'}`} /> : <p className="grid place-items-center aspect-[4/3] rounded-lg bg-mist p-2 text-center text-sm text-muted">{k.noPicture}</p>}<p className="mt-1 text-sm">{k.pictures[id]}</p></li>)}</ul>
        <button className="btn-line mt-4" disabled={state === 'busy'} onClick={takeBack}>{k.takeBack}</button></>}
      {!kept && state === 'failed' && <button className="btn-main mt-4" onClick={send}>{k.again}</button>}
    </section>
  );
}
