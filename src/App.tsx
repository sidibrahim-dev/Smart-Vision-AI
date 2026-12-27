import { lazy, Suspense, useEffect, useState } from 'react';
import { Link, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { FileText, GitCompareArrows, MessageCircle, ScanFace, UserRound } from 'lucide-react';
import { useI18n } from './i18n';
import { refreshIfOld } from './lib/fresh';
import { Crash } from './components/Crash';
import { Developer } from './components/Developer';
import { Logo, Mark } from './components/Logo';

import Exam from './pages/Exam';
const Prescription = lazy(() => import('./pages/Prescription'));
const Compare = lazy(() => import('./pages/Compare'));
const Account = lazy(() => import('./pages/Account'));
const Assistant = lazy(() => import('./pages/Assistant'));

/** `hosted`: on a public address. `days`: after how long everything is deleted by itself (0: never). */
export interface Site { ai: boolean; accounts: boolean; hosted: boolean; days: number }
/** No answer is not a "no": the form stays usable, and the server decides when it is sent. */
const NONE: Site = { ai: false, accounts: true, hosted: false, days: 0 };
let status: Promise<Site> | undefined;
const ask = () => (status ??= fetch('/api/status', { cache: 'no-store' }).then((r) => { if (!r.ok) throw r.status; return r.json(); }).then((j) => ({ ai: !!j.ai, accounts: !!j.accounts, hosted: !!j.hosted, days: Number(j.days) || 0 })).catch(() => { status = undefined; return NONE; })); // asked again by the next page
/** null until the server has answered. */
export function useAi() {
  const [on, set] = useState<boolean | null>(null);
  useEffect(() => { void ask().then((s) => set(s.ai)); }, []);
  return on;
}
/** `accounts`: can an account be made from here? null: not known yet. */
export function useSite() {
  const [site, set] = useState<Site | null>(null);
  useEffect(() => { void ask().then(set); }, []);
  return site;
}

export function App() {
  const { t, toggle, lang } = useI18n();
  const { pathname } = useLocation();
  const links = [['/prescription', t.nav.rx], ['/compare', t.nav.compare], ['/assistant', t.nav.chat]] as const;
  const tabs = [['/', t.nav.home, ScanFace], ['/prescription', t.nav.rx, FileText], ['/compare', t.nav.compare, GitCompareArrows], ['/assistant', t.nav.chat, MessageCircle]] as const;
  useEffect(() => {
    window.scrollTo(0, 0);
    const name = pathname === '/account' ? t.account.mine : links.find(([to]) => pathname.startsWith(to))?.[1];
    document.title = name ? `${name} · Smart Vision AI` : 'Smart Vision AI';
  }, [pathname, lang]);
  useEffect(() => { void refreshIfOld(); }, [pathname]);
  useEffect(() => {
    const look = () => { if (!document.hidden) void refreshIfOld(); }, timer = setInterval(look, 60000);
    document.addEventListener('visibilitychange', look); addEventListener('focus', look);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', look); removeEventListener('focus', look); };
  }, []);

  return (
    <div className="min-h-dvh flex flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-3">{t.nav.skip}</a>
      <header className="print:hidden border-b border-line bg-white">
        <div className="mx-auto max-w-6xl h-16 px-4 flex items-center gap-1 min-[420px]:gap-6">
          <Link to="/" className="shrink-0 flex"><Logo /></Link>
          <nav className="menu hidden lg:flex flex-1 justify-center gap-6 text-[15px]">
            {([['/', t.nav.home], ...links] as const).map(([to, label]) => <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `py-5 border-b-2 -mb-px transition-colors ${isActive ? 'border-gold text-navy font-medium' : 'border-transparent text-muted hover:text-navy'}`}>{label}</NavLink>)}
          </nav>
          <NavLink to="/account" className="menu ms-auto lg:ms-0 min-h-11 min-w-11 justify-center inline-flex items-center gap-1.5 text-sm font-medium text-navy hover:text-gold-ink" data-testid="account"><UserRound className="size-5 text-gold-ink" aria-hidden /><span className="max-sm:sr-only">{t.account.mine}</span></NavLink>
          <button onClick={toggle} lang={lang === 'ar' ? 'fr' : 'ar'} className="min-[420px]:-ms-3 [[data-exam]_&]:ms-auto min-h-11 max-[359px]:px-1 px-3 text-sm font-medium text-gold-ink hover:text-navy">{t.nav.switchLang}</button>
        </div>
      </header>
      <main id="main" className="flex-1 w-full">
        <Suspense fallback={<p className="min-h-dvh p-10 text-center text-muted">{t.common.loading}</p>}>
          <div key={pathname} className="page"><Crash>
            <Routes>
              <Route path="/" element={<Exam />} />
              <Route path="/scanner/exam" element={<Exam />} />
              <Route path="/scanner/report" element={<Exam report />} />
              <Route path="/prescription" element={<Prescription />} />
              <Route path="/compare" element={<Compare />} />
              <Route path="/account" element={<Account />} />
              <Route path="/assistant" element={<Assistant />} />
              {/* Pages that no longer exist: an old bookmark opens the home page. */}
              {['/tests/*', '/about', '/scanner'].map((p) => <Route key={p} path={p} element={<Navigate to="/" replace />} />)}
              <Route path="*" element={<p className="p-16 text-center">{t.common.notFound}</p>} />
            </Routes>
          </Crash></div>
        </Suspense>
      </main>
      <footer className="print:hidden border-t border-line mt-16 pb-24 lg:pb-0">
        <div className="mx-auto max-w-6xl px-4 py-6 flex flex-wrap gap-x-6 gap-y-2 justify-between text-sm text-muted">
          <div className="w-full"><Developer className="btn-line max-sm:w-full" /></div>
          <div className="flex items-center gap-3"><Mark className="w-9 shrink-0" /><p>{t.common.notMedical}</p></div><p className="font-medium text-gold-ink" data-testid="by">{t.common.by}</p>
        </div>
      </footer>
      <nav className="menu print:hidden lg:hidden fixed inset-x-0 bottom-0 z-30 bg-white border-t border-line grid grid-cols-4 pb-[env(safe-area-inset-bottom)]">
        {tabs.map(([to, label, Icon]) => <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `flex flex-col items-center gap-1 pt-2.5 pb-2 text-[11px] leading-tight text-center ${isActive ? 'text-navy font-semibold' : 'text-muted'}`}>{({ isActive }) => <><Icon className={`size-5 ${isActive ? 'text-gold-ink' : ''}`} aria-hidden />{label}</>}</NavLink>)}
      </nav>
    </div>
  );
}
