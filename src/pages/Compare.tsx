import { useState } from 'react';
import { useI18n } from '../i18n';
import { Num, Page } from '../components/ui';
import { RxInput, hasIssues } from '../components/RxInput';
import { compareEye, emptyRx, fmt, isEmpty } from '../lib/rx';

export default function Compare() {
  const { t } = useI18n(), c = t.cmp;
  const [a, setA] = useState(emptyRx), [b, setB] = useState(emptyRx), [show, setShow] = useState(false);
  const ready = !isEmpty(a) && !isEmpty(b) && !hasIssues(a) && !hasIssues(b);
  const eyes = (['od', 'os'] as const).map((k) => ({ k, ...compareEye(a[k], b[k]) }));
  return (
    <Page title={c.title} lead={c.lead} wide>
      <div className="grid lg:grid-cols-2 gap-12">
        <RxInput title={c.old} value={a} onChange={(r) => { setA(r); setShow(false); }} />
        <RxInput title={c.new} value={b} onChange={(r) => { setB(r); setShow(false); }} />
      </div>
      <div className="mt-8 flex flex-wrap items-center gap-4"><button className="btn-main" disabled={!ready} onClick={() => setShow(true)}>{c.run}</button>{!ready && <p className="text-sm text-muted">{c.need}</p>}</div>
      {show && ready && <section className="mt-10 page" data-testid="diff">
        <div className="grid lg:grid-cols-2 gap-10">{eyes.map(({ k, rows }) => (
          <table key={k} className="w-full text-start">
            <caption className="text-start font-display font-medium text-navy pb-2">{k === 'od' ? t.common.right : t.common.left}</caption>
            <thead><tr className="border-b border-navy text-sm text-muted">{[c.value, c.old, c.new, c.diff].map((h) => <th key={h} className="py-2 pe-3 text-start font-normal">{h}</th>)}</tr></thead>
            <tbody>{rows.map((r) => <tr key={r.field} className="border-b border-line"><th className="py-3 pe-3 text-start font-semibold text-navy">{t.rx.names[r.field]}</th><td className="pe-3"><Num>{fmt(r.field, r.before)}</Num></td><td className="pe-3"><Num>{fmt(r.field, r.after)}</Num></td><td className={r.diff ? 'font-semibold text-gold-ink' : 'text-muted'}>{r.diff === null ? <span className="text-sm">{c.na}</span> : <Num>{fmt(r.field, r.diff)}</Num>}</td></tr>)}</tbody>
          </table>))}</div>
        {eyes.some((e) => e.converted) && <p className="mt-5 text-sm text-muted">{c.converted}</p>}
        <p className="mt-2 text-sm text-muted">{c.axisNote}</p>
        <p className="mt-5 rounded-xl bg-gold/15 p-5">{c.note}</p>
      </section>}
    </Page>
  );
}
