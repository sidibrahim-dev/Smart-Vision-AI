import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ar, type Dict } from './ar';
import { fr } from './fr';
import type { Lang } from '../lib/knowledge';

// To add English or Hassaniya: write a file of type Dict and list it here (and in Lang).
const DICTS: Record<Lang, Dict> = { ar, fr };
const Ctx = createContext<{ t: Dict; lang: Lang; toggle: () => void }>(null!);
export const useI18n = () => useContext(Ctx);

export function store<T>(key: string, value?: T): T | null {
  try {
    if (value !== undefined) { localStorage.setItem(key, JSON.stringify(value)); return value; }
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch { return null; }
}

export function I18n({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(() => (store<string>('sv.lang') === 'fr' ? 'fr' : 'ar'));
  useEffect(() => { document.documentElement.lang = lang; document.documentElement.dir = DICTS[lang].dir; }, [lang]);
  const v = useMemo(() => ({ t: DICTS[lang], lang, toggle: () => setLang(store<Lang>('sv.lang', lang === 'ar' ? 'fr' : 'ar') ?? (lang === 'ar' ? 'fr' : 'ar')) }), [lang]);
  return <Ctx value={v}>{children}</Ctx>;
}
