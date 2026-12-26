import { useRef, type RefObject } from 'react';
import { CameraOff } from 'lucide-react';
import { useI18n } from '../i18n';
import type { Pt } from '../lib/eye';
import { clear, eyeBox, type Photo } from '../lib/photos';
import { Num } from './ui';

export type EyeViews = Record<'r' | 'l', RefObject<HTMLCanvasElement | null>>;
export const useEyeViews = (): EyeViews => ({ r: useRef<HTMLCanvasElement>(null), l: useRef<HTMLCanvasElement>(null) });
/** Draws each eye, enlarged and live, from the camera picture. Mirrored like the video next to it. */
export function drawEyes(v: HTMLVideoElement, lm: Pt[] | null, views: EyeViews) {
  for (const eye of ['r', 'l'] as const) {
    const c = views[eye].current, g = c?.getContext('2d'); if (!c || !g) continue;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height);
    if (!lm) continue;
    const b = eyeBox(lm, eye, v.videoWidth, v.videoHeight, 0.4);
    g.setTransform(-1, 0, 0, 1, c.width, 0); g.drawImage(v, b.x, b.y, b.w, b.h, 0, 0, c.width, c.height);
  }
}

/** One panel for each eye: the live close-up, and under it the photos taken of that eye so far. */
export function EyePanels({ views, active, photos, face }: { views: EyeViews; active: 'r' | 'l' | null; photos: Photo[]; face: boolean }) {
  const { t } = useI18n(), e = t.exam;
  // The picture is a mirror, so the person's right eye is on the right side of the screen, in both languages.
  return <div dir="ltr" className="grid grid-cols-2 gap-px bg-white/10 border-t border-white/10">
    {(['l', 'r'] as const).map((eye) => { const own = photos.filter((p) => p.eye === eye); return (
      <section key={eye} dir={t.dir} data-testid={`eye-${eye}`} data-photos={own.length} aria-label={e.stages[eye === 'r' ? 'right' : 'left']} className={`p-2.5 sm:p-3 transition-colors ${active === eye ? 'bg-gold text-navy' : 'bg-navy text-white'}`}>
        <h2 className="flex justify-between text-sm! font-medium text-inherit!"><span>{e.stages[eye === 'r' ? 'right' : 'left']}</span><span className="font-normal opacity-80">{e.photoCount} <Num>{own.length}</Num></span></h2>
        <div className="relative mt-1.5 aspect-[5/2] rounded-lg overflow-hidden bg-black/50">
          <canvas ref={views[eye]} width={450} height={180} className="size-full" />
          {!face && <CameraOff className="absolute inset-0 m-auto size-6 text-white/40" aria-hidden />}
        </div>
        <ul className="mt-1.5 grid grid-cols-6 gap-1">{own.map((p) => <li key={p.pose}><img src={p.url} alt={e.report.pose[p.pose]} title={e.report.pose[p.pose]} className={`w-full aspect-[3/2] object-cover rounded ${clear(p) ? '' : 'opacity-50'}`} /></li>)}{own.length === 0 && <li aria-hidden className="aspect-[3/2]" />}</ul>
      </section>); })}
  </div>;
}
