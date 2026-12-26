import type { ReactNode } from 'react';
export const Page = ({ title, lead, children, wide }: { title: string; lead?: string; children: ReactNode; wide?: boolean }) => (
  <div className={`mx-auto px-4 pt-10 md:pt-14 ${wide ? 'max-w-6xl' : 'max-w-3xl'}`}>
    <h1>{title}</h1>{lead && <p className="mt-2 text-muted max-w-2xl">{lead}</p>}
    <div className="mt-8">{children}</div>
  </div>
);
/** Numbers and signs always read left to right. */
export const Num = ({ children, className = '' }: { children: ReactNode; className?: string }) => <bdi dir="ltr" className={`tabular-nums ${className}`}>{children}</bdi>;
