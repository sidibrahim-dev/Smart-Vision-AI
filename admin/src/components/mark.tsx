import { BOX, MARK } from '../../../src/components/brand'

/** The mark of the site itself, in its colours for a dark background. */
export const Mark = ({ className, light }: { className?: string; light?: boolean }) => (
  <svg viewBox={`${BOX.x} ${BOX.y} ${BOX.w} ${BOX.h}`} className={className} aria-hidden>
    {MARK.map((m) => (m[3] ? <path key={m[0]} d={m[0]} fill='none' stroke={m[light ? 2 : 1]} strokeWidth={m[3]} strokeLinecap='round' /> : <path key={m[0]} d={m[0]} fill={m[light ? 2 : 1]} />))}
  </svg>
)
