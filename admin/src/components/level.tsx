import { CircleCheck, Stethoscope, TriangleAlert } from 'lucide-react'
import { LEVELS, type Level } from '@/lib/api'
import { cn } from '@/lib/utils'

const LOOK = {
  routine: [CircleCheck, 'bg-secondary text-secondary-foreground'],
  visit: [Stethoscope, 'bg-[#c9a961]/25 text-foreground'],
  urgent: [TriangleAlert, 'bg-destructive/12 text-destructive'],
} as const

/** The advice of the report itself, never a diagnosis. */
export function LevelTag({ level }: { level: Level }) {
  const [Icon, look] = LOOK[level]
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap', look)}>
      <Icon className='size-3.5' aria-hidden />
      {LEVELS[level]}
    </span>
  )
}
