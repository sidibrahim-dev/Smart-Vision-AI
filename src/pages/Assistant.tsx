import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { SendHorizontal, TriangleAlert } from 'lucide-react';
import { useI18n } from '../i18n';
import { useAi } from '../App';
import { Page } from '../components/ui';
import { isUrgent, localAnswer } from '../lib/knowledge';

interface Msg { role: 'user' | 'assistant'; text: string; from?: 'ai' | 'local'; urgent?: boolean; note?: string }
type Code = 'quota' | 'network' | 'blocked';

/** Plain text with "- " / "* " bullets and **bold** only; model output is never treated as HTML. */
const Text = ({ s }: { s: string }) => <>{s.split('\n').map((l, i) => <p key={i} className={/^\s*[•*-]\s/.test(l) ? 'ps-4' : l.trim() ? '' : 'h-2'} dir="auto">{l.replace(/^\s*[*-]\s+/, '• ').split(/\*\*(.+?)\*\*/).map((x, j) => (j % 2 ? <strong key={j}>{x}</strong> : x))}</p>)}</>;

export default function Assistant() {
  const { t, lang } = useI18n(), c = t.chat, ai = useAi(), { state } = useLocation();
  const [msgs, setMsgs] = useState<Msg[]>([]), [q, setQ] = useState<string>(state?.draft ?? ''), [busy, setBusy] = useState(false);
  /** A question that waits for the person's yes, because answering it means sending it to another company. */
  const [held, setHeld] = useState(''), [agreed, setAgreed] = useState(false), end = useRef<HTMLDivElement>(null), go = useNavigate();
  useEffect(() => { if (state?.draft) go('.', { replace: true, state: null }); }, [state, go]); // the report's text does not stay in the history
  useEffect(() => { if (msgs.length) end.current?.scrollIntoView({ block: 'end' }); }, [msgs, busy, held]);

  async function ask(text: string, send = agreed) {
    text = text.trim();
    if (!text || busy) return;
    if (ai && !send && !isUrgent(text)) { setQ(''); return setHeld(text); }
    setHeld('');
    const urgent = isUrgent(text), history: Msg[] = [...msgs, { role: 'user', text }];
    setMsgs(history); setQ('');
    const local = (note?: string) => setMsgs([...history, { role: 'assistant', from: 'local', urgent, note, text: localAnswer(text, lang) ?? (urgent ? '' : c.unknown) }]);
    if (!ai || !send) return local();
    setBusy(true);
    try {
      const r = await fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ consent: true, lang, messages: history.map(({ role, text }) => ({ role, text })) }) });
      const j = await r.json();
      if (r.ok && j.text) setMsgs([...history, { role: 'assistant', from: 'ai', urgent, text: j.text }]);
      else local(c.err[j.error as Code] ?? c.err.network);
    } catch { local(c.err.network); } finally { setBusy(false); }
  }
  return (
    <Page title={c.title} lead={c.lead}>
      <div aria-live="polite" className="space-y-5">
        {msgs.length === 0 && <ul className="border-t border-line">{c.suggestions.map((s) => <li key={s} className="border-b border-line"><button className="w-full py-3.5 text-start hover:text-gold-ink" onClick={() => ask(s)}>{s}</button></li>)}</ul>}
        {msgs.map((m, i) => m.role === 'user' ? <div key={i} className="ms-auto w-fit max-w-[85%] rounded-2xl rounded-ee-sm bg-navy text-white px-4 py-2.5 whitespace-pre-wrap" dir="auto">{m.text}</div> : (
          <div key={i} className="max-w-[92%]" data-testid="answer">
            {m.urgent && <div role="alert" className="mb-3 rounded-xl bg-red-50 border border-red-200 p-4 text-red-900"><p className="flex items-center gap-2 font-semibold"><TriangleAlert className="size-5" aria-hidden />{c.urgentTitle}</p><p className="mt-1">{c.urgent}</p></div>}
            {m.note && <p className="mb-1 text-sm text-gold-ink">{m.note}</p>}
            {m.text && <><Text s={m.text} /><p className="mt-1 text-xs text-muted">{m.from === 'ai' ? c.aiTag : c.localTag}</p></>}
          </div>))}
        {held && <div role="alertdialog" aria-label={c.askTitle} data-testid="consent" className="rounded-xl bg-mist p-5"><p className="whitespace-pre-wrap text-navy" dir="auto">{held}</p><p className="mt-3 font-medium text-navy">{c.askTitle}</p><p className="mt-1 text-sm">{c.aiNote}</p>
          <div className="mt-4 flex flex-wrap gap-3"><button className="btn-main" onClick={() => { setAgreed(true); void ask(held, true); }}>{c.agree}</button><button className="btn-line" onClick={() => { const h = held; setHeld(''); setQ(''); setMsgs([...msgs, { role: 'user', text: h }, { role: 'assistant', from: 'local', text: localAnswer(h, lang) ?? c.unknown }]); }}>{c.refuse}</button></div></div>}
        {busy && <p className="text-muted">{c.thinking}</p>}
      </div>
      <div ref={end} className="h-4 scroll-mb-40" />
      <form className="mt-4 flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); void ask(q); }}>
        <textarea value={q} onChange={(e) => setQ(e.target.value)} maxLength={1500} rows={Math.min(6, Math.max(2, q.split('\n').length))} aria-label={c.placeholder} placeholder={c.placeholder} dir="auto" className="flex-1 resize-none rounded-xl border border-line p-3 focus:border-navy focus:outline-none focus:ring-2 focus:ring-gold/40" onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void ask(q); } }} />
        <button className="btn-main px-4!" disabled={!q.trim() || busy} aria-label={c.send}><SendHorizontal className="size-5 rtl:-scale-x-100" aria-hidden /></button>
      </form>
      <div className="mt-3 flex justify-between gap-4 text-sm text-muted"><p>{ai === null ? '' : ai ? c.aiNote : c.localNote}</p>{msgs.length > 0 && <button className="link shrink-0" onClick={() => setMsgs([])}>{c.clear}</button>}</div>
    </Page>
  );
}
