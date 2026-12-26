import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Eye, LogOut, Trash2 } from 'lucide-react';
import { useI18n } from '../i18n';
import { Refused, leave, refresh, send, useAccount, type Account as Mine } from '../lib/account';
import { clearResults } from '../lib/results';
import { Page } from '../components/ui';

export default function Account() {
  const { t } = useI18n(), me = useAccount(), erased = useRef(false);
  if (me === undefined) return <p className="min-h-dvh p-10 text-center text-muted">{t.common.loading}</p>;
  return me ? <Own me={me} onErased={() => { erased.current = true; leave(); }} /> : <Navigate to="/" replace state={erased.current ? { gone: true } : { details: true }} />; // it is made on the page before the check
}

/** One thing at a time, with its error in words. */
function useWork() {
  const { t } = useI18n(), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const run = async (work: () => Promise<void>) => { setBusy(true); setErr(''); try { await work(); } catch (x) { setErr((t.account.errors as Record<string, string>)[x instanceof Refused ? x.code : 'network'] ?? t.account.errors.network); } finally { setBusy(false); } };
  return { busy, err, setErr, run };
}

function Own({ me, onErased }: { me: Mine; onErased: () => void }) {
  const { t, lang } = useI18n(), a = t.account, go = useNavigate(), [what, setWhat] = useState<'photos' | 'account' | null>(null), [told, setTold] = useState(''), { busy, err, setErr, run } = useWork();
  useEffect(() => { void refresh(); }, []);
  const photos = me.exams.filter((e) => e.photos).length;
  const out = () => run(async () => { await send('leave', {}); leave(); go('/', { state: { details: true } }); });
  const remove = (x: FormEvent) => { x.preventDefault(); void run(async () => {
    await send('delete', { what });
    if (what === 'account') onErased(); else { clearResults(); await refresh(); setWhat(null); setTold(a.photosGone); }
  }); };
  const pick = (w: 'photos' | 'account') => { setWhat(w); setErr(''); setTold(''); };
  return (
    <Page title={a.mine}>
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-mist p-5"><p data-testid="who"><bdi className="block font-medium text-navy break-words">{me.name}</bdi><bdi dir="ltr" className="text-sm text-muted">{me.phone}</bdi></p>
        <button className="btn-line" disabled={busy} onClick={out}><LogOut className="size-5" aria-hidden />{a.other}</button></div>
      <button className="btn-main mt-6 min-h-14! text-lg w-full sm:w-auto" onClick={() => go('/', { state: { details: true } })}><Eye className="size-5" aria-hidden />{t.exam.go}</button>
      <h2 className="mt-10">{a.kept}</h2><p className="mt-2 text-muted">{a.keptNote}</p>
      {me.exams.length ? <ul className="mt-3 divide-y divide-line border-y border-line" data-testid="mine">{me.exams.map((e) => <li key={e.date} className="py-3 flex flex-wrap justify-between gap-x-6"><span className="text-navy font-medium">{new Date(e.date).toLocaleString(lang === 'ar' ? 'ar-MR-u-nu-latn' : 'fr-FR', { dateStyle: 'long', timeStyle: 'short' })}</span><span className="text-muted">{e.photos ? a.withPhotos : a.noPhotos}</span></li>)}</ul> : <p className="mt-3">{a.none}</p>}
      <h2 className="mt-10">{a.erase}</h2><p className="mt-2 text-muted">{a.eraseNote}</p>
      {told && <p role="status" className="mt-3 font-medium text-navy">{told}</p>}{err && !what && <p role="alert" className="mt-3 text-red-700">{err}</p>}
      <div className="mt-4 flex flex-wrap gap-3"><button className="btn-line" disabled={!photos} aria-expanded={what === 'photos'} onClick={() => pick('photos')}><Trash2 className="size-5" aria-hidden />{a.erasePhotos}</button><button className="btn-line text-red-700!" aria-expanded={what === 'account'} onClick={() => pick('account')}><Trash2 className="size-5" aria-hidden />{a.eraseAll}</button></div>
      {what && <form onSubmit={remove} className="mt-5 max-w-lg rounded-xl border border-red-200 bg-red-50 p-5 grid gap-4" data-testid="erase"><p className="font-medium text-red-900">{what === 'photos' ? a.surePhotos : a.sureAll}</p>{err && <p role="alert" className="text-red-700">{err}</p>}
        <div className="flex flex-wrap gap-3"><button className="btn bg-red-700 text-white hover:bg-red-800" disabled={busy}>{busy ? a.busy : a.forever}</button><button type="button" className="btn-line" onClick={() => setWhat(null)}>{a.cancel}</button></div></form>}
    </Page>
  );
}
