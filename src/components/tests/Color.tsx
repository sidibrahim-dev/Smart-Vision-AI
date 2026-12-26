import { useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../../i18n';
import { colorVerdict, css, makeDots, makePlates, type Plate } from '../../lib/color';
import { saveResult } from '../../lib/results';
import type { Outcome } from './types';
import { Num } from '../ui';

const SIZE = 800;
function draw(canvas: HTMLCanvasElement, plate: Plate) {
  const pen = canvas.getContext('2d')!;
  // Plate coordinates run from -200 to 200.
  pen.setTransform(SIZE / 400, 0, 0, SIZE / 400, SIZE / 2, SIZE / 2);
  pen.clearRect(-200, -200, 400, 400);
  for (const dot of makeDots(plate)) { pen.fillStyle = css(dot.linear); pen.beginPath(); pen.ellipse(dot.x, dot.y, dot.r, dot.r, 0, 0, 2 * Math.PI); pen.fill(); }
}

export function Color({ onDone }: { onDone: (o: Outcome) => void }) {
  const { t } = useI18n(), a = t.tests.color;
  const plates = useMemo(() => makePlates(Math.floor(Math.random() * 2 ** 31)), []);
  const [i, setI] = useState(0), [val, setVal] = useState(''), answers = useRef<string[]>([]), canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => draw(canvas.current!, plates[i]), [i, plates]);
  const next = (v: string) => {
    answers.current[i] = v; setVal('');
    if (i + 1 < plates.length) return setI(i + 1);
    const r = colorVerdict(plates, answers.current);
    saveResult('color', { date: new Date().toISOString(), ...r });
    onDone({ verdict: a.verdict[r.verdict], refer: r.verdict !== 'clear', extra: a.note });
  };
  return (
    <div className="max-w-sm mx-auto text-center">
      <p className="text-muted">{a.plate} <Num>{i + 1}</Num> {a.of} <Num>{plates.length}</Num></p>
      <canvas ref={canvas} width={SIZE} height={SIZE} data-testid="plate" data-number={import.meta.env.DEV ? plates[i].number : undefined} className="w-full max-w-80 mx-auto my-4 aspect-square" role="img" aria-label={a.short} />
      <output className="block h-12 text-3xl font-display text-navy tracking-widest" dir="ltr">{val || '–'}</output>
      <div className="grid grid-cols-5 gap-2 mt-2" dir="ltr">{[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((n) => <button key={n} className="btn-line p-0! tabular-nums text-lg" onClick={() => setVal((v) => (v + n).slice(-2))}>{n}</button>)}</div>
      <div className="mt-3 grid grid-cols-[auto_1fr] gap-2"><button className="btn-line" disabled={!val} onClick={() => setVal('')}>{a.erase}</button><button className="btn-main" disabled={!val} onClick={() => next(val)}>{t.common.next}</button></div>
      <button className="btn-line w-full mt-2" onClick={() => next('')}>{a.none}</button>
    </div>
  );
}
