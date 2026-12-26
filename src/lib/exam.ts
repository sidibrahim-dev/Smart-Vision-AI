/**
 * Guided eye check: decides from camera measurements whether the person did what was asked.
 * Pure logic, no camera and no sound, so that every rule can be tested. "Seen" means the camera saw the
 * movement; it is not a medical finding, and "not seen" may only mean poor light or a hidden eye.
 */
import type { Person } from './person.ts';
import type { Analysis, Case } from './brain.ts';
import type { Anatomy } from './anatomy.ts';
import type { Screens } from './findings.ts';
import { BlinkDetector, type QualityReason } from './eye.ts';

export interface Sample {
  t: number; face: boolean; reasons: QualityReason[]; yaw: number; pitch: number;
  /** Openness of the person's own left and right eye. */
  earL: number; earR: number;
  /** Horizontal iris position in the image: smaller = the person's right. */
  gx: number;
  /** Model scores for looking up and down, 0 to 1. */
  up: number; down: number;
  /** Nose between both sides of the face in the image, 0 to 1: smaller = head turned to the person's right. */
  turn: number;
  /** Iris position of each eye on its own, for the measured range of movement. */
  gR?: number; gL?: number;
  /** Width of one eye as a share of the longer side of the picture. */
  size?: number;
}
export type StepId = 'center' | 'closeRight' | 'closeLeft' | 'alternate' | 'up' | 'down' | 'right' | 'left' | 'headRight' | 'headLeft' | 'headStraight' | 'follow' | 'blink' | 'natural' | 'closer' | 'back';
export type StageId = 'right' | 'left' | 'both' | 'report';
/** The parts of the check. What happens inside each part is decided during the check (see brain.ts). */
export const STAGES: StageId[] = ['right', 'left', 'both', 'report'];
/** What the camera asks for when it looks at one eye. */
export const LOOKS: Record<'r' | 'l', StepId[]> = { r: ['closer', 'center', 'right', 'left', 'up', 'down', 'closeRight', 'back'], l: ['closer', 'center', 'right', 'left', 'up', 'down', 'closeLeft', 'back'] };
export const HEAD: StepId[] = ['headRight', 'headLeft', 'headStraight'];
/** Steps of checks made before version 0.4, still needed to show their reports. */
export const STEPS: StepId[] = ['center', 'closeLeft', 'closeRight', 'alternate', 'up', 'down', 'right', 'left', 'headRight', 'headLeft', 'headStraight', 'follow', 'blink'];
export const TESTS = ['acuity', 'color', 'astig', 'amsler'] as const;
export type Hint = 'noFace' | QualityReason | 'headStill' | 'wrongEye' | 'bothClosed' | 'notSeen';
export type Baseline = Pick<Sample, 'yaw' | 'pitch' | 'earL' | 'earR' | 'gx' | 'up' | 'down' | 'turn'>;
export interface State { progress: number; done: boolean; hint: Hint | null; /** The requested position is visible in this very picture, so it is worth a photo. */ now?: boolean; /** Eye to close now, in the alternating step. */ eye?: 'r' | 'l' }
export interface Check { update(s: Sample): State; /** Numbers kept for the report. */ detail?(): Record<string, number> }

export const BLINKS = 5;
export const FOLLOW_MS = 12000;
/** Position of the moving point, 0 to 1 across the screen: two sweeps sideways, then one up and down. */
export function pointAt(ms: number) {
  if (ms < 8000) return { x: 0.5 + 0.45 * Math.sin((2 * Math.PI * ms) / 4000), y: 0.5 };
  return { x: 0.5, y: 0.5 - 0.42 * Math.sin((2 * Math.PI * (Math.min(ms, FOLLOW_MS) - 8000)) / 4000) };
}

const median = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1];
/** What prevents any measurement right now. */
const blocked = (s: Sample): Hint | null => (!s.face ? 'noFace' : s.reasons.find((r) => r === 'pose' || r === 'far' || r === 'dark') ?? null);
const headMoved = (s: Sample, b: Baseline) => Math.abs(s.yaw - b.yaw) > 10 || Math.abs(s.pitch - b.pitch) > 12;

/** Time during which something was seen. Short gaps (a blink, one bad frame) cost time but do not restart it. */
class Hold {
  private ms = 0; private last = 0;
  private readonly need: number;
  constructor(need: number) { this.need = need; }
  add(ok: boolean, t: number) {
    const dt = this.last ? Math.min(t - this.last, 150) : 0;
    this.last = t;
    this.ms = Math.max(0, this.ms + (ok ? dt : -2 * dt));
    return Math.min(1, this.ms / this.need);
  }
  reset() { this.ms = 0; }
}

/** Steady look at the camera; measures this person's own neutral values. */
export class CenterCheck implements Check {
  private kept: Sample[] = [];
  update(s: Sample): State {
    const hint = blocked(s), first = this.kept[0];
    if (hint) { this.kept = []; return { progress: 0, done: false, hint }; }
    if (first && (Math.abs(s.yaw - first.yaw) > 6 || Math.abs(s.pitch - first.pitch) > 7 || Math.abs(s.gx - first.gx) > 0.08)) { this.kept = [s]; return { progress: 0, done: false, hint: 'headStill' }; }
    this.kept.push(s);
    const progress = Math.min(1, (s.t - this.kept[0].t) / 1800);
    return { progress, done: progress >= 1 && this.kept.length >= 12, hint: null, now: true };
  }
  baseline(): Baseline {
    const m = (k: keyof Baseline) => median(this.kept.map((s) => s[k]));
    // Lids are measured as "open", so that a blink during the measurement does not lower the value.
    const open = (k: 'earL' | 'earR') => [...this.kept.map((s) => s[k])].sort((a, b) => a - b)[Math.floor(this.kept.length * 0.7)];
    return { yaw: m('yaw'), pitch: m('pitch'), gx: m('gx'), up: m('up'), down: m('down'), turn: m('turn'), earL: open('earL'), earR: open('earR') };
  }
}

/**
 * Which eye is closed, compared with the person's own open eyes. The open eye usually narrows as well, so the
 * difference between both eyes counts, not only the closed one.
 */
export function closedEye(s: Sample, b: Baseline): 'r' | 'l' | 'both' | null {
  const r = s.earR / b.earR, l = s.earL / b.earL;
  if (r < 0.68 && l - r > 0.2 && l > 0.55) return 'r';
  if (l < 0.68 && r - l > 0.2 && r > 0.55) return 'l';
  return r < 0.55 && l < 0.55 ? 'both' : null;
}

class CloseCheck implements Check {
  private hold: Hold; private i = 0; private wrong = 0;
  private readonly b: Baseline; private readonly order: ('r' | 'l')[];
  constructor(b: Baseline, order: ('r' | 'l')[], ms: number) { this.b = b; this.order = order; this.hold = new Hold(ms); }
  update(s: Sample): State {
    const eye = this.order[this.i], bad = blocked(s), now = bad ? null : closedEye(s, this.b);
    const part = this.hold.add(now === eye, s.t);
    // One frame of the other eye is noise; a second or so is a mistake worth mentioning.
    this.wrong = now === null || now === eye ? 0 : this.wrong + 1;
    if (part >= 1) { this.i++; this.hold.reset(); }
    const done = this.i >= this.order.length;
    return { now: now === eye, progress: Math.min(1, (this.i + (done || part >= 1 ? 0 : part)) / this.order.length), done, eye: this.order[Math.min(this.i, this.order.length - 1)], hint: bad ?? (this.wrong > 10 ? (now === 'both' ? 'bothClosed' : 'wrongEye') : null) };
  }
}

export type Way = 'up' | 'down' | 'right' | 'left';
export function lookedAt(way: Way, s: Sample, b: Baseline) {
  if (way === 'right') return s.gx - b.gx < -0.06;
  if (way === 'left') return s.gx - b.gx > 0.06;
  if (way === 'up') return s.up - b.up > 0.18 && s.up - b.up > s.down - b.down;
  return s.down - b.down > 0.22 && s.down - b.down > s.up - b.up;
}
class LookCheck implements Check {
  private hold = new Hold(500);
  private readonly b: Baseline; private readonly way: Way;
  constructor(b: Baseline, way: Way) { this.b = b; this.way = way; }
  update(s: Sample): State {
    const bad = blocked(s) ?? (headMoved(s, this.b) ? 'headStill' : null);
    const now = !bad && lookedAt(this.way, s, this.b), progress = this.hold.add(now, s.t);
    return { progress, done: progress >= 1, hint: bad, now };
  }
}

/** Turning the whole head. The nose tells the side; the angle must agree, so that moving sideways is not a turn. */
export function headAt(way: 'headRight' | 'headLeft' | 'headStraight', s: Sample, b: Baseline) {
  const side = s.turn - b.turn, angle = Math.abs(s.yaw - b.yaw);
  if (way === 'headStraight') return Math.abs(side) < 0.08 && angle < 8;
  return angle > 10 && (way === 'headRight' ? side < -0.1 : side > 0.1);
}
class HeadCheck implements Check {
  private hold = new Hold(500);
  private readonly b: Baseline; private readonly way: 'headRight' | 'headLeft' | 'headStraight';
  constructor(b: Baseline, way: 'headRight' | 'headLeft' | 'headStraight') { this.b = b; this.way = way; }
  update(s: Sample): State {
    const hint: Hint | null = !s.face ? 'noFace' : s.reasons.includes('dark') ? 'dark' : null, now = !hint && headAt(this.way, s, this.b), progress = this.hold.add(now, s.t);
    return { progress, done: progress >= 1, hint, now };
  }
}

function correlation(a: number[], b: number[]) {
  const n = a.length, ma = a.reduce((x, y) => x + y, 0) / n, mb = b.reduce((x, y) => x + y, 0) / n;
  let ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < n; i++) { ab += (a[i] - ma) * (b[i] - mb); aa += (a[i] - ma) ** 2; bb += (b[i] - mb) ** 2; }
  return aa && bb ? ab / Math.sqrt(aa * bb) : 0;
}
/** Do the eyes move together with the point? Compares both movements, allowing the eyes to lag up to half a second. */
export class FollowCheck implements Check {
  private rows: { ms: number; h: number; v: number }[] = []; private from = -1; private frames = 0; private moved = 0; private r = { h: 0, v: 0 };
  private readonly b: Baseline;
  constructor(b: Baseline) { this.b = b; }
  /** Milliseconds since the point started. */
  elapsed(t: number) { return this.from < 0 ? 0 : t - this.from; }
  update(s: Sample): State {
    if (this.from < 0) this.from = s.t;
    const ms = s.t - this.from, bad = blocked(s) ?? (headMoved(s, this.b) ? 'headStill' : null);
    this.frames++;
    if (bad === 'headStill') this.moved++;
    if (!bad) this.rows.push({ ms, h: -(s.gx - this.b.gx), v: (s.up - this.b.up) - (s.down - this.b.down) });
    if (ms < FOLLOW_MS) return { progress: ms / FOLLOW_MS, done: false, hint: bad };
    const fit = (part: typeof this.rows, eye: 'h' | 'v') => part.length < 25 ? 0 : Math.max(...[0, 100, 200, 300, 400, 500].map((lag) => correlation(part.map((r) => r[eye]), part.map((r) => (eye === 'h' ? pointAt(r.ms - lag).x : -pointAt(r.ms - lag).y)))));
    this.r = { h: fit(this.rows.filter((r) => r.ms > 500 && r.ms < 8000), 'h'), v: fit(this.rows.filter((r) => r.ms > 8300), 'v') };
    const enough = this.rows.length >= this.frames * 0.7;
    if (enough && this.r.h >= 0.6) return { progress: 1, done: true, hint: null };
    const hint: Hint = this.moved > this.frames * 0.2 ? 'headStill' : bad ?? 'notSeen';
    this.rows = []; this.from = -1; this.frames = this.moved = 0; // the point starts again
    return { progress: 0, done: false, hint };
  }
  detail() { return { sideways: Math.round(this.r.h * 100), vertical: Math.round(this.r.v * 100) }; }
}

/** Natural blinking while the person reads: nothing is asked for, so the number is not influenced. */
export const NATURAL_MS = 25000;
class NaturalCheck implements Check {
  private eye = new BlinkDetector(); private ms = 0; private last = 0;
  update(s: Sample): State {
    const hint = !s.face ? 'noFace' as const : s.reasons.includes('far') ? 'far' as const : null, dt = this.last ? Math.min(s.t - this.last, 150) : 0; this.last = s.t;
    if (hint) this.eye.interrupt(); else { this.ms += dt; this.eye.update((s.earL + s.earR) / 2, s.t); }
    return { progress: Math.min(1, this.ms / NATURAL_MS), done: this.ms >= NATURAL_MS, hint };
  }
  detail() { return { blinks: this.eye.count, perMinute: Math.round(this.eye.count / (Math.max(this.ms, 1) / 60000)) }; }
}
/** Close enough for a detailed photo of the eye: at about 35 cm the eye fills this share of the picture. */
export const CLOSE = 0.065;
class CloserCheck implements Check {
  private hold = new Hold(600);
  update(s: Sample): State { const hint: Hint | null = !s.face ? 'noFace' : s.reasons.includes('dark') ? 'dark' : null, now = !hint && (s.size ?? 0) >= CLOSE, progress = this.hold.add(now, s.t); return { progress, done: progress >= 1, hint: hint ?? (now ? null : 'far'), now }; }
}
class BlinkCheck implements Check {
  private eye = new BlinkDetector();
  update(s: Sample): State {
    const hint = blocked(s);
    if (hint) this.eye.interrupt(); else this.eye.update((s.earL + s.earR) / 2, s.t);
    return { progress: Math.min(1, this.eye.count / BLINKS), done: this.eye.count >= BLINKS, hint };
  }
  detail() { return { blinks: this.eye.count }; }
}

export function makeCheck(id: StepId, b: Baseline | null): Check {
  if (id === 'closer') return new CloserCheck();
  if (id === 'center' || id === 'back' || !b) return new CenterCheck();
  if (id === 'closeRight') return new CloseCheck(b, ['r'], 800);
  if (id === 'closeLeft') return new CloseCheck(b, ['l'], 800);
  if (id === 'alternate') return new CloseCheck(b, ['r', 'l', 'r', 'l'], 300);
  if (id === 'follow') return new FollowCheck(b);
  if (id === 'blink') return new BlinkCheck();
  if (id === 'natural') return new NaturalCheck();
  if (id === 'headRight' || id === 'headLeft' || id === 'headStraight') return new HeadCheck(b, id);
  return new LookCheck(b, id);
}

export interface StepResult { id: StepId; /** Set when the camera looked at one eye. */ eye?: 'r' | 'l'; status: 'seen' | 'skipped'; tries: number; lastHint: Hint | null; detail?: Record<string, number> }
export type Question = 'urgent' | 'blur' | 'double' | 'glasses';
export const QUESTIONS: Question[] = ['urgent', 'blur', 'double', 'glasses'];
type TestName = (typeof TESTS)[number];
export type Seen = 'seen' | 'not_seen' | 'unclear';
/** What the AI wrote about the photos: a description of pictures, never a finding about the eye. */
export interface AiEyes { agree: number; total: number; unusable: number; r: { redness: Seen; swelling: Seen }; l: { redness: Seen; swelling: Seen } }
export interface EyeNumbers { /** Height of the opening as a share of the eye's width. */ open: number; /** Sideways iris travel as a share of the eye's width; missing when that look was not seen. */ toRight?: number; toLeft?: number }
export interface ExamReport {
  /** Asked before the check since version 0.4. */
  person?: Person;
  /** The agreement, given before the camera, under which this check is saved. */
  consent?: string;
  date: string; answers: Partial<Record<Question, boolean>>; steps: StepResult[]; seconds: number; complete: boolean;
  /** Screen tests of this check. Missing in reports made before version 0.3. */
  tests?: Partial<Record<TestName, 'done' | 'skipped'>>;
  eyes?: { r: EyeNumbers; l: EyeNumbers }; camera?: string;
  /** Set only when the person allowed the photos to be sent. */
  ai?: AiEyes | 'failed';
  /** Since version 0.4: the case file, each eye's own screen results, and the analysis. */
  brain?: { file: Case; screens: Screens; parts?: Partial<Record<'r' | 'l', Anatomy>>; numbers: Partial<Record<'r' | 'l', EyeNumbers>>; analysis: Analysis; lang: 'ar' | 'fr'; mind: 'ai' | 'mixed' | 'rules' };
}
/** Did the AI describe something in a photo that a specialist should look at? */
export const aiNoticed = (r: ExamReport) => !!r.ai && r.ai !== 'failed' && [r.ai.r, r.ai.l].some((e) => e.redness === 'seen' || e.swelling === 'seen');
/** What to advise. It depends on answers and screen tests only: a movement the camera missed is never a reason to worry anyone. */
export function advice(r: ExamReport, refer: boolean): 'urgent' | 'visit' | 'routine' {
  if (r.answers.urgent) return 'urgent';
  if (r.brain) return r.brain.analysis.when !== 'routine' || refer || aiNoticed(r) ? 'visit' : 'routine';
  return r.answers.blur || r.answers.double || refer || aiNoticed(r) ? 'visit' : 'routine';
}
