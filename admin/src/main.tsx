import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Outlet, RouterProvider, createRootRoute, createRoute, createRouter, redirect } from '@tanstack/react-router'
import { ApiError, api } from '@/lib/api'
import { getCookie } from '@/lib/cookies'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { Toaster } from '@/components/ui/sonner'
import { AppSidebar } from '@/components/layout/app-sidebar'
import { NavigationProgress } from '@/components/navigation-progress'
import { SkipToMain } from '@/components/skip-to-main'
import { DirectionProvider } from './context/direction-provider'
import { ThemeProvider } from './context/theme-provider'
import { Dashboard } from './pages/dashboard'
import { Login } from './pages/login'
import { People } from './pages/people'
import { PersonFile } from './pages/person'
import { SettingsPage } from './pages/settings'
import './styles/index.css'

const root = createRootRoute({
  component: () => (<><NavigationProgress /><Outlet /><Toaster duration={5000} dir='rtl' position='bottom-left' /></>),
  notFoundComponent: () => <p className='p-16 text-center'>هذه الصفحة غير موجودة. <a className='underline' href='/'>الرئيسية</a></p>,
  errorComponent: () => <p className='p-16 text-center'>تعذّر عرض الصفحة. تأكد من أن نافذة الموقع مفتوحة، ثم <a className='underline' href='/'>أعد المحاولة</a>.</p>,
})
const login = createRoute({ getParentRoute: () => root, path: '/login', component: Login })
/** The page asks the server before it shows anything. The real lock is in the server: without a session it returns no data. */
const inside = createRoute({
  getParentRoute: () => root,
  id: 'inside',
  beforeLoad: async () => {
    try { await api('/api/me') } catch (e) { if (e instanceof ApiError && e.status === 401) throw redirect({ to: '/login', replace: true }); throw e }
  },
  component: () => (
    <SidebarProvider defaultOpen={getCookie('sidebar_state') !== 'false'}>
      <SkipToMain /><AppSidebar />
      <SidebarInset className='@container/content'><Outlet /></SidebarInset>
    </SidebarProvider>
  ),
})
const home = createRoute({ getParentRoute: () => inside, path: '/', component: Dashboard })
const people = createRoute({ getParentRoute: () => inside, path: '/people', component: People })
const person = createRoute({ getParentRoute: () => inside, path: '/people/$id', component: function Shown() { return <PersonFile id={person.useParams().id} /> } })
const settings = createRoute({ getParentRoute: () => inside, path: '/settings', component: SettingsPage })

const router = createRouter({ routeTree: root.addChildren([login, inside.addChildren([home, people, person, settings])]) })
declare module '@tanstack/react-router' {
  interface Register { router: typeof router }
}
const queries = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 5000, refetchOnWindowFocus: true } } })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queries}>
      <ThemeProvider><DirectionProvider><RouterProvider router={router} /></DirectionProvider></ThemeProvider>
    </QueryClientProvider>
  </StrictMode>
)
