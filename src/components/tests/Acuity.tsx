import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from 'lucide-react';
import { store, useI18n } from '../../i18n';
import { NOMINAL_PX_PER_MM, answer, bestLevel, optotypeMm, reachedLimit, startAcuity, toTenths, usableLevels, type AcuityState } from '../../lib/acuity';
import { saveResult, type AcuityEye } from '../../lib/results';
import type { TestProps } from './types';
import { Num } from '../ui';
import { CardCalibration } from './CardCalibration';
import { TumblingE } from './charts';

const DIST = [0.4, 1, 2, 3];
const TURN = { right: 0, down: 90, left: 180, up: 270 } as const;
type Dir = keyof typeof TURN;
const DIRS = Object.keys(TURN) as Dir[];
const pick = () => DIRS[Math.floor(Math.random() * 4)];
const maxPx = () => Math.min(innerWidth - 48, innerHeight * 0.5, 620);

export function Acuity({ onDone, onEye, auto, only, onOne, near }: TestProps & { near?: boolean }) {
  const { t } = useI18n(), a = t.tests.acuity;
  const narrow = innerWidth < 600;
  const saved = store<{ ppm: number; dpr: number }>('sv.ppm');
  // Browser zoom changes the size of a CSS pixel, so a calibration is only valid at the same pixel ratio.
  const [ppm, setPpm] = useState(saved && saved.dpr === devicePixelRatio ? saved.ppm : narrow ? 6 : NOMINAL_PX_PER_MM);
  const [stage, setStage] = useState<'card' | 'cover' | 'test'>(auto && saved && saved.dpr === devicePixelRatio && usableLevels(near || narrow ? 0.4 : 1, saved.ppm, devicePixelRatio, maxPx()).length >= 4 ? 'cover' : 'card');
  const [dist, setDist] = useState(narrow || near ? 0.4 : auto ? 1 : 2);
  const [eye, setEye] = useState<'od' | 'os'>(only ?? 'od');
  const [st, setSt] = useState<AcuityState | null>(null);
  const [dir, setDir] = useState<Dir>(pick);
  const first = useRef<AcuityEye | null>(null);
  const tellEye = useRef(onEye); tellEye.current = onEye;
  useEffect(() => { if (stage === 'cover') tellEye.current?.(eye); }, [stage, eye]);
  const levels = usableLevels(dist, ppm, devicePixelRatio, maxPx());

  const reply = useCallback((d: Dir | null) => {
    if (!st) return;
    const n = answer(st, d === dir);
    setDir(pick());
    if (n.phase !== 'done') return setSt(n);
    const r: AcuityEye = { level: bestLevel(n), floor: reachedLimit(n) };
    if (only) return onOne?.({ ...r, distance: dist });
    if (eye === 'od') { first.current = r; setEye('os'); setStage('cover'); setSt(null); return; }
    const od = first.current!, weak = (e: AcuityEye) => e.level === null || (e.level > 0.1 + 1e-9 && !e.floor);
    const refer = weak(od) || weak(r) || Math.abs((od.level ?? 1.1) - (r.level ?? 1.1)) >= 0.2 - 1e-9;
    saveResult(near ? 'near' : 'acuity', { date: new Date().toISOString(), distance: dist, eyes: { od, os: r }, refer });
    onDone({ verdict: a.verdict[refer ? 'refer' : 'ok'], refer, extra: dist < 1 ? a.near : undefined });
  }, [st, dir, eye, dist, a, onDone, only, onOne, near]);

  useEffect(() => {
    if (stage !== 'test') return;
    const key = (e: KeyboardEvent) => {
      const d = ({ ArrowRight: 'right', ArrowDown: 'down', ArrowLeft: 'left', ArrowUp: 'up' } as Record<string, Dir>)[e.key];
      if (d && !e.repeat) { e.preventDefault(); reply(d); }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [stage, reply]);

  if (stage === 'card') {
    return <>
      <CardCalibration pxPerMm={ppm} onChange={setPpm} narrow={narrow} />
      {auto || near ? <p className="mt-8 text-lg font-medium text-navy">{a.sitAt} <Num>{dist < 1 ? dist * 100 : dist}</Num> {dist < 1 ? a.cm : a.m}</p> : <fieldset className="mt-8"><legend className="font-medium text-navy">{a.distance}</legend>
        <div className="mt-3 flex flex-wrap gap-2">{DIST.map((d) => <button key={d} aria-pressed={dist === d} onClick={() => setDist(d)} className={`btn border ${dist === d ? 'bg-navy text-white border-navy' : 'border-line'}`}><Num>{d < 1 ? d * 100 : d}</Num>{d < 1 ? a.cm : a.m}</button>)}</div>
      </fieldset>}
      {levels.length < 4 ? <p className="mt-4 text-gold-ink" role="alert">{a.tooFew}</p> : <p className="mt-4 text-sm text-muted">{a.limit} <Num>{toTenths(levels.at(-1)!)}</Num></p>}
      <button className="btn-main mt-6" disabled={levels.length < 4} onClick={() => { store('sv.ppm', { ppm, dpr: devicePixelRatio }); setStage('cover'); window.scrollTo(0, 0); }}>{t.common.next}</button>
    </>;
  }
  if (stage === 'cover') return (
    <div className="text-center py-10"><h2>{eye === 'od' ? t.common.right : t.common.left}</h2><p className="mt-3 text-lg">{a.cover[eye]}</p>{(auto || near) && <p className="mt-1 text-muted">{a.sitAt} <Num>{dist < 1 ? dist * 100 : dist}</Num> {dist < 1 ? a.cm : a.m}</p>}
      <button className="btn-main mt-8" onClick={() => { setSt(startAcuity(levels)); setStage('test'); }}>{a.ready}</button></div>
  );
  const s = st!, size = optotypeMm(dist, s.levels[s.idx]) * ppm;
  const Btn = ({ d, Icon, cls }: { d: Dir; Icon: typeof ArrowUp; cls: string }) => <button className={`btn-line size-16 p-0! ${cls}`} aria-label={a.dirs[d]} onClick={() => reply(d)}><Icon className="size-7" aria-hidden /></button>;
  return <>
    <p className="text-center text-muted">{eye === 'od' ? t.common.right : t.common.left}</p>
    <div className="grid place-items-center" style={{ height: Math.max(130, optotypeMm(dist, s.levels[0]) * ppm + 32) }}>
      <TumblingE data-testid="optotype" data-dir={dir} data-level={s.levels[s.idx]} size={size} turn={TURN[dir]} aria-label={a.ask} />
    </div>
    <p className="text-center font-medium">{a.ask}</p>
    <div className="mt-4 mx-auto w-fit grid grid-cols-3 gap-2" dir="ltr">
      <Btn d="up" Icon={ArrowUp} cls="col-start-2" /><Btn d="left" Icon={ArrowLeft} cls="col-start-1 row-start-2" /><Btn d="right" Icon={ArrowRight} cls="col-start-3 row-start-2" /><Btn d="down" Icon={ArrowDown} cls="col-start-2 row-start-3" />
    </div>
    <button className="btn-line mt-4 mx-auto flex!" onClick={() => reply(null)}>{a.cant}</button>
  </>;
}
