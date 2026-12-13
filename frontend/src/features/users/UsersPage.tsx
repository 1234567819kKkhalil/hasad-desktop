import { useEffect, useState } from 'react'
import { Avatar, Badge, Button, Card, Checkbox, Col, Drawer, Form, Input, Row, Select, Space, Switch, Table, Tag, Typography } from 'antd'
import { CrownOutlined, EditOutlined, IdcardOutlined, KeyOutlined, PlusOutlined, UserOutlined } from '@ant-design/icons'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { api, write } from '../../core/api/client'
import { DeleteButton, PageHeader } from '../../core/components/ui'
import { useAuth } from '../../core/auth/AuthContext'
import { useSaveFeedback } from '../../core/hooks/useSaveFeedback'
import { fmtDateTime } from '../../core/utils/format'
import { ACTIONS, SECTIONS, type PermissionMap, type Paged, type UserRow } from '../../core/types'

function PermissionMatrix({ value, onChange, disabled }: { value?: PermissionMap; onChange?: (v: PermissionMap) => void; disabled?: boolean }) {
  const { t } = useTranslation()
  const v = value ?? {}
  const toggle = (s: (typeof SECTIONS)[number], a: (typeof ACTIONS)[number], on: boolean) => {
    const cur = new Set(v[s] ?? [])
    if (on) {
      cur.add(a)
      if (a !== 'view') cur.add('view')
    } else {
      cur.delete(a)
      if (a === 'view') cur.clear()
    }
    onChange?.({ ...v, [s]: [...cur] })
  }
  const toggleRow = (s: (typeof SECTIONS)[number], on: boolean) => onChange?.({ ...v, [s]: on ? [...ACTIONS] : [] })
  return (
    <Table
      size="small"
      pagination={false}
      rowKey="s"
      dataSource={SECTIONS.map((s) => ({ s }))}
      columns={[
        {
          title: t('users.permissions'), render: (_, r) => (
            <Checkbox disabled={disabled} checked={(v[r.s]?.length ?? 0) === ACTIONS.length}
              indeterminate={!!v[r.s]?.length && v[r.s]!.length < ACTIONS.length} onChange={(e) => toggleRow(r.s, e.target.checked)}>
              <b>{t(`users.sections.${r.s}`)}</b>
            </Checkbox>
          ),
        },
        ...ACTIONS.map((a) => ({
          title: t(`users.actions.${a}`), align: 'center' as const, width: 70,
          render: (_: unknown, r: { s: (typeof SECTIONS)[number] }) => (
            <Checkbox disabled={disabled} checked={!!v[r.s]?.includes(a)} onChange={(e) => toggle(r.s, a, e.target.checked)} />
          ),
        })),
      ]}
    />
  )
}

function UserDrawer({ user, onClose, onSaved }: { user?: UserRow; onClose: () => void; onSaved: () => void }) {
  const { t } = useTranslation()
  const fb = useSaveFeedback()
  const [form] = Form.useForm()
  const [saving, setSaving] = useState(false)
  const isAdmin = Form.useWatch('isAdmin', form)
  const templates = useQuery({ queryKey: ['users', 'templates'], queryFn: async () => (await api.get<Record<string, PermissionMap>>('/users/templates')).data })

  useEffect(() => {
    form.setFieldsValue(user ? { ...user, password: undefined } : { isActive: true, isAdmin: false, permissions: {} })
  }, [user, form])

  const submit = async (v: Record<string, unknown>) => {
    setSaving(true)
    try {
      const body = { ...v }
      if (!body.password) delete body.password
      const res = user
        ? await write('patch', `/users/${user.id}`, body, `${t('users.edit')}: ${v.fullName}`)
        : await write('post', '/users', body, `${t('users.add')}: ${v.fullName}`)
      fb.done(res)
      onSaved()
    } catch (e) {
      fb.fail(e)
    } finally {
      setSaving(false)
    }
  }

  const req = { required: true, message: t('common.required') }
  return (
    <Drawer open onClose={onClose} width={720} title={user ? t('users.edit') : t('users.add')} destroyOnHidden
      extra={<Button type="primary" loading={saving} onClick={() => form.submit()}>{t('common.save')}</Button>}>
      <Form form={form} layout="vertical" onFinish={submit} requiredMark="optional">
        <Row gutter={12}>
          <Col span={12}><Form.Item name="fullName" label={t('users.fullName')} rules={[req]}><Input prefix={<UserOutlined />} /></Form.Item></Col>
          <Col span={12}><Form.Item name="username" label={t('users.username')} rules={[req, { pattern: /^[a-zA-Z0-9._-]{3,40}$/, message: 'a-z 0-9 . _ -' }]}><Input dir="ltr" /></Form.Item></Col>
          <Col span={12}>
            <Form.Item
              name="code"
              label={t('users.code')}
              extra={t('users.codeHint')}
              normalize={(v?: string) => v?.toUpperCase().replace(/\s/g, '')}
              validateDebounce={400}
              rules={[
                ...(isAdmin ? [] : [{ required: true, message: t('users.codeRequired') }]),
                { pattern: /^[A-Za-z0-9-]{1,20}$/, message: t('users.codeFormat') },
                {
                  validator: async (_: unknown, value?: string) => {
                    if (!value || !/^[A-Za-z0-9-]{1,20}$/.test(value)) return
                    const r = await api.get<{ taken: boolean; owner: string | null }>(`/users/check-code/${encodeURIComponent(value)}`, { params: { except: user?.id } })
                    if (r.data.taken) throw new Error(t('users.codeTaken', { name: r.data.owner ?? '' }))
                  },
                },
              ]}
            >
              <Input dir="ltr" prefix={<IdcardOutlined />} placeholder="R100" maxLength={20} />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item name="password" label={t('users.password')} extra={user ? t('users.passwordKeep') : t('auth.passwordMin')} rules={user ? [{ min: 8 }] : [req, { min: 8, message: t('auth.passwordMin') }]}>
              <Input.Password prefix={<KeyOutlined />} autoComplete="new-password" />
            </Form.Item>
          </Col>
          <Col span={6}><Form.Item name="isActive" label={t('users.isActive')} valuePropName="checked"><Switch /></Form.Item></Col>
          <Col span={6}><Form.Item name="isAdmin" label={t('users.isAdmin')} valuePropName="checked"><Switch /></Form.Item></Col>
        </Row>
        {!isAdmin && (
          <>
            <Space style={{ marginBottom: 12 }} wrap>
              <Typography.Text strong>{t('users.template')}:</Typography.Text>
              <Select style={{ width: 220 }} placeholder={t('common.select')} onChange={(k: string) => form.setFieldValue('permissions', templates.data?.[k])}
                options={Object.keys(templates.data ?? {}).map((k) => ({ value: k, label: t(`users.templates.${k}`, { defaultValue: k }) }))} />
            </Space>
            <Form.Item name="permissions"><PermissionMatrix /></Form.Item>
          </>
        )}
      </Form>
    </Drawer>
  )
}

export default function UsersPage() {
  const { t } = useTranslation()
  const { can, user: me } = useAuth()
  const qc = useQueryClient()
  const fb = useSaveFeedback()
  const [q, setQ] = useState('')
  const [drawer, setDrawer] = useState<{ open: boolean; user?: UserRow }>({ open: false })
  const list = useQuery({ queryKey: ['users', q], queryFn: async () => (await api.get<Paged<UserRow>>('/users', { params: { q: q || undefined, pageSize: 200 } })).data })
  const refresh = () => void qc.invalidateQueries({ queryKey: ['users'] })
  const remove = async (u: UserRow) => {
    try {
      fb.done(await write('delete', `/users/${u.id}`, undefined, `${t('common.delete')}: ${u.fullName}`), 'common.deleted')
      refresh()
    } catch (e) {
      fb.fail(e)
    }
  }
  const permCount = (p: PermissionMap) => Object.values(p ?? {}).reduce((n, a) => n + (a?.length ?? 0), 0)

  return (
    <>
      <PageHeader title={t('users.title')} subtitle={t('users.subtitle')}
        extra={can('users', 'create') && <Button type="primary" icon={<PlusOutlined />} onClick={() => setDrawer({ open: true })}>{t('users.add')}</Button>} />
      <Card className="h-card" variant="borderless">
        <Input.Search allowClear placeholder={t('common.search')} style={{ maxWidth: 320, marginBottom: 14 }} onSearch={setQ} />
        <Table<UserRow>
          rowKey="id"
          loading={list.isFetching}
          dataSource={list.data?.items}
          pagination={false}
          columns={[
            {
              title: t('users.fullName'), render: (_, u) => (
                <Space>
                  <Avatar style={{ background: u.isAdmin ? 'linear-gradient(135deg,#b8935a,#e2c48d)' : '#1d6b67' }}>{u.fullName[0]}</Avatar>
                  <Space orientation="vertical" size={0}>
                    <b>{u.fullName} {u.isAdmin && <CrownOutlined style={{ color: '#b8935a' }} />}</b>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }} dir="ltr">@{u.username}</Typography.Text>
                  </Space>
                </Space>
              ),
            },
            { title: t('common.status'), render: (_, u) => <Badge status={u.isActive ? 'success' : 'default'} text={u.isActive ? t('users.active') : t('users.inactive')} /> },
            { title: t('users.permissions'), render: (_, u) => u.isAdmin ? <Tag color="gold">{t('users.admin')}</Tag> : <Space size={[4, 4]} wrap>{Object.entries(u.permissions ?? {}).filter(([, a]) => a?.length).map(([s, a]) => <Tag key={s}>{t(`users.sections.${s}`)} ({a!.length})</Tag>)}{permCount(u.permissions) === 0 && '—'}</Space> },
            { title: t('users.code'), dataIndex: 'code', width: 110, render: (v: string | null) => v ? <Tag color="geekblue" style={{ fontWeight: 700, fontFamily: 'monospace' }}>{v}</Tag> : '—' },
            { title: t('users.lastLogin'), dataIndex: 'lastLoginAt', render: fmtDateTime },
            {
              title: t('common.actions'), width: 100, render: (_, u) => (
                <Space size={0}>
                  {can('users', 'update') && <Button type="text" icon={<EditOutlined />} onClick={() => setDrawer({ open: true, user: u })} />}
                  {can('users', 'delete') && u.id !== me?.id && <DeleteButton onConfirm={() => remove(u)} />}
                </Space>
              ),
            },
          ]}
        />
      </Card>
      {drawer.open && <UserDrawer user={drawer.user} onClose={() => setDrawer({ open: false })} onSaved={() => { setDrawer({ open: false }); refresh() }} />}
    </>
  )
}
