import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n';
import { saveResult } from '../../lib/results';
import type { TestProps } from './types';
import { AmslerChart } from './charts';

export function Amsler({ onDone, onEye, only, onOne }: TestProps) {
  const { t } = useI18n(), a = t.tests.amsler;
  const [eye, setEye] = useState<'od' | 'os'>(only ?? 'od'), od = useRef(false);
  const tellEye = useRef(onEye); tellEye.current = onEye;
  useEffect(() => tellEye.current?.(eye), [eye]);
  const finish = (v: boolean) => {
    if (only) return onOne?.({ altered: v });
    if (eye === 'od') { od.current = v; window.scrollTo(0, 0); return setEye('os'); }
    saveResult('amsler', { date: new Date().toISOString(), eyes: { od: od.current, os: v } });
    const refer = v || od.current;
    onDone({ refer, verdict: a.verdict[refer ? 'refer' : 'ok'] });
  };
  return (
    <div className="text-center">
      <h2>{eye === 'od' ? t.common.right : t.common.left}</h2><p className="text-muted">{t.tests.acuity.cover[eye]}</p>
      <AmslerChart label={a.short} />
      <p className="font-medium max-w-md mx-auto">{a.ask}</p>
      <div className="mt-4 flex flex-wrap justify-center gap-3"><button className="btn-line" onClick={() => finish(false)}>{a.no}</button><button className="btn-line" onClick={() => finish(true)}>{a.yes}</button></div>
    </div>
  );
}
