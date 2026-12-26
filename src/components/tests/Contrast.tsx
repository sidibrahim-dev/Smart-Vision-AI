import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from 'lucide-react';
import { useI18n } from '../../i18n';
import { answer, bestLevel, startAcuity, type AcuityState } from '../../lib/acuity';
import { saveResult } from '../../lib/results';
import type { TestProps } from './types';
import { TumblingE } from './charts';

/** Weber contrast in percent. The screen is not calibrated, so results compare a person's two eyes on one screen only. */
export const PERCENTS = [50, 25, 13, 6.5, 4.5, 3, 2.2, 1.5];
/** Grey for a contrast on white, for the usual screen curve (gamma 2.2). */
export const greyFor = (percent: number) => Math.round(255 * (1 - percent / 100) ** (1 / 2.2));
const TURN = { right: 0, down: 90, left: 180, up: 270 } as const;
type Dir = keyof typeof TURN;
const pick = () => (Object.keys(TURN) as Dir[])[Math.floor(Math.random() * 4)];

export function Contrast({ onDone, onEye, only, onOne }: TestProps) {
  const { t } = useI18n(), a = t.tests.contrast, A = t.tests.acuity, size = innerWidth < 600 ? 90 : 150;
  const [eye, setEye] = useState<'od' | 'os'>(only ?? 'od'), [st, setSt] = useState<AcuityState | null>(null), [dir, setDir] = useState<Dir>(pick);
  const od = useRef<number | null>(null), tellEye = useRef(onEye); tellEye.current = onEye;
  useEffect(() => tellEye.current?.(eye), [eye]);
  const reply = useCallback((d: Dir | null) => {
    if (!st) return;
    const n = answer(st, d === dir); setDir(pick());
    if (n.phase !== 'done') return setSt(n);
    const v = bestLevel(n);
    if (only) return onOne?.({ percent: v });
    if (eye === 'od') { od.current = v; setEye('os'); setSt(null); return; }
    const x = od.current ?? 100, y = v ?? 100, refer = Math.max(x, y) > 10 || Math.max(x, y) / Math.min(x, y) >= 1.9;
    saveResult('contrast', { date: new Date().toISOString(), eyes: { od: od.current, os: v }, refer });
    onDone({ refer, verdict: a.verdict[refer ? 'refer' : 'ok'] });
  }, [st, dir, eye, only, onOne, onDone, a]);
  useEffect(() => {
    if (!st) return;
    const key = (e: KeyboardEvent) => { const d = ({ ArrowRight: 'right', ArrowDown: 'down', ArrowLeft: 'left', ArrowUp: 'up' } as Record<string, Dir>)[e.key]; if (d && !e.repeat) { e.preventDefault(); reply(d); } };
    addEventListener('keydown', key); return () => removeEventListener('keydown', key);
  }, [st, reply]);
  const Btn = ({ d, Icon, cls }: { d: Dir; Icon: typeof ArrowUp; cls: string }) => <button className={`btn-line size-16 p-0! ${cls}`} aria-label={A.dirs[d]} onClick={() => reply(d)}><Icon className="size-7" aria-hidden /></button>;
  if (!st) return <div className="text-center py-8"><h2>{eye === 'od' ? t.common.right : t.common.left}</h2><p className="mt-3 text-lg">{A.cover[eye]}</p><button className="btn-main mt-6" onClick={() => setSt(startAcuity(PERCENTS))}>{A.ready}</button></div>;
  const g = greyFor(st.levels[st.idx]);
  return <>
    <p className="text-center text-muted">{eye === 'od' ? t.common.right : t.common.left}</p>
    <div className="grid place-items-center bg-white" style={{ height: size + 50 }}><TumblingE data-testid="optotype" data-dir={dir} data-level={st.levels[st.idx]} size={size} turn={TURN[dir]} fill={`rgb(${g} ${g} ${g})`} aria-label={A.ask} /></div>
    <p className="text-center font-medium">{A.ask}</p>
    <div className="mt-4 mx-auto w-fit grid grid-cols-3 gap-2" dir="ltr"><Btn d="up" Icon={ArrowUp} cls="col-start-2" /><Btn d="left" Icon={ArrowLeft} cls="col-start-1 row-start-2" /><Btn d="right" Icon={ArrowRight} cls="col-start-3 row-start-2" /><Btn d="down" Icon={ArrowDown} cls="col-start-2 row-start-3" /></div>
    <button className="btn-line mt-4 mx-auto flex!" onClick={() => reply(null)}>{A.cant}</button>
  </>;
}
