// Not part of the site. Shows one screen test alone, so that the browser test can measure its letters and colours.
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { I18n, useI18n } from '../../src/i18n';
import { summary } from '../../src/components/summary';
import { Acuity } from '../../src/components/tests/Acuity';
import { Amsler } from '../../src/components/tests/Amsler';
import { Astig } from '../../src/components/tests/Astig';
import { Color } from '../../src/components/tests/Color';
import type { Outcome } from '../../src/components/tests/types';
import { loadResults } from '../../src/lib/results';
import './harness.css';

const LIST = { acuity: Acuity, color: Color, astig: Astig, amsler: Amsler }, id = location.pathname.split('/').pop() as keyof typeof LIST;
function Run() {
  const { t } = useI18n(), Test = LIST[id], [on, setOn] = useState(false), [out, setOut] = useState<Outcome | null>(null);
  return <main className="mx-auto max-w-3xl px-4 pt-10"><h1>{t.tests[id].name}</h1>
    {out ? <><p data-testid="result">{summary(t, loadResults()).find((r) => r.id === id)?.text}</p><p data-testid="verdict">{out.verdict}</p></> : on ? <Test onDone={setOut} /> : <button className="btn-main" onClick={() => setOn(true)}>Start</button>}</main>;
}
createRoot(document.getElementById('root')!).render(<I18n><Run /></I18n>);
