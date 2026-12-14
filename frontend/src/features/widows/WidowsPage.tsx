import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Card, Col, Form, Input, Modal, Row, Select, Space, Table, Tag, Tooltip, Typography } from 'antd'
import { EditOutlined, PlusOutlined, WalletOutlined, UserSwitchOutlined, WomanOutlined, ClearOutlined, StopOutlined } from '@ant-design/icons'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import type { Dayjs } from 'dayjs'
import { api, write } from '../../core/api/client'
import { DeleteButton, ExportButtons, PageHeader, StatCard } from '../../core/components/ui'
import { MartyrSelect } from '../../core/components/MartyrSelect'
import { useAuth } from '../../core/auth/AuthContext'
import { useSaveFeedback } from '../../core/hooks/useSaveFeedback'
import { usePrefs } from '../../app/Providers'
import { cleanParams, fmtDate, fmtNumber, toDayjs, toIsoDate } from '../../core/utils/format'
import { useMartyrFile } from '../martyrs/api'
import { WifeStatusFields } from './WifeStatusFields'
import type { Paged, Wife, WifeStatus } from '../../core/types'

export type WidowRow = Wife & { martyr: { id: string; fullName: string; nationalId: string; fileNumber: number; martyrdomDate: string | null }; _count: { children: number }; updatedAt: string }

interface FormV {
  martyrId: string
  wifeId?: string
  fullName: string
  nationalId?: string
  phone?: string
  walletNumber?: string
  status?: WifeStatus
  remarriedAt?: Dayjs | null
  deathDate?: Dayjs | null
  notes?: string
}

const STATUS_COLOR: Record<WifeStatus, string> = { WIDOW: 'magenta', REMARRIED: 'gold', DECEASED: 'default' }

/** شارة حالة الزوجة (مع التاريخ إذا تزوجت أو توفيت) */
export function WifeStatusTag({ w }: { w: Pick<Wife, 'status' | 'isRemarried' | 'remarriedAt' | 'deathDate'> }) {
  const { t } = useTranslation()
  const status: WifeStatus = w.status ?? (w.isRemarried ? 'REMARRIED' : 'WIDOW')
  const date = status === 'REMARRIED' ? w.remarriedAt : status === 'DECEASED' ? w.deathDate : null
  return <Tag color={STATUS_COLOR[status]}>{t(`enums.wifeStatus.${status}`)}{date ? ` · ${fmtDate(date)}` : ''}</Tag>
}

export function WidowModal({ widow, onClose, onSaved }: { widow?: WidowRow; onClose: () => void; onSaved: () => void }) {
  const { t } = useTranslation()
  const fb = useSaveFeedback()
  const [form] = Form.useForm<FormV>()
  const [saving, setSaving] = useState(false)
  const martyrId = Form.useWatch('martyrId', form)
  const file = useMartyrFile(widow ? undefined : martyrId)

  const pickWife = (id?: string) => {
    const w = file.data?.wives.find((x) => x.id === id)
    form.setFieldsValue(w
      ? { fullName: w.fullName, nationalId: w.nationalId ?? undefined, phone: w.phone ?? undefined, walletNumber: w.walletNumber ?? undefined, status: w.status ?? 'WIDOW', remarriedAt: toDayjs(w.remarriedAt), deathDate: toDayjs(w.deathDate) }
      : { fullName: undefined, nationalId: undefined, phone: undefined, walletNumber: undefined, status: 'WIDOW', remarriedAt: null, deathDate: null })
  }

  const submit = async (v: FormV) => {
    setSaving(true)
    try {
      const existing = widow ?? file.data?.wives.find((w) => w.id === v.wifeId)
      const status = v.status ?? 'WIDOW'
      const res = await write('post', '/widows', {
        id: existing?.id ?? crypto.randomUUID(),
        martyrId: widow?.martyrId ?? v.martyrId,
        fullName: v.fullName,
        nationalId: v.nationalId || undefined,
        phone: v.phone || undefined,
        walletNumber: v.walletNumber || undefined,
        status,
        remarriedAt: status === 'REMARRIED' ? toIsoDate(v.remarriedAt) : undefined,
        deathDate: status === 'DECEASED' ? toIsoDate(v.deathDate) : undefined,
        notes: v.notes || undefined,
        ...(existing?.updatedAt ? { clientUpdatedAt: existing.updatedAt } : {}),
      }, `${t('widows.add')}: ${v.fullName}`)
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
    <Modal open onCancel={onClose} onOk={() => form.submit()} okText={t('common.save')} confirmLoading={saving} width={680}
      title={<Space><WomanOutlined style={{ color: '#8f5f7a' }} />{widow ? t('widows.edit') : t('widows.add')}</Space>} destroyOnHidden>
      <Form<FormV> form={form} layout="vertical" onFinish={submit} requiredMark="optional"
        initialValues={widow ? {
          martyrId: widow.martyrId, fullName: widow.fullName, nationalId: widow.nationalId ?? undefined,
          phone: widow.phone ?? undefined, walletNumber: widow.walletNumber ?? undefined, notes: widow.notes ?? undefined,
          status: widow.status ?? (widow.isRemarried ? 'REMARRIED' : 'WIDOW'), remarriedAt: toDayjs(widow.remarriedAt), deathDate: toDayjs(widow.deathDate),
        } : { status: 'WIDOW' }}>
        {widow ? (
          <Form.Item label={t('widows.martyr')}><Input disabled value={widow.martyr.fullName} /></Form.Item>
        ) : (
          <>
            <Form.Item name="martyrId" label={t('widows.martyr')} rules={[req]}>
              <MartyrSelect onChange={() => { form.setFieldValue('wifeId', undefined); pickWife(undefined) }} />
            </Form.Item>
            {martyrId && (
              <Form.Item name="wifeId" label={t('widows.pickWife')}>
                <Select allowClear placeholder={t('widows.newWife')} loading={file.isFetching} onChange={(v) => pickWife(v)}
                  options={(file.data?.wives ?? []).map((w) => ({ value: w.id, label: `${w.fullName}${w.nationalId ? ` · ${w.nationalId}` : ''}` }))} />
              </Form.Item>
            )}
          </>
        )}
        <Row gutter={12}>
          <Col span={14}><Form.Item name="fullName" label={t('widows.widowName')} rules={[req]}><Input /></Form.Item></Col>
          <Col span={10}><Form.Item name="nationalId" label={t('widows.widowId')} rules={[{ pattern: /^\d{9}$/, message: t('common.invalidId') }]}><Input maxLength={9} /></Form.Item></Col>
          <Col span={12}><Form.Item name="phone" label={t('widows.contact')} rules={[{ pattern: /^[0-9+\- ]{6,20}$/, message: t('common.invalidPhone') }]}><Input inputMode="tel" /></Form.Item></Col>
          <Col span={12}><Form.Item name="walletNumber" label={t('widows.wallet')}><Input prefix={<WalletOutlined />} /></Form.Item></Col>
        </Row>
        <WifeStatusFields />
        <Form.Item name="notes" label={t('common.notes')}><Input.TextArea rows={2} /></Form.Item>
      </Form>
    </Modal>
  )
}

interface Filters {
  q?: string
  martyrId?: string
  status?: WifeStatus
  includeRemarried?: string
  hasWallet?: string
  hasPhone?: string
  hasChildren?: string
  page: number
  pageSize: number
}

export default function WidowsPage() {
  const { t } = useTranslation()
  const { lang } = usePrefs()
  const { can } = useAuth()
  const nav = useNavigate()
  const qc = useQueryClient()
  const fb = useSaveFeedback()
  const [q, setQ] = useState('')
  const [f, setF] = useState<Filters>({ page: 1, pageSize: 20 })
  const [modal, setModal] = useState<{ open: boolean; widow?: WidowRow }>({ open: false })
  const params = cleanParams(f)
  const set = (patch: Partial<Filters>) => setF((p) => ({ ...p, ...patch, page: 1 }))
  const summary = useQuery({
    queryKey: ['widows', 'summary'],
    queryFn: async () => (await api.get<{ total: number; remarried: number; deceased: number; withWallet: number }>('/widows/summary')).data,
  })
  const list = useQuery({
    queryKey: ['widows', params],
    queryFn: async () => (await api.get<Paged<WidowRow>>('/widows', { params })).data,
    placeholderData: (p) => p,
  })
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['widows'] })
    void qc.invalidateQueries({ queryKey: ['martyr'] })
  }
  const remove = async (w: WidowRow) => {
    try {
      fb.done(await write('delete', `/widows/${w.id}`, undefined, `${t('common.delete')}: ${w.fullName}`), 'common.deleted')
      refresh()
    } catch (e) {
      fb.fail(e)
    }
  }
  const yesNo = [{ value: 'true', label: t('common.yes') }, { value: 'false', label: t('common.no') }]

  return (
    <>
      <PageHeader title={t('widows.title')} subtitle={t('widows.subtitle')}
        extra={<>
          <ExportButtons url="/widows/export" params={params} section="widows" />
          {can('widows', 'create') && <Button type="primary" icon={<PlusOutlined />} onClick={() => setModal({ open: true })}>{t('widows.add')}</Button>}
        </>} />
      <Row gutter={[16, 16]} style={{ marginBottom: 18 }}>
        <Col xs={12} md={6}><StatCard label={t('widows.total')} value={fmtNumber(summary.data?.total ?? 0, lang)} icon={<WomanOutlined />} color="#8f5f7a" onClick={() => set({ status: 'WIDOW' })} /></Col>
        <Col xs={12} md={6}><StatCard label={t('widows.withWallet')} value={fmtNumber(summary.data?.withWallet ?? 0, lang)} icon={<WalletOutlined />} color="#1d6b67" onClick={() => set({ status: 'WIDOW', hasWallet: 'true' })} /></Col>
        <Col xs={12} md={6}><StatCard label={t('widows.remarried')} value={fmtNumber(summary.data?.remarried ?? 0, lang)} icon={<UserSwitchOutlined />} color="#b8935a" onClick={() => set({ status: 'REMARRIED' })} /></Col>
        <Col xs={12} md={6}><StatCard label={t('widows.deceased')} value={fmtNumber(summary.data?.deceased ?? 0, lang)} icon={<StopOutlined />} color="#6b7575" onClick={() => set({ status: 'DECEASED' })} /></Col>
      </Row>
      <Card className="h-card" variant="borderless" style={{ marginBottom: 16 }}>
        <Row gutter={[12, 12]}>
          <Col xs={24} md={8}>
            <Input.Search allowClear placeholder={t('common.searchPlaceholder')} value={q} onChange={(e) => setQ(e.target.value)} onSearch={(v) => set({ q: v })} enterButton />
          </Col>
          <Col xs={24} md={8}><MartyrSelect allowClear placeholder={t('widows.martyr')} value={f.martyrId} onChange={(id) => set({ martyrId: id })} /></Col>
          <Col xs={12} md={4}>
            <Select allowClear style={{ width: '100%' }} placeholder={t('widows.status')} value={f.status}
              onChange={(v) => set({ status: v, includeRemarried: v ? undefined : f.includeRemarried })}
              options={(['WIDOW', 'REMARRIED', 'DECEASED'] as const).map((s) => ({ value: s, label: t(`enums.wifeStatus.${s}`) }))} />
          </Col>
          <Col xs={12} md={4}>
            <Button block icon={<ClearOutlined />} onClick={() => { setQ(''); setF({ page: 1, pageSize: f.pageSize }) }}>{t('common.reset')}</Button>
          </Col>
          <Col xs={12} md={6}>
            <Select allowClear style={{ width: '100%' }} placeholder={t('widows.withWallet')} value={f.hasWallet} onChange={(v) => set({ hasWallet: v })} options={yesNo} />
          </Col>
          <Col xs={12} md={6}>
            <Select allowClear style={{ width: '100%' }} placeholder={t('widows.hasPhone')} value={f.hasPhone} onChange={(v) => set({ hasPhone: v })} options={yesNo} />
          </Col>
          <Col xs={12} md={6}>
            <Select allowClear style={{ width: '100%' }} placeholder={t('widows.hasChildren')} value={f.hasChildren} onChange={(v) => set({ hasChildren: v })} options={yesNo} />
          </Col>
          <Col xs={12} md={6}>
            <Select style={{ width: '100%' }} value={f.status ? 'x' : f.includeRemarried === 'true' ? 'all' : 'widows'} disabled={!!f.status}
              onChange={(v) => set({ includeRemarried: v === 'all' ? 'true' : undefined })}
              options={[{ value: 'widows', label: t('widows.onlyWidows') }, { value: 'all', label: t('widows.allStatuses') }, ...(f.status ? [{ value: 'x', label: t(`enums.wifeStatus.${f.status}`) }] : [])]} />
          </Col>
        </Row>
      </Card>
      <Card className="h-card" variant="borderless" styles={{ body: { padding: 0 } }}>
        <Table<WidowRow>
          rowKey="id"
          loading={list.isFetching}
          dataSource={list.data?.items}
          scroll={{ x: 'max-content' }}
          pagination={{ current: list.data?.page, pageSize: list.data?.pageSize, total: list.data?.total, showSizeChanger: true, showTotal: (n) => `${t('common.total')}: ${n}`, onChange: (p, ps) => setF({ ...f, page: p, pageSize: ps }) }}
          columns={[
            { title: t('widows.widowName'), dataIndex: 'fullName', render: (v) => <b>{v}</b> },
            { title: t('widows.status'), width: 170, render: (_, w) => <WifeStatusTag w={w} /> },
            { title: t('widows.widowId'), dataIndex: 'nationalId', render: (v) => v ?? '—' },
            { title: t('widows.martyr'), render: (_, w) => <Space orientation="vertical" size={0}><Typography.Link onClick={() => nav(`/martyrs/${w.martyr.id}`)}>{w.martyr.fullName}</Typography.Link><Typography.Text type="secondary" style={{ fontSize: 12 }}>{w.martyr.nationalId} · {fmtDate(w.martyr.martyrdomDate)}</Typography.Text></Space> },
            { title: t('widows.contact'), dataIndex: 'phone', render: (v) => v ? <a href={`tel:${v}`}>{v}</a> : '—' },
            { title: t('widows.wallet'), dataIndex: 'walletNumber', render: (v) => v ? <Tag color="green" icon={<WalletOutlined />}>{v}</Tag> : '—' },
            { title: t('widows.children'), align: 'center', render: (_, w) => <b>{w._count.children}</b> },
            {
              title: t('common.actions'), width: 100,
              render: (_, w) => (
                <Space size={0}>
                  {can('widows', 'update') && <Tooltip title={t('common.edit')}><Button type="text" icon={<EditOutlined />} onClick={() => setModal({ open: true, widow: w })} /></Tooltip>}
                  {can('widows', 'delete') && <DeleteButton onConfirm={() => remove(w)} />}
                </Space>
              ),
            },
          ]}
        />
      </Card>
      {modal.open && <WidowModal widow={modal.widow} onClose={() => setModal({ open: false })} onSaved={() => { setModal({ open: false }); refresh() }} />}
    </>
  )
}
