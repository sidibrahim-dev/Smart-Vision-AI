import { BOX, MARK } from './brand';

export const Mark = ({ dark, className = '' }: { dark?: boolean; className?: string }) => <svg viewBox={`${BOX.x} ${BOX.y} ${BOX.w} ${BOX.h}`} className={className} aria-hidden>{MARK.map((m) => { const c = m[dark ? 1 : 2]; return m[3] ? <path key={m[0]} d={m[0]} fill="none" stroke={c} strokeWidth={m[3]} strokeLinecap="round" /> : <path key={m[0]} d={m[0]} fill={c} />; })}</svg>;
/** The mark with the name. The name always reads left to right. */
export function Logo({ dark, stacked, className = '' }: { dark?: boolean; stacked?: boolean; className?: string }) {
  return (
    <span dir="ltr" data-testid="logo" className={`inline-flex items-center font-display font-semibold leading-none ${stacked ? 'flex-col gap-6 text-3xl lg:text-4xl' : 'gap-2 text-lg max-[359px]:text-base'} ${dark ? 'text-white' : 'text-navy'} ${className}`}>
      <Mark dark={dark} className={stacked ? 'mark w-52 lg:w-72' : 'w-11 max-[359px]:w-8'} />
      <span className="whitespace-nowrap">Smart Vision <span className={dark ? 'text-gold' : 'text-gold-ink'}>AI</span></span>
    </span>
  );
}
