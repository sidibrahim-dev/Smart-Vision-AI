import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useSite } from '../App';
import { DeveloperNumber } from './Developer';
import { OpenOutside } from './OpenOutside';
import { useI18n } from '../i18n';
import { Refused, refresh, send, type Account } from '../lib/account';
import { EMPTY, readPerson, type Draft, type Field, type Person } from '../lib/person';
import { TERMS } from '../lib/terms';

/** The one page before the check: who it is for, and a short agreement. The camera is not asked for until the server has written both down. */
export function Info({ me, error, onReady, unlock }: { me: Account | null; error?: string | null; onReady: (p: Person, consent: string) => void; unlock: () => void }) {
  const { t } = useI18n(), k = t.info, site = useSite(), closed = site?.accounts === false, form = useRef<HTMLFormElement>(null);
  // Somebody who comes back in the same browser does not type it again.
  const [v, setV] = useState<Draft>(me ? { name: me.name, phone: me.phone, age: String(me.age ?? ''), sex: me.sex ?? '' } : EMPTY), [yes, setYes] = useState(false), [tried, setTried] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const bad = tried ? readPerson(v).bad : [], wrong = (f: Field) => bad.includes(f) && <span id={`bad-${f}`} role="alert" className="mt-1 block text-sm font-normal text-red-700">{k.bad[f]}</span>;
  async function submit(x: FormEvent) {
    x.preventDefault(); setTried(true); setErr('');
    // What the fields hold counts: some browsers fill them in without telling the page.
    const d = new FormData(form.current!), s = (f: Field) => String(d.get(f) ?? ''), now: Draft = { name: s('name'), phone: s('phone'), age: s('age'), sex: s('sex') as Draft['sex'] }, r = readPerson(now); setV(now);
    if (!r.person || !yes) return form.current?.querySelector<HTMLElement>(`[name=${r.bad[0] ?? 'agree'}]`)?.focus();
    unlock(); // browsers allow the voice only right after a press
    setBusy(true);
    try { const { consent } = await send<{ consent: string }>('start', { ...now, agree: true, terms: TERMS }); await refresh(); onReady(r.person, consent); }
    catch (e) { setErr(e instanceof Refused && e.code === 'closed' ? k.notYet : e instanceof Refused && e.code in t.account.errors ? t.account.errors[e.code as keyof typeof t.account.errors] : t.account.errors.network); }
    setBusy(false); // a camera that is refused at once brings this same page back
  }
  const field = (f: 'name' | 'phone' | 'age', extra: Record<string, unknown>, label: ReactNode = k[f]) => (
    <label className="block font-medium text-navy">{label}<input name={f} required value={v[f]} onChange={(x) => setV({ ...v, [f]: x.target.value })} aria-invalid={bad.includes(f)} aria-describedby={bad.includes(f) ? `bad-${f}` : undefined}
      className={`field mt-1.5 min-h-13! px-4! text-start! text-lg font-normal text-ink ${bad.includes(f) ? 'border-red-700!' : ''}`} {...extra} />{wrong(f)}</label>
  );
  // Nobody types anything in for a check that cannot start.
  if (closed) return <div className="mx-auto max-w-2xl pt-6 md:pt-10" data-testid="closed"><h1>{t.exam.title}</h1><p role="alert" className="mt-6 rounded-xl bg-gold/20 text-navy p-4">{site?.hosted ? k.notYet : t.account.errors.closed}</p></div>;
  return (
    <form ref={form} noValidate onSubmit={submit} className="mx-auto max-w-2xl pt-6 md:pt-10" data-testid="info">
      <h1>{k.title}</h1>
      <p className="mt-2 text-muted">{k.lead}{me && v.name && <> <button type="button" className="link min-h-11" onClick={() => { setV(EMPTY); setYes(false); setTried(false); form.current?.querySelector<HTMLInputElement>('[name=name]')?.focus(); }}>{t.account.other}</button></>}</p>
      {error && <p role="alert" className="mt-6 rounded-xl bg-gold/20 text-navy p-4">{error}</p>}
      <OpenOutside />
      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        <div className="sm:col-span-2">{field('name', { autoComplete: 'name', maxLength: 80, autoFocus: !me, enterKeyHint: 'next' })}</div>
        {field('phone', { type: 'tel', inputMode: 'tel', autoComplete: 'tel', maxLength: 22, dir: 'ltr' })}
        {field('age', { inputMode: 'numeric', maxLength: 3, autoComplete: 'off' })}
        <fieldset className="sm:col-span-2"><legend className="font-medium text-navy">{k.sex}</legend>
          <div className="mt-1.5 grid grid-cols-2 gap-3">{(['m', 'f'] as const).map((s) => <label key={s} className={`flex items-center gap-3 min-h-13 rounded-lg border px-4 cursor-pointer text-lg has-focus-visible:outline-2 has-focus-visible:outline-offset-3 has-focus-visible:outline-gold-ink ${v.sex === s ? 'border-navy bg-mist text-navy font-medium' : bad.includes('sex') ? 'border-red-700' : 'border-line hover:border-navy'}`}>
            <input type="radio" name="sex" value={s} checked={v.sex === s} onChange={() => setV({ ...v, sex: s })} className="size-5 accent-navy" />{k.sexes[s]}</label>)}</div>{wrong('sex')}</fieldset>
      </div>
      <div className={`mt-6 rounded-xl border px-4 pt-4 pb-1 text-navy ${tried && !yes ? 'border-red-700' : 'border-line bg-mist'}`}><label className="flex items-start gap-3 cursor-pointer"><input type="checkbox" name="agree" data-testid="agree" checked={yes} onChange={(x) => setYes(x.target.checked)} aria-invalid={tried && !yes} className="mt-1 size-6 shrink-0 accent-navy" /><span className="pt-0.5">{k.agree}</span></label><div className="ps-9"><DeveloperNumber /></div></div>
      {tried && !yes && <p role="alert" className="mt-1 text-sm text-red-700">{k.mustAgree}</p>}
      <details className="mt-3 text-sm text-muted" data-testid="privacy"><summary className="link inline-flex min-h-11 cursor-pointer items-center">{k.privacy}</summary><ul className="mt-1 list-disc space-y-1 ps-5">{[...k.policy, ...(site?.days ? [k.after] : [])].map((x) => <li key={x}>{x}</li>)}</ul></details>
      {err && <p role="alert" className="mt-4 text-red-700">{err}</p>}
      <button className="btn-main mt-6 w-full min-h-14! text-lg" disabled={busy}><ShieldCheck className="size-5" aria-hidden />{busy ? t.account.busy : k.go}</button>
      <p className="notice mt-6">{t.exam.emergency}</p>
    </form>
  );
}
