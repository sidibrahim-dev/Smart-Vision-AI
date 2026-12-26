/** Turns measurements into findings: short factual sentences in the person's language. This is the only source of numbers for the AI. */
import { toTenths } from './acuity.ts';
import type { Anatomy } from './anatomy.ts';
import type { Case, Eye, Finding } from './brain.ts';
import type { AiEyes, EyeNumbers, ExamReport, StepResult } from './exam.ts';
import type { AcuityEye, Results } from './results.ts';

type Lang = 'ar' | 'fr';
type New = Omit<Finding, 'id'>;
type Held = { kept?: Kept };
export interface EyeScreens { acuity?: AcuityEye & { distance: number } & Held; near?: AcuityEye & { distance: number } & Held; contrast?: { percent: number | null } & Held; astig?: { line: string | null }; amsler?: { altered: boolean } }
export type Screens = Record<Eye, EyeScreens>;
/** How well the distance was kept during a test, judged from the size of the iris. */
export type Kept = 'good' | 'weak' | 'unknown';

const NAMES = {
  ar: { up: 'الأعلى', down: 'الأسفل', right: 'اليمين', left: 'اليسار' }, fr: { up: 'le haut', down: 'le bas', right: 'la droite', left: 'la gauche' },
};
const list = (a: string[], lang: Lang) => a.join(lang === 'ar' ? '، ' : ', ');
const cond = (k: Kept, lang: Lang) => (k === 'good' ? '' : k === 'weak' ? (lang === 'ar' ? ' لم تُحفظ المسافة المطلوبة طوال الاختبار.' : " La distance demandée n'a pas été gardée tout le long.") : lang === 'ar' ? ' لم تتمكن الكاميرا من مراقبة المسافة.' : " La caméra n'a pas pu surveiller la distance.");
const place = (m: number, lang: Lang) => (m < 1 ? `${Math.round(m * 100)} ${lang === 'ar' ? 'سم' : 'cm'}` : `${m} ${lang === 'ar' ? 'م' : 'm'}`);

export function cameraFinding(eye: Eye, steps: StepResult[], n: EyeNumbers | undefined, lang: Lang): New {
  const looks = steps.filter((s) => s.id === 'up' || s.id === 'down' || s.id === 'right' || s.id === 'left'), ok = looks.filter((s) => s.status === 'seen'), no = looks.filter((s) => s.status !== 'seen');
  const name = (s: StepResult) => NAMES[lang][s.id as 'up'], ar = lang === 'ar';
  if (!n) return { eye, test: 'camera', flag: 'failed', quality: 'none', text: ar ? 'لم تتمكن الكاميرا من قياس هذه العين.' : "La caméra n'a pas pu mesurer cet œil." };
  const go = [n.toRight !== undefined ? `${ar ? 'يميناً' : 'à droite'} ${n.toRight}%` : '', n.toLeft !== undefined ? `${ar ? 'يساراً' : 'à gauche'} ${n.toLeft}%` : ''].filter(Boolean);
  const text = [
    ok.length ? (ar ? `تحركت العين نحو ${list(ok.map(name), lang)}.` : `L'œil s'est déplacé vers ${list(ok.map(name), lang)}.`) : '',
    no.length ? (ar ? `لم تتأكد الكاميرا من الحركة نحو ${list(no.map(name), lang)}.` : `La caméra n'a pas confirmé le mouvement vers ${list(no.map(name), lang)}.`) : '',
    go.length ? (ar ? `مدى حركة القزحية من عرض العين: ${list(go, lang)}.` : `Déplacement de l'iris, en part de la largeur de l'œil : ${list(go, lang)}.`) : '',
    ar ? `ارتفاع فتحة العين ${n.open}% من عرضها.` : `Hauteur de l'ouverture : ${n.open}% de la largeur.`,
  ].filter(Boolean).join(' ');
  // A movement the camera missed is a limit of the measurement, never a sign of illness.
  return { eye, test: 'camera', text, flag: 'ok', quality: no.length >= 2 ? 'weak' : 'good' };
}
export function photoFinding(eye: Eye, ai: AiEyes, lang: Lang): New | null {
  const e = ai[eye], ar = lang === 'ar'; if (e.redness === 'unclear' && e.swelling === 'unclear') return { eye, test: 'photos', flag: 'failed', quality: 'none', text: ar ? 'صور هذه العين لا تكفي للحكم على الاحمرار أو الانتفاخ.' : "Les photos de cet œil ne permettent pas de juger une rougeur ou un gonflement." };
  const w = { seen: ar ? 'ملحوظ' : 'visible', not_seen: ar ? 'غير ملحوظ' : 'non visible', unclear: ar ? 'غير واضح' : 'incertain' };
  return { eye, test: 'photos', flag: e.redness === 'seen' || e.swelling === 'seen' ? 'notice' : 'ok', quality: 'weak', text: ar ? `وصف آلي للصور: احمرار ${w[e.redness]}، وانتفاخ الجفن ${w[e.swelling]}.` : `Description automatique des photos : rougeur ${w[e.redness]}, gonflement de la paupière ${w[e.swelling]}.` };
}
/** The visible parts of the eye, as measured in the best straight photo. */
export function partsFinding(eye: Eye, a: Anatomy | undefined, lang: Lang): New {
  const ar = lang === 'ar';
  if (!a || a.iris < 24) return { eye, test: 'parts', flag: 'failed', quality: 'none', text: ar ? 'لم تُلتقط صورة واضحة بما يكفي لقياس البياض والقزحية والبؤبؤ.' : "Aucune photo assez nette pour mesurer le blanc, l'iris et la pupille." };
  const text = [a.white ? (ar ? `البياض الظاهر ${a.white.share}% من فتحة العين، ودرجة احمراره ${a.white.red} (للمقارنة بين العينين فقط).` : `Blanc visible : ${a.white.share}% de l'ouverture, niveau de rougeur ${a.white.red} (seulement pour comparer les deux yeux).`) : ar ? 'لم يظهر من البياض ما يكفي لقياسه.' : 'Trop peu de blanc visible pour le mesurer.',
    a.pupil !== null ? (ar ? `عرض البؤبؤ نحو ${a.pupil}% من عرض القزحية في إضاءة المكان.` : `Pupille : environ ${a.pupil}% de la largeur de l'iris, dans cet éclairage.`) : ar ? 'لم يمكن تمييز البؤبؤ عن القزحية في الصورة.' : "La pupille n'a pas pu être distinguée de l'iris."].join(' ');
  return { eye, test: 'parts', text, flag: 'ok', quality: 'good' };
}
export function acuityFinding(eye: Eye, test: 'acuity' | 'near', r: AcuityEye & { distance: number }, kept: Kept, lang: Lang): New {
  const ar = lang === 'ar', at = place(r.distance, lang), v = r.level === null ? null : toTenths(r.level);
  const text = v === null ? (ar ? `من مسافة ${at} لم تميّز العين أكبر حجم معروض.` : `À ${at}, l'œil n'a pas distingué la plus grande taille affichée.`)
    : ar ? `من مسافة ${at} ميّزت العين الحجم المقابل لـ ${v}${r.floor && r.level! > 0 ? '، وهو أصغر حجم تعرضه الشاشة' : ''}.` : `À ${at}, l'œil a distingué la taille ${v}${r.floor && r.level! > 0 ? ", la plus petite que l'écran affiche" : ''}.`;
  return { eye, test, text: text + cond(kept, lang), flag: r.level === null || (r.level > 0.1 + 1e-9 && !r.floor) ? 'notice' : 'ok', quality: kept === 'weak' ? 'weak' : 'good' };
}
export function contrastFinding(eye: Eye, percent: number | null, kept: Kept, lang: Lang): New {
  const ar = lang === 'ar';
  return { eye, test: 'contrast', flag: percent === null || percent > 10 ? 'notice' : 'ok', quality: kept === 'weak' ? 'weak' : 'good', text: (percent === null ? (ar ? 'لم تميّز العين الرمز حتى بأوضح درجة.' : "L'œil n'a pas distingué le symbole, même au contraste maximal.") : ar ? `أضعف تباين ميّزته العين على هذه الشاشة: ${percent}%.` : `Contraste le plus faible distingué sur cet écran : ${percent}%.`) + cond(kept, lang) };
}
export const astigFinding = (eye: Eye, line: string | null, lang: Lang): New => ({ eye, test: 'astig', quality: 'good', flag: line === null ? 'ok' : 'notice', text: line === null ? (lang === 'ar' ? 'بدت خطوط الدائرة متساوية.' : 'Les lignes du cadran ont paru identiques.') : lang === 'ar' ? `بدا الخط ${line} أوضح من بقية خطوط الدائرة.` : `La ligne ${line} a paru plus nette que les autres.` });
export const amslerFinding = (eye: Eye, altered: boolean, lang: Lang): New => ({ eye, test: 'amsler', quality: 'good', flag: altered ? 'notice' : 'ok', text: altered ? (lang === 'ar' ? 'لوحظ تموّج أو نقص في شبكة أمسلر.' : "Une ondulation ou un manque a été remarqué sur la grille d'Amsler.") : lang === 'ar' ? 'بدت شبكة أمسلر منتظمة.' : "La grille d'Amsler a paru régulière." });
export const skippedFinding = (eye: Finding['eye'], test: Finding['test'], lang: Lang): New => ({ eye, test, flag: 'failed', quality: 'none', text: lang === 'ar' ? 'لم يكتمل هذا الاختبار.' : "Ce test n'a pas été terminé." });
export const colorFinding = (correct: number, total: number, verdict: 'invalid' | 'clear' | 'refer', lang: Lang): New => verdict === 'invalid'
  ? { eye: 'both', test: 'color', flag: 'failed', quality: 'none', text: lang === 'ar' ? 'لم تُقرأ اللوحة التجريبية، فنتيجة الألوان غير صالحة.' : "La planche d'essai n'a pas été lue : le résultat des couleurs n'est pas valable." }
  : { eye: 'both', test: 'color', flag: verdict === 'refer' ? 'notice' : 'ok', quality: 'good', text: lang === 'ar' ? `لوحات الألوان: ${correct} إجابات صحيحة من ${total}.` : `Planches de couleurs : ${correct} bonnes réponses sur ${total}.` };
export function followFinding(s: StepResult, lang: Lang): New {
  if (s.status !== 'seen') return { eye: 'both', test: 'follow', flag: 'failed', quality: 'none', text: lang === 'ar' ? 'لم تتمكن الكاميرا من التحقق من متابعة النقطة.' : "La caméra n'a pas pu vérifier le suivi du point." };
  const h = s.detail?.sideways ?? 0; return { eye: 'both', test: 'follow', flag: 'ok', quality: 'good', text: lang === 'ar' ? `تابعت العينان النقطة أفقياً بتوافق ${h}%.` : `Les yeux ont suivi le point à l'horizontale, avec une concordance de ${h}%.` };
}
export function blinkFinding(s: StepResult, lang: Lang, five?: StepResult): New {
  const asked = !five ? '' : five.status === 'seen' ? (lang === 'ar' ? ' ورصدت الكاميرا الرمشات الخمس المطلوبة.' : ' Les cinq clignements demandés ont été vus.') : lang === 'ar' ? ' ولم ترصد الكاميرا الرمشات الخمس المطلوبة.' : " Les cinq clignements demandés n'ont pas été vus.";
  const n = s.detail?.perMinute; if (s.status !== 'seen' || n === undefined) return { eye: 'both', test: 'blink', flag: 'failed', quality: 'none', text: lang === 'ar' ? 'لم يُقَس معدل الرمش.' : "La fréquence de clignement n'a pas été mesurée." };
  return { eye: 'both', test: 'blink', flag: 'ok', quality: 'good', text: lang === 'ar' ? `الرمش التلقائي أثناء القراءة: نحو ${n} في الدقيقة، من قياس قصير.${asked}` : `Clignement spontané pendant la lecture : environ ${n} par minute, sur une mesure courte.${asked}` };
}
export const headFinding = (ok: number, of: number, lang: Lang): New => ({ eye: 'both', test: 'head', flag: ok ? 'ok' : 'failed', quality: ok ? 'good' : 'none', text: lang === 'ar' ? `حركات الرأس التي تأكدت منها الكاميرا: ${ok} من ${of}.` : `Mouvements de la tête vérifiés par la caméra : ${ok} sur ${of}.` });

/** Right against left, worked out here and not by the AI. The tag in brackets names the test and is removed before anyone reads it. */
export function compareEyes(s: Screens, n: Partial<Record<Eye, EyeNumbers>>, lang: Lang, p: Partial<Record<Eye, Anatomy>> = {}): New[] {
  const ar = lang === 'ar', out: New[] = [], add = (tag: string, notice: boolean, text: string) => out.push({ eye: 'both', test: 'compare', flag: notice ? 'notice' : 'ok', quality: 'good', text: `[${tag}] ${text}` });
  const weaker = (r: boolean) => (ar ? (r ? 'اليمنى' : 'اليسرى') : r ? 'droit' : 'gauche');
  for (const k of ['acuity', 'near'] as const) {
    const a = s.r[k], b = s.l[k]; if (!a || !b) continue;
    const d = (a.level ?? 1.1) - (b.level ?? 1.1), far = k === 'acuity';
    if (Math.abs(d) >= 0.2 - 1e-9) add(k, true, ar ? `العين ${weaker(d > 0)} ميّزت أحجاماً أكبر من الأخرى في اختبار ${far ? 'البعد' : 'القرب'}، بفرق سطرين أو أكثر.` : `L'œil ${weaker(d > 0)} a eu besoin de tailles plus grandes ${far ? 'de loin' : 'de près'}, avec au moins deux lignes d'écart.`);
    else add(k, false, ar ? `نتيجة العينين متقاربة في اختبار ${far ? 'البعد' : 'القرب'}.` : `Les deux yeux donnent un résultat proche ${far ? 'de loin' : 'de près'}.`);
  }
  if (s.r.contrast && s.l.contrast) { const a = s.r.contrast.percent ?? 100, b = s.l.contrast.percent ?? 100, k = Math.max(a, b) / Math.min(a, b); add('contrast', k >= 1.9, k >= 1.9 ? (ar ? `العين ${weaker(a > b)} احتاجت إلى تباين أقوى من الأخرى.` : `L'œil ${weaker(a > b)} a eu besoin d'un contraste plus fort.`) : ar ? 'تمييز التباين متقارب بين العينين.' : 'La perception du contraste est proche entre les deux yeux.'); }
  if (p.r?.white && p.l?.white) { const d = p.r.white.red - p.l.white.red; add('white', false, Math.abs(d) < 3 ? (ar ? 'لون بياض العينين متقارب في الصور.' : 'La couleur du blanc des deux yeux est proche sur les photos.') : ar ? `بياض العين ${weaker(d > 0)} أكثر احمراراً في الصور. قد تكون الإضاءة هي السبب.` : `Le blanc de l'œil ${weaker(d > 0)} paraît plus rouge sur les photos. L'éclairage peut l'expliquer.`); }
  if (p.r?.pupil != null && p.l?.pupil != null) { const d = p.r.pupil - p.l.pupil; add('pupil', false, Math.abs(d) < 12 ? (ar ? 'عرض البؤبؤين متقارب في الصور.' : 'La largeur des deux pupilles est proche sur les photos.') : ar ? `ظهر بؤبؤ العين ${weaker(d > 0)} أوسع في الصور. هذا قياس تقريبي يتأثر بالإضاءة، ويمكن للمختص أن يتحقق منه.` : `La pupille de l'œil ${weaker(d > 0)} paraît plus large sur les photos. Mesure approximative, sensible à l'éclairage, qu'un spécialiste peut vérifier.`); }
  if (n.r && n.l) { const k = Math.min(n.r.open, n.l.open) / Math.max(n.r.open, n.l.open, 1); if (k < 0.8) add('open', false, ar ? `ظهرت فتحة العين ${weaker(n.r.open < n.l.open)} أضيق في الصورة. قد يكون السبب زاوية الوجه.` : `L'ouverture de l'œil ${weaker(n.r.open < n.l.open)} paraît plus étroite à l'image. L'angle du visage peut l'expliquer.`); }
  return out;
}
export const putCompare = (c: Case, list: New[], add: (c: Case, l: New[]) => void) => { c.findings = c.findings.filter((f) => f.test !== 'compare'); add(c, list); };

/** The same findings written again from the stored values, for a report opened in the other language. */
export function rewrite(r: ExamReport, res: Results, lang: Lang): Case {
  const b = r.brain!, c: Case = { ...b.file, findings: [] }, add = (l: (New | null)[]) => { for (const f of l) if (f) c.findings.push({ ...f, id: `F${c.findings.length + 1}` }); }, had = (eye: Finding['eye'], t: Finding['test']) => b.file.findings.some((f) => f.eye === eye && f.test === t);
  for (const eye of ['r', 'l'] as const) {
    const s = b.screens[eye]; if (had(eye, 'camera')) add([cameraFinding(eye, r.steps.filter((x) => x.eye === eye), b.numbers[eye], lang)]);
    if (had(eye, 'parts')) add([partsFinding(eye, b.parts?.[eye], lang)]);
    if (r.ai && r.ai !== 'failed' && had(eye, 'photos')) add([photoFinding(eye, r.ai, lang)]);
    for (const t of ['acuity', 'near', 'contrast', 'astig', 'amsler'] as const) if (had(eye, t)) add([!s[t] ? skippedFinding(eye, t, lang) : t === 'acuity' || t === 'near' ? acuityFinding(eye, t, s[t]!, s[t]!.kept ?? 'good', lang) : t === 'contrast' ? contrastFinding(eye, s.contrast!.percent, s.contrast!.kept ?? 'good', lang) : t === 'astig' ? astigFinding(eye, s.astig!.line, lang) : amslerFinding(eye, s.amsler!.altered, lang)]);
  }
  add(compareEyes(b.screens, b.numbers, lang, b.parts));
  const last = (id: string) => r.steps.filter((x) => x.id === id).at(-1), follow = last('follow'), natural = last('natural');
  if (follow && had('both', 'follow')) add([followFinding(follow, lang)]); if (natural && had('both', 'blink')) add([blinkFinding(natural, lang, last('blink'))]);
  const head = r.steps.filter((x) => x.id.startsWith('head')); if (had('both', 'head')) add([headFinding(head.filter((x) => x.status === 'seen').length, 3, lang)]);
  if (had('both', 'color')) add([res.color && res.color.date >= r.date ? colorFinding(res.color.correct, res.color.total, res.color.verdict, lang) : skippedFinding('both', 'color', lang)]);
  return c;
}
