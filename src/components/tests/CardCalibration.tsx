import { useI18n } from '../../i18n';
import { ID1_CARD } from '../../lib/acuity';

/**
 * The user matches a frame to a real bank or identity card; the known card size then gives the screen's pixels per millimetre.
 * Narrow screens use the short side of the card, because the long side does not fit.
 */
export function CardCalibration({ pxPerMm, onChange, narrow }: { pxPerMm: number; onChange: (pxPerMm: number) => void; narrow: boolean }) {
  const { t } = useI18n(), a = t.tests.acuity;
  const [across, down] = narrow ? [ID1_CARD.short, ID1_CARD.long] : [ID1_CARD.long, ID1_CARD.short];
  const least = 120, most = Math.min(innerWidth - 32, 736), frame = pxPerMm * across;
  const setFrame = (px: number) => onChange(Math.max(least, Math.min(most, px)) / across);
  const step = (by: number, sign: string, name: string) => <button className="btn-line px-4!" aria-label={name} onClick={() => setFrame(frame + by)}>{sign}</button>;
  return <>
    <h2>{a.calib}</h2><p className="mt-2 text-muted">{a.calibText}</p>
    <div className="overflow-hidden my-6">
      <div data-testid="card" style={{ width: frame, height: Math.min(200, pxPerMm * down) }} className="mx-auto grid place-items-center px-4 text-center text-sm text-muted bg-mist border-2 border-navy rounded-xl">{narrow ? a.cardShort : a.card}</div>
    </div>
    <div dir="ltr" className="flex items-center gap-3">
      {step(-1, '−', a.smaller)}
      <input className="flex-1 h-11 accent-navy" aria-label={a.calib} type="range" step={1} min={least} max={most} value={Math.round(frame)} onChange={(e) => setFrame(e.target.valueAsNumber)} />
      {step(1, '+', a.larger)}
    </div>
  </>;
}
