import type { Dict } from '../i18n/ar';
import type { Lang } from '../lib/knowledge';
import { BOTH_TESTS, EYE_TESTS, ruleAnalysis, type AnyTest, type Finding, type Statement } from '../lib/brain';
import { rewrite } from '../lib/findings';
import { QUESTIONS, STEPS, TESTS, advice, aiNoticed, type ExamReport, type Question, type StepId } from '../lib/exam';
import { clear, type Photo } from '../lib/photos';
import { refers, resultsOf, type Results, type TestId } from '../lib/results';
import { acuityText, lineName, summary } from './summary';

export interface Row { id: string; label: string; value: string; state?: 'ok' | 'no'; fix?: Question; run?: TestId }
export type Block =
  | { kind: 'text'; text: string; tone?: 'note' | 'strong' | 'partial' }
  | { kind: 'list'; items: string[] }
  | { kind: 'rows'; id?: string; rows: Row[] }
  | { kind: 'photos'; photos: { url: string; caption: string; detail: string }[] };
export interface Section { title: string; id?: string; level?: 'urgent' | 'visit' | 'routine'; /** Drawn as a card with two columns. */ card?: boolean; blocks: Block[] }

/** Everything the report says, once: the page and the PDF both draw this. Numbers come only from the check itself. */
export function reportModel(t: Dict, lang: Lang, data: ExamReport, all: Results, photos: Photo[]): Section[] {
  const own = data.brain ? examinerReport(t, lang, data, all, photos) : olderReport(t, lang, data, all, photos), who = personSection(t, lang, data);
  // An urgent warning comes before everything else.
  return !who ? own : data.answers.urgent ? [own[0], who, ...own.slice(1)] : [who, ...own];
}
export const examDate = (lang: Lang, date: string) => new Date(date).toLocaleString(lang === 'ar' ? 'ar-MR-u-nu-latn' : 'fr-FR', { dateStyle: 'long', timeStyle: 'short' });
function personSection(t: Dict, lang: Lang, data: ExamReport): Section | null {
  const p = data.person, r = t.exam.report, d = t.info; if (!p) return null;
  return { title: r.person, id: 'person', card: true, blocks: [{ kind: 'rows', id: 'person', rows: [{ id: 'name', label: d.name, value: `\u2068${p.name}\u2069` }, { id: 'phone', label: d.phone, value: `\u2066${p.phone}\u2069` }, { id: 'age', label: d.age, value: `\u2066${p.age}\u2069 ${r.years}` }, { id: 'sex', label: d.sex, value: d.sexes[p.sex] }, { id: 'date', label: r.examDate, value: examDate(lang, data.date) }] }] };
}
function olderReport(t: Dict, lang: Lang, data: ExamReport, all: Results, photos: Photo[]): Section[] {
  const e = t.exam, r = e.report, res = resultsOf(data, all), tests = summary(t, res), level = advice(data, refers(res));
  const step = (id: StepId) => data.steps.find((s) => s.id === id), seen = (id: StepId) => step(id)?.status === 'seen';
  const n = (x: string | number) => `\u2066${x}\u2069`; // numbers read left to right inside Arabic
  const okRow = (id: StepId, label = e.names[id]): Row => {
    const s = step(id)!, d = s.detail, extra = [s.tries > 1 ? `${n(s.tries)} ${r.tries}` : '', d?.sideways !== undefined ? `${r.sideways} ${n(d.sideways + '%')}${d.vertical >= 50 ? ` ${r.vertical} ${n(d.vertical + '%')}` : ''}` : '', d?.blinks !== undefined ? `${n(d.blinks)} ${r.blinks}` : ''].filter(Boolean);
    return { id, label, value: [e.seen, ...extra].join(' · '), state: 'ok' };
  };
  const noRow = (id: StepId): Row => { const s = step(id); return { id, label: e.names[id], value: s ? [e.notSeen, s.lastHint ? r.last[s.lastHint] : '', s.tries > 1 ? `${n(s.tries)} ${r.tries}` : ''].filter(Boolean).join(' · ') : e.notDone, state: 'no' }; };
  const why = [data.answers.blur && r.why.blur, data.answers.double && r.why.double, refers(res) && r.why.tests, aiNoticed(data) && r.why.ai].filter(Boolean) as string[];
  // Without the sample plate a colour result means nothing, so it counts as not completed.
  const invalid = res.color?.verdict === 'invalid', missing = TESTS.filter((id) => !res[id] || (id === 'color' && invalid));
  const partial = level === 'routine' && (missing.length > 0 || QUESTIONS.some((q) => data.answers[q] === undefined));
  const when = examDate(lang, data.date);

  const eye = (k: 'r' | 'l'): Section => {
    const od = k === 'r' ? 'od' as const : 'os' as const, m = data.eyes?.[k], close: StepId = k === 'r' ? 'closeRight' : 'closeLeft', T = t.tests, mine = photos.filter((p) => p.eye === k), rows: Row[] = [];
    if (m) {
      rows.push({ id: 'open', label: r.openL, value: n(`${m.open}%`) });
      const go = [m.toRight !== undefined ? `${r.toR} ${n(m.toRight + '%')}` : '', m.toLeft !== undefined ? `${r.toL} ${n(m.toLeft + '%')}` : ''].filter(Boolean);
      rows.push({ id: 'travel', label: r.travel, value: go.join(' · ') || r.noMeasure });
    }
    rows.push({ id: 'close', label: r.closes, value: seen(close) ? e.seen : step(close) ? e.notSeen : e.notDone, state: seen(close) ? 'ok' : 'no' });
    rows.push({ id: 'acuity', label: T.acuity.name, value: res.acuity ? `${n(acuityText(t, res.acuity.eyes[od]))} · ${n(res.acuity.distance < 1 ? res.acuity.distance * 100 : res.acuity.distance)} ${res.acuity.distance < 1 ? T.acuity.cm : T.acuity.m}` : r.todo });
    rows.push({ id: 'astig', label: T.astig.name, value: res.astig ? (res.astig.eyes[od] === null ? T.astig.equal : `${T.astig.uneven} (${n(lineName(res.astig.eyes[od]!))})`) : r.todo });
    rows.push({ id: 'amsler', label: T.amsler.name, value: res.amsler ? (res.amsler.eyes[od] ? T.amsler.altered : T.amsler.regular) : r.todo });
    if (data.ai && data.ai !== 'failed') rows.push({ id: 'red', label: `${r.red} (${r.aiT})`, value: r.seenV[data.ai[k].redness] }, { id: 'swell', label: `${r.swell} (${r.aiT})`, value: r.seenV[data.ai[k].swelling] });
    return { title: r.eye[k], id: `eye-${k}`, blocks: [{ kind: 'rows', rows }, ...(mine.length ? [{ kind: 'photos' as const, photos: mine.map((p) => ({ url: p.url, caption: r.pose[p.pose], detail: `${clear(p) ? r.clearP : r.blurP}` })) }] : [])] };
  };
  const moves = STEPS.filter((id) => id !== 'closeLeft' && id !== 'closeRight' && seen(id));
  const undone: Row[] = [...STEPS.filter((id) => !seen(id)).map(noRow), ...missing.map((id): Row => ({ id, label: t.tests[id].name, value: id === 'color' && invalid ? t.tests.color.verdict.invalid : r.todo, state: 'no', run: id }))];
  const ai = data.ai;
  return [
    { title: r.advice, id: 'advice', level, blocks: [{ kind: 'text', text: r.a[level] }, ...(level === 'visit' ? [{ kind: 'list' as const, items: why }] : []), ...(partial ? [{ kind: 'text' as const, text: r.partial, tone: 'partial' as const }] : [])] },
    { title: r.info, id: 'info', blocks: [{ kind: 'rows', rows: [
      { id: 'date', label: r.date, value: when }, { id: 'time', label: r.time, value: `${n(Math.floor(data.seconds / 60))} ${r.min} ${n(data.seconds % 60)} ${r.s}` },
      { id: 'steps', label: r.sumSteps, value: `${n(STEPS.filter(seen).length)} ${e.of} ${n(STEPS.length)}` }, { id: 'tests', label: r.sumTests, value: `${n(TESTS.length - missing.length)} ${e.of} ${n(TESTS.length)}` }, { id: 'photos', label: r.sumPhotos, value: n(photos.length) }] },
      ...(!data.complete && level !== 'urgent' ? [{ kind: 'text' as const, text: r.stopped, tone: 'strong' as const }] : [])] },
    eye('r'), eye('l'),
    ...(photos.length ? [] : [{ title: r.sumPhotos, blocks: [{ kind: 'text' as const, text: r.noPhotos }] }]),
    { title: r.motion, id: 'motion', blocks: [moves.length || seen('closeRight') || seen('closeLeft') ? { kind: 'rows', id: 'seen', rows: STEPS.filter(seen).map((id) => okRow(id)) } : { kind: 'text', text: e.notDone }] },
    { title: r.colorT, blocks: [{ kind: 'rows', rows: [{ id: 'color', label: t.tests.color.name, value: tests.find((x) => x.id === 'color')?.text ?? r.todo }] }, ...(res.color ? [{ kind: 'text' as const, text: t.tests.color.verdict[res.color.verdict] }] : [])] },
    { title: r.failed, id: 'failed', blocks: undone.length ? [{ kind: 'rows', id: 'missed', rows: undone }, { kind: 'text', text: r.missedNote, tone: 'note' }] : [{ kind: 'text', text: r.allSeen }] },
    ...(photos.length ? [{ title: r.aiT, id: 'ai', blocks: !ai ? [{ kind: 'text' as const, text: r.aiNo }] : ai === 'failed' ? [{ kind: 'text' as const, text: r.aiFail }] : [
      { kind: 'rows' as const, rows: [{ id: 'agree', label: r.aiAgree, value: `${n(ai.agree)} ${e.of} ${n(ai.total)}` }, { id: 'unusable', label: r.aiUn, value: n(ai.unusable) }] }, { kind: 'text' as const, text: r.aiNote, tone: 'note' as const }] }] : []),
    { title: r.answers, id: 'answers', blocks: [{ kind: 'rows', rows: QUESTIONS.map((q) => ({ id: q, label: r.q[q], value: data.answers[q] === undefined ? r.none : data.answers[q] ? e.yes : e.no, fix: q })) }] },
    { title: r.cannot, id: 'cannot', blocks: [{ kind: 'list', items: r.cannotList }] },
    { title: r.limits, id: 'limits', blocks: [{ kind: 'list', items: [...r.limitList] }] },
  ];
}

/** The report of a check led by the examiner (since version 0.4). */
function examinerReport(t: Dict, lang: Lang, data: ExamReport, all: Results, photos: Photo[]): Section[] {
  const e = t.exam, r = e.report, b = data.brain!, same = lang === b.lang, level = advice(data, false);
  // In the other language the same measurements are written again by fixed rules; the AI's own text stays in its language.
  const file = same ? b.file : rewrite(data, all, lang), an = same ? b.analysis : { ...ruleAnalysis(file, lang), when: b.analysis.when };
  const n = (x: string | number) => `\u2066${x}\u2069`, plain = (x: string) => x.replace(/^\[\w+\] /, '').replace(/\d+(?:[.,]\d+)?(?:\/10)?%?/g, (d) => n(d));
  const nameOf = (id: Finding['test']) => (id === 'photos' ? r.aiT : id === 'compare' ? r.cmp : id in e.tasks ? e.tasks[id as 'camera'] : t.tests[id as TestId].name);
  const row = (f: Finding): Row => ({ id: `${f.eye}-${f.test}`, label: nameOf(f.test), value: plain(f.text), state: f.flag === 'failed' ? 'no' : f.flag === 'ok' ? 'ok' : undefined });
  const texts = (l: Statement[]) => l.map((x) => plain(x.text)), when = examDate(lang, data.date);
  const notes = (eye: Finding['eye']) => { const l = an.by === 'ai' ? texts(an.items.filter((x) => x.eye === eye)) : []; return l.length ? [{ kind: 'text' as const, text: r.ofAnalysis, tone: 'strong' as const }, { kind: 'list' as const, items: l }] : []; };
  const done = file.findings.filter((f) => f.flag !== 'failed'), eyes = (['r', 'l'] as const).map((k): Section => {
    const own = photos.filter((p) => p.eye === k), rows = done.filter((f) => f.eye === k).map(row);
    return { title: r.eye[k], id: `eye-${k}`, blocks: [rows.length ? { kind: 'rows', id: `found-${k}`, rows } : { kind: 'text', text: e.notDone }, ...notes(k), ...(own.length ? [{ kind: 'photos' as const, photos: own.map((p) => ({ url: p.url, caption: r.pose[p.pose], detail: `${clear(p) ? r.clearP : r.blurP}` })) }] : [])] };
  });
  const who = (x: Finding['eye']) => (x === 'both' ? e.stages.both : r.eye[x]), ran = (eye: Finding['eye'], id: AnyTest) => (b.file.tries[`${eye}-${id}`] ?? 0) > 0, missing: Row[] = file.findings.filter((f) => f.flag === 'failed').map((f) => ({ ...row(f), label: `${nameOf(f.test)} (${who(f.eye)})` }));
  for (const id of b.file.cannot) missing.push({ id: `cannot-${id}`, label: nameOf(id), value: r.device, state: 'no' });
  if (data.complete) for (const [eye, list] of [['r', EYE_TESTS], ['l', EYE_TESTS], ['both', BOTH_TESTS]] as const) for (const id of list) if (b.file.can.includes(id) && !ran(eye, id)) missing.push({ id: `not-${eye}-${id}`, label: `${nameOf(id)} (${who(eye)})`, value: r.unchosen, state: 'no' });
  const both = done.filter((f) => f.eye === 'both').map(row).map((x, i) => ({ ...x, id: `${x.id}-${i}` })), path = b.file.decisions.filter((d) => d.choice !== 'ask' && d.choice !== 'next' && d.choice !== 'camera' && d.why);
  const yes = (v?: boolean) => (v === undefined ? r.none : v ? e.yes : e.no);
  return [
    { title: r.advice, id: 'advice', level, blocks: [{ kind: 'text', text: r.a[level] }, ...(level === 'visit' && an.reasons.length ? [{ kind: 'list' as const, items: texts(an.reasons) }] : []), ...(level !== 'urgent' ? [{ kind: 'text' as const, text: `${r.whenT}: ${r.when[an.when]}`, tone: 'strong' as const }, { kind: 'text' as const, text: r.emergency }] : [])] },
    { title: r.info, id: 'info', blocks: [{ kind: 'rows', rows: [...(data.person ? [] : [{ id: 'date', label: r.date, value: when }]), { id: 'time', label: r.time, value: `${n(Math.floor(data.seconds / 60))} ${r.min} ${n(data.seconds % 60)} ${r.s}` },
      { id: 'photos', label: r.sumPhotos, value: n(photos.length) }] }, ...(!data.complete && level !== 'urgent' ? [{ kind: 'text' as const, text: r.stopped, tone: 'strong' as const }] : [])] },
    // Only checks made before the opening questions were removed have answers.
    ...(b.file.qa.length || data.answers.urgent !== undefined ? [{ title: r.answers, id: 'answers', blocks: [{ kind: 'rows' as const, rows: [...b.file.qa.map((x) => ({ id: x.id, label: x.q, value: x.a })), { id: 'urgent', label: r.q.urgent, value: yes(data.answers.urgent), fix: 'urgent' as const }, { id: 'glasses', label: r.q.glasses, value: yes(data.answers.glasses), fix: 'glasses' as const }] }] }] : []),
    ...(level === 'urgent' ? [] : [{ title: r.analysis, id: 'analysis', blocks: [...texts(an.summary).map((text) => ({ kind: 'text' as const, text })), { kind: 'text' as const, text: !same ? r.otherLang : an.by === 'ai' ? r.byAi : r.byRules, tone: 'note' as const }] }]),
    ...(file.findings.length ? [...eyes, { title: r.both, id: 'both', blocks: [both.length ? { kind: 'rows' as const, rows: both } : { kind: 'text' as const, text: e.notDone }, ...notes('both')] }] : []),
    ...(file.findings.length && !photos.length ? [{ title: r.sumPhotos, blocks: [{ kind: 'text' as const, text: r.noPhotos }] }] : []),
    ...(path.length && same ? [{ title: r.path, id: 'path', blocks: [{ kind: 'rows' as const, rows: path.map((d, i) => ({ id: `d${i}`, label: `${nameOf(d.choice as AnyTest)} (${who(d.phase === 'right' ? 'r' : d.phase === 'left' ? 'l' : 'both')})`, value: d.why })) }] }] : []),
    ...(missing.length ? [{ title: r.failed, id: 'failed', blocks: [{ kind: 'rows' as const, id: 'missed', rows: missing }, { kind: 'text' as const, text: r.missedNote, tone: 'note' as const }] }] : []),
    { title: r.cannot, id: 'cannot', blocks: [{ kind: 'list', items: r.cannotList }] }, { title: r.limits, id: 'limits', blocks: [{ kind: 'list', items: [...r.limitList] }] },
  ];
}
