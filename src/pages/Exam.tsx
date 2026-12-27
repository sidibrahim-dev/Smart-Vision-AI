import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Check as Tick, Eye, Minus, MousePointerClick, ScanEye, ShieldCheck, Volume2, VolumeX } from 'lucide-react';
import { useI18n } from '../i18n';
import { useAi } from '../App';
import { Num } from '../components/ui';
import { Report } from '../components/Report';
import { EyePanels, drawEyes, useEyeViews } from '../components/Room';
import { Info } from '../components/Info';
import { Logo, Mark } from '../components/Logo';
import type { Person } from '../lib/person';
import { useAccount } from '../lib/account';
import { Acuity } from '../components/tests/Acuity';
import { Amsler } from '../components/tests/Amsler';
import { Astig } from '../components/tests/Astig';
import { Color } from '../components/tests/Color';
import { Contrast } from '../components/tests/Contrast';
import { eyeOf, fitsComplaint, newCase, options, readAnalysis, readMove, record, ruleAnalysis, ruleChoice, caseForAi, triesOf, type AnyTest, type Case, type Eye as Side, type Move } from '../lib/brain';
import { acuityFinding, amslerFinding, astigFinding, blinkFinding, cameraFinding, colorFinding, compareEyes, contrastFinding, followFinding, headFinding, partsFinding, photoFinding, putCompare, skippedFinding, type EyeScreens, type Kept, type Screens } from '../lib/findings';
import { NOMINAL_PX_PER_MM, usableLevels } from '../lib/acuity';
import { store } from '../i18n';
import type { TestProps } from '../components/tests/types';
import { gazeHorizontal, headTurn, irisDistance, irisPosition } from '../lib/eye';
import { CenterCheck, FollowCheck, HEAD, LOOKS, STAGES, makeCheck, pointAt, type Baseline, type Check, type AiEyes, type EyeNumbers, type ExamReport, type Hint, type StageId, type State, type StepId, type StepResult } from '../lib/exam';
import { openCamera, trackFace, type CameraError } from '../lib/live';
import { POSES, Shooter, describe, eyeBox, type Photo, type Pose } from '../lib/photos';
import { loadExam, loadResults, saveExam, saveFace, savePhotos, saveResult, type TestId } from '../lib/results';
import { Speaker } from '../voice/speak';
import { written, type LineId } from '../voice/lines';

const TIP: Partial<Record<Hint, LineId>> = { noFace: 'hNoFace', far: 'hFar', pose: 'hPose', dark: 'hDark', headStill: 'hHeadStill', wrongEye: 'hWrongEye', bothClosed: 'hBothClosed', notSeen: 'hNotSeen' };
type Screen = TestId;
const TEST: Record<Screen, { Run: (p: TestProps) => React.ReactNode; line: LineId; /** Watched distance in metres. */ at?: number }> = {
  acuity: { Run: Acuity, line: 'tAcuity', at: 1 }, near: { Run: (p) => <Acuity {...p} near />, line: 'tNear', at: 0.4 }, contrast: { Run: Contrast, line: 'tContrast' }, color: { Run: Color, line: 'tColor' }, astig: { Run: Astig, line: 'tAstig' }, amsler: { Run: Amsler, line: 'tAmsler' },
};
const isScreen = (t: string): t is Screen => t in TEST;
/** Which tests this screen can show properly from a distance at which the person still reaches the buttons. */
function abilities(): { can: AnyTest[]; cannot: AnyTest[] } {
  const saved = store<{ ppm: number; dpr: number }>('sv.ppm'), narrow = innerWidth < 600, ppm = saved && saved.dpr === devicePixelRatio ? saved.ppm : narrow ? 6 : NOMINAL_PX_PER_MM;
  const sizes = (m: number) => usableLevels(m, ppm, devicePixelRatio, Math.min(innerWidth - 48, innerHeight * 0.5, 620)), all: AnyTest[] = ['camera', 'acuity', 'near', 'contrast', 'astig', 'amsler', 'follow', 'blink', 'head', 'color'];
  const cannot: AnyTest[] = [...(narrow || sizes(1).length < 4 ? ['acuity' as const] : []), ...(sizes(0.4).length < 4 ? ['near' as const] : [])];
  return { can: all.filter((t) => !cannot.includes(t)), cannot };
}
const median = (a: number[]) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : undefined);
/** Time without success before a spoken tip, and before the attempt ends. */
const TIP_AFTER = 6000, ASK_AFTER = 15000;
type Mode = 'speaking' | 'thinking' | 'watching' | 'waiting';
type Intent = 'repeat' | 'skip';
class Stopped extends Error {}

/** The separate test pages and the comparison of dates keep pairs, so a pair is stored as soon as both eyes are done. */
function keepPair(id: Screen, s: Screens) {
  const a = s.r[id as keyof EyeScreens] as any, b = s.l[id as keyof EyeScreens] as any, date = new Date().toISOString(); if (!a || !b) return;
  const bad = (x: any) => x.level === null || (x.level > 0.1 + 1e-9 && !x.floor), size = (x: any) => ({ level: x.level, floor: x.floor });
  if (id === 'acuity' || id === 'near') saveResult(id, { date, distance: b.distance, eyes: { od: size(a), os: size(b) }, refer: bad(a) || bad(b) || Math.abs((a.level ?? 1.1) - (b.level ?? 1.1)) >= 0.2 - 1e-9 });
  if (id === 'contrast') { const x = a.percent ?? 100, y = b.percent ?? 100; saveResult(id, { date, eyes: { od: a.percent, os: b.percent }, refer: Math.max(x, y) > 10 || Math.max(x, y) / Math.min(x, y) >= 1.9 }); }
  if (id === 'astig') saveResult(id, { date, eyes: { od: a.index, os: b.index } });
  if (id === 'amsler') saveResult(id, { date, eyes: { od: a.altered, os: b.altered } });
}

/**
 * The check sends nothing: photos and measurements are analysed on this device. The external examiner stays in the code
 * but off, because the owner removed its consent box. Never turn it on without asking the person first.
 */
const SEND: boolean = false;

export default function Exam({ report }: { report?: boolean }) {
  const go = useNavigate(), saved = report ? loadExam() : null;
  useEffect(() => { if (report && !loadExam()) go('/', { replace: true }); }, [report, go]);
  if (report) return saved ? <Report data={saved} /> : null;
  return <Guide />;
}

function Guide() {
  const { t, lang } = useI18n(), e = t.exam, ai = useAi(), go = useNavigate(), me = useAccount();
  /** One page with the details and the agreement, then the camera. The back button leads home from both. */
  const at_ = useLocation().state as { details?: boolean; gone?: boolean } | null, asked = !!at_?.details, details = () => { setErr(null); window.scrollTo(0, 0); go('/', { state: { details: true } }); };
  const video = useRef<HTMLVideoElement>(null), canvas = useRef<HTMLCanvasElement>(null), dot = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<'intro' | 'loading' | 'run'>('intro'), [err, setErr] = useState<CameraError | null>(null);
  const [caption, setCaption] = useState(''), [mode, setMode] = useState<Mode>('speaking');
  const [retry, setRetry] = useState(false), [step, setStep] = useState<StepId | null>(null), [st, setSt] = useState<State | null>(null);
  const [results, setResults] = useState<StepResult[]>([]), [muted, setMuted] = useState(false);
  const [phase, setPhase] = useState<StageId | null>(null), [test, setTest] = useState<{ id: Screen; eye?: Side; key: number } | null>(null), [mind, setMind] = useState<{ file: Case; why: string; busy: string; rules: boolean } | null>(null), [far, setFar] = useState<{ m: number; ok: boolean } | null>(null), [shots, setShots] = useState<Photo[]>([]), [face, setFace] = useState(false), [ready, setReady] = useState(false);
  const views = useEyeViews();
  const testEnd = useRef<((x: { done: boolean; value?: any }) => void) | null>(null);
  const pick = useRef<((i: Intent) => void) | null>(null), end = useRef<(() => void) | null>(null), quit = useRef<() => void>(() => {}), speaker = useRef<Speaker>(null!);
  speaker.current ??= new Speaker();
  const words = useRef(t); words.current = t;
  const tongue = useRef(lang); tongue.current = lang;
  useEffect(() => () => end.current?.(), []);
  // Back button during the check: this is the same page to the browser, so the camera has to be turned off here.
  useEffect(() => { if (!asked && end.current) { end.current(); setStage('intro'); } }, [asked]);
  // During the check there is nothing to choose, so the menus step aside.
  useEffect(() => { document.documentElement.toggleAttribute('data-exam', stage !== 'intro'); return () => document.documentElement.removeAttribute('data-exam'); }, [stage]);

  async function start(person: Person, consent: string) {
    setErr(null); setStage('loading'); setResults([]); setPhase(null); setTest(null); setStep(null); setShots([]); setFace(false); setReady(false); setMind(null); setFar(null);
    const useMind = SEND && !!ai, shooter = new Shooter(); let hadFace = false, wearing: boolean | undefined;
    let iris = { base: [] as number[], right: [] as number[], left: [] as number[] };
    let cur: StepId | null = null, open: Baseline | null = null, side: Side | null = null;
    /** Distance during a screen test, one value for each picture with a face in it. */
    let watchAt = 0, dist: number[] = [], frames = 0, warned = 0;
    const abort = new AbortController(), sp = speaker.current;
    let stream: MediaStream | undefined, untrack = () => {}, lock: { release(): Promise<void> } | undefined, check: Check | null = null, seen: ((s: State) => void) | null = null;
    sp.unlock();
    // Nobody is filmed in the background: a hidden page gets no picture at all, and after a minute the camera is released.
    let away = 0;
    const hidden = () => { clearTimeout(away); stream?.getVideoTracks().forEach((x) => { x.enabled = !document.hidden; }); if (document.hidden) away = window.setTimeout(() => fail('left'), 60000); };
    const leave = () => end.current?.();
    document.addEventListener('visibilitychange', hidden); addEventListener('pagehide', leave);
    end.current = () => { clearTimeout(away); document.removeEventListener('visibilitychange', hidden); removeEventListener('pagehide', leave); abort.abort(); sp.stop(); untrack(); stream?.getTracks().forEach((x) => x.stop()); if (video.current) video.current.srcObject = null; void lock?.release().catch(() => {}); end.current = null; };
    const fail = (c: CameraError) => { end.current?.(); setErr(c); setStage('intro'); };
    const off = abort.signal, alive = () => { if (off.aborted) throw new Stopped(); };

    try { stream = await openCamera('user', true); } catch (c) { if (!off.aborted) fail(c as CameraError); return; }
    if (off.aborted) return stream.getTracks().forEach((x) => x.stop());
    stream.getVideoTracks()[0].onended = () => fail('busy');
    hidden();
    const v = video.current!; v.srcObject = stream; await v.play().catch(() => {});
    let lastPaint = 0;
    const say = async (id: LineId) => { alive(); setMode('speaking'); setCaption(written(id, tongue.current)); await sp.say(id, tongue.current); alive(); };
    // The assistant starts talking at once; the tracking model loads meanwhile.
    setStage('run'); window.scrollTo(0, 0);
    const hello = say('welcome').catch(() => {});
    try {
      const stopTracking = await trackFace(v, canvas.current!, {
        mirror: true, eyesOnly: () => false, labels: () => words.current.scan,
        onFrame: (f, now) => {
          drawEyes(v, f?.raw ?? null, views); if (!!f !== hadFace) setFace(hadFace = !!f);
          if (watchAt) {
            if (!document.querySelector('[data-testid=optotype]')) { warned = now; return; } // still setting up: the person has to be at the screen
            frames++;
            if (f) {
              const d = irisDistance(f.raw, v.videoWidth, v.videoHeight), lately = (dist.push(d), dist.slice(-25)), m = median(lately)!, ok = m > watchAt * 0.65 && m < watchAt * 1.5;
              if (now - lastPaint > 400) { lastPaint = now; setFar({ m, ok }); }
              if (!ok && lately.length >= 25 && now - warned > 12000) { warned = now; void sp.say(m < watchAt ? 'tooClose' : 'tooFar', tongue.current); }
            }
            return;
          }
          if (!check) return;
          const own = f ? irisPosition(f.raw) : { r: 0.5, l: 0.5 };
          const s = check.update({
            turn: f ? headTurn(f.raw) : 0.5, size: f ? eyeBox(f.raw, 'r', v.videoWidth, v.videoHeight).w / 2 / Math.max(v.videoWidth, v.videoHeight) : 0,
            t: now, face: !!f, reasons: f?.reasons ?? [], yaw: f?.pose?.yaw ?? 0, pitch: f?.pose?.pitch ?? 0, earL: f?.earL ?? 0, earR: f?.earR ?? 0, gx: f ? gazeHorizontal(f.raw) : 0.5,
            up: f ? (f.score('eyeLookUpLeft') + f.score('eyeLookUpRight')) / 2 : 0, down: f ? (f.score('eyeLookDownLeft') + f.score('eyeLookDownRight')) / 2 : 0,
          });
          if (f && s.now && cur && side) {
            const key = cur === 'center' ? 'base' : cur === 'right' || cur === 'left' ? cur : null;
            if (key) iris[key].push(own[side]);
            const wide = { r: open ? f.earR / open.earR : f.earR * 3, l: open ? f.earL / open.earL : f.earL * 3 };
            if ((POSES as string[]).includes(cur)) shooter.offer(v, f.raw, side, cur as Pose, Math.min(1.2, wide[side]), now);
            if (cur === 'closeRight') shooter.offer(v, f.raw, 'r', 'closed', 1, now);
            if (cur === 'closeLeft') shooter.offer(v, f.raw, 'l', 'closed', 1, now);
          }
          if (check instanceof FollowCheck && dot.current) { const p = pointAt(check.elapsed(now)); dot.current.style.transform = `translate(${p.x * innerWidth}px, ${p.y * innerHeight}px)`; }
          seen?.(s);
          if (now - lastPaint > 120 || s.done) { lastPaint = now; setSt(s); }
        },
      });
      if (off.aborted) return stopTracking();
      untrack = stopTracking; setReady(true);
    } catch (x) { if (import.meta.env.DEV) console.error(x); if (!off.aborted) fail('model'); return; }
    // Keeps a phone's screen on while the person follows the voice.
    // Not waited for: in some apps' browsers the answer never comes, and the check would stand still after the welcome.
    try { void (navigator as { wakeLock?: { request(t: 'screen'): Promise<{ release(): Promise<void> }> } }).wakeLock?.request('screen').then((l) => { if (off.aborted) void l.release().catch(() => {}); else lock = l; }, () => {}); } catch { /* the screen may go dark */ }

    /** Waits for a button: do the step again, or leave it. */
    const ask = async (question: LineId): Promise<'repeat' | 'skip'> => {
      let press!: (i: Intent) => void; const byButton = new Promise<Intent>((r) => { press = r; }); pick.current = press; setRetry(true);
      try { await Promise.race([say(question), byButton]); alive(); setMode('waiting'); const i = await Promise.race([byButton, new Promise<never>((_, no) => off.addEventListener('abort', () => no(new Stopped()), { once: true }))]); sp.stop(); return i; }
      finally { pick.current = null; setRetry(false); }
    };

    const from = Date.now(), file: Case = newCase(abilities().can, abilities().cannot), screens: Screens = { r: {}, l: {} }, numbers: Partial<Record<Side, EyeNumbers>> = {}, tongueAtStart = tongue.current;
    const out: ExamReport = { person, consent, date: new Date().toISOString(), answers: {}, steps: [], seconds: 0, complete: false, tests: {}, camera: `${v.videoWidth} × ${v.videoHeight}` };
    let byMind = 0, byRules = 0;
    savePhotos([]); saveFace(null); // the photos of an earlier check never appear in a new report
    const show = (x: Partial<{ why: string; busy: string; rules: boolean }>) => setMind((m) => ({ why: '', busy: '', rules: false, ...m, ...x, file: { ...file } }));
    const finish = async (complete: boolean, analysis = ruleAnalysis(file, tongue.current)) => {
      if (numbers.r && numbers.l) out.eyes = { r: numbers.r, l: numbers.l };
      try { savePhotos(shooter.photos()); } catch { savePhotos([]); } saveFace(shooter.face);
      out.brain = { file, screens, numbers, parts: shooter.parts, analysis, lang: tongueAtStart, mind: !byMind ? 'rules' : byRules ? 'mixed' : 'ai' };
      out.complete = complete; out.seconds = Math.round((Date.now() - from) / 1000); saveExam(out); };
    let ended = false; quit.current = () => { ended = true; void finish(false).then(() => { end.current?.(); go('/scanner/report'); }); };
    const examiner = async (body: object) => {
      const r = await fetch('/api/examiner', { method: 'POST', signal: AbortSignal.timeout(22000), headers: { 'content-type': 'application/json' }, body: JSON.stringify({ consent: true, lang: tongue.current, case: caseForAi(file), ...body }) });
      return r.ok ? r.json() : null;
    };
    /** The heart of the check: the case file goes to the AI, which picks one of the steps that are possible now. */
    const decide = async (): Promise<Move> => {
      const list = options(file), m = words.current.exam.mind; let move: Move | null = null;
      if (useMind && list[0] !== 'camera' && (file.phase === 'talk' || list.length > 1 || list[0] !== 'next')) { // no choice left, nothing to ask
        setMode('thinking'); setStep(null); show({ busy: m.deciding });
        try { move = readMove(file, await examiner({ options: list })); } catch { /* the rules decide */ }
        alive(); if (move) byMind++; else byRules++;
      }
      if (!move) {
        const choice = ruleChoice(file, list), again = choice !== 'ask' && choice !== 'next' && triesOf(file, choice) > 0;
        const fits = fitsComplaint(file, choice);
        move = { choice, say: '', question: '', symptoms: [], urgent: false, by: 'rules', why: choice === 'camera' ? m.first : choice === 'next' ? m.done : again ? m.again : fits ? m.fits : m.rest };
      }
      for (const x of move.symptoms) if (!file.symptoms.includes(x)) file.symptoms.push(x);
      file.decisions.push({ phase: file.phase, choice: move.choice, why: move.why, by: move.by });
      show({ busy: '', why: move.why, rules: useMind && move.by === 'rules' && list[0] !== 'camera' && move.choice !== 'next' });
      if (move.say) { setMode('speaking'); setCaption(move.say); await sp.sayText(move.say, tongue.current); alive(); }
      return move;
    };

    /** Runs one step. Only the camera, or the person's own choice to skip, ends it. */
    const run = async (id: StepId, base: Baseline | null): Promise<StepResult & { base?: Baseline }> => {
      setStep(id); setSt(null); cur = id;
      let tries = 0, frames = 0, pressedSkip = false; const hints = new Map<Hint, number>();
      /** What got in the way most of the time; a single bad picture is not a reason. */
      const reason = (): Hint => { const [h, n] = [...hints].sort((a, b) => b[1] - a[1])[0] ?? ['notSeen', 0]; return n > frames * 0.2 ? h : 'notSeen'; };
      for (;;) {
        tries++;
        await say(id);
        const now = makeCheck(id, base); let tipAt = performance.now() + TIP_AFTER; const askAt = performance.now() + (id === 'follow' ? 30000 : id === 'natural' ? 50000 : ASK_AFTER);
        setMode('watching');
        const ok = await new Promise<boolean>((done, no) => {
          let talking = false; const skipNow = (i: Intent) => { if (i === 'skip') { pressedSkip = true; close(); done(false); } };
          const watch = setInterval(() => { if (!talking && performance.now() > askAt) { close(); done(false); } }, 200), stop = () => { close(); no(new Stopped()); };
          const close = () => { clearInterval(watch); check = null; seen = null; off.removeEventListener('abort', stop); pick.current = null; sp.stop(); };
          off.addEventListener('abort', stop); pick.current = skipNow;
          check = now;
          seen = (s) => {
            frames++; if (s.hint) hints.set(s.hint, (hints.get(s.hint) ?? 0) + 1);
            if (s.done) { close(); done(true); return; }
            // The tip is spoken while watching goes on, so that a movement made meanwhile still counts.
            const failedRound = id === 'follow' && s.hint === 'notSeen';
            if (!talking && (failedRound || (performance.now() > tipAt && s.progress < 0.9 && ((id !== 'follow' && id !== 'natural') || s.hint)))) {
              const tip = TIP[s.hint ?? 'notSeen']; talking = true; tipAt = Infinity;
              if (tip) { setCaption(written(tip, tongue.current)); void sp.say(tip, tongue.current).then(() => { talking = false; tipAt = performance.now() + TIP_AFTER; }); }
            }
          };
        });
        alive();
        const status = ok ? 'seen' as const : 'skipped' as const, detail = now.detail?.();
        if (ok) return { id, status, tries, lastHint: null, detail, base: now instanceof CenterCheck ? now.baseline() : undefined };
        if (pressedSkip) { await say('skipped'); return { id, status, tries, lastHint: reason(), detail }; }
        // Nobody in the picture: the check waits. Otherwise it says what to improve, tries once more, and then records that it could not.
        if (reason() === 'noFace') { const next = await ask('retryOrSkip'); if (next === 'skip') { await say('skipped'); return { id, status, tries, lastHint: 'noFace', detail }; } hints.clear(); frames = 0; continue; }
        if (tries >= 2) { await say('skipped'); return { id, status, tries, lastHint: reason(), detail }; }
        await say(TIP[reason()] ?? 'hNotSeen'); await say('tryAgain');
      }
    };

    /** The camera looks at one eye: its own neutral position, lid, four directions and photos. */
    const lookAt = async (eye: Side) => {
      side = eye; iris = { base: [], right: [], left: [] }; let base: Baseline | null = null; const mine: StepResult[] = [];
      if (wearing !== false) { await say('takeOff'); wearing = false; }
      for (const [i, id] of LOOKS[eye].entries()) {
        let { base: b, ...r } = await run(id, base);
        // Seen, but no photo good enough to keep: one more try for the photo.
        const pose = id === 'closeRight' || id === 'closeLeft' ? 'closed' : id;
        if (r.status === 'seen' && (POSES as string[]).includes(pose) && !shooter.has(eye, pose as Pose)) { await say('blurry'); const { base: c, ...x } = await run(id, base); if (x.status === 'seen') { r = x; b = c ?? b; } }
        mine.push({ ...r, eye }); out.steps.push({ ...r, eye }); setResults([...mine]); setShots(shooter.photos());
        if (b && id !== 'back') base = open = b; if (!base && id !== 'closer') break;
        if (r.status === 'seen') await say(i % 2 ? 'next' : 'good');
      }
      side = null; cur = null; setStep(null);
      if (base) {
        const at = median(iris.base), way = (a: number[]) => { const m = median(a); return at === undefined || m === undefined ? undefined : Math.round(Math.abs(m - at) * 100); };
        numbers[eye] = { open: Math.round((eye === 'r' ? base.earR : base.earL) * 100), toRight: way(iris.right), toLeft: way(iris.left) };
      }
      record(file, [cameraFinding(eye, mine, base ? numbers[eye] : undefined, tongue.current)]);
      record(file, [partsFinding(eye, shooter.has(eye, 'center') ? shooter.parts[eye] : undefined, tongue.current)]);
      const own = shooter.photos().filter((p) => p.eye === eye);
      if (useMind && own.length) {
        setMode('thinking'); setCaption(words.current.exam.analysingAi); const ai = await describe(own); alive();
        if (ai !== 'failed') {
          const was: AiEyes = out.ai && out.ai !== 'failed' ? out.ai : { agree: 0, total: 0, unusable: 0, r: { redness: 'unclear', swelling: 'unclear' }, l: { redness: 'unclear', swelling: 'unclear' } };
          out.ai = { ...was, agree: was.agree + ai.agree, total: was.total + ai.total, unusable: was.unusable + ai.unusable, [eye]: ai[eye] };
          const f = photoFinding(eye, ai, tongue.current); if (f) record(file, [f]);
        } else out.ai ??= 'failed';
      }
    };
    /** A test on the screen. The camera keeps watching the distance where it matters. */
    const onScreen = async (id: Screen, eye?: Side) => {
      const at = TEST[id].at && innerWidth < 600 ? 0.4 : TEST[id].at ?? 0;
      if (!wearing && (id === 'acuity' || id === 'near')) { await say('putOn'); wearing = true; }
      const got = await new Promise<{ done: boolean; value?: any }>((done, no) => {
        off.addEventListener('abort', () => no(new Stopped()), { once: true }); testEnd.current = done;
        setTest({ id, eye, key: Date.now() }); window.scrollTo(0, 0); dist = []; frames = 0; warned = performance.now(); watchAt = at;
        void say(TEST[id].line).then(() => (eye && testEnd.current === done ? say(eye === 'r' ? 'coverLeft' : 'coverRight') : undefined)).catch(() => {}); // the person may start at once
      });
      testEnd.current = null; watchAt = 0; setFar(null); sp.stop(); setTest(null); alive();
      const inside = dist.filter((d) => d > at * 0.65 && d < at * 1.5).length, kept: Kept = !at ? 'good' : dist.length < frames * 0.3 ? 'unknown' : inside >= dist.length * 0.6 ? 'good' : 'weak';
      const L = tongue.current;
      if (id === 'color') { const c = loadResults().color; record(file, [got.done && c ? colorFinding(c.correct, c.total, c.verdict, L) : skippedFinding('both', 'color', L)]); out.tests!.color = got.done ? 'done' : 'skipped'; }
      else if (eye) {
        if (!got.done) record(file, [skippedFinding(eye, id, L)]);
        else {
          const x = got.value; (screens[eye] as Record<string, unknown>)[id] = { ...x, kept };
          record(file, [id === 'acuity' || id === 'near' ? acuityFinding(eye, id, x, kept, L) : id === 'contrast' ? contrastFinding(eye, x.percent, kept, L) : id === 'astig' ? astigFinding(eye, x.line, L) : amslerFinding(eye, x.altered, L)]);
          keepPair(id, screens);
        }
      }
      if (!got.done) await say('testSkipped');
    };
    const both = async (t: AnyTest) => {
      const base = (await run('center', null)).base; if (base) open = base;
      if (t === 'head') { let n = 0; for (const id of HEAD) if (base) { const { base: _, ...r } = await run(id, base); out.steps.push(r); if (r.status === 'seen') n++; } record(file, [headFinding(n, HEAD.length, tongue.current)]); }
      else {
        const id: StepId = t === 'follow' ? 'follow' : 'natural', none: StepResult = { id, status: 'skipped', tries: 1, lastHint: 'noFace' }; let r = none;
        if (base) { const { base: _, ...x } = await run(id, base); r = x; } out.steps.push(r);
        let five: StepResult | undefined; if (t === 'blink' && base) { const { base: _, ...x } = await run('blink', base); five = x; out.steps.push(x); }
        record(file, [t === 'follow' ? followFinding(r, tongue.current) : blinkFinding(r, tongue.current, five)]);
      }
      cur = null; setStep(null);
    };
    try {
      setPhase('right'); await hello;
      for (const part of ['right', 'left', 'both'] as const) {
        file.phase = part; setPhase(part); setResults([]); setStep(null); show({ why: '' }); await say(part === 'right' ? 'sRight' : part === 'left' ? 'sLeft' : 'sBoth');
        const eye = eyeOf(part);
        for (let n = 0; n < 14; n++) {
          const { choice } = await decide(); if (choice === 'next' || choice === 'ask') break;
          file.tries[`${eye}-${choice}`] = triesOf(file, choice) + 1;
          if (isScreen(choice)) await onScreen(choice, eye === 'both' ? undefined : eye); else if (choice === 'camera') await lookAt(eye as Side); else await both(choice);
          if (part === 'left') putCompare(file, compareEyes(screens, numbers, tongue.current, shooter.parts), record);
          show({}); await finish(false); // what was measured so far is safe if the page is closed now
        }
      }
      setPhase('report'); setStep(null); untrack(); stream.getTracks().forEach((x) => x.stop()); v.srcObject = null;
      show({ busy: words.current.exam.mind.analysing, why: '' }); const talk = say('sAnalysis').catch(() => {}); let analysis = null;
      if (useMind) for (let n = 0; n < 2 && !analysis; n++) try { analysis = readAnalysis(file, await examiner({ task: 'analyse' })); } catch { /* the rules write it */ }
      await talk; alive(); if (useMind) analysis ? byMind++ : byRules++;
      analysis ??= ruleAnalysis(file, tongue.current); await finish(true, analysis);
      if (analysis.by === 'ai') { setMode('speaking'); setCaption(analysis.summary[0].text); await sp.sayText(analysis.summary[0].text, tongue.current); alive(); }
      await say(analysis.when === 'routine' ? 'aRoutine' : 'aVisit'); await say('allDone');
      end.current?.(); go('/scanner/report');
    } catch (x) { if (!(x instanceof Stopped)) throw x; if (!ended) end.current?.(); }
  }

  const eyeNow: Side | null = phase === 'right' ? 'r' : phase === 'left' ? 'l' : null, steps = eyeNow ? LOOKS[eyeNow] : step && HEAD.includes(step) ? HEAD : step ? [step] : [], at = STAGES.indexOf(phase ?? 'right'), T = test ? TEST[test.id].Run : null;
  const plain = (x: string) => x.replace(/^\[\w+\] /, '');
  const Way = step === 'up' ? ArrowUp : step === 'down' ? ArrowDown : step === 'right' || step === 'headRight' ? ArrowRight : step === 'left' || step === 'headLeft' ? ArrowLeft : null;
  const watching = stage === 'run' && mode === 'watching', live = stage === 'run';
  const ModeIcon = { speaking: Volume2, thinking: ScanEye, watching: Eye, waiting: MousePointerClick }[mode];
  const btn = (i: Intent, text: string, main?: boolean) => <button key={i} className={`btn flex-1 min-w-32 ${main ? 'bg-white text-navy hover:bg-mist' : 'border border-white/30 hover:bg-white/10'}`} onClick={() => pick.current?.(i)}>{text}</button>;
  // Nobody gets to the check without the details and the agreement. The server refuses it too: it hands out neither the face model nor a place to save.
  if (asked && stage === 'intro' && me === undefined) return <p className="min-h-dvh p-10 text-center text-muted">{t.common.loading}</p>;
  return (
    <div className="mx-auto max-w-6xl px-4 pt-4 md:pt-6">
      {stage !== 'intro' && <h1 className="sr-only">{e.title}</h1>}
      {stage === 'intro' && asked && <Info me={me ?? null} error={err && t.scan.err[err]} unlock={() => speaker.current.unlock()} onReady={(p, id) => void start(p, id)} />}
      {stage === 'intro' && !asked && at_?.gone && <p role="status" className="mb-4 rounded-xl bg-gold/20 text-navy p-4 font-medium">{t.account.gone}</p>}
      {stage === 'intro' && !asked && <section className="rounded-2xl bg-navy text-white overflow-hidden grid md:grid-cols-[1.15fr_1fr] items-center">
        <div className="p-6 sm:p-10 lg:p-14">
          <div className="md:hidden mb-6"><Mark dark className="mark w-28" /><p className="mt-3 font-medium text-gold">{t.common.made}</p></div>
          <h1 className="text-white! text-4xl! lg:text-5xl! leading-tight!">{e.homeTitle}</h1>
          <p className="mt-4 text-lg text-white/80 max-w-md">{e.homeLead}</p>
          <button className="btn mt-8 min-h-16! px-10! text-xl font-semibold bg-gold text-navy hover:bg-white" onClick={details}><Eye className="size-6" aria-hidden />{e.go}</button>
          <p className="mt-6 flex gap-2 text-sm text-white/75 max-w-md"><ShieldCheck className="size-5 shrink-0 text-gold" aria-hidden />{e.cameraNote}</p>
          <p className="mt-3 flex flex-wrap gap-x-6 text-sm">{loadExam() && <Link className="min-h-11 inline-flex items-center underline underline-offset-4 text-white/85" to="/scanner/report">{e.report.last_}</Link>}</p>
        </div>
        <div className="hidden md:grid justify-items-center content-center p-10"><Logo dark stacked /><p className="mt-5 text-lg font-medium text-gold text-center">{t.common.made}</p></div>
      </section>}
      {stage === 'intro' && !asked && <><ol className="mt-8 grid gap-x-8 gap-y-6 md:grid-cols-3" data-testid="included">{e.included.map((x, i) => <li key={x.t} className="border-t-2 border-gold pt-3"><h2 className="text-xl! flex gap-2"><Num className="text-gold-ink">{i + 1}</Num>{x.t}</h2><p className="mt-2 text-muted leading-relaxed">{x.d}</p></li>)}</ol>
        <p className="notice mt-8">{t.tests.disclaimer}</p></>}
      {live && phase && <ol className="mb-4 grid grid-cols-4 gap-1.5" data-testid="stages" data-stage={phase}>{STAGES.map((s, i) => <li key={s} aria-current={i === at ? 'step' : undefined} className={`border-t-4 pt-1.5 text-xs sm:text-sm ${i < at ? 'border-navy text-muted' : i === at ? 'border-gold text-navy font-semibold' : 'border-line text-muted'}`}><Num>{i + 1}</Num><span className={i === at ? '' : 'hidden sm:inline'}> {e.stages[s]}</span></li>)}</ol>}
      {T && test && <section className="mb-4 rounded-2xl border border-line p-4 sm:p-6" data-testid="test" data-test={test.id} data-eye={test.eye} data-n={test.key}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-6"><h2>{t.tests[test.id].name}</h2>{far && TEST[test.id].at && <p className={`text-sm ${far.ok ? 'text-muted' : 'font-semibold text-gold-ink'}`} role="status">{e.distance}: <Num>{Math.round(far.m * 20) * 5}</Num> {t.tests.acuity.cm}</p>}</div>
        <div className="mt-4"><T key={test.key} auto only={test.eye ? (test.eye === 'r' ? 'od' : 'os') : undefined} onOne={(value) => testEnd.current?.({ done: true, value })} onDone={() => testEnd.current?.({ done: true })} /></div>
        <button className="link mt-6 min-h-11 block mx-auto" onClick={() => testEnd.current?.({ done: false })}>{e.testSkip}</button>
      </section>}
      <div className={stage === 'intro' ? 'hidden' : phase === 'report' ? 'rounded-2xl bg-navy text-white overflow-hidden' : 'rounded-2xl bg-navy text-white overflow-hidden lg:grid lg:grid-cols-[minmax(0,1fr)_330px]'}>
        <div className={phase === 'report' ? 'hidden' : test ? 'w-40 mx-auto lg:w-56' : 'min-w-0'}><div className="relative bg-black/40 aspect-[4/3] sm:aspect-video w-full max-h-[42dvh] sm:max-h-[44dvh]">
          <video ref={video} playsInline muted aria-label={e.title} className="absolute inset-0 size-full object-contain -scale-x-100" />
          <canvas ref={canvas} className="absolute inset-0 size-full object-contain" />
          {(stage === 'loading' || (live && !ready)) && <p role="status" className="absolute inset-0 grid place-items-center p-6 text-center"><span className="bg-navy/85 rounded-lg px-4 py-2">{stage === 'loading' ? e.allow : e.starting}</span></p>}
          {watching && Way && <Way className={`absolute size-14 text-gold drop-shadow-lg motion-safe:animate-pulse ${step === 'up' ? 'top-3 inset-x-0 mx-auto' : step === 'down' ? 'bottom-3 inset-x-0 mx-auto' : `inset-y-0 my-auto ${step === 'right' || step === 'headRight' ? 'right-3' : 'left-3'}`}`} aria-hidden />}
          {watching && step === 'alternate' && st?.eye && <p className="absolute bottom-3 inset-x-0 mx-auto w-fit rounded-full bg-gold px-5 py-2 text-lg font-semibold text-navy">{e.closeNow[st.eye]}</p>}
          {watching && st?.hint && step !== 'follow' && <p className="absolute top-3 inset-x-0 mx-auto w-fit max-w-[90%] rounded-full bg-navy/85 px-4 py-1.5 text-sm text-center" role="status">{TIP[st.hint] ? written(TIP[st.hint]!, lang) : e.report.last[st.hint]}</p>}
        </div>
          {!test && <EyePanels views={views} active={phase === 'right' ? 'r' : phase === 'left' ? 'l' : null} photos={shots} face={face} />}
        </div>
        <div className="p-5 flex flex-col gap-4">
          <div className="flex items-center gap-3 text-sm text-white/75" data-testid="mode" data-mode={mode}><span className="grid place-items-center size-9 rounded-full bg-white/10"><ModeIcon className="size-5" aria-hidden /></span>{live && e[mode]}
            <button className="ms-auto grid place-items-center size-11 rounded-lg hover:bg-white/10" aria-label={muted ? e.unmute : e.mute} onClick={() => { speaker.current.muted = !muted; if (!muted) speaker.current.stop(); setMuted(!muted); }}>{muted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}</button></div>
          <p className="min-h-20 text-xl leading-relaxed font-medium" aria-live="polite" data-testid="caption">{caption}</p>
          {retry && <div className="flex flex-wrap gap-2" data-testid="choices">{btn('repeat', e.retry, true)}{btn('skip', e.skip)}</div>}
          {live && step && <div><p className="flex justify-between text-sm text-white/75"><span>{e.step} <Num>{steps.indexOf(step) + 1}</Num> {e.of} <Num>{steps.length}</Num></span><span>{e.names[step]}</span></p>
            <div className="mt-2 h-1.5 rounded-full bg-white/15 overflow-hidden" role="progressbar" aria-label={e.names[step]} aria-valuenow={Math.round((st?.progress ?? 0) * 100)}><div className="h-full bg-glow transition-[width] duration-150" style={{ width: `${(st?.progress ?? 0) * 100}%` }} /></div></div>}
          {watching && step === 'natural' && <p className="rounded-lg bg-white text-ink p-4 text-lg leading-loose" data-testid="reading">{e.reading}</p>}
          {live && step && steps.length > 1 && <ol className="hidden lg:grid gap-1 text-sm">{steps.map((id) => { const r = results.find((x) => x.id === id); return <li key={id} className={`flex items-center gap-2 ${id === step && !r ? 'text-white font-medium' : 'text-white/60'}`}>{r ? r.status === 'seen' ? <Tick className="size-4 text-glow" aria-label={e.seen} /> : <Minus className="size-4 text-gold" aria-label={e.notSeen} /> : <span className="size-4" />}{e.names[id]}</li>; })}</ol>}
          <div className="mt-auto flex gap-2">{watching && <button className="btn flex-1 border border-white/20 hover:bg-white/10" onClick={() => pick.current?.('skip')}>{e.skip}</button>}<button className="btn flex-1 border border-white/20 hover:bg-white/10" onClick={() => (live ? quit.current() : (end.current?.(), setStage('intro')))}>{live ? e.quit : t.common.back}</button></div>
        </div>
      </div>
      {live && mind && <section className="mt-4 grid gap-x-8 gap-y-5 md:grid-cols-[1fr_1.4fr] rounded-2xl bg-mist p-5" data-testid="mind" data-choices={mind.file.decisions.map((d) => d.choice).join()}>
        <div><h2 className="text-lg!">{e.mind.title}</h2>
          <p className="mt-2 min-h-12" aria-live="polite">{mind.busy || mind.why}</p>{mind.rules && <p className="text-sm text-gold-ink">{e.mind.rules}</p>}
</div>
        {mind.file.findings.length > 0 && <div><h3 className="text-sm text-muted!">{e.mind.measured}</h3><ul className="mt-1 divide-y divide-line">{[...mind.file.findings].reverse().slice(0, 6).map((f) => <li key={f.id} className="py-2 flex gap-3 text-sm"><span className={`mt-2 size-2 shrink-0 rounded-full ${f.flag === 'notice' ? 'bg-gold' : f.flag === 'failed' ? 'bg-muted/40' : 'bg-emerald-600'}`} aria-hidden /><span><b className="font-medium text-navy">{f.eye === 'both' ? e.stages.both : t.common[f.eye === 'r' ? 'right' : 'left']}:</b> {plain(f.text)}</span></li>)}</ul></div>}
      </section>}
      {live && <p className="mt-4 flex gap-2 text-sm text-muted"><ShieldCheck className="size-5 shrink-0 text-gold-ink" aria-hidden />{phase === 'report' ? e.camOff : e.cameraNote}</p>}
      {watching && step === 'follow' && <div className="fixed inset-0 z-40 bg-navy/95" data-testid="follow" dir="ltr"><div ref={dot} className="absolute left-0 top-0"><span className="block size-8 -m-4 rounded-full bg-gold ring-8 ring-gold/25" /></div>
        <p className="absolute top-4 inset-x-4 text-center text-white/80" dir={t.dir}>{caption}</p><button className="btn absolute bottom-6 inset-x-0 mx-auto w-fit border border-white/30 text-white" onClick={() => pick.current?.('skip')}>{e.skip}</button></div>}
    </div>
  );
}
