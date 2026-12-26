/** The only door to the server. A lost session leads back to the sign-in page. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string
  ) {
    super(code)
  }
}
export async function api<T = { ok: true }>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const r = await fetch(path, {
    method,
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) {
    if (r.status === 401 && j.error === 'signin' && location.pathname !== '/login') location.replace('/login')
    throw new ApiError(r.status, j.error ?? 'error')
  }
  return j as T
}

export type Level = 'routine' | 'visit' | 'urgent'
export type FileKind = 'face' | 'right' | 'left' | 'pdf'
export interface Stats {
  people: number; exams: number; today: number; month: number; complete: number; returning: number; bytes: number
  levels: Record<Level, number>
  days: { date: string; count: number }[]
  recent: { id: string; person: string; date: string; level: Level; name: string }[]
}
/** Someone who has an account but has not done a check yet has only an e-mail address. */
export interface Contact { id: string; name: string; phone: string; age?: number; sex?: 'm' | 'f' }
export interface PersonRow extends Contact { exams: number; last: string }
export interface Exam {
  id: string; date: string; saved: string; level: Level; complete: boolean; age: number
  results: { title: string; lines: { label: string; value: string }[] }[]
  consent: { at: string; terms?: string }; name?: string; cleared?: string
  files: { id: string; kind: FileKind; size: number }[]
}
export interface Person extends Contact { created: string; exams: Exam[] }
export interface Settings {
  mail: { on: boolean; to: string; host: string; port: number; user: string; hasPass: boolean }
  mailError: string; bytes: number; events: { t: string; what: string }[]
}

const LOCALE = 'ar-MR-u-nu-latn-ca-gregory'
export const day = (d: string) => (d ? new Date(d).toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' }) : '—')
export const time = (d: string) => new Date(d).toLocaleString(LOCALE, { dateStyle: 'medium', timeStyle: 'short' })
export const size = (b: number) => (b < 1e6 ? `${Math.max(1, Math.round(b / 1e3))} ك.ب` : `${(b / 1e6).toFixed(1)} م.ب`)
export const LEVELS: Record<Level, string> = { routine: 'فحص دوري', visit: 'يُنصح بمراجعة مختص', urgent: 'عاجل' }
export const KINDS: Record<FileKind, string> = { face: 'صورة الوجه', right: 'العين اليمنى', left: 'العين اليسرى', pdf: 'تقرير PDF' }
