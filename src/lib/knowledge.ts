/** Local answers used when no AI key is configured, plus red-flag detection used in every mode. */
import { FIELDS, fmt, isEmpty, parseRx, type EyeRx, type Rx } from './rx';
export type Lang = 'ar' | 'fr';

const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u064b-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[’']/g, ' ');

const RED: RegExp[] = [
  /(فقدت|فقدان|ذهب|انطفا|اختفي|لا اري).{0,25}(فجاه|مفاجي|بصري|البصر|النظر|بعيني)|(فجاه|مفاجي).{0,30}(البصر|النظر|الرويه|رويه|اري|اعمي)/,
  /(ومضات|وميض|برق).{0,40}(عين|ذباب|نقاط|اري)|ستار(ه)? .{0,20}(سوداء|عين|نظر|رويه)|ذباب.{0,25}(فجاه|كثير|مفاجي)/,
  /(الم|وجع) (شديد|قوي|حاد).{0,30}(عين|عيني)|(عين|عيني).{0,30}(الم|وجع|تولمني) (شديد|قوي|حاد|بشده|جدا)/,
  /(ماده|مواد|مسحوق|سائل|رش).{0,25}(كيمي|كيماوي|كلور|جافيل|حمض).{0,30}|(كيمي|كيماوي|جافيل|حمض|اسمنت).{0,30}(عين)/,
  /(ضربه|اصابه|جرح|دخل|شظيه).{0,25}(عين|عيني)/,
  /(perdu|perte|disparu|vois plus|voit plus).{0,30}(vue|vision|oeil|rien|soudain|coup)|(soudain|brusque|tout a coup).{0,30}(vue|vision|vois|oeil)/,
  /(eclairs|flash).{0,40}(oeil|yeux|vois|mouches|points|vue)|(rideau|voile noir).{0,30}|mouches volantes.{0,25}(soudain|beaucoup|brusque)/,
  /douleur.{0,15}(forte|intense|violente|insupportable|aigue).{0,25}|(oeil|yeux).{0,20}tres mal/,
  /(produit|javel|acide|chimique|ciment|soude).{0,30}(oeil|yeux)/,
  /(coup|blessure|choc|eclat|plaie).{0,20}(oeil|yeux)/,
];
/** General questions such as "what causes flashes" also trigger it: a false alarm is the safer error. */
export const isUrgent = (q: string) => { const s = fold(q); return RED.some((r) => r.test(s)); };

interface Topic { keys: string[]; ar: string; fr: string }
const TOPICS: Topic[] = [
  { keys: ['الفرق بين قصر', 'قصر النظر وطول', 'myopie et hyper', 'difference entre myopie'],
    ar: 'قصر النظر: ترى القريب بوضوح والبعيد ضبابياً، لأن الصورة تتكوّن أمام الشبكية. يُصحَّح بعدسة سالبة (−).\n\nطول النظر: يحتاج التركيز إلى جهد أكبر، خصوصاً للقريب، لأن الصورة تتكوّن خلف الشبكية. يُصحَّح بعدسة موجبة (+).\n\nوقد يجتمع أي منهما مع الاستجماتيزم.',
    fr: "Myopie : on voit bien de près et flou de loin, car l'image se forme en avant de la rétine. Elle se corrige par un verre négatif (−).\n\nHypermétropie : la mise au point demande plus d'effort, surtout de près, car l'image se forme en arrière de la rétine. Elle se corrige par un verre positif (+).\n\nChacune peut s'associer à un astigmatisme." },
  { keys: ['قصر النظر', 'قصر نظر', 'الحسر', 'myopie', 'myope'],
    ar: 'قصر النظر يعني أن القريب واضح والبعيد ضبابي. تتكوّن الصورة أمام الشبكية، غالباً لأن العين أطول قليلاً من المعتاد.\n\nيظهر في الوصفة كقيمة SPH سالبة، ويُصحَّح بنظارات أو عدسات لاصقة. الأطفال يحتاجون إلى متابعة منتظمة لأن القيمة قد تزيد مع النمو.',
    fr: "La myopie rend le loin flou alors que le près reste net. L'image se forme en avant de la rétine, le plus souvent parce que l'œil est un peu trop long.\n\nSur l'ordonnance, la SPH est négative. Elle se corrige par lunettes ou lentilles. Chez l'enfant, un suivi régulier est nécessaire car elle peut augmenter avec la croissance." },
  { keys: ['طول النظر', 'بعد النظر', 'مد البصر', 'hypermetropie', 'hypermetrope'],
    ar: 'طول النظر يعني أن الصورة تتكوّن خلف الشبكية، فتبذل العين جهداً للتركيز، خصوصاً على القريب. قد يسبب إجهاداً أو صداعاً عند القراءة، وقد لا يلاحظه الشاب.\n\nيظهر في الوصفة كقيمة SPH موجبة.',
    fr: "Dans l'hypermétropie, l'image se forme en arrière de la rétine : l'œil force pour mettre au point, surtout de près. Elle peut fatiguer ou donner mal à la tête à la lecture, et passer inaperçue chez le jeune.\n\nSur l'ordonnance, la SPH est positive." },
  { keys: ['استجماتيزم', 'الاستغماتيزم', 'اللابوريه', 'لابوريه', 'انحراف القرنيه', 'astigmat'],
    ar: 'الاستجماتيزم يعني أن انحناء القرنية أو العدسة ليس متساوياً في كل الاتجاهات، فتبدو الخطوط أوضح في اتجاه وأقل وضوحاً في آخر.\n\nيظهر في الوصفة برقمين: CYL لمقداره، وAXIS لاتجاهه. وهو شائع، ويُصحَّح بعدسات أسطوانية.',
    fr: "L'astigmatisme signifie que la cornée ou le cristallin n'a pas la même courbure dans toutes les directions : certaines lignes sont plus nettes que d'autres.\n\nSur l'ordonnance, deux chiffres le décrivent : CYL pour la quantité, AXE pour l'orientation. Il est fréquent et se corrige par des verres cylindriques." },
  { keys: ['قصو البصر', 'قصو النظر', 'الشيخوخي', 'بعد الاربعين', 'نظاره القراءه', 'presbyt', 'lunettes de lecture'],
    ar: 'مدّ البصر الشيخوخي (قصوّ البصر) تغيّر طبيعي يبدأ غالباً بعد سن الأربعين: تقل مرونة عدسة العين فتصعب القراءة من قرب.\n\nيُصحَّح بقيمة ADD، في نظارة قراءة أو عدسات متعددة البؤر.',
    fr: "La presbytie est une évolution normale, souvent après 40 ans : le cristallin perd sa souplesse et la lecture de près devient difficile.\n\nElle se corrige par l'addition (ADD), avec des lunettes de lecture ou des verres progressifs." },
  { keys: ['sph', 'الكره', 'sphere'],
    ar: 'SPH (الكرة) هي القوة الأساسية للعدسة بوحدة الديوبتر. الإشارة السالبة (−) لقصر النظر، والموجبة (+) لطول النظر، و0.00 أو «plan» تعني عدم وجود قوة كروية.',
    fr: 'SPH (sphère) est la puissance principale du verre, en dioptries. Le signe − correspond à la myopie, le signe + à l’hypermétropie ; 0,00 ou « plan » signifie aucune puissance sphérique.' },
  { keys: ['cyl', 'الاسطوانه', 'cylindre'],
    ar: 'CYL (الأسطوانة) مقدار تصحيح الاستجماتيزم. إذا كانت 0.00 أو فارغة فلا يوجد تصحيح له. وقد تُكتب بإشارة سالبة أو موجبة بحسب الطريقة المستعملة، والعدسة نفسها يمكن كتابتها بالصيغتين.',
    fr: "CYL (cylindre) est la quantité d'astigmatisme corrigée. Vide ou 0,00 : pas de correction. Le signe dépend de la convention : un même verre peut s'écrire en cylindre négatif ou positif." },
  { keys: ['axis', 'axe', 'المحور'],
    ar: 'AXIS (المحور) اتجاه تصحيح الاستجماتيزم بالدرجات، من 1 إلى 180. هو زاوية وليس قوة، فكِبَر الرقم لا يعني ضعفاً أكبر. ولا معنى له إلا مع قيمة CYL.',
    fr: "L'axe est l'orientation de la correction de l'astigmatisme, de 1 à 180 degrés. C'est un angle, pas une puissance : un grand chiffre ne veut pas dire une vue plus faible. Il n'a de sens qu'avec un CYL." },
  { keys: ['add', 'الاضافه', 'addition', 'progressif', 'متعدده البور'],
    ar: 'ADD (الإضافة) قوة موجبة تُضاف إلى قيمة البعد لتسهيل القراءة. تكون عادةً بين +0.75 و+3.50، وتُستعمل في نظارات القراءة والعدسات متعددة البؤر.',
    fr: "ADD (addition) est une puissance positive ajoutée à la correction de loin pour la lecture, en général entre +0,75 et +3,50. On l'utilise pour les lunettes de près et les verres progressifs." },
  { keys: ['وصفه', 'ordonnance', 'prescription', 'od', 'os', 'og'],
    ar: 'تُكتب الوصفة لكل عين على حدة: OD هي اليمنى، وOS أو OG هي اليسرى.\n\n• SPH: القوة الأساسية.\n• CYL: مقدار الاستجماتيزم.\n• AXIS: اتجاهه.\n• ADD: إضافة القراءة.\n\nاكتب قيمك هنا وسأشرحها، أو استعمل صفحة «تحليل الوصفة».',
    fr: "L'ordonnance décrit chaque œil : OD est l'œil droit, OG (ou OS) l'œil gauche.\n\n• SPH : puissance principale.\n• CYL : quantité d'astigmatisme.\n• AXE : son orientation.\n• ADD : addition pour lire.\n\nÉcrivez vos valeurs ici et je les expliquerai, ou utilisez la page « Ordonnance »." },
  { keys: ['حده البصر', 'حده الابصار', '10/10', '6/6', '20/20', 'acuite', 'الفرق بين القياس', 'انواع القياس', 'types de mesure'],
    ar: 'حدة البصر ودرجة النظارة قياسان مختلفان:\n\n• حدة البصر (مثل 10/10) تصف أصغر تفصيل تميّزه من مسافة محددة.\n• الديوبتر (مثل −2.00) قوة العدسة اللازمة للتصحيح.\n\nلا يمكن حساب إحداهما من الأخرى بدقة. و10/10 تعادل 6/6 و20/20.',
    fr: "L'acuité et la correction sont deux mesures différentes :\n\n• L'acuité (ex. 10/10) décrit le plus petit détail distingué à une distance donnée.\n• La dioptrie (ex. −2,00) est la puissance du verre nécessaire.\n\nOn ne peut pas déduire précisément l'une de l'autre. 10/10 équivaut à 6/6 et 20/20." },
  { keys: ['الالوان', 'عمي الالوان', 'daltoni', 'couleurs'],
    ar: 'ضعف تمييز الألوان يكون غالباً وراثياً، وأكثره بين الأحمر والأخضر، وهو أكثر شيوعاً لدى الرجال. اختبار الشاشة يتأثر بالسطوع والإضاءة، فلا يكفي للحكم؛ يؤكده اختبار معتمد لدى المختص.',
    fr: "Le trouble de la vision des couleurs est le plus souvent héréditaire, surtout entre rouge et vert, et plus fréquent chez l'homme. Un test sur écran dépend de la luminosité : seul un test validé chez un spécialiste permet de conclure." },
  { keys: ['امسلر', 'شبكيه', 'amsler', 'retine', 'macula'],
    ar: 'شبكة أمسلر تساعد على ملاحظة تموّج أو نقص في مركز الرؤية، وهو الجزء المسؤول عن القراءة وتمييز الوجوه. إن رأيت خطوطاً متموّجة أو ناقصة فافحص الشبكية في أقرب وقت. والشبكة المنتظمة لا تغني عن الفحص الدوري.',
    fr: "La grille d'Amsler aide à repérer une ondulation ou un manque au centre de la vision, la zone qui sert à lire et à reconnaître les visages. Si des lignes sont ondulées ou absentes, faites examiner la rétine rapidement. Une grille régulière ne remplace pas le suivi." },
  { keys: ['اختبار', 'نتيجه', 'نتائج', 'resultat', 'test'],
    ar: 'اختبارات هذا الموقع فحص أولي على الشاشة. تتأثر بمقاس الشاشة والمسافة والإضاءة، ولا تقيس درجة النظارات ولا تكشف الأمراض. إن ظهر فرق بين العينين أو صعوبة في اختبار، فأعده في ظروف جيدة، ثم افحص عينيك لدى مختص إن تكرر.',
    fr: "Les tests de ce site sont un premier repérage sur écran. Ils dépendent de l'écran, de la distance et de la lumière ; ils ne mesurent pas la correction et ne détectent pas de maladie. En cas d'écart entre les yeux ou de difficulté, refaites le test dans de bonnes conditions, puis consultez si cela se répète." },
  { keys: ['طبيب', 'متي', 'ازور', 'فحص', 'consulter', 'ophtalmo', 'quand'],
    ar: 'راجع مختصاً إذا لاحظت ضبابية مستمرة، أو صداعاً مع القراءة، أو ازدواجاً، أو فرقاً بين العينين. ويُنصح بفحص دوري، وبمتابعة أقرب للأطفال ومن لديهم سكري أو سوابق عائلية لأمراض العين.\n\nوتوجّه إلى الطوارئ فوراً عند فقدان مفاجئ للرؤية، أو ومضات، أو ألم شديد، أو إصابة.',
    fr: "Consultez en cas de flou persistant, de maux de tête à la lecture, de vision double ou de différence entre les yeux. Un contrôle régulier est conseillé, plus rapproché chez l'enfant, en cas de diabète ou d'antécédents familiaux.\n\nAllez aux urgences en cas de perte soudaine de vision, d'éclairs, de douleur intense ou de blessure." },
  { keys: ['شاشه', 'الهاتف', 'اجهاد', 'جفاف', 'رمش', 'ecran', 'fatigue', 'secheresse', 'clign'],
    ar: 'عند النظر إلى الشاشة يقل الرمش، فتجف العين وتتعب. يفيد أن ترمش بوعي، وأن تنظر إلى شيء بعيد مدة 20 ثانية كل 20 دقيقة تقريباً، وأن تُبعد الشاشة مسافة ذراع. إذا استمر الانزعاج فاستشر مختصاً.',
    fr: "Devant un écran, on cligne moins : l'œil sèche et se fatigue. Clignez volontairement, regardez au loin 20 secondes toutes les 20 minutes environ et gardez l'écran à une longueur de bras. Si la gêne persiste, consultez." },
  { keys: ['عدسات لاصقه', 'العدسات اللاصقه', 'lentille'],
    ar: 'العدسات اللاصقة تحتاج إلى قياس وتجربة لدى مختص، وقيمها قد تختلف عن قيم النظارة. اغسل يديك قبل لمسها، ولا تغسلها بماء الحنفية، ولا تنم بها إلا إذا سمح لك المختص. انزعها فوراً وراجع الطبيب عند ألم أو احمرار.',
    fr: "Les lentilles exigent un essai chez un spécialiste ; leurs valeurs peuvent différer de celles des lunettes. Lavez-vous les mains, jamais d'eau du robinet, et ne dormez pas avec sans avis. En cas de douleur ou de rougeur, retirez-les et consultez rapidement." },
];

const EXPLAIN = {
  ar: { od: 'العين اليمنى (OD)', os: 'العين اليسرى (OS/OG)',
    sph: (v: number, s: string) => v < 0 ? `\u2066SPH ${s}\u2069: عدسة سالبة، تُستعمل لتصحيح قصر النظر (البعيد غير واضح).` : v > 0 ? `\u2066SPH ${s}\u2069: عدسة موجبة، تُستعمل لتصحيح طول النظر.` : `\u2066SPH ${s}\u2069: لا توجد قوة كروية.`,
    cyl: (v: number, s: string) => v ? `\u2066CYL ${s}\u2069: مقدار تصحيح الاستجماتيزم.` : `\u2066CYL ${s}\u2069: لا يوجد تصحيح للاستجماتيزم.`,
    axis: (_: number, s: string) => `\u2066AXIS ${s}\u2069: اتجاه تصحيح الاستجماتيزم. هو زاوية وليس قوة.`,
    add: (_: number, s: string) => `\u2066ADD ${s}\u2069: قوة تُضاف للقراءة والعمل القريب.` },
  fr: { od: 'Œil droit (OD)', os: 'Œil gauche (OG/OS)',
    sph: (v: number, s: string) => v < 0 ? `\u2066SPH ${s}\u2069 : verre négatif, utilisé pour corriger la myopie (loin flou).` : v > 0 ? `\u2066SPH ${s}\u2069 : verre positif, utilisé pour corriger l'hypermétropie.` : `\u2066SPH ${s}\u2069 : pas de puissance sphérique.`,
    cyl: (v: number, s: string) => v ? `\u2066CYL ${s}\u2069 : quantité d'astigmatisme corrigée.` : `\u2066CYL ${s}\u2069 : pas de correction d'astigmatisme.`,
    axis: (_: number, s: string) => `\u2066AXE ${s}\u2069 : orientation de la correction de l'astigmatisme. C'est un angle, pas une puissance.`,
    add: (_: number, s: string) => `\u2066ADD ${s}\u2069 : puissance ajoutée pour lire et voir de près.` },
};
/** \u2066…\u2069 keep signs and digits in order inside Arabic text. */
export function explainEye(e: EyeRx, lang: Lang): string[] {
  return FIELDS.filter((f) => e[f] !== null && !(f === 'axis' && !e.cyl)).map((f) => EXPLAIN[lang][f](e[f]!, fmt(f, e[f])));
}
export function explainRx(rx: Rx, lang: Lang): string {
  return (['od', 'os'] as const).map((k) => [k, explainEye(rx[k], lang)] as const).filter(([, l]) => l.length)
    .map(([k, l]) => `${EXPLAIN[lang][k]}\n${l.map((x) => `• ${x}`).join('\n')}`).join('\n\n');
}
export const rxToText = (rx: Rx) => (['od', 'os'] as const).map((k) => `${k.toUpperCase()}: ${FIELDS.filter((f) => rx[k][f] !== null).map((f) => `${f.toUpperCase()} ${fmt(f, rx[k][f]).replace('−', '-')}`).join(', ') || '—'}`).join('\n');

export function localAnswer(q: string, lang: Lang): string | null {
  const { rx } = parseRx(q);
  if (!isEmpty(rx)) return explainRx(rx, lang);
  const s = ` ${fold(q).replace(/[?؟!.,،:()«»]/g, ' ')} `;
  let best: Topic | null = null, score = 0;
  for (const t of TOPICS) {
    // Short Latin keys must be whole words, so "os" does not match "dosage".
    const n = Math.max(0, ...t.keys.map((k) => { const f = fold(k); return (f.length <= 4 && /^[a-z]+$/.test(f) ? s.includes(` ${f} `) : s.includes(f)) ? f.length + (f.length <= 4 ? 6 : 0) : 0; }));
    if (n > score) { score = n; best = t; }
  }
  return best?.[lang] ?? null;
}
