/** Spectacle prescription: parsing of OCR text, validation, normalisation and comparison. */
export type Field = 'sph' | 'cyl' | 'axis' | 'add';
export const FIELDS: Field[] = ['sph', 'cyl', 'axis', 'add'];
export type EyeRx = Record<Field, number | null>;
export interface Rx { od: EyeRx; os: EyeRx }
export type EyeKey = keyof Rx;
export const emptyEye = (): EyeRx => ({ sph: null, cyl: null, axis: null, add: null });
export const emptyRx = (): Rx => ({ od: emptyEye(), os: emptyEye() });
export const isEmpty = (r: Rx) => (['od', 'os'] as const).every((e) => FIELDS.every((f) => r[e][f] === null));

export interface Parsed { rx: Rx; unsure: string[]; hasNear: boolean }

const NUM = String.raw`[+-]?\s?\d{1,3}(?:\.\d{1,2})?`;
const UNSIGNED = String.raw`\s?\d{1,3}(?:\.\d{1,2})?`;

function normalise(t: string) {
  return t
    .replace(/[−–—‐‑~¬]/g, '-')
    .replace(/(\d)\s?,\s?(\d)/g, '$1.$2')
    .replace(/[º˚]/g, '°')
    .replace(/[|[\]{}]/g, ' ')
    .replace(/([+-])\s+(?=\d)/g, '$1');
}

const OD = /(?:\bO\s?\.?\s?D\b\.?(?!\s?\.?\s?G\b)|(?:oe|œ)il\s+droit|\bright(?:\s+eye)?\b|العين اليمنى)/gi;
const OS = /(?:\bO\s?\.?\s?[GS]\b\.?|(?:oe|œ)il\s+gauche|\bleft(?:\s+eye)?\b|العين اليسرى)/gi;
const NEAR = /(?:\bV\.?\s?P\b|vision\s+de\s+pr[eè]s|\bnear\b|\bVPr[eè]s\b)/i;

/** Reads one number; repairs a lost decimal point (225 → 2.25) and reports it as unsure. */
function dioptre(raw: string): { v: number; fixed: boolean } | null {
  const s = raw.replace(/\s/g, '');
  const v = Number(s);
  if (!Number.isFinite(v)) return null;
  if (!s.includes('.') && Math.abs(v) >= 25 && Math.abs(v) % 25 === 0) return { v: v / 100, fixed: true };
  return { v, fixed: false };
}

function parseEye(seg: string, key: EyeKey, unsure: string[]): EyeRx {
  const eye = emptyEye();
  let s = seg.replace(/\b(?:plano?|pl)\b/gi, ' 0.00 ').replace(/([+-]\d{1,2})\s+(25|50|75|00)\b(?!\s*°)/g, (_, a, b) => { unsure.push(`${key}.sph`); return `${a}.${b}`; });
  const take = (re: RegExp, f: Field) => {
    const m = re.exec(s);
    if (!m) return;
    const d = f === 'axis' ? { v: Number(m[1]), fixed: false } : dioptre(m[1]);
    if (!d) return;
    eye[f] = d.v;
    if (d.fixed) unsure.push(`${key}.${f}`);
    s = s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length);
  };
  const L = String.raw`\s*[:=.]?\s*`;
  take(new RegExp(String.raw`\badd(?:ition)?\b\.?${L}(${NUM})`, 'i'), 'add');
  take(new RegExp(String.raw`\bsph(?:[eè]re|\.)?${L}(${NUM})`, 'i'), 'sph');
  take(new RegExp(String.raw`\bcyl(?:indre|inder|\.)?${L}\(?(${NUM})\)?`, 'i'), 'cyl');
  // French usage puts the cylinder in brackets, whatever the order: 90° (-0.75) -2.25
  if (eye.cyl === null) take(new RegExp(String.raw`\(\s*([+-]${UNSIGNED})`), 'cyl');
  take(/(?:\baxe?\b|\baxis\b|@|(?<=[\d)]\s*)[xàa]\b)\s*[:=.]?\s*(\d{1,3})\s*°?/i, 'axis');
  if (eye.axis === null) take(/(\d{1,3})\s*°/, 'axis');

  // Whatever is unlabelled follows the usual order SPH, CYL, AXIS, ADD.
  for (const raw of s.match(/[+-]?\d{1,3}(?:\.\d{1,2})?/g) ?? []) {
    const plain = /^\d{1,3}$/.test(raw), n = Number(raw);
    if (plain && eye.sph !== null && eye.axis === null && eye.cyl !== null && n >= 0 && n <= 180) { eye.axis = n; continue; }
    const d = dioptre(raw);
    if (!d) continue;
    const f: Field | null = eye.sph === null ? 'sph' : eye.cyl === null && eye.axis === null ? 'cyl' : eye.cyl === null && !plain ? 'cyl' : eye.add === null && raw.includes('.') && d.v >= 0.5 && d.v <= 4 ? 'add' : null;
    if (!f) continue;
    eye[f] = d.v;
    if (d.fixed || (f !== 'add' && !/^[+-]/.test(raw) && d.v !== 0)) unsure.push(`${key}.${f}`);
  }
  if (eye.axis === 0 && eye.cyl) eye.axis = 180;
  return eye;
}

export function parseRx(text: string): Parsed {
  const t = normalise(text);
  const unsure: string[] = [];
  const marks = [...[...t.matchAll(OD)].map((m) => ({ k: 'od' as EyeKey, i: m.index, e: m.index + m[0].length })), ...[...t.matchAll(OS)].map((m) => ({ k: 'os' as EyeKey, i: m.index, e: m.index + m[0].length }))].sort((a, b) => a.i - b.i);
  const rx = emptyRx();
  const near = NEAR.exec(t);
  let sharedAdd: number | null = null;

  // Table laid out with eyes as columns: "SPH  -2.00  -1.75"
  const cols = [...t.matchAll(new RegExp(String.raw`^\s*(sph\w*|cyl\w*|ax\w*|add\w*)[\s.:]+(${NUM})°?\s+(${NUM})°?\s*$`, 'gim'))];
  if (cols.length >= 2) {
    const osFirst = marks[0]?.k === 'os';
    for (const m of cols) {
      const n = m[1].toLowerCase();
      const f: Field = n.startsWith('sph') ? 'sph' : n.startsWith('cyl') ? 'cyl' : n.startsWith('ax') ? 'axis' : 'add';
      [m[2], m[3]].forEach((raw, i) => {
        const d = f === 'axis' ? { v: Number(raw), fixed: false } : dioptre(raw);
        const k: EyeKey = (i === 0) !== osFirst ? 'od' : 'os';
        if (d) { rx[k][f] = d.v; if (d.fixed) unsure.push(`${k}.${f}`); }
      });
    }
    return { rx, unsure, hasNear: !!near };
  }

  marks.forEach((m, i) => {
    if (!isBlank(rx[m.k])) return; // the first (distance) mention of each eye wins
    let seg = t.slice(m.e, marks[i + 1]?.i ?? t.length);
    const other = marks.some((o) => o.k !== m.k && o.i < m.i);
    // An ADD on its own line after both eyes applies to both.
    if (other) seg = seg.replace(new RegExp(String.raw`\n\s*add(?:ition)?\b\.?\s*[:=]?\s*(${NUM})`, 'i'), (_, v) => { sharedAdd = dioptre(v)?.v ?? null; return '\n'; });
    const nm = NEAR.exec(seg);
    if (nm) seg = seg.slice(0, nm.index);
    // Values sit on the marker's line, or on the lines just under it.
    const lines = seg.split('\n').filter((l) => /\d|plan/i.test(l));
    const first = seg.split('\n')[0];
    const labelled = lines.filter((l) => /\b(?:sph|cyl|ax|add)/i.test(l));
    seg = labelled.length ? labelled.concat(/\d|plan/i.test(first) && !labelled.includes(first) ? [first] : []).join('\n') : /\d|plan/i.test(first) ? first : (lines[0] ?? '');
    rx[m.k] = parseEye(seg, m.k, unsure);
  });
  if (sharedAdd !== null) for (const k of ['od', 'os'] as const) if (rx[k].add === null) { rx[k].add = sharedAdd; unsure.push(`${k}.add`); }
  return { rx, unsure: [...new Set(unsure)], hasNear: !!near };
}
const isBlank = (e: EyeRx) => FIELDS.every((f) => e[f] === null);

export type Issue = 'range' | 'step' | 'needAxis' | 'needCyl';
export const LIMITS: Record<Field, [number, number]> = { sph: [-25, 25], cyl: [-10, 10], axis: [1, 180], add: [0.25, 4] };

export function validate(e: EyeRx): Partial<Record<Field, Issue>> {
  const out: Partial<Record<Field, Issue>> = {};
  for (const f of FIELDS) {
    const v = e[f];
    if (v === null) continue;
    if ((v < LIMITS[f][0] || v > LIMITS[f][1]) && !(f === 'axis' && !e.cyl) && !(f === 'add' && v === 0)) out[f] = 'range';
    else if (f === 'axis' ? !Number.isInteger(v) : Math.abs(v * 4 - Math.round(v * 4)) > 1e-6) out[f] = 'step';
  }
  if (e.cyl && e.axis === null) out.axis = 'needAxis';
  if (e.axis && e.cyl === null) out.cyl = 'needCyl';
  return out;
}

/** The same lens can be written with a plus or a minus cylinder; compare in minus form only. */
export function toMinusCyl(e: EyeRx): EyeRx {
  if (!e.cyl || e.cyl < 0 || e.sph === null || e.axis === null) return e;
  return { ...e, sph: e.sph + e.cyl, cyl: -e.cyl, axis: e.axis > 90 ? e.axis - 90 : e.axis + 90 };
}
export const axisDiff = (a: number, b: number) => { const d = Math.abs(a - b) % 180; return Math.min(d, 180 - d); };

export interface DiffRow { field: Field; before: number | null; after: number | null; diff: number | null }
export function compareEye(before: EyeRx, after: EyeRx): { rows: DiffRow[]; converted: boolean } {
  const a = toMinusCyl(before), b = toMinusCyl(after);
  return {
    converted: a !== before || b !== after,
    rows: FIELDS.map((field) => {
      const x = a[field], y = b[field];
      let diff: number | null = x === null || y === null ? null : y - x;
      if (field === 'axis') diff = x !== null && y !== null && a.cyl && b.cyl ? axisDiff(x, y) : null;
      return { field, before: x, after: y, diff };
    }),
  };
}

export const fmt = (f: Field, v: number | null) =>
  v === null ? '—' : f === 'axis' ? `${v}°` : v === 0 ? '0.00' : `${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(2)}`;
