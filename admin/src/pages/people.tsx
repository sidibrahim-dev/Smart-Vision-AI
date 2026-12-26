import { useEffect, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { ChevronLeft, ChevronRight, Search } from 'lucide-react'
import { api, day, type PersonRow } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { PageFrame } from '@/components/layout/page'

const PER_PAGE = 15
export function People() {
  const go = useNavigate()
  const [text, setText] = useState(''), [q, setQ] = useState(''), [page, setPage] = useState(0)
  useEffect(() => { const t = setTimeout(() => { setQ(text.trim()); setPage(0) }, 250); return () => clearTimeout(t) }, [text])
  const { data, error } = useQuery({ queryKey: ['people', q], queryFn: () => api<PersonRow[]>(`/api/people?q=${encodeURIComponent(q)}`), placeholderData: keepPreviousData })
  const pages = Math.max(1, Math.ceil((data?.length ?? 0) / PER_PAGE)), at = Math.min(page, pages - 1), rows = data?.slice(at * PER_PAGE, (at + 1) * PER_PAGE)
  return (
    <PageFrame title='الأشخاص والفحوصات' note='أصحاب الحسابات، وفحوصاتهم المحفوظة بموافقتهم.'
      side={<label className='relative w-full max-w-sm'><span className='sr-only'>بحث بالاسم أو رقم واتساب</span><Search className='absolute inset-s-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground' aria-hidden /><Input type='search' value={text} onChange={(e) => setText(e.target.value)} placeholder='بحث بالاسم أو رقم واتساب' className='h-10 ps-9' maxLength={100} /></label>}>
      {error && <p role='alert' className='text-destructive'>تعذّر تحميل القائمة.</p>}
      <div className='overflow-hidden rounded-lg border bg-card'>
        <Table>
          <TableHeader className='bg-muted'><TableRow>{['الاسم الكامل', 'رقم واتساب', 'العمر', 'الجنس', 'الفحوصات', 'آخر فحص'].map((h) => <TableHead key={h} className='h-11 text-start'>{h}</TableHead>)}</TableRow></TableHeader>
          <TableBody data-testid='people'>
            {rows?.map((p) => (
              <TableRow key={p.id} className='cursor-pointer' onClick={() => go({ to: '/people/$id', params: { id: p.id } })}>
                <TableCell className='py-3 font-medium'><Link to='/people/$id' params={{ id: p.id }} className='underline-offset-4 hover:underline' onClick={(e) => e.stopPropagation()}>{p.name}</Link></TableCell>
                <TableCell><bdi dir='ltr'>{p.phone}</bdi></TableCell><TableCell>{p.age ?? '—'}</TableCell><TableCell>{p.sex === 'm' ? 'ذكر' : p.sex === 'f' ? 'أنثى' : '—'}</TableCell><TableCell>{p.exams}</TableCell><TableCell>{day(p.last)}</TableCell>
              </TableRow>
            ))}
            {rows?.length === 0 && <TableRow><TableCell colSpan={6} className='h-28 text-center text-muted-foreground'>{q ? 'لا يوجد شخص بهذا الاسم أو الرقم.' : 'لا يوجد أشخاص محفوظون بعد.'}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </div>
      {data && data.length > 0 && <div className='flex items-center justify-between text-sm text-muted-foreground'><span>العدد: {data.length}</span>
        {pages > 1 && <span className='flex items-center gap-2'><Button variant='outline' size='icon' disabled={at === 0} onClick={() => setPage(at - 1)} aria-label='السابق'><ChevronRight /></Button>{at + 1} من {pages}<Button variant='outline' size='icon' disabled={at >= pages - 1} onClick={() => setPage(at + 1)} aria-label='التالي'><ChevronLeft /></Button></span>}</div>}
    </PageFrame>
  )
}
