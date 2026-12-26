import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useI18n } from '../i18n';
import { Page } from '../components/ui';
import { RxInput, hasIssues } from '../components/RxInput';
import { emptyRx, isEmpty } from '../lib/rx';
import { explainEye, rxToText } from '../lib/knowledge';

export default function Prescription() {
  const { t, lang } = useI18n(), go = useNavigate();
  const [rx, setRx] = useState(emptyRx), [ok, setOk] = useState(false);
  return (
    <Page title={t.rx.title} lead={t.rx.lead}>
      <RxInput value={rx} onChange={(r) => { setRx(r); setOk(false); }} />
      <button className="btn-main mt-6" disabled={isEmpty(rx) || hasIssues(rx)} onClick={() => setOk(true)}>{t.rx.confirm}</button>
      {ok && <section className="mt-10 page" data-testid="meaning">
        <h2>{t.rx.meaning}</h2>
        {(['od', 'os'] as const).map((k) => { const l = explainEye(rx[k], lang); return l.length > 0 && <div key={k} className="mt-5"><h3 className="font-medium">{k === 'od' ? t.common.right : t.common.left}</h3><ul className="mt-2 space-y-1.5">{l.map((s) => <li key={s} className="border-s-2 border-gold ps-4">{s}</li>)}</ul></div>; })}
        <p className="mt-6 text-sm text-muted">{t.rx.disclaimer}</p>
        <button className="btn-line mt-5" onClick={() => go('/assistant', { state: { draft: rxToText(rx) } })}>{t.rx.ask}</button>
      </section>}
    </Page>
  );
}
