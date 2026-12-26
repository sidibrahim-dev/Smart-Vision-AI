import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { api } from '@/lib/api'
import { ConfirmDialog } from '@/components/confirm-dialog'

interface SignOutDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function SignOutDialog({ open, onOpenChange }: SignOutDialogProps) {
  const navigate = useNavigate()
  const queries = useQueryClient()
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title='تسجيل الخروج'
      desc='ستحتاج إلى كلمة المرور للدخول مرة أخرى.'
      confirmText='خروج'
      handleConfirm={async () => {
        await api('/api/logout', 'POST', {}).catch(() => {})
        // Nothing that was shown stays in the page's memory.
        queries.clear()
        navigate({ to: '/login', replace: true })
      }}
      className='sm:max-w-sm'
    />
  )
}
