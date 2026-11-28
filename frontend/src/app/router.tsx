import { lazy, Suspense, type ReactNode } from 'react'
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router-dom'
import { Button, Result, Spin } from 'antd'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../core/auth/AuthContext'
import { AppLayout } from '../core/layout/AppLayout'
import LoginPage from '../features/auth/LoginPage'
import type { Action, Section } from '../core/types'

const DashboardPage = lazy(() => import('../features/dashboard/DashboardPage'))
const MartyrsListPage = lazy(() => import('../features/martyrs/MartyrsListPage'))
const MartyrWizardPage = lazy(() => import('../features/martyrs/MartyrWizardPage'))
const FamilyFilePage = lazy(() => import('../features/martyrs/FamilyFilePage'))
const OrphansPage = lazy(() => import('../features/orphans/OrphansPage'))
const WidowsPage = lazy(() => import('../features/widows/WidowsPage'))
const BenefitsPage = lazy(() => import('../features/benefits/BenefitsPage'))
const LookupsPage = lazy(() => import('../features/lookups/LookupsPage'))
const AlertsPage = lazy(() => import('../features/alerts/AlertsPage'))
const UsersPage = lazy(() => import('../features/users/UsersPage'))
const AuditPage = lazy(() => import('../features/audit/AuditPage'))
const ArchivePage = lazy(() => import('../features/archive/ArchivePage'))
const BackupsPage = lazy(() => import('../features/backups/BackupsPage'))
const ProfilePage = lazy(() => import('../features/profile/ProfilePage'))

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
