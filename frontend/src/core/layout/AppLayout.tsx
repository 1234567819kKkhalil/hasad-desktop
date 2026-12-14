import { useMemo, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Avatar, Badge, Button, Drawer, Dropdown, Grid, Layout, Menu, Segmented, Space, Tooltip, Typography } from 'antd'
import {
  AlertOutlined, AppstoreOutlined, AuditOutlined, BellOutlined, CloudServerOutlined, DashboardOutlined,
  GiftOutlined, InboxOutlined, LogoutOutlined, MenuFoldOutlined, MenuUnfoldOutlined, MoonOutlined,
  SettingOutlined, SunOutlined, TeamOutlined, UserAddOutlined, UserOutlined, UsergroupAddOutlined, IdcardOutlined, WomanOutlined, CalendarOutlined, SwapOutlined,
} from '@ant-design/icons'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../auth/AuthContext'
import { usePrefs } from '../../app/Providers'
import { api } from '../api/client'
import { MartyrSelect } from '../components/MartyrSelect'
import type { Section } from '../types'

const { Sider, Header, Content } = Layout

export function AppLayout() {
  const { t } = useTranslation()
  const { user, logout, can } = useAuth()
  const { mode, setMode, lang, changeLang } = usePrefs()
  const nav = useNavigate()
  const loc = useLocation()
  const screens = Grid.useBreakpoint()
  const mobile = !screens.lg
  const [collapsed, setCollapsed] = useState(false)
  const [drawer, setDrawer] = useState(false)

  const alerts = useQuery({
    queryKey: ['alerts', 'count'],
    queryFn: async () => (await api.get<{ total: number }>('/alerts/count')).data,
    enabled: can('alerts'),
    refetchInterval: 5 * 60_000,
  })

  const items = useMemo(() => {
    const it = (key: string, icon: React.ReactNode, label: string, section: Section, action: 'view' | 'create' = 'view') =>
      can(section, action) ? { key, icon, label } : null
    const group = (label: string, children: (ReturnType<typeof it>)[]) => {
      const c = children.filter(Boolean)
      return c.length ? { type: 'group' as const, label, children: c } : null
    }
    return [
      group(t('nav.groupMain'), [
        it('/', <DashboardOutlined />, t('nav.dashboard'), 'stats'),
        it('/alerts', <BellOutlined />, t('nav.alerts'), 'alerts'),
      ]),
      group(t('nav.groupFamilies'), [
        it('/martyrs', <IdcardOutlined />, t('nav.martyrs'), 'martyrs'),
        it('/martyrs/new', <UserAddOutlined />, t('nav.addMartyr'), 'martyrs', 'create'),
        it('/orphans', <TeamOutlined />, t('nav.orphans'), 'orphans'),
        it('/widows', <WomanOutlined />, t('nav.widows'), 'widows'),
      ]),
      group(t('nav.groupAid'), [
        it('/benefits', <GiftOutlined />, t('nav.benefits'), 'benefits'),
        it('/visits', <CalendarOutlined />, t('nav.visits'), 'visits'),
        it('/lookups', <AppstoreOutlined />, t('nav.lookups'), 'lookups'),
      ]),
      group(t('nav.groupAdmin'), [
        it('/users', <UsergroupAddOutlined />, t('nav.users'), 'users'),
        it('/audit', <AuditOutlined />, t('nav.audit'), 'audit'),
        it('/archive', <InboxOutlined />, t('nav.archive'), 'martyrs', 'view'),
        it('/sync', <SwapOutlined />, t('nav.sync'), 'sync'),
        it('/backups', <CloudServerOutlined />, t('nav.backups'), 'backups'),
      ]),
    ].filter(Boolean) as NonNullable<ReturnType<typeof group>>[]
  }, [t, can])

  const selected = useMemo(() => {
    const p = loc.pathname
    if (p === '/martyrs/new') return '/martyrs/new'
    const keys = ['/alerts', '/martyrs', '/orphans', '/widows', '/benefits', '/visits', '/lookups', '/users', '/audit', '/archive', '/sync', '/backups']
    return keys.find((k) => p.startsWith(k)) ?? '/'
  }, [loc.pathname])

  const menu = (
    <>
      <div className="h-brand">
        <img src="/favicon.svg" alt="" />
        <div className="txt">
          <div className="t1">{t('app.name')}</div>
          <div className="t2">{t('app.tagline')}</div>
        </div>
      </div>
      <Menu
        theme="dark"
        mode="inline"
        selectedKeys={[selected]}
        items={items}
        onClick={(e) => {
          nav(e.key)
          setDrawer(false)
        }}
        style={{ padding: '0 10px 24px', position: 'relative' }}
      />
    </>
  )

  return (
    <Layout style={{ minHeight: '100vh' }}>
      {!mobile && (
        <Sider className="h-sider" width={268} collapsedWidth={84} collapsed={collapsed} trigger={null}>
          {menu}
        </Sider>
      )}
      {mobile && (
        <Drawer
          open={drawer}
          onClose={() => setDrawer(false)}
          placement={lang === 'ar' ? 'right' : 'left'}
          width={280}
          styles={{ body: { padding: 0, background: '#0f3d3e' }, header: { display: 'none' } }}
        >
          <div className="h-sider" style={{ height: '100%', position: 'relative' }}>{menu}</div>
        </Drawer>
      )}
      <Layout>
        <Header className="h-header">
          <Button
            type="text"
            icon={mobile ? <MenuUnfoldOutlined /> : collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
            onClick={() => (mobile ? setDrawer(true) : setCollapsed(!collapsed))}
          />
          {can('martyrs') && screens.md && (
            <div style={{ flex: 1, maxWidth: 420 }}>
              <MartyrSelect
                placeholder={t('common.searchPlaceholder')}
                onChange={(id) => id && nav(`/martyrs/${id}`)}
                value={undefined}
              />
            </div>
          )}
          <div style={{ flex: 1 }} />
          <Space size={4}>
            {can('alerts') && (
              <Tooltip title={t('nav.alerts')}>
                <Badge count={alerts.data?.total ?? 0} size="small" overflowCount={99} offset={[-4, 4]}>
                  <Button type="text" shape="circle" icon={<AlertOutlined />} onClick={() => nav('/alerts')} />
                </Badge>
              </Tooltip>
            )}
            <Segmented
              size="small"
              value={lang}
              onChange={(v) => changeLang(v as 'ar' | 'en')}
              options={[{ label: 'ع', value: 'ar' }, { label: 'EN', value: 'en' }]}
            />
            <Tooltip title={mode === 'dark' ? t('profile.light') : t('profile.dark')}>
              <Button type="text" shape="circle" icon={mode === 'dark' ? <SunOutlined /> : <MoonOutlined />} onClick={() => setMode(mode === 'dark' ? 'light' : 'dark')} />
            </Tooltip>
            <Dropdown
              menu={{
                items: [
                  { key: 'profile', icon: <SettingOutlined />, label: t('nav.profile'), onClick: () => nav('/profile') },
                  { type: 'divider' },
                  { key: 'logout', icon: <LogoutOutlined />, danger: true, label: t('nav.logout'), onClick: logout },
                ],
              }}
            >
              <Space style={{ cursor: 'pointer', paddingInline: 6 }}>
                <Avatar style={{ background: 'linear-gradient(135deg,#b8935a,#e2c48d)', color: '#3b2a0c', fontWeight: 700 }} icon={!user?.fullName && <UserOutlined />}>
                  {user?.fullName?.trim()[0]}
                </Avatar>
                {screens.md && (
                  <div style={{ lineHeight: 1.2 }}>
                    <Typography.Text strong style={{ display: 'block' }}>{user?.fullName}</Typography.Text>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>{user?.isAdmin ? t('users.admin') : t('users.employee')}</Typography.Text>
                  </div>
                )}
              </Space>
            </Dropdown>
          </Space>
        </Header>
        <Content className="h-content">
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  )
}
