import type { Dict } from '../i18n/ar';
import { toTenths } from '../lib/acuity';
import type { AcuityEye, Results, TestId } from '../lib/results';

export const acuityText = (t: Dict, e: AcuityEye) => e.level === null ? t.tests.acuity.below : `${toTenths(e.level)}${e.floor && e.level > 0 ? ` (${t.tests.acuity.atLeast})` : ''}`;
export const lineName = (i: number) => `${i === 0 ? 12 : i} – ${i + 6}`;

/** One line per stored test, used on the home page and when asking the assistant. */
export function summary(t: Dict, r: Results): { id: TestId; name: string; text: string }[] {
  const pair = (a: string, b: string) => `${t.common.right}: ${a} · ${t.common.left}: ${b}`;
  const T = t.tests, out: { id: TestId; name: string; text: string }[] = [];
  if (r.acuity) out.push({ id: 'acuity', name: T.acuity.name, text: pair(acuityText(t, r.acuity.eyes.od), acuityText(t, r.acuity.eyes.os)) });
  if (r.near) out.push({ id: 'near', name: T.near.name, text: pair(acuityText(t, r.near.eyes.od), acuityText(t, r.near.eyes.os)) });
  if (r.contrast) { const f = (v: number | null) => (v === null ? T.acuity.below : `\u2066${v}%\u2069`); out.push({ id: 'contrast', name: T.contrast.name, text: pair(f(r.contrast.eyes.od), f(r.contrast.eyes.os)) }); }
  if (r.color) out.push({ id: 'color', name: T.color.name, text: `${r.color.correct}/${r.color.total} ${T.color.score}` });
  if (r.astig) { const f = (v: number | null) => (v === null ? T.astig.equal : `${T.astig.uneven} (${lineName(v)})`); out.push({ id: 'astig', name: T.astig.name, text: pair(f(r.astig.eyes.od), f(r.astig.eyes.os)) }); }
  if (r.amsler) { const f = (v: boolean) => (v ? T.amsler.altered : T.amsler.regular); out.push({ id: 'amsler', name: T.amsler.name, text: pair(f(r.amsler.eyes.od), f(r.amsler.eyes.os)) }); }
  return out;
}
