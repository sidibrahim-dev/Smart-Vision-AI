import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n';
import { saveResult } from '../../lib/results';
import type { TestProps } from './types';
import { lineName } from '../summary';
import { Num } from '../ui';
import { ClockDial } from './charts';

export function Astig({ onDone, onEye, only, onOne }: TestProps) {
  const { t } = useI18n(), a = t.tests.astig;
  const [eye, setEye] = useState<'od' | 'os'>(only ?? 'od'), [mode, setMode] = useState<'ask' | 'pick'>('ask'), [line, setLine] = useState<number | null>(null);
  const od = useRef<number | null>(null);
  const tellEye = useRef(onEye); tellEye.current = onEye;
  useEffect(() => tellEye.current?.(eye), [eye]);
  const finish = (v: number | null) => {
    if (only) return onOne?.({ line: v === null ? null : lineName(v), index: v });
    setMode('ask'); setLine(null);
    if (eye === 'od') { od.current = v; return setEye('os'); }
    saveResult('astig', { date: new Date().toISOString(), eyes: { od: od.current, os: v } });
    const refer = v !== null || od.current !== null;
    onDone({ refer, verdict: a.verdict[refer ? 'refer' : 'ok'] });
  };
  return (
    <div className="text-center">
      <h2>{eye === 'od' ? t.common.right : t.common.left}</h2><p className="text-muted">{t.tests.acuity.cover[eye]}</p>
      <ClockDial label={a.short} picked={line} onPick={mode === 'pick' ? setLine : undefined} />
      {mode === 'ask' ? <><p className="font-medium">{a.ask}</p><div className="mt-4 flex flex-wrap justify-center gap-3"><button className="btn-line" onClick={() => finish(null)}>{a.same}</button><button className="btn-line" onClick={() => setMode('pick')}>{a.diff}</button></div></>
        : <><p className="font-medium">{a.pick}</p><p className="h-7 text-gold-ink">{line !== null && <>{a.line} <Num>{lineName(line)}</Num></>}</p><button className="btn-main mt-3" disabled={line === null} onClick={() => finish(line)}>{t.common.next}</button></>}
    </div>
  );
}
