import { type ReactNode } from 'react'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { ThemeSwitch } from '@/components/theme-switch'

export function PageFrame({ title, note, side, children }: { title: string; note?: string; side?: ReactNode; children: ReactNode }) {
  return (
    <>
      <Header fixed className='bg-background'>
        <div className='ms-auto'><ThemeSwitch /></div>
      </Header>
      <Main id='content' className='grid gap-6'>
        <div className='flex flex-wrap items-end justify-between gap-3'>
          <div><h1 className='text-2xl font-semibold'>{title}</h1>{note && <p className='mt-1 text-sm text-muted-foreground'>{note}</p>}</div>
          {side}
        </div>
        {children}
      </Main>
    </>
  )
}
