import { lazy, Suspense, type ReactNode } from 'react'
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router-dom'
import { Button, Result, Spin } from 'antd'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../core/auth/AuthContext'
import { AppLayout } from '../core/layout/AppLayout'
import LoginPage from '../features/auth/LoginPage'
import type { Action, Section } from '../core/types'

const DashboardPage = lazyPage(() => import('../features/dashboard/DashboardPage'))
const MartyrsListPage = lazyPage(() => import('../features/martyrs/MartyrsListPage'))
const MartyrWizardPage = lazyPage(() => import('../features/martyrs/MartyrWizardPage'))
const FamilyFilePage = lazyPage(() => import('../features/martyrs/FamilyFilePage'))
const OrphansPage = lazyPage(() => import('../features/orphans/OrphansPage'))
const WidowsPage = lazyPage(() => import('../features/widows/WidowsPage'))
const BenefitsPage = lazyPage(() => import('../features/benefits/BenefitsPage'))
const VisitsPage = lazyPage(() => import('../features/visits/VisitsPage'))
const SyncPage = lazyPage(() => import('../features/sync/SyncPage'))
const LookupsPage = lazyPage(() => import('../features/lookups/LookupsPage'))
const AlertsPage = lazyPage(() => import('../features/alerts/AlertsPage'))
const UsersPage = lazyPage(() => import('../features/users/UsersPage'))
const AuditPage = lazyPage(() => import('../features/audit/AuditPage'))
const ArchivePage = lazyPage(() => import('../features/archive/ArchivePage'))
const BackupsPage = lazyPage(() => import('../features/backups/BackupsPage'))
const ProfilePage = lazyPage(() => import('../features/profile/ProfilePage'))

/**
 * تحميل الصفحة، وإذا فشل (مثلاً بعد تحديث البرنامج والملفات القديمة انمسحت) بنعمل تحديث تلقائي مرة وحدة
 * بدل ما تطلع شاشة خطأ.
 */
function lazyPage<T extends { default: React.ComponentType }>(load: () => Promise<T>) {
  return lazy(async () => {
    try {
      const m = await load()
      try {
        sessionStorage.removeItem('hasad.chunkReload')
      } catch {
        /* ignore */
      }
      return m
    } catch (e) {
      let reloaded = false
      try {
        reloaded = sessionStorage.getItem('hasad.chunkReload') === '1'
        sessionStorage.setItem('hasad.chunkReload', '1')
      } catch {
        /* ignore */
      }
      if (!reloaded) {
        window.location.reload()
        return new Promise<T>(() => {})
      }
      throw e
    }
  })
}

function Loading() {
  return <div style={{ display: 'grid', placeItems: 'center', minHeight: 320 }}><Spin size="large" /></div>
}

function Forbidden() {
  const { t } = useTranslation()
  return <Result status="403" title="403" subTitle={t('errors.forbidden')} extra={<Button type="primary" href="/">{t('errors.home')}</Button>} />
}

function Guard({ section, action = 'view', children }: { section: Section; action?: Action; children: ReactNode }) {
  const { can } = useAuth()
  if (!can(section, action)) return <Forbidden />
  return <Suspense fallback={<Loading />}>{children}</Suspense>
}

function Home() {
  const { can } = useAuth()
  if (can('stats')) return <Guard section="stats"><DashboardPage /></Guard>
  if (can('martyrs')) return <Navigate to="/martyrs" replace />
  if (can('benefits')) return <Navigate to="/benefits" replace />
  return <Forbidden />
}

function Protected() {
  const { user } = useAuth()
  if (!user) return <Navigate to="/login" replace />
  return <AppLayout />
}

function PublicOnly() {
  const { user } = useAuth()
  return user ? <Navigate to="/" replace /> : <LoginPage />
}

function NotFound() {
  const { t } = useTranslation()
  return <Result status="404" title="404" subTitle={t('errors.notFound')} extra={<Button type="primary" href="/">{t('errors.home')}</Button>} />
}

const router = createBrowserRouter([
  { path: '/login', element: <PublicOnly /> },
  {
    path: '/',
    element: <Protected />,
    children: [
      { index: true, element: <Home /> },
      { path: 'martyrs', element: <Guard section="martyrs"><MartyrsListPage /></Guard> },
      { path: 'martyrs/new', element: <Guard section="martyrs" action="create"><MartyrWizardPage /></Guard> },
      { path: 'martyrs/:id', element: <Guard section="martyrs"><FamilyFilePage /></Guard> },
      { path: 'martyrs/:id/edit', element: <Guard section="martyrs" action="update"><MartyrWizardPage /></Guard> },
      { path: 'orphans', element: <Guard section="orphans"><OrphansPage /></Guard> },
      { path: 'widows', element: <Guard section="widows"><WidowsPage /></Guard> },
      { path: 'benefits', element: <Guard section="benefits"><BenefitsPage /></Guard> },
      { path: 'visits', element: <Guard section="visits"><VisitsPage /></Guard> },
      { path: 'sync', element: <Guard section="sync"><SyncPage /></Guard> },
      { path: 'lookups', element: <Guard section="lookups"><LookupsPage /></Guard> },
      { path: 'alerts', element: <Guard section="alerts"><AlertsPage /></Guard> },
      { path: 'users', element: <Guard section="users"><UsersPage /></Guard> },
      { path: 'audit', element: <Guard section="audit"><AuditPage /></Guard> },
      { path: 'archive', element: <Guard section="martyrs"><ArchivePage /></Guard> },
      { path: 'backups', element: <Guard section="backups"><BackupsPage /></Guard> },
      { path: 'profile', element: <Suspense fallback={<Loading />}><ProfilePage /></Suspense> },
      { path: '*', element: <NotFound /> },
    ],
  },
])

export function AppRouter() {
  return <RouterProvider router={router} />
}
