import { afterEach, describe, expect, it, vi } from 'vitest';
import { EYE_TESTS, fitsComplaint, newCase, options, readAnalysis, readMove, record, ruleAnalysis, ruleChoice, symptomsOf, type AnyTest, type Case } from '../src/lib/brain';
import { acuityFinding } from '../src/lib/findings';
import { anatomy } from '../src/lib/anatomy';
import { generate } from '../server/gemini';
import { CenterCheck, FOLLOW_MS, advice, closedEye, headAt, STAGES, STEPS, makeCheck, pointAt, type Baseline, type Sample, type StepId } from '../src/lib/exam';
import { pdfFile } from '../src/lib/pdf';
import { EMPTY, readPerson } from '../src/lib/person';
import { reportModel } from '../src/components/reportModel';
import { mailLink, whatsappLink } from '../src/lib/share';
import { ar } from '../src/i18n/ar';
import { fr } from '../src/i18n/fr';
import { TECHNICAL } from './technical';
import { clear, readAi, sharpness, type Photo } from '../src/lib/photos';
import { refers, resultsOf } from '../src/lib/results';
import { LINES } from '../src/voice/lines';
import { existsSync } from 'node:fs';
import { ID1_CARD, answer, bestLevel, optotypeMm, strokeMm, reachedLimit, startAcuity, usableLevels, wholePixelE, ALL_LEVELS } from '../src/lib/acuity';
import { makeDots, makePlates, plateColors, colorVerdict, rng, type RGB } from '../src/lib/color';
import { numberShape } from '../src/lib/digits';
import { BlinkDetector, LandmarkSmoother, gazeDirection } from '../src/lib/eye';
import { compareEye, parseRx, toMinusCyl, validate } from '../src/lib/rx';

const eye = (sph: number | null, cyl: number | null = null, axis: number | null = null, add: number | null = null) => ({ sph, cyl, axis, add });

describe('prescription parsing', () => {
  const cases: [string, string, object, object][] = [
    ['French, one line per eye', 'OD : -2,25 (-0,75) 90°\nOG : -1,50 (-0,50) 85°', eye(-2.25, -0.75, 90), eye(-1.5, -0.5, 85)],
    ['French with à and add', 'OD: -2.25 (-0.75 à 90°) Add +2.00\nOG: +1.00 (-0.25 à 5°) Add +2.00', eye(-2.25, -0.75, 90, 2), eye(1, -0.25, 5, 2)],
    ['axis first notation', 'OD 90° (-0,75) -2,25\nOG 85° (-0,50) -1,50', eye(-2.25, -0.75, 90), eye(-1.5, -0.5, 85)],
    ['English table', '     SPH   CYL  AXIS  ADD\nOD  -2.00 -1.25  180  +1.50\nOS  -1.75 -0.75  175  +1.50', eye(-2, -1.25, 180, 1.5), eye(-1.75, -0.75, 175, 1.5)],
    ['labelled blocks', 'Right Eye (OD)\nSPH: +1.25\nCYL: -0.50\nAXIS: 100\nADD: +2.25\nLeft Eye (OS)\nSPH: +1.50\nCYL: -0.75\nAXIS: 80\nADD: +2.25', eye(1.25, -0.5, 100, 2.25), eye(1.5, -0.75, 80, 2.25)],
    ['eyes as columns', '      OD     OS\nSPH  -3.00  -2.50\nCYL  -0.50  -1.00\nAXIS  10  170', eye(-3, -0.5, 10), eye(-2.5, -1, 170)],
    ['plano and sphere only', 'OD plan (-1.00) 180°\nOS -0.50', eye(0, -1, 180), eye(-0.5)],
    ['shared add line', 'OD: -1.00\nOG: -1.25\nAddition: +2.00', eye(-1, null, null, 2), eye(-1.25, null, null, 2)],
    ['words', 'Œil droit : -4,00\nŒil gauche : -3,75', eye(-4), eye(-3.75)],
  ];
  it.each(cases)('%s', (_n, t, od, os) => expect(parseRx(t).rx).toEqual({ od, os }));
  it('repairs a lost decimal point and flags it', () => {
    const p = parseRx('OD -225 (-075) 90°\nOG -1.50');
    expect(p.rx.od).toEqual(eye(-2.25, -0.75, 90));
    expect(p.unsure).toContain('od.sph');
  });
  it('flags a value without a sign', () => expect(parseRx('OD 2.25\nOG -1.50').unsure).toContain('od.sph'));
  it('ignores the near-vision section', () => {
    const p = parseRx('VL OD -1.00 OG -1.25\nVP OD +1.00 OG +0.75');
    expect(p.rx).toEqual({ od: eye(-1), os: eye(-1.25) });
    expect(p.hasNear).toBe(true);
  });
  it('invents nothing from unrelated text', () => expect(parseRx('Dr Ahmed 22 45 67 89\nNouakchott 12/05/2026').rx).toEqual({ od: eye(null), os: eye(null) }));
});

describe('prescription checks', () => {
  it('validates', () => {
    expect(validate(eye(-2.3))).toEqual({ sph: 'step' });
    expect(validate(eye(-40))).toEqual({ sph: 'range' });
    expect(validate(eye(-2, -1))).toEqual({ axis: 'needAxis' });
    expect(validate(eye(-2, -1, 90, 2))).toEqual({});
  });
  it('treats plus and minus cylinder forms as the same lens', () => {
    expect(toMinusCyl(eye(-3, 1, 180))).toEqual(eye(-2, -1, 90));
    const c = compareEye(eye(-3, 1, 180), eye(-2, -1, 90));
    expect(c.converted).toBe(true);
    expect(c.rows.map((r) => r.diff)).toEqual([0, 0, 0, null]);
  });
  it('measures the axis around the circle', () => expect(compareEye(eye(0, -1, 175), eye(0, -1, 5)).rows[2].diff).toBe(10));
  it('does not compare a missing value', () => expect(compareEye(eye(-1), eye(-1.5, null, null, 2)).rows.map((r) => r.diff)).toEqual([-0.5, null, null, null]));
});

describe('acuity', () => {
  it('sizes the 6/6 letter', () => expect(optotypeMm(6, 0)).toBeCloseTo(8.727, 2));
  // Letter heights worked out by hand from "5 minutes of arc at 6/6": distance × 0.00145444 × 10^logMAR.
  it.each([[6, 0, 8.727], [6, 1, 87.27], [3, 0, 4.363], [2, 0.3, 5.804], [1, 0.5, 4.6], [0.4, 0, 0.5818], [0.4, 1, 5.818]])('at %s m, logMAR %s is %s mm', (d, l, mm) => {
    expect(Math.abs(optotypeMm(d, l) / mm - 1)).toBeLessThan(0.0005); expect(strokeMm(d, l) * 5).toBeCloseTo(optotypeMm(d, l), 9);
  });
  it('uses the ISO/IEC 7810 ID-1 card size', () => expect(ID1_CARD).toEqual({ long: 85.6, short: 53.98 }));
  it('drops sizes the screen cannot draw', () => {
    expect(Math.min(...usableLevels(3, 3.78, 1, 400))).toBe(0);
    expect(Math.min(...usableLevels(1, 3.78, 1, 400))).toBeGreaterThan(0.2);
  });
  const run = (sees: (l: number) => boolean) => {
    let s = startAcuity(ALL_LEVELS), n = 0;
    while (s.phase !== 'done' && n++ < 200) s = answer(s, sees(s.levels[s.idx]));
    return { s, n };
  };
  it.each([1, 0.7, 0.3, 0.1])('finds a threshold of %s', (th) => {
    const { s, n } = run((l) => l >= th - 1e-9);
    expect(bestLevel(s)).toBe(th); expect(n).toBeLessThan(35);
  });
  it('handles perfect and absent vision', () => {
    const p = run(() => true).s; expect(bestLevel(p)).toBe(0); expect(reachedLimit(p)).toBe(true);
    expect(bestLevel(run(() => false).s)).toBeNull();
  });
  it('guessing rarely passes', () => {
    const r = rng(1); let good = 0;
    for (let i = 0; i < 2000; i++) { const b = bestLevel(run(() => r() < 0.25).s); if (b !== null && b < 0.5) good++; }
    expect(good / 2000).toBeLessThan(0.02);
  });
});

describe('colour plates', () => {
  const M = [[17.8824, 43.5161, 4.11935], [3.45565, 27.1554, 3.86714], [0.0299566, 0.184309, 1.46709]];
  const lms = (c: RGB) => M.map((r) => r[0] * c[0] + r[1] * c[1] + r[2] * c[2]);
  for (const s of [1, 0.75, 0.6]) for (const axis of ['protan', 'deutan'] as const) it(`${axis} ${s}: hidden from that dichromat, in gamut`, () => {
    const { fig, bg } = plateColors(axis, s), a = lms(fig), b = lms(bg), missing = axis === 'protan' ? 0 : 1;
    [0, 1, 2].filter((i) => i !== missing).forEach((i) => expect(Math.abs(a[i] - b[i]) / b[i]).toBeLessThan(0.01));
    expect(Math.abs(a[missing] - b[missing]) / b[missing]).toBeGreaterThan(0.08);
    for (const c of [...fig, ...bg]) { expect(c * 1.4).toBeLessThanOrEqual(1); expect(c).toBeGreaterThanOrEqual(0); }
  });
  it('packs dots without overlap', () => {
    const d = makeDots(makePlates(3)[1], (x) => x > 0);
    expect(d.length).toBeGreaterThan(500);
    let bad = 0; d.forEach((a, i) => d.slice(i + 1).forEach((b) => { if (Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r) bad++; }));
    expect(bad).toBe(0);
  });
  it('draws every digit as a different shape, clear of the plate edge and of its neighbour', () => {
    const shapes = [...'23456789'].map((d) => { const inside = numberShape(d); let s = ''; for (let y = -96; y <= 96; y += 4) for (let x = -68; x <= 68; x += 4) s += inside(x, y) ? 1 : 0; return s; });
    for (const [i, a] of shapes.entries()) {
      const area = [...a].filter((c) => c === '1').length / a.length; expect(area).toBeGreaterThan(0.25); expect(area).toBeLessThan(0.7);
      for (const b of shapes.slice(i + 1)) expect([...a].filter((c, k) => c !== b[k]).length / a.length).toBeGreaterThan(0.08);
    }
    for (const a of '23456789') for (const b of '23456789') { const inside = numberShape(a + b); for (let y = -100; y <= 100; y += 5) expect(inside(0, y)).toBe(false); for (let k = 0; k < 360; k += 3) expect(inside(192 * Math.cos(k), 192 * Math.sin(k))).toBe(false); }
  });
  it('gives a verdict', () => {
    const p = makePlates(7), all = p.map((x) => x.number);
    expect(colorVerdict(p, all).verdict).toBe('clear');
    expect(colorVerdict(p, all.map((x, i) => (i > 0 && i < 5 ? '' : x))).verdict).toBe('refer');
    expect(colorVerdict(p, ['', ...all.slice(1)]).verdict).toBe('invalid');
  });
});

describe('eye tracking', () => {
  const play = (fps: number, open: number, blinks: [number, number][], secs = 20) => {
    const b = new BlinkDetector(), r = rng(5);
    for (let t = 0; t < secs * 1000; t += 1000 / fps) {
      const shut = blinks.some(([at, ms]) => t >= at && t < at + ms);
      b.update((shut ? open * 0.4 : open) + (r() - 0.5) * 0.02, t);
    }
    return b.count;
  };
  it.each([[30, 0.3], [15, 0.3], [30, 0.2]])('counts blinks at %s fps, open ratio %s', (fps, o) =>
    expect(play(fps, o, [[2000, 180], [5000, 200], [9000, 160], [15000, 250]])).toBe(4));
  it('does not count a long closure', () => expect(play(30, 0.3, [[3000, 1500]])).toBe(0));
  it('counts nothing on noise', () => expect(play(30, 0.25, [])).toBe(0));
  it('names directions from the user side', () => { expect(gazeDirection(0.3, 0, 0)).toBe('right'); expect(gazeDirection(0.7, 0, 0)).toBe('left'); expect(gazeDirection(0.5, 0, 0)).toBe('center'); });
  it('smooths jitter', () => {
    const s = new LandmarkSmoother(), r = rng(2); let raw = 0, sm = 0;
    for (let i = 0; i < 200; i++) { const x = 0.5 + (r() - 0.5) * 0.004, y = s.apply([{ x, y: 0.5 }], i * 33)[0].x; if (i > 10) { raw += (x - 0.5) ** 2; sm += (y - 0.5) ** 2; } }
    expect(sm).toBeLessThan(raw * 0.6);
  });
});

describe('letter E in whole screen pixels', () => {
  it('keeps the size, and gives equal arms and gaps within one pixel', () => {
    for (let exact = 10; exact < 700; exact += 0.13) {
      const { side, arm, tops } = wholePixelE(exact), gaps = [tops[1] - arm, tops[2] - tops[1] - arm];
      expect(Math.abs(side - exact)).toBeLessThanOrEqual(0.5);
      expect(Math.abs(arm - exact / 5)).toBeLessThanOrEqual(0.5);
      expect(tops[2] + arm).toBe(side);
      expect(Math.abs(gaps[0] - gaps[1])).toBeLessThanOrEqual(1);
      expect(Math.min(...gaps)).toBeGreaterThanOrEqual(2);
    }
  });
});

describe('Gemini that never answers', () => {
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
  it('gives up after 20 seconds in total, having tried both models', async () => {
    let now = 1e12; const models: string[] = [];
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const limit = vi.spyOn(AbortSignal, 'timeout');
    vi.stubGlobal('fetch', async (url: string) => { models.push(/models\/([^:]+)/.exec(url)![1]); now += limit.mock.calls.at(-1)![0]; throw new DOMException('', 'TimeoutError'); });
    await expect(generate({})).rejects.toMatchObject({ code: 'network' });
    expect(now - 1e12).toBeLessThanOrEqual(20000);
    expect(new Set(models).size).toBe(2);
  });
});

// Made-up measurements in the range MediaPipe gives. They test the rules, not how well a camera sees a real person.
const base: Baseline = { yaw: 1, pitch: 4, earL: 0.3, earR: 0.28, gx: 0.5, up: 0.05, down: 0.15, turn: 0.5 };
const look = (t: number, x: Partial<Sample> = {}): Sample => ({ t, face: true, reasons: [], ...base, ...x });
/** Feeds a step at 25 pictures a second. */
const play = (id: StepId, ms: number, at: (t: number) => Partial<Sample>) => {
  const c = makeCheck(id, id === 'center' ? null : base); let s = c.update(look(1000, at(0)));
  for (let t = 40; t <= ms && !s.done; t += 40) s = c.update(look(1000 + t, at(t)));
  return { s, c };
};
const right = { earR: 0.1, earL: 0.24 }, left = { earL: 0.1, earR: 0.22 };
const wobble = (t: number) => 0.004 * Math.sin(t * 1.7);

describe('guided check: a step ends only when the movement was seen', () => {
  it('measures neutral values during a steady look, even with a blink', () => {
    const { s, c } = play('center', 4000, (t) => ({ earL: t > 600 && t < 760 ? 0.08 : 0.3, gx: 0.52 + wobble(t) }));
    expect(s.done).toBe(true);
    expect((c as CenterCheck).baseline().earL).toBe(0.3);
    expect((c as CenterCheck).baseline().gx).toBeCloseTo(0.52, 1);
  });
  it('never finishes any step without a face, or when nothing happens', () => {
    for (const id of ['center', 'closeRight', 'closeLeft', 'alternate', 'up', 'down', 'right', 'left', 'headRight', 'headLeft', 'headStraight', 'follow', 'blink'] as StepId[]) {
      const none = play(id, 30000, () => ({ face: false }));
      expect([id, none.s.done, none.s.hint]).toEqual([id, false, 'noFace']);
      if (id !== 'center' && id !== 'headStraight') expect([id, play(id, 30000, (t) => ({ gx: 0.5 + wobble(t) })).s.done]).toEqual([id, false]);
    }
  });
  it('tells the eyes apart', () => {
    expect(closedEye(look(0, right), base)).toBe('r');
    expect(closedEye(look(0, left), base)).toBe('l');
    expect(closedEye(look(0, { earL: 0.1, earR: 0.1 }), base)).toBe('both');
    expect(closedEye(look(0, { earL: 0.22, earR: 0.2 }), base)).toBe(null);
    expect(play('closeRight', 3000, () => right).s.done).toBe(true);
    expect(play('closeRight', 9000, () => left).s).toMatchObject({ done: false, hint: 'wrongEye' });
    expect(play('closeLeft', 9000, () => ({ earL: 0.08, earR: 0.08 })).s).toMatchObject({ done: false, hint: 'bothClosed' });
  });
  it('an ordinary blink is not a closed eye', () => expect(play('closeRight', 20000, (t) => (t % 3000 < 160 ? { earL: 0.08, earR: 0.08 } : {})).s.done).toBe(false));
  it('alternating needs the right order', () => {
    expect(play('alternate', 9000, (t) => (Math.floor(t / 700) % 2 ? left : right)).s.done).toBe(true);
    expect(play('alternate', 9000, () => right).s.done).toBe(false);
  });
  it('directions: the asked one only, with a still head', () => {
    const move = { right: { gx: 0.38 }, left: { gx: 0.62 }, up: { up: 0.45, down: 0.02 }, down: { down: 0.6 } };
    for (const a of ['right', 'left', 'up', 'down'] as const) for (const b of ['right', 'left', 'up', 'down'] as const) expect([a, b, play(a, 5000, () => move[b]).s.done]).toEqual([a, b, a === b]);
    expect(play('right', 5000, () => ({ gx: 0.38, yaw: 18 })).s).toMatchObject({ done: false, hint: 'headStill' });
    expect(play('right', 5000, () => ({ gx: 0.38, reasons: ['dark'] })).s).toMatchObject({ done: false, hint: 'dark' });
  });
  it('head turns: the asked side only, and moving the eyes or sliding sideways is not a turn', () => {
    const pose = { headRight: { turn: 0.3, yaw: -14 }, headLeft: { turn: 0.7, yaw: 16 }, headStraight: {} };
    for (const a of ['headRight', 'headLeft', 'headStraight'] as const) for (const b of ['headRight', 'headLeft', 'headStraight'] as const) expect([a, b, play(a, 5000, () => pose[b]).s.done]).toEqual([a, b, a === b]);
    expect(headAt('headRight', look(0, { turn: 0.3, yaw: 2 }), base)).toBe(false); expect(play('headRight', 5000, () => ({ gx: 0.35 })).s.done).toBe(false);
    expect(play('headRight', 5000, () => ({ ...pose.headRight, reasons: ['pose'] })).s.done).toBe(true);
  });
  it('five parts in the fixed order', () => {
    expect(STAGES).toEqual(['right', 'left', 'both', 'report']); expect(new Set(STEPS).size).toBe(13);
  });
  it('following the point needs eyes that move with it', () => {
    const eyes = (t: number, lag: number) => { const p = pointAt(Math.max(0, t - lag)); return { gx: 0.5 - (p.x - 0.5) * 0.08 + wobble(t), up: 0.05 + Math.max(0, 0.5 - p.y) * 0.4, down: 0.15 + Math.max(0, p.y - 0.5) * 0.4 }; };
    const { s, c } = play('follow', FOLLOW_MS + 200, (t) => eyes(t, 250));
    expect(s.done).toBe(true); expect(c.detail!().sideways).toBeGreaterThan(90); expect(c.detail!().vertical).toBeGreaterThan(80);
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5;
    expect(play('follow', 38000, () => ({ gx: 0.5 + rnd() * 0.08 })).s.done).toBe(false);
    expect(play('follow', 38000, (t) => ({ ...eyes(t, 250), gx: 1 - eyes(t, 250).gx })).s.done).toBe(false);
    expect(play('follow', 38000, (t) => ({ ...eyes(t, 250), yaw: 15 })).s.done).toBe(false);
  });
  it('counts five blinks', () => {
    expect(play('blink', 9000, (t) => (t > 800 && t % 900 < 160 ? { earL: 0.08, earR: 0.08 } : {})).s.done).toBe(true);
    expect(play('blink', 3300, (t) => (t > 800 && t % 900 < 160 ? { earL: 0.08, earR: 0.08 } : {})).s.done).toBe(false);
  });
  it('advice comes from answers and tests, never from a missed movement', () => {
    const r = { date: '', seconds: 0, complete: true, steps: [{ id: 'closeRight' as const, status: 'skipped' as const, tries: 2, lastHint: null }], answers: {} };
    expect(advice(r, false)).toBe('routine'); expect(advice(r, true)).toBe('visit');
    expect(advice({ ...r, answers: { double: true } }, false)).toBe('visit'); expect(advice({ ...r, answers: { urgent: true } }, false)).toBe('urgent');
  });
});

describe('the voice of the guide', () => {
  /** Not recorded yet (free daily quota used up): the device's own voice reads them. */
  const MISSING = ['aRoutine', 'aVisit', 'sRight', 'sLeft', 'sBoth', 'sAnalysis', 'natural', 'tryAgain', 'putOn', 'tooClose', 'tooFar', 'closer', 'back', 'blurry', 'headRight', 'headLeft', 'headStraight', 'tAcuity', 'tNear', 'tContrast', 'tColor', 'tAstig', 'tAmsler', 'coverLeft', 'coverRight', 'testSkipped', 'allDone'].flatMap((x) => [`ar/${x}`, `fr/${x}`]);
  it('no text of the site uses technical words, and the use of an external service stays disclosed', () => {
    expect(JSON.stringify(LINES)).not.toMatch(TECHNICAL);
    for (const d of [ar, fr]) {
      expect(JSON.stringify(d)).not.toMatch(TECHNICAL);
      const out = /خدمة ذكاء اصطناعي خارجية|service d.IA externe/; for (const x of [d.rx.aiConsent, d.chat.aiNote]) { expect(x).toMatch(out); expect(x).toMatch(/مراجعون|des personnes peuvent/); }
    }
  });
  it('the removed parts have no text left', () => { for (const d of [ar, fr]) expect(JSON.stringify(d)).not.toMatch(/اختبارات منفصلة|اختبارات وأدوات منفصلة|عن المشروع|عن الخدمة|لتحليل أوسع|Tests séparés|À propos|analyse plus détaillée/); });
  it('every line of the guide has a recording in both languages', () => { for (const id of Object.keys(LINES)) for (const lang of ['ar', 'fr']) expect([id, lang, existsSync(`public/voice/${lang}/${id}.mp3`)]).toEqual([id, lang, !MISSING.includes(`${lang}/${id}`)]); });
});

describe('photos and report', () => {
  const photo = (eye: 'r' | 'l', pose: Photo['pose'], x: Partial<Photo> = {}): Photo => ({ eye, pose, url: '', px: 80, sharp: 200, light: 0.5, ...x });
  it('sharpness falls when the same picture is blurred', () => {
    const w = 40, h = 30, a = Array.from({ length: w * h }, (_, i) => ((i % w) % 8 < 4 ? 40 : 200)), b = a.map((_, i) => (a[i - 2] ?? a[i]) / 5 + (a[i - 1] ?? a[i]) / 5 + a[i] / 5 + (a[i + 1] ?? a[i]) / 5 + (a[i + 2] ?? a[i]) / 5);
    expect(sharpness(a, w, h)).toBeGreaterThan(sharpness(b, w, h) * 3); expect(sharpness(new Array(w * h).fill(90), w, h)).toBe(0);
    expect(clear(photo('r', 'up', { px: 20 }))).toBe(false); expect(clear(photo('r', 'up', { light: 0.05 }))).toBe(false); expect(clear(photo('r', 'up'))).toBe(true);
  });
  const both = { redness: 'seen', swelling: 'not_seen' }, shots = [photo('r', 'center'), photo('r', 'right'), photo('l', 'left')];
  it('AI reading: compared with the camera, picture left is the right side of the person', () => {
    const j = { photos: [{ look: 'straight', usable: true }, { look: 'picture_left', usable: true }, { look: 'up', usable: true }], right: both, left: both };
    expect(readAi(shots, j)).toMatchObject({ agree: 2, total: 3, unusable: 0, r: both });
  });
  it('AI reading: malformed answers fail, and nothing is said about an eye without a clear photo', () => {
    expect(readAi(shots, { photos: [], right: both, left: both })).toBe('failed'); expect(readAi(shots, null)).toBe('failed');
    const bad = readAi([photo('r', 'center', { px: 20 }), photo('l', 'center')], { photos: [{ look: 'straight', usable: true }, { look: 'straight', usable: false }], right: both, left: both });
    expect(bad).toMatchObject({ r: { redness: 'unclear' }, l: { redness: 'unclear' }, unusable: 1 });
  });
  it('an older screen test is not shown as part of a new check', () => {
    const r = { date: '2026-12-25T10:00:00Z', answers: {}, steps: [], seconds: 0, complete: true, tests: {} }, eyes = { od: true, os: false };
    expect(resultsOf(r, { amsler: { date: '2026-12-24T10:00:00Z', eyes } })).toEqual({}); expect(refers(resultsOf(r, { amsler: { date: '2026-12-25T10:05:00Z', eyes } }))).toBe(true);
  });
  it('the PDF file is well formed: every object is where the index says', async () => {
    const jpeg = new Uint8Array([255, 216, 1, 2, 255, 217]), s = Buffer.from(await (await pdfFile([{ jpeg, w: 1, h: 1 }, { jpeg, w: 1, h: 1 }], 'تقرير')).arrayBuffer()).toString('latin1');
    const rows = [...s.matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1])); expect(rows.length).toBe(9);
    rows.forEach((at, i) => expect(s.slice(at).startsWith(`${i + 1} 0 obj`)).toBe(true)); expect(s).toContain('/Count 2'); expect(s.slice(Number(/startxref\n(\d+)/.exec(s)![1])).startsWith('xref')).toBe(true);
  });
});

describe('the details of the person', () => {
  const d = { name: ' محمد  الأمين ', phone: '00222 ٢٢-00-00-00', age: '٣٤', sex: 'm' as const };
  it('cleans what was typed, Arabic digits included', () => {
    expect(readPerson(d).person).toEqual({ name: 'محمد الأمين', phone: '+22222000000', age: 34, sex: 'm' });
    expect(readPerson({ ...d, phone: '22 00 00 00' }).person!.phone).toBe('22000000'); expect(readPerson({ ...d, name: "Élodie N'Diaye" }).bad).toEqual([]);
  });
  it('names every field that is missing or wrong', () => {
    expect(readPerson(EMPTY).bad).toEqual(['name', 'phone', 'age', 'sex']);
    for (const [k, v] of [['name', 'محمد'], ['name', 'محمد 22'], ['phone', ''], ['phone', '123'], ['phone', 'abc12345678'], ['age', '0'], ['age', '121'], ['age', '3.5'], ['sex', '']] as const) expect([v, readPerson({ ...d, [k]: v }).bad]).toEqual([v, [k]]);
  });
  it('the report opens with them, but an urgent warning stays first', () => {
    const person = readPerson(d).person!, data = { person, date: '2026-12-25T10:00:00Z', answers: {}, steps: [], seconds: 5, complete: false, tests: {} };
    const model = (urgent: boolean) => reportModel(ar, 'ar', { ...data, answers: { urgent } }, {}, []);
    expect(model(false).slice(0, 2).map((s) => s.id)).toEqual(['person', 'advice']); expect(model(true).slice(0, 2).map((s) => s.id)).toEqual(['advice', 'person']);
    const text = JSON.stringify(model(false)[0]); for (const x of ['محمد الأمين', '+22222000000', '34', 'ذكر', '2026']) expect(text).toContain(x);
    expect(reportModel(ar, 'ar', { ...data, person: undefined }, {}, [])[0].id).toBe('advice');
  });
  it('sharing links hold the fixed text only', () => { expect(decodeURIComponent(whatsappLink('ملف & مرفق'))).toBe('https://wa.me/?text=ملف & مرفق'); expect(mailLink('أ&ب', 'ج')).toBe('mailto:?subject=%D8%A3%26%D8%A8&body=%D8%AC'); });
});

describe('the examiner', () => {
  const ALL: AnyTest[] = ['camera', 'acuity', 'near', 'contrast', 'astig', 'amsler', 'follow', 'blink', 'head', 'color'];
  const at = (phase: Case['phase'], cannot: AnyTest[] = []) => ({ ...newCase(ALL.filter((t) => !cannot.includes(t)), cannot), phase });
  it('each eye starts with the camera and cannot end before every possible test was tried', () => {
    const c = at('right', ['acuity']); expect(options(c)).toEqual(['camera']); c.tries['r-camera'] = 1;
    expect(options(c)).toEqual(['near', 'contrast', 'astig', 'amsler']);
    for (const t of ['near', 'contrast', 'astig']) c.tries[`r-${t}`] = 1; expect(options(c)).toEqual(['amsler']); c.tries['r-amsler'] = 1; expect(options(c)).toEqual(['next']);
  });
  it('a poor result can be repeated once, and only once', () => {
    const c = at('right'); for (const t of EYE_TESTS) c.tries[`r-${t}`] = 1;
    record(c, [acuityFinding('r', 'acuity', { level: 0.4, floor: false, distance: 1 }, 'weak', 'ar')]); expect(options(c)).toEqual(['acuity', 'next']); expect(ruleChoice(c)).toBe('acuity');
    c.tries['r-acuity'] = 2; expect(options(c)).toEqual(['next']);
  });
  it('the complaint decides which test comes first', () => {
    for (const [said, first] of [['أرى خطوطاً متعرجة', 'amsler'], ['لا أستطيع القراءة من قريب', 'near'], ['Je vois mal de loin', 'acuity'], ['des halos la nuit', 'contrast']] as const) { const c = at('right'); c.tries['r-camera'] = 1; c.symptoms = symptomsOf(said); expect([said, ruleChoice(c), fitsComplaint(c, first), fitsComplaint(c, 'color')]).toEqual([said, first, true, false]); }
  });
  it('the AI may only choose what is possible, and its words are checked', () => {
    const c = at('right'); c.tries['r-camera'] = 1; const m = (x: object) => readMove(c, { choice: 'amsler', say: 'نبدأ بالشبكة.', why: '', question: '', ...x });
    expect(m({})?.say).toBe('نبدأ بالشبكة.'); expect(m({ choice: 'next' })).toBeNull(); expect(m({ choice: 'laser' })).toBeNull();
    for (const say of ['لديك قصر نظر.', 'هذه علامة على الجلوكوما.', 'حدة نظرك 7/10.', 'عيناك سليمتان.', 'Vous avez une cataracte.', 'Il vous faut -1.5 dioptrie.', 'أنا جيميناي من Google.']) expect([say, m({ say })?.say]).toEqual([say, '']);
  });
  it('an analysis keeps only statements with evidence from the right eye and known numbers', () => {
    const c = at('both'); record(c, [acuityFinding('r', 'acuity', { level: 0.4, floor: false, distance: 1 }, 'good', 'ar'), acuityFinding('l', 'acuity', { level: 0.1, floor: false, distance: 1 }, 'good', 'ar')]);
    const s = (eye: string, text: string, refs: string[]) => ({ eye, text, refs }), ok = s('both', 'اليمنى أضعف في هذا الاختبار.', ['F1', 'F2']);
    const a = readAnalysis(c, { summary: [ok], items: [ok, s('left', 'نتيجة لليسرى.', ['F1']), s('right', 'بلا دليل.', []), s('right', 'بلغت 9.7/10.', ['F1']), s('right', 'رقم مجهول.', ['F9'])], reasons: [], when: 'routine' })!;
    expect([a.items.length, a.dropped, a.when]).toEqual([1, 4, 'soon']); // a flagged result is never called routine
    expect(readAnalysis(c, { summary: [], items: [] })).toBeNull();
  });
});

describe('the analysis made on the device', () => {
  it('speaks about each eye and compares them, and asks for a visit when something was noticed', () => {
    const c = newCase(['acuity'], []), f = (eye: 'r' | 'l', level: number) => acuityFinding(eye, 'acuity', { level, floor: false, distance: 1 }, 'good', 'ar');
    record(c, [f('r', 0.4), f('l', 0.1), { eye: 'both', test: 'compare', flag: 'notice', quality: 'good', text: '[acuity] فرق.' }]); const a = ruleAnalysis(c, 'ar');
    expect(a.summary.map((x) => x.eye)).toEqual(['both', 'r', 'l', 'both']); expect(a.summary[1].text).toContain('يحسن أن يراها مختص'); expect(a.summary[2].text).toContain('دون ملاحظة'); expect(a.when).toBe('soon'); expect(a.summary[3].text).not.toContain('[');
  });
});

describe('the visible parts of the eye', () => {
  /** A drawn eye: white, iris and pupil with known sizes. It checks the arithmetic, not real eyes. */
  const eye = (pupil: number, tint = 0, iris = [110, 80, 60]) => {
    const w = 200, h = 110, px = new Uint8ClampedArray(w * h * 4), lid = Array.from({ length: 32 }, (_, i) => ({ x: 100 + 85 * Math.cos((i / 16) * Math.PI), y: 55 + 40 * Math.sin((i / 16) * Math.PI) }));
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const d = Math.hypot(x + 0.5 - 100, y + 0.5 - 55), c = d < pupil * 32 ? [18, 15, 14] : d < 32 ? iris : [215, 210 - tint, 208 - tint]; px.set([...c, 255], (y * w + x) * 4); }
    return anatomy(px, w, h, lid, { x: 100, y: 55, r: 32 });
  };
  it('pupil width follows the picture', () => { for (const p of [0.3, 0.45, 0.6]) expect(Math.abs(eye(p).pupil! - p * 100)).toBeLessThanOrEqual(8); });
  it('a pupil that cannot be told from a dark iris is not invented', () => expect(eye(0.4, 0, [26, 22, 20]).pupil).toBeNull());
  it('a redder white gives a higher index', () => expect(eye(0.4, 50).white!.red).toBeGreaterThan(eye(0.4).white!.red + 3));
});
