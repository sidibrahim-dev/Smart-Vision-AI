import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Download, FileText, Mail, MessageCircle, Minus, Printer, Share2, TriangleAlert } from 'lucide-react';
import { useI18n } from '../i18n';
import { QUESTIONS, type ExamReport, type Question } from '../lib/exam';
import { loadPhotos, loadResults, resultsOf, clearResults, saveExam } from '../lib/results';
import { reportModel, type Block, type Section } from './reportModel';
import { reportPdf } from './reportPdf';
import { summary } from './summary';
import { Logo } from './Logo';
import { Keep } from './Keep';
import { canShare, mailLink, onPhone, save, shareFile, whatsappLink } from '../lib/share';
import { Page } from './ui';

export function Report({ data: given }: { data: ExamReport }) {
  const [data, setData] = useState(given);
  /** Speech can be misheard, so every answer can be put right here; the advice follows. */
  const correct = (q: Question) => { const next = { ...data, answers: { ...data.answers, [q]: !data.answers[q] } }; saveExam(next); setData(next); };
  const { t, lang } = useI18n(), e = t.exam, r = e.report, go = useNavigate();
  const [all] = useState(loadResults), [photos] = useState(loadPhotos), [pdf, setPdf] = useState<{ file: File; url: string } | null>(null), [failed, setFailed] = useState(false), [told, setTold] = useState('');
  /** Password of the file, if the person wants one. It is never stored. */
  const [word, setWord] = useState(''), [lock, setLock] = useState(''), strong = /^[\x21-\x7e]{8,60}$/.test(word); // PDF readers do not agree on other letters
  const sections = useMemo(() => reportModel(t, lang, data, all, photos), [t, lang, data, all, photos]), missed = data.steps.filter((s) => s.status !== 'seen'), top = data.person ? 2 : 1;

  // The file is made as soon as the report opens: a phone shares only right after the press, not after a wait.
  useEffect(() => {
    let old = false, url = ''; setPdf(null); setFailed(false); setTold('');
    reportPdf(t, sections, data.person?.name, lock).then((b) => { if (old) return; const file = new File([b], `Smart-Vision-AI-${data.date.slice(0, 10)}-${lang}.pdf`, { type: 'application/pdf' }); setPdf({ file, url: (url = URL.createObjectURL(file)) }); }).catch((x) => { if (import.meta.env.DEV) console.error(x); if (!old) setFailed(true); });
    return () => { old = true; if (url) setTimeout(() => URL.revokeObjectURL(url), 60000); };
  }, [t, lang, data, sections, lock]);
  const share = async () => { setTold(r.shareSheet); const how = await shareFile(pdf!.file); if (how === 'failed') save(pdf!.file, pdf!.url); setTold(how === 'failed' ? r.shareFail : ''); };
  /** On a phone the share sheet attaches the file. A computer opens the app and the person attaches the downloaded file. */
  const sendBy = (link: string) => { if (onPhone() && canShare(pdf!.file)) return share(); save(pdf!.file, pdf!.url); setTold(r.attach); if (link.startsWith('mailto:')) location.href = link; else open(link, '_blank', 'noopener'); };

  const block = (b: Block, i: number) => {
    if (b.kind === 'text') return <p key={i} data-testid={b.tone === 'partial' ? 'partial' : undefined} className={b.tone === 'note' ? 'notice mt-4' : `mt-2 ${b.tone ? 'font-medium' : ''}`}>{b.text}</p>;
    if (b.kind === 'list') return <ul key={i} className="mt-2 list-disc ps-5 space-y-2">{b.items.map((x) => <li key={x}>{x}</li>)}</ul>;
    if (b.kind === 'photos') return <div key={i} className="mt-4"><ul className="grid grid-cols-2 sm:grid-cols-3 gap-4" data-testid="photos">{b.photos.map((p) => <li key={p.caption} className="break-inside-avoid"><img src={p.url} alt={p.caption} className="w-full aspect-[20/13] object-cover rounded-lg bg-mist" /><p className="mt-1 font-medium text-navy">{p.caption}</p><p className="text-sm text-muted">{p.detail}</p></li>)}</ul><p className="mt-2 text-sm text-muted">{r.photos}</p></div>;
    return <ul key={i} className="divide-y divide-line border-y border-line" data-testid={b.id}>{b.rows.map((x) => <li key={x.id} data-row={x.id} className="py-3 flex gap-3 break-inside-avoid">
      {x.state && (x.state === 'ok' ? <Check className="size-5 shrink-0 mt-1 text-emerald-700" aria-hidden /> : <Minus className="size-5 shrink-0 mt-1 text-gold-ink" aria-hidden />)}
      <div className="flex-1 flex flex-wrap justify-between gap-x-6"><span>{x.label}</span><span className="text-navy font-medium">{x.value}
        {x.fix && <button className="link ms-3 text-sm print:hidden" aria-label={`${e.correct}: ${x.label}`} onClick={() => correct(x.fix!)}>{e.correct}</button>}</span></div></li>)}</ul>;
  };
  const section = (s: Section) => s.card
    ? <section key={s.id} className="mb-6 rounded-xl border-s-4 border-gold bg-mist p-5" data-testid="person"><h2>{s.title}</h2><dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-3">{s.blocks.flatMap((b) => (b.kind === 'rows' ? b.rows : [])).map((x) => <div key={x.id} data-row={x.id} className={x.id === 'name' || x.id === 'date' ? 'col-span-2 sm:col-span-1' : ''}><dt className="text-sm text-muted">{x.label}</dt><dd className="font-medium text-navy break-words">{x.value}</dd></div>)}</dl></section>
    : s.level
    ? <div key={s.id} className={`rounded-xl p-5 ${s.level === 'urgent' ? 'bg-red-50 border border-red-200 text-red-900' : s.level === 'visit' ? 'bg-gold/15' : 'bg-mist'}`} data-testid="advice" data-level={s.level}>
      <h2 className={`flex items-center gap-2 ${s.level === 'urgent' ? 'text-red-900!' : ''}`}>{s.level === 'urgent' && <TriangleAlert className="size-5" aria-hidden />}{s.title}</h2>{s.blocks.map(block)}</div>
    : <section key={s.id ?? s.title} className="mt-10" data-testid={s.id && `part-${s.id}`}><h2>{s.title}</h2><div className="mt-3">{s.blocks.map(block)}</div></section>;
  return (
    <Page title={r.title} lead={r.preliminary}>
      <div className="hidden print:block mb-6"><Logo /></div>
      {sections.slice(0, top).map(section)}
      <div className="mt-6 print:hidden" data-testid="save">
        <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap">
          <button className="btn-main col-span-2 sm:flex-1 whitespace-nowrap" disabled={!pdf} onClick={() => save(pdf!.file, pdf!.url)}><Download className="size-5" aria-hidden />{pdf || failed ? r.pdf : r.making}</button>
          <a className={`btn-line ${pdf ? '' : 'pointer-events-none opacity-45'}`} aria-disabled={!pdf} href={pdf?.url} target="_blank" rel="noreferrer"><FileText className="size-5" aria-hidden />{r.openFile}</a>
          {pdf && canShare(pdf.file) && <button className="btn-line" onClick={share}><Share2 className="size-5" aria-hidden />{r.share}</button>}
          <button className="btn-line" disabled={!pdf} onClick={() => sendBy(whatsappLink(r.message))}><MessageCircle className="size-5" aria-hidden />{r.whatsapp}</button>
          <button className="btn-line" disabled={!pdf} onClick={() => sendBy(mailLink(r.title, r.message))}><Mail className="size-5" aria-hidden />{r.email}</button>
        </div>
        {told && <p role="status" className="mt-3 font-medium text-navy" data-testid="told">{told}</p>}
        <p className="mt-3 text-sm text-muted">{r.shareNote}</p>
        <details className="mt-3 rounded-xl bg-mist px-4 py-3" data-testid="lock"><summary className="cursor-pointer min-h-8 font-medium text-navy">{lock ? r.locked : r.lock}</summary>
          <form className="mt-3 flex flex-wrap items-end gap-3" onSubmit={(x) => { x.preventDefault(); if (strong) { setLock(word); setWord(''); } }}>
            <label className="flex-1 min-w-52 text-sm">{r.lockWord}<input type="password" autoComplete="new-password" minLength={8} maxLength={60} value={word} onChange={(x) => setWord(x.target.value)} className="field mt-1 min-h-12! px-3! text-start! text-ink" dir="ltr" /></label>
            <button className="btn-line" disabled={!strong}>{r.lockSet}</button>{lock && <button type="button" className="btn-line" onClick={() => setLock('')}>{r.unlock}</button>}</form>
          <p className="mt-2 text-sm text-muted">{r.lockNote}</p></details>
      </div>
      {failed && <p role="alert" className="mt-3 text-gold-ink">{r.pdfFail}</p>}
      {sections.slice(top).map(section)}
      {data.consent && data.person && <Keep data={data} photos={photos} all={all} sections={sections} />}
      <p className="mt-8 text-sm text-muted">{r.stored}</p>
      <p className="mt-2 text-sm font-medium text-gold-ink hidden print:block">{t.common.by}</p>
      <div className="mt-6 flex flex-wrap gap-3 print:hidden">
        <button className="btn-line" onClick={() => print()}><Printer className="size-5" aria-hidden />{r.print}</button>
        <button className="btn-line" onClick={() => go('/assistant', { state: { draft: [r.title, ...QUESTIONS.filter((q) => data.answers[q] !== undefined).map((q) => `${r.q[q]}: ${data.answers[q] ? e.yes : e.no}`), ...summary(t, resultsOf(data, all)).map((x) => `${x.name}: ${x.text}`), missed.length ? `${r.missed}: ${missed.map((s) => e.names[s.id]).join(lang === 'ar' ? '، ' : ', ')}` : ''].filter(Boolean).join('\n') } })}>{r.ask}</button>
        <button className="btn-line" onClick={() => go('/')}>{r.again}</button>
        <button className="btn-line" onClick={() => { clearResults(); if (pdf) URL.revokeObjectURL(pdf.url); go('/', { replace: true }); }}>{r.remove}</button>
      </div>
    </Page>
  );
}
