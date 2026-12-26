import { useState, type FormEvent } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Loader2, LogIn } from 'lucide-react'
import { ApiError, api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Mark } from '@/components/mark'
import { PasswordInput } from '@/components/password-input'

export function Login() {
  const go = useNavigate()
  const [word, setWord] = useState(''), [busy, setBusy] = useState(false), [wrong, setWrong] = useState('')
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setWrong('')
    try { await api('/api/login', 'POST', { password: word }); setWord(''); await go({ to: '/', replace: true }) }
    catch (x) { const s = x instanceof ApiError ? x.status : 0; setWrong(s === 429 ? 'محاولات كثيرة خاطئة. انتظر ربع ساعة ثم حاول.' : s === 401 ? 'كلمة المرور غير صحيحة.' : 'لا يوجد اتصال بالخادم. تأكد من أن نافذة الموقع مفتوحة.') }
    finally { setBusy(false) }
  }
  return (
    <div className='grid min-h-svh place-items-center bg-[#0e1b33] p-4'>
      <div className='w-full max-w-sm'>
        <div className='mb-8 grid justify-items-center gap-4 text-white'>
          <Mark className='w-24' />
          <p className='font-display text-2xl font-semibold' dir='ltr'>Smart Vision <span className='text-[#c9a961]'>AI</span></p>
        </div>
        <Card>
          <CardHeader><CardTitle className='text-lg'><h1>لوحة التحكم</h1></CardTitle><CardDescription>للمسؤول وحده.</CardDescription></CardHeader>
          <CardContent>
            <form onSubmit={submit} className='grid gap-3'>
              <Label htmlFor='word'>كلمة المرور</Label>
              <PasswordInput id='word' name='password' autoComplete='current-password' dir='ltr' autoFocus required maxLength={200} value={word} onChange={(e) => setWord(e.target.value)} aria-invalid={!!wrong} />
              {wrong && <p role='alert' className='text-sm text-destructive'>{wrong}</p>}
              <Button className='mt-2 h-10' disabled={busy || !word}>{busy ? <Loader2 className='animate-spin' /> : <LogIn className='rtl:rotate-180' />}دخول</Button>
            </form>
          </CardContent>
        </Card>
        <p className='mt-6 text-center text-sm text-[#c9a961]'>أُنشئ وطُوّر بواسطة سيدي إبراهيم</p>
      </div>
    </div>
  )
}
