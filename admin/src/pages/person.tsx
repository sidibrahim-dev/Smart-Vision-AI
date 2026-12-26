import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowRight, Download, ExternalLink, FileText, ImageOff, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { ApiError, KINDS, api, day, size, time, type Exam, type Person } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { LevelTag } from '@/components/level'
import { PageFrame } from '@/components/layout/page'

type File = Exam['files'][number]
const url = (f: File, save = false) => `/api/files/${f.id}${save ? '?download=1' : ''}`

export function PersonFile({ id }: { id: string }) {
  const go = useNavigate(), queries = useQueryClient()
  const { data: p, error } = useQuery({ queryKey: ['person', id], queryFn: () => api<Person>(`/api/people/${id}`) })
  const [chosen, setChosen] = useState<string>(), [zoom, setZoom] = useState<File | null>(null), [drop, setDrop] = useState<'person' | 'exam' | 'photos' | null>(null), [busy, setBusy] = useState(false)
  const back = <Button variant='outline' asChild><Link to='/people'><ArrowRight />كل الأشخاص</Link></Button>
  if (error) return <PageFrame title='ملف الشخص' side={back}><p role='alert'>{error instanceof ApiError && error.status === 404 ? 'هذا الملف غير موجود، أو حُذف.' : 'تعذّر تحميل الملف.'}</p></PageFrame>
  if (!p) return <PageFrame title='ملف الشخص' side={back}><Skeleton className='h-64' /></PageFrame>
  const exam = (p.exams.find((e) => e.id === chosen) ?? p.exams[0]) as Exam | undefined, pictures = exam?.files.filter((f) => f.kind !== 'pdf') ?? [], pdf = exam?.files.find((f) => f.kind === 'pdf'), name = p.name

  async function remove() {
    setBusy(true)
    try {
      const whole = drop === 'person'
      await api(whole ? `/api/people/${id}` : `/api/exams/${exam!.id}${drop === 'photos' ? '/photos' : ''}`, 'DELETE')
      toast.success(whole ? 'حُذف الحساب وكل بياناته نهائياً.' : drop === 'photos' ? 'حُذفت الصور والتقرير نهائياً.' : 'حُذف الفحص نهائياً.'); setDrop(null); setBusy(false) // the lists reload meanwhile
      if (whole) { queries.removeQueries({ queryKey: ['person', id] }); await go({ to: '/people', replace: true }) } else if (drop === 'exam') setChosen(undefined)
      void queries.invalidateQueries()
    } catch { toast.error('لم يُحذف شيء. حاول مرة أخرى.') } finally { setBusy(false) }
  }
  const facts = [['رقم واتساب', `\u2066${p.phone}\u2069`], ['العمر', p.age === undefined ? '' : `${p.age} سنة`], ['الجنس', p.sex === 'm' ? 'ذكر' : p.sex === 'f' ? 'أنثى' : ''], ['تاريخ الحساب', day(p.created)], ['عدد الفحوصات', String(p.exams.length)]] as const
  return (
    <PageFrame title={name} side={<div className='flex flex-wrap gap-2'>{back}<Button variant='outline' className='text-destructive' onClick={() => setDrop('person')}><Trash2 />حذف الحساب كله</Button></div>}>
      <Card className='py-5'><CardContent><dl className='grid grid-cols-2 gap-4 @3xl/content:grid-cols-6'>{facts.map(([k, v]) => <div key={k}><dt className='text-xs text-muted-foreground'>{k}</dt><dd className='mt-1 font-medium break-words'><bdi>{v || '—'}</bdi></dd></div>)}</dl></CardContent></Card>
      {!exam ? <Card className='py-10'><CardContent className='text-center text-muted-foreground'>لا يوجد فحص محفوظ في هذا الحساب.</CardContent></Card> : <div className='grid items-start gap-6 @4xl/content:grid-cols-[16rem_1fr]'>
        <Card className='gap-3 py-5'>
          <CardHeader><CardTitle><h2>سجل الفحوصات</h2></CardTitle></CardHeader>
          <CardContent className='px-3'><ul className='grid gap-1' data-testid='history'>{p.exams.map((e) => <li key={e.id}><button onClick={() => setChosen(e.id)} aria-current={e.id === exam.id} className='grid w-full justify-items-start gap-1.5 rounded-md border border-transparent px-3 py-2.5 text-start hover:bg-muted aria-[current=true]:border-[#c9a961] aria-[current=true]:bg-muted'><span className='text-sm font-medium'>{time(e.date)}</span><LevelTag level={e.level} /></button></li>)}</ul></CardContent>
        </Card>
        <div className='grid gap-6' data-testid='exam'>
          <Card>
            <CardHeader className='flex flex-wrap items-center justify-between gap-3'><CardTitle><h2>فحص {time(exam.date)}</h2></CardTitle>
              <div className='flex flex-wrap'>{exam.files.length > 0 && <Button variant='ghost' className='text-destructive' onClick={() => setDrop('photos')}><ImageOff />حذف الصور</Button>}<Button variant='ghost' className='text-destructive' onClick={() => setDrop('exam')}><Trash2 />حذف هذا الفحص</Button></div></CardHeader>
            <CardContent className='grid gap-5'>
              <ul className='grid grid-cols-1 gap-4 @xl/content:grid-cols-3'>{(['face', 'right', 'left'] as const).map((k) => { const f = pictures.find((x) => x.kind === k); return (
                <li key={k}>{f ? <button className='block w-full overflow-hidden rounded-lg border bg-muted' onClick={() => setZoom(f)} aria-label={`تكبير ${KINDS[k]}`}><img src={url(f)} alt={KINDS[k]} className={`aspect-[4/3] w-full ${k === 'face' ? 'object-contain' : 'object-cover'}`} /></button> : <div className='grid aspect-[4/3] place-items-center rounded-lg border border-dashed p-3 text-center text-sm text-muted-foreground'>{exam.cleared ? 'حُذفت الصورة' : 'لم تُلتقط صورة واضحة'}</div>}
                  <div className='mt-2 flex items-center justify-between'><span className='text-sm font-medium'>{KINDS[k]}</span>{f && <Button variant='ghost' size='sm' asChild><a href={url(f, true)} aria-label={`تنزيل ${KINDS[k]}`}><Download />تنزيل</a></Button>}</div></li>) })}</ul>
              {pdf && <div className='flex flex-wrap items-center gap-3 rounded-lg bg-muted p-4'><FileText className='size-6 text-[#a5843c]' aria-hidden /><span className='me-auto font-medium'>تقرير PDF <span className='text-sm font-normal text-muted-foreground'>({size(pdf.size)})</span></span>
                <Button variant='outline' asChild><a href={url(pdf)} target='_blank' rel='noreferrer'><ExternalLink />عرض</a></Button><Button asChild><a href={url(pdf, true)}><Download />تنزيل</a></Button></div>}
              <p className='text-sm text-muted-foreground'>وافق صاحب الفحص على التصوير والحفظ في {time(exam.consent.at)}، قبل تشغيل الكاميرا.{exam.name && exam.name !== p.name ? ` الاسم المكتوب في هذا الفحص: ${exam.name}.` : ''}{exam.cleared ? ` حُذفت صوره وتقريره في ${time(exam.cleared)}.` : ''}{exam.complete ? '' : ' أُوقف هذا الفحص قبل نهايته.'}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle><h2>نتائج الفحص</h2></CardTitle><p className='text-sm text-muted-foreground'>فحص بصري أولي كما ظهر في التقرير، وليس تشخيصاً.</p></CardHeader>
            <CardContent className='grid gap-6' data-testid='results'>{exam.results.map((s, i) => <section key={i}><h3 className='mb-2 font-semibold'>{s.title}</h3><dl className='divide-y rounded-lg border'>{s.lines.map((l, j) => <div key={j} className='flex flex-wrap justify-between gap-x-6 gap-y-1 px-4 py-2.5 text-sm'>{l.label && <dt className='text-muted-foreground'>{l.label}</dt>}<dd className={l.label ? 'font-medium' : ''}><bdi dir={/^\+?\d+$/.test(l.value) ? 'ltr' : undefined}>{l.value}</bdi></dd></div>)}</dl></section>)}</CardContent>
          </Card>
        </div>
      </div>}
      <Dialog open={!!zoom} onOpenChange={(o) => !o && setZoom(null)}><DialogContent className='sm:max-w-3xl'><DialogHeader className='text-start'><DialogTitle>{zoom && KINDS[zoom.kind]}</DialogTitle><DialogDescription>{name}{exam && `، ${time(exam.date)}`}</DialogDescription></DialogHeader>{zoom && <img src={url(zoom)} alt={KINDS[zoom.kind]} className='max-h-[70svh] w-full rounded-md object-contain' />}</DialogContent></Dialog>
      <ConfirmDialog open={!!drop} onOpenChange={(o) => !o && setDrop(null)} destructive isLoading={busy} handleConfirm={remove} confirmText='حذف نهائي'
        title={drop === 'person' ? `حذف حساب ${name}؟` : drop === 'photos' ? 'حذف صور هذا الفحص؟' : `حذف فحص ${exam ? time(exam.date) : ''}؟`}
        desc={drop === 'person' ? `سيُحذف الحساب وبياناته وصوره وتقاريره وكل فحوصاته (${p.exams.length})، ولن يستطيع صاحبه الدخول به. لا يمكن التراجع.` : drop === 'photos' ? 'ستُحذف صورة الوجه وصورتا العينين، ومعها تقرير PDF لأنه يحتوي على صور العينين. تبقى النتائج المكتوبة. لا يمكن التراجع.' : 'ستُحذف صور هذا الفحص ونتائجه وتقريره، ويبقى الحساب. لا يمكن التراجع.'} />
    </PageFrame>
  )
}
