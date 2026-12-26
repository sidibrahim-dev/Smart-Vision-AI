/**
 * The examiner's mind. It keeps one case file, works out which steps are possible now, and lets the AI choose among
 * them. The AI never supplies a measurement: every number is a finding made by the camera code or a screen test.
 * Pure logic, so every rule can be tested. Without the AI, `ruleChoice` and `ruleAnalysis` do the same work by fixed rules.
 */
export type Eye = 'r' | 'l';
export type Phase = 'talk' | 'right' | 'left' | 'both';
export const EYE_TESTS = ['camera', 'acuity', 'near', 'contrast', 'astig', 'amsler'] as const;
export const BOTH_TESTS = ['follow', 'blink', 'head', 'color'] as const;
export type EyeTest = (typeof EYE_TESTS)[number];
export type AnyTest = EyeTest | (typeof BOTH_TESTS)[number];
/** What the examiner may do next: ask, run a test, or go on to the next part. */
export type Choice = 'ask' | 'next' | AnyTest;
export const CHOICES: Choice[] = ['ask', 'next', ...EYE_TESTS, ...BOTH_TESTS];
export const SYMPTOMS = ['far', 'near', 'headache', 'strain', 'dry', 'double', 'distortion', 'glare', 'colour', 'red', 'checkup'] as const;
export type Symptom = (typeof SYMPTOMS)[number];
type Lang = 'ar' | 'fr';

export interface Finding {
  id: string; eye: Eye | 'both'; test: AnyTest | 'photos' | 'parts' | 'compare'; text: string;
  /** notice: worth a specialist's look. failed: it could not be measured. */
  flag: 'ok' | 'notice' | 'failed';
  /** weak: measured under poor conditions, so it may be repeated. */
  quality: 'good' | 'weak' | 'none';
}
export interface QA { id: string; q: string; a: string }
export interface Decision { phase: Phase; choice: Choice; why: string; by: 'ai' | 'rules' }
export interface Case {
  phase: Phase; urgent?: boolean; glasses?: boolean; symptoms: Symptom[]; qa: QA[]; findings: Finding[]; decisions: Decision[];
  /** How often each test ran, by "eye-test". */
  tries: Record<string, number>;
  /** Tests this device can show properly, and those it cannot. */
  can: AnyTest[]; cannot: AnyTest[];
}
export const newCase = (can: AnyTest[], cannot: AnyTest[]): Case => ({ phase: 'right', symptoms: [], qa: [], findings: [], decisions: [], tries: {}, can, cannot });
export const eyeOf = (p: Phase): Eye | 'both' => (p === 'right' ? 'r' : p === 'left' ? 'l' : 'both');
export const triesOf = (c: Case, t: AnyTest, eye = eyeOf(c.phase)) => c.tries[`${eye}-${t}`] ?? 0;
export const MAX_QUESTIONS = 4;

/** Adds a finding; a repeated test replaces the earlier result, so the report never shows both. */
export function record(c: Case, list: Omit<Finding, 'id'>[]) {
  for (const f of list) { c.findings = c.findings.filter((x) => !(x.eye === f.eye && x.test === f.test && f.test !== 'compare')); }
  for (const f of list) c.findings.push({ ...f, id: `F${1 + Math.max(0, ...c.findings.map((x) => Number(x.id.slice(1))))}` });
}

/** Everything that makes sense now. The first look by camera always comes first, and both eyes get the same tests. */
export function options(c: Case): Choice[] {
  if (c.phase === 'talk') return c.qa.length < 1 ? ['ask'] : c.qa.length < MAX_QUESTIONS ? ['ask', 'next'] : ['next'];
  const eye = eyeOf(c.phase), did = (t: AnyTest) => triesOf(c, t) > 0;
  const poor = (t: AnyTest) => triesOf(c, t) === 1 && c.findings.some((f) => f.eye === eye && f.test === t && f.quality === (t === 'camera' ? 'none' : 'weak')); // a test the person skipped is not forced on them again
  if (c.phase === 'both') {
    const list = BOTH_TESTS.filter((t) => c.can.includes(t) && (!did(t) || poor(t)));
    return [...list, ...BOTH_TESTS.every((t) => did(t) || !c.can.includes(t)) ? ['next' as const] : []];
  }
  if (!did('camera') && c.can.includes('camera')) return ['camera'];
  // A clear difference between the eyes is worth measuring twice before it is reported.
  const odd = (t: AnyTest) => c.phase === 'left' && triesOf(c, t) === 1 && c.findings.some((f) => f.test === 'compare' && f.flag === 'notice' && f.text.startsWith(`[${t}]`));
  const list = EYE_TESTS.filter((t) => c.can.includes(t) && (!did(t) || poor(t) || odd(t)));
  // The check is complete: each part ends only when every test this device can do has been tried.
  return [...list, ...(EYE_TESTS.every((t) => did(t) || !c.can.includes(t)) ? ['next' as const] : [])];
}

const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u064b-\u0655\u0670]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/’/g, "'");
const SAYS: [Symptom, RegExp][] = [
  ['far', /بعيد|السبوره|اللوحات|loin|tableau|panneau/], ['near', /قريب|القراءه|اقرا|الهاتف|de pres|lecture|lire|telephone/],
  ['headache', /صداع|راسي|الم في الراس|mal.{0,8}tete|migraine/], ['strain', /تعب|ارهاق|اجهاد|fatigue|yeux lourds/],
  ['dry', /جفاف|حرقه|حكه|رمل|sec|secheresse|brul|gratte|pique/], ['double', /مزدوج|مرتين|شيئين|double/],
  ['distortion', /متعرج|متموج|معوج|اعوجاج|بقعه|ondul|deform|tordu|tache/], ['glare', /هاله|وهج|انوار الليل|السياقه ليلا|halo|ebloui|la nuit/],
  ['colour', /الوان|لون|couleur/], ['red', /احمرار|حمراء|rouge/], ['checkup', /اطمئن|اطمان|فحص عادي|فحص دوري|لا اشكو|لا شيء|controle|verifier|rien de/],
];
/** Used when the AI is not available, and added to what the AI understood. */
export const symptomsOf = (text: string): Symptom[] => { const s = fold(text); return SAYS.filter(([, r]) => r.test(s)).map(([k]) => k); };

const FIRST: Partial<Record<Symptom, Choice[]>> = {
  distortion: ['amsler'], near: ['near', 'contrast'], far: ['acuity', 'astig'], headache: ['near', 'astig'], strain: ['blink', 'near'], dry: ['blink'], double: ['follow'], glare: ['contrast'], colour: ['color'],
};
/** Does this test answer one of the complaints? */
export const fitsComplaint = (c: Case, t: Choice) => c.symptoms.some((s) => FIRST[s]?.includes(t));
/** The next step by fixed rules: repeat what was measured poorly, then what fits the complaint, then the rest. */
export function ruleChoice(c: Case, list = options(c)): Choice {
  if (c.phase === 'talk') return list.includes('ask') && c.qa.length < 2 ? 'ask' : 'next';
  const again = list.find((t) => t !== 'next' && t !== 'ask' && triesOf(c, t) === 1); if (again) return again;
  const fit = c.symptoms.flatMap((s) => FIRST[s] ?? []).find((t) => list.includes(t));
  return fit ?? list[0] ?? 'next';
}

const DISEASE = /زرق|جلوكوم|غلوكوم|كتاراكت|الماء الابيض|المياه|اعتلال|انفصال الشبكي|التنكس|ضمور|ملتحمه|القرنيه المخروطيه|كسل العين|العين الكسول|الحول|احول العين|حول في العين|ورم|glaucome|cataracte|retinopathie|decollement|degenerescence|dmla|conjonctivite|keratocone|amblyopie|strabisme|tumeur/;
const LENS = /قصر (ال)?نظر|طول (ال)?نظر|قصو البصر|myopie|hypermetropie|presbytie|dioptrie|ديوبتر/;
const VERDICT = /(لديك|عندك|تعاني من|مصاب|مصابه) (قصر|طول|استجماتيزم|انحراف|مرض|ضعف)|عيناك سليم|عينك سليم|لا تحتاج (الي )?(طبيب|مختص|نظاره)|vous (avez|souffrez).{0,12}(myopi|hyperm|astigmat|maladie|presbyt)|vos yeux sont sains|pas besoin (de|d')/;
const digits = (s: string) => s.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/٫/g, '.').replace(/(\d),(\d)/g, '$1.$2');
const numbers = (s: string) => digits(s).match(/\d+(?:\.\d+)?/g) ?? [];
/** May this sentence be said? No disease, no lens power, no "your eyes are fine", and no number that was not measured. */
export function safe(text: unknown, source: string, max = 320): text is string {
  if (typeof text !== 'string' || !text.trim() || text.length > max) return false;
  if (/gemini|google|جيميناي|جيمناي|جوجل|غوغل/i.test(text)) return false; // the assistant speaks as Smart Vision AI only
  const s = fold(text), own = fold(source), named = (r: RegExp) => { const m = r.exec(s); return !!m && !own.includes(m[0]); };
  const known = new Set(numbers(source));
  return !named(DISEASE) && !named(LENS) && !VERDICT.test(s) && numbers(text).every((n) => known.has(n));
}
const everything = (c: Case) => [...c.qa.map((x) => `${x.q} ${x.a}`), ...c.findings.map((f) => f.text)].join(' ');

export interface Move { choice: Choice; say: string; why: string; question: string; symptoms: Symptom[]; urgent: boolean; by: 'ai' | 'rules' }
/** Turns the AI's reply into a move, or null when it chose something that is not possible now. */
export function readMove(c: Case, j: any): Move | null {
  const list = options(c);
  if (!j || !list.includes(j.choice)) return null;
  const src = everything(c), text = (x: unknown, max: number) => (safe(x, src, max) ? x.trim() : '');
  const question = text(j.question, 200);
  if (j.choice === 'ask' && !question) return null;
  return { choice: j.choice, say: text(j.say, 260), why: text(j.why, 200), question, symptoms: (Array.isArray(j.symptoms) ? j.symptoms : []).filter((x: any): x is Symptom => SYMPTOMS.includes(x)), urgent: j.urgent === true, by: 'ai' };
}
/** What the AI is told. Findings only: never a picture and never a name. */
export const caseForAi = (c: Case) => ({
  part: c.phase, wearsGlasses: c.glasses ?? 'unknown', symptoms: c.symptoms, conversation: c.qa, notPossibleOnThisDevice: c.cannot,
  findings: c.findings.map((f) => ({ id: f.id, eye: f.eye === 'r' ? 'right' : f.eye === 'l' ? 'left' : 'both', test: f.test, text: f.text.replace(/^\[\w+\] /, ''), flag: f.flag, quality: f.quality })),
  alreadyDone: Object.entries(c.tries).map(([k, n]) => `${k.replace(/^r-/, 'right ').replace(/^l-/, 'left ').replace(/^both-/, 'both ')} x${n}`),
});

export interface Statement { eye: Eye | 'both'; text: string; refs: string[] }
export interface Analysis { by: 'ai' | 'rules'; summary: Statement[]; items: Statement[]; reasons: Statement[]; when: 'routine' | 'soon' | 'today'; dropped: number }
/** Keeps only statements that name their evidence, speak about the right eye, and add no number, disease or lens power. */
export function readAnalysis(c: Case, j: any): Analysis | null {
  const src = new Map<string, { eye: Eye | 'both'; text: string }>([...c.findings.map((f) => [f.id, { eye: f.eye, text: f.text }] as const), ...c.qa.map((x) => [x.id, { eye: 'both' as const, text: `${x.q} ${x.a}` }] as const)]);
  let dropped = 0;
  const read = (list: unknown, max: number): Statement[] => (Array.isArray(list) ? list : []).slice(0, max).flatMap((x: any) => {
    const eye: Eye | 'both' = x?.eye === 'right' ? 'r' : x?.eye === 'left' ? 'l' : 'both', refs = (Array.isArray(x?.refs) ? x.refs : []).map(String).filter((r: string) => { const h = src.get(r); return h && (eye === 'both' || h.eye === eye || h.eye === 'both'); }), hit = refs.map((r: string) => src.get(r));
    // A statement about one eye rests on that eye's own findings; a number from the other eye makes it fail below.
    const fits = refs.length > 0;
    if (fits && safe(x.text, hit.map((h: any) => h.text).join(' '))) return [{ eye, text: x.text.trim(), refs }];
    dropped++; return [];
  });
  if (!j) return null;
  const summary = read(j.summary, 3), items = read(j.items, 12), reasons = read(j.reasons, 5);
  if (!summary.length || !items.length) return null;
  const least = ruleAnalysis(c, 'ar').when, order = ['routine', 'soon', 'today'] as const, said = order.includes(j.when) ? (j.when as Analysis['when']) : 'routine';
  // The AI may be more careful than the rules, never less.
  return { by: 'ai', summary, items, reasons, when: order.indexOf(said) > order.indexOf(least) ? said : least, dropped };
}
const W = {
  ar: { none: 'لم يظهر في القياسات المكتملة ما يستدعي الانتباه. هذا لا يثبت سلامة العينين.', some: 'ظهرت نتائج يحسن أن يراها مختص، وهي مذكورة أدناه.', said: 'ذكرتَ:', few: 'القياسات المكتملة قليلة، فلا يمكن بناء ملاحظة عليها.',
    eye: { r: 'العين اليمنى', l: 'العين اليسرى' }, count: (n: number, of: number) => `اكتمل ${n} من ${of} قياسات`, clean: 'دون ملاحظة تستدعي الانتباه.', look: 'وهذه ملاحظات يحسن أن يراها مختص:', weak: 'بعض نتائجها غير مؤكد، لأن المسافة أو الظروف لم تكن مناسبة.', differ: 'مقارنة العينين:' },
  fr: { none: "Les mesures terminées ne montrent rien de particulier. Cela ne prouve pas que les yeux sont sains.", some: "Certains résultats, indiqués ci-dessous, méritent l'avis d'un spécialiste.", said: 'Vous avez signalé :', few: 'Trop peu de mesures ont abouti pour en tirer une observation.',
    eye: { r: 'Œil droit', l: 'Œil gauche' }, count: (n: number, of: number) => `${n} mesures terminées sur ${of}`, clean: 'sans résultat particulier.', look: 'avec des résultats à montrer à un spécialiste :', weak: "Certains résultats restent incertains, car la distance ou les conditions n'étaient pas bonnes.", differ: 'Comparaison des deux yeux :' },
};
export function ruleAnalysis(c: Case, lang: Lang): Analysis {
  const t = W[lang], good = c.findings.filter((f) => f.flag !== 'failed'), bad = good.filter((f) => f.flag === 'notice'), clean = (f: Finding): Statement => ({ eye: f.eye, text: f.text.replace(/^\[\w+\] /, ''), refs: [f.id] });
  /** One sentence for each eye, and one that compares them. */
  const about = (['r', 'l'] as const).flatMap((eye): Statement[] => {
    const all = c.findings.filter((f) => f.eye === eye), ok = all.filter((f) => f.flag !== 'failed'), notes = ok.filter((f) => f.flag === 'notice'), weak = ok.some((f) => f.quality === 'weak'); if (!ok.length) return [];
    return [{ eye, text: [`${t.eye[eye]}: ${t.count(ok.length, all.length)}${lang === 'ar' ? '،' : ','} ${notes.length ? t.look : t.clean}`, ...notes.map((f) => clean(f).text), weak ? t.weak : ''].filter(Boolean).join(' '), refs: ok.map((f) => f.id) }];
  });
  const pairs = good.filter((f) => f.test === 'compare');
  if (pairs.length) about.push({ eye: 'both', text: `${t.differ} ${pairs.map((f) => clean(f).text).join(' ')}`, refs: pairs.map((f) => f.id) });
  const complaint = c.symptoms.some((s) => s !== 'checkup'), first = c.qa[0];
  return {
    by: 'rules', dropped: 0, items: good.map(clean),
    summary: [{ eye: 'both', text: good.length < 3 ? t.few : bad.length ? t.some : t.none, refs: (bad.length ? bad : good).map((f) => f.id) }, ...(good.length < 3 ? [] : about)],
    reasons: [...(complaint && first ? [{ eye: 'both' as const, text: `${t.said} ${first.a}`, refs: [first.id] }] : []), ...bad.map(clean)],
    when: bad.some((f) => f.test === 'amsler') || c.symptoms.includes('distortion') ? 'today' : bad.length || complaint ? 'soon' : 'routine',
  };
}
