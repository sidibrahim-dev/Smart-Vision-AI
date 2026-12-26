import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { CalendarDays, ClipboardCheck, Repeat, Users } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { LEVELS, api, day, time, type Level, type Stats } from '@/lib/api'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { LevelTag } from '@/components/level'
import { PageFrame } from '@/components/layout/page'

export function Dashboard() {
  const { data: s, error } = useQuery({ queryKey: ['stats'], queryFn: () => api<Stats>('/api/stats'), refetchInterval: 30000 })
  const tiles = s && [
    { label: 'الأشخاص', value: s.people, note: `${s.returning} أجروا أكثر من فحص`, icon: Users },
    { label: 'الفحوصات المحفوظة', value: s.exams, note: `${s.complete} مكتملة، ${s.exams - s.complete} أُوقفت قبل نهايتها`, icon: ClipboardCheck },
    { label: 'فحوصات اليوم', value: s.today, note: day(new Date().toISOString()), icon: CalendarDays },
    { label: 'آخر 30 يوماً', value: s.month, note: `بمعدل ${(s.month / 30).toFixed(1)} في اليوم`, icon: Repeat },
  ]
  return (
    <PageFrame title='الرئيسية' note='الحسابات المؤكدة، والفحوصات المحفوظة بموافقة أصحابها.'>
      {error && <p role='alert' className='text-destructive'>تعذّر تحميل الإحصائيات.</p>}

      <div className='grid gap-4 @xl/content:grid-cols-2 @5xl/content:grid-cols-4'>
        {tiles ? tiles.map(({ label, value, note, icon: Icon }) => (
          <Card key={label} className='gap-2 py-5' data-tile={label}>
            <CardHeader className='flex items-center justify-between'><CardTitle className='text-sm font-medium'>{label}</CardTitle><Icon className='size-5 text-[#a5843c]' aria-hidden /></CardHeader>
            <CardContent><p className='font-display text-3xl font-semibold'>{value}</p><p className='mt-1 text-xs text-muted-foreground'>{note}</p></CardContent>
          </Card>
        )) : [0, 1, 2, 3].map((i) => <Skeleton key={i} className='h-32' />)}
      </div>
      {s && (
        <div className='grid gap-4 @4xl/content:grid-cols-7'>
          <Card className='@4xl/content:col-span-4'>
            <CardHeader><CardTitle><h2>الفحوصات في كل يوم</h2></CardTitle><CardDescription>آخر 30 يوماً</CardDescription></CardHeader>
            <CardContent>
              <div dir='ltr' className='h-64' aria-hidden>
                <ResponsiveContainer width='100%' height='100%'>
                  <BarChart data={s.days} margin={{ top: 8, right: 4, left: 4, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke='var(--border)' />
                    <XAxis dataKey='date' reversed tickLine={false} axisLine={false} interval={6} fontSize={12} stroke='var(--muted-foreground)' tickFormatter={(d: string) => d.slice(5).split('-').reverse().join('/')} />
                    <YAxis orientation='right' allowDecimals={false} domain={[0, (m: number) => Math.max(4, m)]} width={28} tickLine={false} axisLine={false} fontSize={12} stroke='var(--muted-foreground)' />
                    <Tooltip cursor={{ fill: 'var(--muted)' }} content={({ active, payload }) => (active && payload?.[0] ? <div dir='rtl' className='rounded-md border bg-popover px-3 py-2 text-sm shadow-md'><p className='text-muted-foreground'>{day(`${payload[0].payload.date}T12:00:00`)}</p><p className='font-medium'>الفحوصات: {payload[0].payload.count}</p></div> : null)} />
                    <Bar dataKey='count' fill='var(--chart-1)' radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <table className='sr-only'><caption>عدد الفحوصات في كل يوم</caption><tbody>{s.days.filter((d) => d.count).map((d) => <tr key={d.date}><th>{day(`${d.date}T12:00:00`)}</th><td>{d.count}</td></tr>)}</tbody></table>
            </CardContent>
          </Card>
          <Card className='@4xl/content:col-span-3'>
            <CardHeader><CardTitle><h2>أحدث الفحوصات</h2></CardTitle><CardDescription>{(Object.keys(LEVELS) as Level[]).map((l) => `${LEVELS[l]}: ${s.levels[l]}`).join('، ')}</CardDescription></CardHeader>
            <CardContent>
              {s.recent.length ? <ul className='divide-y'>{s.recent.map((e) => <li key={e.id}><Link to='/people/$id' params={{ id: e.person }} className='flex flex-wrap items-center justify-between gap-2 rounded-md py-3 hover:bg-muted'><span className='min-w-0'><span className='block truncate font-medium'>{e.name}</span><span className='text-xs text-muted-foreground'>{time(e.date)}</span></span><LevelTag level={e.level} /></Link></li>)}</ul>
                : <p className='text-sm text-muted-foreground'>لا توجد فحوصات محفوظة بعد. يظهر الفحص هنا عند نهايته، بعد موافقة صاحبه على التصوير والحفظ.</p>}
            </CardContent>
          </Card>
        </div>
      )}
    </PageFrame>
  )
}
