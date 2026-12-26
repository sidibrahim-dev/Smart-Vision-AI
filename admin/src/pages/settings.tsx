import { useState, type FormEvent, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { toast } from 'sonner'
import { ApiError, api, size, time, type Settings } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { PageFrame } from '@/components/layout/page'
import { PasswordInput } from '@/components/password-input'

const EVENTS: Record<string, string> = { backup: 'نسخة احتياطية يومية', 'backup-failed': 'تعذّرت النسخة الاحتياطية', tidy: 'حذف تلقائي للبيانات القديمة', login: 'دخول', 'login-wrong': 'محاولة دخول بكلمة خاطئة', 'login-blocked': 'محاولة دخول أثناء الإيقاف', password: 'تغيير كلمة المرور', settings: 'تغيير إعدادات البريد', 'delete-person': 'حذف ملف شخص', 'delete-exam': 'حذف فحص', 'taken-back': 'مستخدم حذف فحصه', 'delete-photos': 'حذف صور فحص', account: 'حساب جديد', 'own-photos': 'مستخدم حذف صوره وتقاريره', 'own-account': 'مستخدم حذف حسابه وكل بياناته', 'download-pdf': 'تنزيل تقرير', 'download-face': 'تنزيل صورة وجه', 'download-right': 'تنزيل صورة عين يمنى', 'download-left': 'تنزيل صورة عين يسرى' }
const MAIL_ERRORS: Record<string, string> = { EAUTH: 'رفض خادم البريد اسم المستخدم أو كلمة المرور. في Gmail يلزم «كلمة مرور التطبيقات»، لا كلمة مرور حسابك.', ECONNECTION: 'لا يوجد اتصال بخادم البريد.', ESOCKET: 'لا يوجد اتصال آمن بخادم البريد.', ETIMEDOUT: 'لم يُجب خادم البريد في الوقت المحدد.', EDNS: 'اسم خادم البريد غير صحيح، أو لا يوجد إنترنت.', EENVELOPE: 'رفض خادم البريد عنوان المستلم.' }
const mailError = (c: string) => MAIL_ERRORS[c] ?? `تعذّر الإرسال (${c}).`
const Field = ({ id, label, children }: { id: string; label: string; children: ReactNode }) => <div className='grid gap-2'><Label htmlFor={id}>{label}</Label>{children}</div>

function Mail({ s }: { s: Settings }) {
  const queries = useQueryClient(), [m, setM] = useState({ ...s.mail, pass: '' }), [busy, setBusy] = useState(false)
  const set = (k: keyof typeof m, v: string | number | boolean) => setM({ ...m, [k]: v })
  const saved = (['on', 'to', 'host', 'port', 'user'] as const).every((k) => m[k] === s.mail[k]) && !m.pass
  async function save(e: FormEvent) {
    e.preventDefault(); setBusy(true)
    try { const n = await api<Settings>('/api/settings', 'PUT', m); queries.setQueryData(['settings'], n); setM({ ...n.mail, pass: '' }); toast.success('حُفظت الإعدادات.') } catch (x) { toast.error(x instanceof ApiError && x.status === 400 ? 'تأكد من البريد وخادم الإرسال والمنفذ.' : 'لم تُحفظ الإعدادات.') } finally { setBusy(false) }
  }
  async function test() {
    setBusy(true)
    try { await api('/api/settings/test', 'POST', {}); toast.success('أُرسلت الرسالة. تأكد من وصولها إلى بريدك.') } catch (x) { toast.error(x instanceof ApiError ? mailError(x.code) : 'تعذّر الإرسال.') } finally { setBusy(false); void queries.invalidateQueries({ queryKey: ['settings'] }) }
  }
  return (
    <Card>
      <CardHeader><CardTitle><h2>إشعارك بالبريد (اختياري)</h2></CardTitle><CardDescription>رسالة إليك أنت عند حفظ فحص جديد، بالوقت فقط. لا يُرسل شيء إلى المستخدمين، والموقع يعمل كاملاً دونه.</CardDescription></CardHeader>
      <CardContent>
        <form onSubmit={save} className='grid gap-5'>
          <label className='flex items-center gap-3 font-medium'><Switch checked={m.on} onCheckedChange={(v) => set('on', v)} />إرسال إشعار عند حفظ فحص جديد</label>
          <div className='grid gap-4 @2xl/content:grid-cols-2'>
            <Field id='to' label='بريدك الذي يستقبل الإشعار'><Input id='to' type='email' dir='ltr' value={m.to} onChange={(e) => set('to', e.target.value)} /></Field>
            <Field id='user' label='حساب الإرسال'><Input id='user' dir='ltr' autoComplete='off' value={m.user} onChange={(e) => set('user', e.target.value)} /></Field>
            <Field id='host' label='خادم الإرسال (SMTP)'><Input id='host' dir='ltr' value={m.host} onChange={(e) => set('host', e.target.value)} /></Field>
            <Field id='port' label='المنفذ'><Input id='port' type='number' dir='ltr' value={m.port} onChange={(e) => set('port', Number(e.target.value))} /></Field>
            <Field id='pass' label={s.mail.hasPass ? 'كلمة مرور التطبيقات (محفوظة، اكتبها لتغييرها فقط)' : 'كلمة مرور التطبيقات'}><PasswordInput id='pass' dir='ltr' autoComplete='off' value={m.pass} onChange={(e) => set('pass', e.target.value)} /></Field>
          </div>
          <p className='text-sm text-muted-foreground'>في Gmail اكتب «كلمة مرور التطبيقات» من حساب Google. لا تكتب كلمة مرور حسابك.</p>
          {s.mailError && <p role='alert' className='text-sm text-destructive'>آخر محاولة إرسال فشلت: {mailError(s.mailError)}</p>}
          <div className='flex flex-wrap gap-2'><Button disabled={busy || saved}>حفظ</Button><Button type='button' variant='outline' disabled={busy || !saved || !s.mail.to} onClick={test}>إرسال رسالة تجريبية</Button></div>
        </form>
      </CardContent>
    </Card>
  )
}

function Password() {
  const go = useNavigate(), [now, setNow] = useState(''), [next, setNext] = useState(''), [again, setAgain] = useState(''), [wrong, setWrong] = useState('')
  async function save(e: FormEvent) {
    e.preventDefault(); setWrong(next !== again ? 'الكلمتان الجديدتان غير متطابقتين.' : ''); if (next !== again) return
    try { await api('/api/password', 'POST', { now, next }); toast.success('تغيّرت كلمة المرور. ادخل بالكلمة الجديدة.'); await go({ to: '/login', replace: true }) }
    catch (x) { const s = x instanceof ApiError ? x.status : 0; setWrong(s === 403 ? 'كلمة المرور الحالية غير صحيحة.' : s === 429 ? 'محاولات كثيرة خاطئة. انتظر ربع ساعة.' : s === 400 ? 'الكلمة الجديدة قصيرة: 10 أحرف على الأقل.' : 'لم تتغير كلمة المرور.') }
  }
  return (
    <Card>
      <CardHeader><CardTitle><h2>كلمة مرور اللوحة</h2></CardTitle><CardDescription>إن نسيتها، فشغّل set-admin.bat على هذا الحاسوب.</CardDescription></CardHeader>
      <CardContent><form onSubmit={save} className='grid gap-4'>
        <Field id='now' label='الكلمة الحالية'><PasswordInput id='now' dir='ltr' autoComplete='current-password' value={now} onChange={(e) => setNow(e.target.value)} /></Field>
        <Field id='next' label='الكلمة الجديدة (10 أحرف على الأقل)'><PasswordInput id='next' dir='ltr' autoComplete='new-password' value={next} onChange={(e) => setNext(e.target.value)} /></Field>
        <Field id='again' label='أعد كتابتها'><PasswordInput id='again' dir='ltr' autoComplete='new-password' value={again} onChange={(e) => setAgain(e.target.value)} /></Field>
        {wrong && <p role='alert' className='text-sm text-destructive'>{wrong}</p>}
        <Button className='justify-self-start' disabled={!now || next.length < 10 || !again}>تغيير الكلمة</Button>
      </form></CardContent>
    </Card>
  )
}

export function SettingsPage() {
  const { data: s, error } = useQuery({ queryKey: ['settings'], queryFn: () => api<Settings>('/api/settings') })
  return (
    <PageFrame title='الإعدادات'>
      {error && <p role='alert' className='text-destructive'>تعذّر تحميل الإعدادات.</p>}
      {s ? <div className='grid items-start gap-6 @5xl/content:grid-cols-[1fr_22rem]'>
        <Mail s={s} />
        <Password />
        <Card className='@5xl/content:col-span-2'>
          <CardHeader><CardTitle><h2>سجل النشاط</h2></CardTitle><CardDescription>آخر 30 حدثاً، دون أسماء. حجم البيانات المحفوظة: {size(s.bytes)}</CardDescription></CardHeader>
          <CardContent><ul className='divide-y text-sm'>{s.events.map((e, i) => <li key={i} className='flex justify-between gap-4 py-2'><span>{EVENTS[e.what] ?? e.what}</span><span className='text-muted-foreground'>{time(e.t)}</span></li>)}</ul></CardContent>
        </Card>
      </div> : !error && <Skeleton className='h-64' />}
    </PageFrame>
  )
}
