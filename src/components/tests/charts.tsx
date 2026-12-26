import { useLayoutEffect, useRef, type SVGProps } from 'react';
import { wholePixelE } from '../../lib/acuity';

const block = (x: number, y: number, w: number, h: number) => `M${x} ${y}h${w}v${h}h${-w}z`;
/**
 * Tumbling E on the usual five-unit grid: a spine and three equal arms. Drawn in whole screen pixels and placed on
 * a whole pixel, so the arms are equally thick and the letter looks the same in all four directions.
 */
export function TumblingE({ size, turn, ...rest }: { size: number; turn: number } & SVGProps<SVGSVGElement>) {
  const ref = useRef<SVGSVGElement>(null), dpr = devicePixelRatio, { side, arm, tops } = wholePixelE(size * dpr);
  useLayoutEffect(() => {
    const el = ref.current!;
    el.style.left = el.style.top = '0';
    const b = el.getBoundingClientRect(), off = (v: number) => (Math.round(v * dpr) - v * dpr) / dpr;
    el.style.left = `${off(b.left)}px`;
    el.style.top = `${off(b.top)}px`;
  });
  return <svg {...rest} ref={ref} role="img" style={{ position: 'relative', overflow: 'visible', width: side / dpr, height: side / dpr }} viewBox={`0 0 ${side} ${side}`} shapeRendering="crispEdges">
    <path transform={`rotate(${turn} ${side / 2} ${side / 2})`} d={block(0, 0, arm, side) + tops.map((y) => block(arm, y, side - arm, arm)).join('')} />
  </svg>;
}

const HOURS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
/**
 * Astigmatic dial: six meridians 30° apart, named by the clock hours at their ends. Lines reach 100 units from the centre.
 * Meridian 0 is vertical (12-6), meridian 3 horizontal (3-9).
 */
export function ClockDial({ label, picked, onPick }: { label: string; picked: number | null; onPick?: (meridian: number) => void }) {
  const at = (hour: number) => ({ x: 112 * Math.sin((hour * Math.PI) / 6), y: -112 * Math.cos((hour * Math.PI) / 6) });
  return (
    <svg role="img" aria-label={label} viewBox="-124 -124 248 248" className="mx-auto my-4 max-w-md w-full">
      {HOURS.slice(0, 6).map((h) => h % 6).map((m) => (
        <g key={m} data-testid={`line-${m}`} transform={`rotate(${m * 30})`} className={onPick && 'cursor-pointer'} onClick={onPick && (() => onPick(m))}>
          {onPick && <rect x="-9" y="-103" width="18" height="206" fill="#c9a961" fillOpacity={picked === m ? 0.35 : 0} />}
          <path d="M-4-100v78m4 0v-78m4 0v78M-4 22v78m4 0V22m4 0v78" fill="none" stroke="#000" strokeWidth="1.7" />
        </g>
      ))}
      {HOURS.map((h) => <text key={h} {...at(h)} dy=".35em" textAnchor="middle" fontSize="9.6">{h}</text>)}
      <circle r="2.8" />
    </svg>
  );
}

/** Amsler chart drawn in millimetres of the printed original: a 100 mm square ruled every 5 mm, with a fixation dot. */
export function AmslerChart({ label }: { label: string }) {
  const SIDE = 100, STEP = 5;
  let ruling = '';
  for (let mm = 0; mm <= SIDE; mm += STEP) ruling += `M${mm},0v${SIDE}M0,${mm}h${SIDE}`;
  return (
    <svg role="img" aria-label={label} viewBox={`-0.5 -0.5 ${SIDE + 1} ${SIDE + 1}`} className="bg-white mx-auto my-5 max-w-md w-full">
      <path d={ruling} fill="none" stroke="#000" strokeWidth="0.3" />
      <ellipse cx={SIDE / 2} cy={SIDE / 2} rx="1.5" ry="1.5" />
    </svg>
  );
}
