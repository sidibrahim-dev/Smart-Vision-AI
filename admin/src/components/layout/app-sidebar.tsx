import { useState } from 'react'
import { Link, useLocation } from '@tanstack/react-router'
import { LayoutDashboard, LogOut, Settings, Users } from 'lucide-react'
import { Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from '@/components/ui/sidebar'
import { Mark } from '@/components/mark'
import { SignOutDialog } from '@/components/sign-out-dialog'

const PAGES = [
  { to: '/', title: 'الرئيسية', icon: LayoutDashboard },
  { to: '/people', title: 'الأشخاص والفحوصات', icon: Users },
  { to: '/settings', title: 'الإعدادات', icon: Settings },
] as const

export function AppSidebar() {
  const path = useLocation({ select: (l) => l.pathname })
  const { setOpenMobile } = useSidebar()
  const [leaving, setLeaving] = useState(false)
  return (
    <Sidebar collapsible='icon'>
      <SidebarHeader>
        <div className='flex items-center gap-3 px-1 py-3 group-data-[collapsible=icon]:px-0'>
          <Mark className='w-9 shrink-0 text-white group-data-[collapsible=icon]:w-8' />
          <div className='grid leading-tight group-data-[collapsible=icon]:hidden'>
            <span className='font-display font-semibold text-white' dir='ltr'>Smart Vision <span className='text-sidebar-primary'>AI</span></span>
            <span className='text-xs text-sidebar-foreground/75'>لوحة التحكم</span>
          </div>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarMenu className='gap-1.5'>
            {PAGES.map(({ to, title, icon: Icon }) => (
              <SidebarMenuItem key={to}>
                <SidebarMenuButton asChild tooltip={title} isActive={to === '/' ? path === '/' : path.startsWith(to)} className='h-10 text-[15px] data-[active=true]:bg-sidebar-primary data-[active=true]:text-sidebar-primary-foreground'>
                  <Link to={to} onClick={() => setOpenMobile(false)}><Icon aria-hidden /><span>{title}</span></Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton tooltip='تسجيل الخروج' className='h-10' onClick={() => setLeaving(true)}><LogOut className='rtl:rotate-180' aria-hidden /><span>تسجيل الخروج</span></SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        <p className='px-2 pb-1 text-xs text-sidebar-foreground/70 group-data-[collapsible=icon]:hidden'>أُنشئ وطُوّر بواسطة سيدي إبراهيم</p>
      </SidebarFooter>
      <SignOutDialog open={leaving} onOpenChange={setLeaving} />
    </Sidebar>
  )
}
