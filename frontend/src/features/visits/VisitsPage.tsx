import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Badge, Button, Calendar, Card, Col, DatePicker, Form, Input, Modal, Popover, Radio, Row, Segmented, Select, Space, Table, Tabs, Tag, TimePicker, Tooltip, Typography,
} from 'antd'
import {
  CalendarOutlined, CheckCircleOutlined, ClearOutlined, ClockCircleOutlined, EditOutlined, PlusOutlined, UnorderedListOutlined, WarningOutlined,
} from '@ant-design/icons'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import dayjs, { type Dayjs } from 'dayjs'
import { api, write } from '../../core/api/client'
import { ClassificationTag, DeleteButton, ExportButtons, PageHeader, StatCard } from '../../core/components/ui'
import { MartyrSelect } from '../../core/components/MartyrSelect'
import { useAuth } from '../../core/auth/AuthContext'
import { useSaveFeedback } from '../../core/hooks/useSaveFeedback'
import { usePrefs } from '../../app/Providers'
import { cleanParams, fmtDate, fmtNumber, toIsoDate } from '../../core/utils/format'
import type { Paged, Visit, VisitStatus } from '../../core/types'

const STATUS_COLOR: Record<VisitStatus, string> = { PLANNED: 'blue', DONE: 'green', CANCELLED: 'default' }

export function VisitStatusTag({ v }: { v: Pick<Visit, 'status' | 'visitDate'> }) {
  const { t } = useTranslation()
  const overdue = v.status === 'PLANNED' && dayjs(v.visitDate).isBefore(dayjs(), 'day')
  return (
    <Tag color={overdue ? 'red' : STATUS_COLOR[v.status]} icon={overdue ? <WarningOutlined /> : undefined}>
      {overdue ? t('visits.overdue') : t(`enums.visitStatus.${v.status}`)}
    </Tag>
  )
}

interface FormV {
  martyrId: string
  visitDate: Dayjs
  visitTime?: Dayjs | null
  purpose?: string
  visitors?: string
  status: VisitStatus
  outcome?: string
  notes?: string
}

/** إضافة / تعديل زيارة */
export function VisitModal({ visit, martyrId, martyrName, initialDate, onClose, onSaved }: {
  visit?: Visit
  martyrId?: string
  martyrName?: string
  /** من التقويم: تاريخ اليوم اللي انكبس عليه */
  initialDate?: Dayjs
  onClose: () => void
  onSaved: () => void
}) {
  const { t } = useTranslation()
  const fb = useSaveFeedback()
  const [form] = Form.useForm<FormV>()
  const [saving, setSaving] = useState(false)
  const status = Form.useWatch('status', form)
  const fixed = visit?.martyrId ?? martyrId

  const submit = async (v: FormV) => {
    setSaving(true)
    try {
      const res = await write('post', '/visits', {
        id: visit?.id ?? crypto.randomUUID(),
        martyrId: fixed ?? v.martyrId,
        visitDate: toIsoDate(v.visitDate),
        visitTime: v.visitTime ? v.visitTime.format('HH:mm') : null,
        purpose: v.purpose?.trim() || null,
        visitors: v.visitors?.trim() || null,
        status: v.status,
        outcome: v.outcome?.trim() || null,
        notes: v.notes?.trim() || null,
        ...(visit ? { clientUpdatedAt: visit.updatedAt } : {}),
      }, `${visit ? t('visits.edit') : t('visits.add')}: ${toIsoDate(v.visitDate)}`)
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
    <Modal open onCancel={onClose} onOk={() => form.submit()} okText={t('common.save')} confirmLoading={saving} width={640} destroyOnHidden
      title={<Space><CalendarOutlined style={{ color: '#1d6b67' }} />{visit ? t('visits.edit') : t('visits.add')}</Space>}>
      <Form<FormV> form={form} layout="vertical" onFinish={submit} requiredMark="optional"
        initialValues={visit ? {
          martyrId: visit.martyrId, visitDate: dayjs(visit.visitDate), visitTime: visit.visitTime ? dayjs(visit.visitTime, 'HH:mm') : null,
          purpose: visit.purpose ?? undefined, visitors: visit.visitors ?? undefined, status: visit.status, outcome: visit.outcome ?? undefined, notes: visit.notes ?? undefined,
        } : { martyrId, visitDate: initialDate ?? dayjs().add(1, 'day'), status: 'PLANNED' }}>
        {fixed ? (
          <>
            <Form.Item name="martyrId" hidden><Input /></Form.Item>
            <Form.Item label={t('visits.family')}><Input disabled value={visit?.martyr.fullName ?? martyrName} /></Form.Item>
          </>
        ) : (
          <Form.Item name="martyrId" label={t('visits.family')} rules={[req]}><MartyrSelect /></Form.Item>
        )}
        <Row gutter={12}>
          <Col span={12}><Form.Item name="visitDate" label={t('visits.date')} rules={[req]}><DatePicker style={{ width: '100%' }} /></Form.Item></Col>
          <Col span={12}><Form.Item name="visitTime" label={t('visits.time')}><TimePicker format="HH:mm" minuteStep={5} style={{ width: '100%' }} /></Form.Item></Col>
        </Row>
        <Form.Item name="purpose" label={t('visits.purpose')}><Input maxLength={200} placeholder={t('visits.purposeHint')} /></Form.Item>
        <Form.Item name="visitors" label={t('visits.visitors')}><Input maxLength={300} placeholder={t('visits.visitorsHint')} /></Form.Item>
        <Form.Item name="status" label={t('common.status')}>
          <Radio.Group optionType="button" buttonStyle="solid"
            options={(['PLANNED', 'DONE', 'CANCELLED'] as const).map((s) => ({ value: s, label: t(`enums.visitStatus.${s}`) }))} />
        </Form.Item>
        {status === 'DONE' && <Form.Item name="outcome" label={t('visits.outcome')}><Input.TextArea rows={3} /></Form.Item>}
        <Form.Item name="notes" label={t('common.notes')}><Input.TextArea rows={2} /></Form.Item>
      </Form>
    </Modal>
  )
}

interface Filters {
  q?: string
  martyrId?: string
  status?: VisitStatus
  when?: 'upcoming' | 'today' | 'past' | 'overdue'
  from?: string
  to?: string
  classification?: string
  purpose?: string
  visitors?: string
  page: number
  pageSize: number
}

/** جدول زيارات أهالي الشهداء */
export default function VisitsPage() {
  const { t } = useTranslation()
  const { lang } = usePrefs()
  const { can } = useAuth()
  const nav = useNavigate()
  const qc = useQueryClient()
  const fb = useSaveFeedback()
  const [tab, setTab] = useState('list')
  const [q, setQ] = useState('')
  const [f, setF] = useState<Filters>({ page: 1, pageSize: 20, when: 'upcoming' })
  const [month, setMonth] = useState(() => dayjs())
  const [modal, setModal] = useState<{ open: boolean; visit?: Visit; date?: Dayjs }>({ open: false })
  const set = (patch: Partial<Filters>) => setF((p) => ({ ...p, ...patch, page: 1 }))
  const params = cleanParams(f)

  const summary = useQuery({
    queryKey: ['visits', 'summary'],
    queryFn: async () => (await api.get<{ planned: number; done: number; cancelled: number; today: number; overdue: number; upcoming: number }>('/visits/summary')).data,
  })
  const list = useQuery({
    queryKey: ['visits', params],
    queryFn: async () => (await api.get<Paged<Visit>>('/visits', { params })).data,
    placeholderData: (p) => p,
  })
  const monthParams = { from: month.startOf('month').format('YYYY-MM-DD'), to: month.endOf('month').format('YYYY-MM-DD'), pageSize: 200 }
  const monthly = useQuery({
    queryKey: ['visits', 'month', monthParams],
    queryFn: async () => (await api.get<Paged<Visit>>('/visits', { params: monthParams })).data,
    enabled: tab === 'calendar',
  })
  const byDay = useMemo(() => {
    const m = new Map<string, Visit[]>()
    for (const v of monthly.data?.items ?? []) {
      const k = dayjs(v.visitDate).format('YYYY-MM-DD')
      m.set(k, [...(m.get(k) ?? []), v])
    }
    return m
  }, [monthly.data])

  const refresh = () => void qc.invalidateQueries({ queryKey: ['visits'] })
  const remove = async (v: Visit) => {
    try {
      fb.done(await write('delete', `/visits/${v.id}`, undefined, `${t('common.delete')}: ${t('visits.one')} ${fmtDate(v.visitDate)}`), 'common.deleted')
      refresh()
    } catch (e) {
      fb.fail(e)
    }
  }
  const s = summary.data

  return (
    <>
      <PageHeader title={t('visits.title')} subtitle={t('visits.subtitle')}
        extra={<>
          <ExportButtons url="/visits/export" params={params} section="visits" />
          {can('visits', 'create') && <Button type="primary" icon={<PlusOutlined />} onClick={() => setModal({ open: true })}>{t('visits.add')}</Button>}
        </>} />

      <Row gutter={[16, 16]} style={{ marginBottom: 18 }}>
        <Col xs={12} md={6}><StatCard label={t('visits.today')} value={fmtNumber(s?.today ?? 0, lang)} icon={<ClockCircleOutlined />} color="#3f7f95" onClick={() => { setTab('list'); set({ when: 'today', status: undefined }) }} /></Col>
        <Col xs={12} md={6}><StatCard label={t('visits.upcoming')} value={fmtNumber(s?.upcoming ?? 0, lang)} icon={<CalendarOutlined />} color="#1d6b67" onClick={() => { setTab('list'); set({ when: 'upcoming', status: 'PLANNED' }) }} /></Col>
        <Col xs={12} md={6}><StatCard label={t('visits.overdue')} value={fmtNumber(s?.overdue ?? 0, lang)} icon={<WarningOutlined />} color="#b5473a" onClick={() => { setTab('list'); set({ when: 'overdue', status: undefined }) }} /></Col>
        <Col xs={12} md={6}><StatCard label={t('visits.done')} value={fmtNumber(s?.done ?? 0, lang)} icon={<CheckCircleOutlined />} color="#b8935a" onClick={() => { setTab('list'); set({ when: undefined, status: 'DONE' }) }} /></Col>
      </Row>

      <Tabs activeKey={tab} onChange={setTab} items={[
        {
          key: 'list',
          label: <span><UnorderedListOutlined /> {t('visits.list')}</span>,
          children: (
            <>
              <Card className="h-card" variant="borderless" style={{ marginBottom: 16 }}>
                <Row gutter={[12, 12]}>
                  <Col xs={24}>
                    <Segmented value={f.when ?? 'all'} onChange={(v) => set({ when: v === 'all' ? undefined : (v as Filters['when']), from: undefined, to: undefined })}
                      options={[
                        { value: 'upcoming', label: t('visits.whenUpcoming') },
                        { value: 'today', label: t('visits.today') },
                        { value: 'overdue', label: t('visits.overdue') },
                        { value: 'past', label: t('visits.whenPast') },
                        { value: 'all', label: t('common.all') },
                      ]} />
                  </Col>
                  <Col xs={24} md={8}><Input.Search allowClear placeholder={t('visits.searchHint')} value={q} onChange={(e) => setQ(e.target.value)} onSearch={(v) => set({ q: v })} enterButton /></Col>
                  <Col xs={24} md={8}><MartyrSelect allowClear placeholder={t('visits.family')} value={f.martyrId} onChange={(id) => set({ martyrId: id })} /></Col>
                  <Col xs={12} md={4}>
                    <Select allowClear style={{ width: '100%' }} placeholder={t('common.status')} value={f.status} onChange={(v) => set({ status: v })}
                      options={(['PLANNED', 'DONE', 'CANCELLED'] as const).map((x) => ({ value: x, label: t(`enums.visitStatus.${x}`) }))} />
                  </Col>
                  <Col xs={12} md={4}>
                    <Button block icon={<ClearOutlined />} onClick={() => { setQ(''); setF({ page: 1, pageSize: f.pageSize }) }}>{t('common.reset')}</Button>
                  </Col>
                  <Col xs={24} md={8}>
                    <DatePicker.RangePicker style={{ width: '100%' }} value={f.from ? [dayjs(f.from), f.to ? dayjs(f.to) : null] : null}
                      onChange={(v) => set({ from: toIsoDate(v?.[0]), to: toIsoDate(v?.[1]), when: undefined })} />
                  </Col>
                  <Col xs={12} md={4}>
                    <Select allowClear style={{ width: '100%' }} placeholder={t('martyrs.classification')} value={f.classification} onChange={(v) => set({ classification: v })}
                      options={(['NEEDY', 'MEDIUM', 'GOOD', 'EXCELLENT'] as const).map((c) => ({ value: c, label: t(`enums.classification.${c}`) }))} />
                  </Col>
                  <Col xs={12} md={6}><Input allowClear placeholder={t('visits.purpose')} value={f.purpose} onChange={(e) => set({ purpose: e.target.value || undefined })} /></Col>
                  <Col xs={24} md={6}><Input allowClear placeholder={t('visits.visitors')} value={f.visitors} onChange={(e) => set({ visitors: e.target.value || undefined })} /></Col>
                </Row>
              </Card>
              <Card className="h-card" variant="borderless" styles={{ body: { padding: 0 } }}>
                <Table<Visit>
                  rowKey="id"
                  loading={list.isFetching}
                  dataSource={list.data?.items}
                  scroll={{ x: 'max-content' }}
                  pagination={{ current: list.data?.page, pageSize: list.data?.pageSize, total: list.data?.total, showSizeChanger: true, showTotal: (n) => `${t('common.total')}: ${n}`, onChange: (p, ps) => setF({ ...f, page: p, pageSize: ps }) }}
                  columns={[
                    { title: t('visits.date'), width: 130, render: (_, v) => <Space orientation="vertical" size={0}><b className="h-num">{fmtDate(v.visitDate)}</b>{v.visitTime && <Typography.Text type="secondary" style={{ fontSize: 12 }}>{v.visitTime}</Typography.Text>}</Space> },
                    {
                      title: t('visits.family'), render: (_, v) => (
                        <Space orientation="vertical" size={0}>
                          <Typography.Link onClick={() => nav(`/martyrs/${v.martyrId}`)}>{v.martyr.fullName}</Typography.Link>
                          <Typography.Text type="secondary" style={{ fontSize: 12 }}>#{v.martyr.fileNumber}{v.martyr.address ? ` · ${v.martyr.address}` : ''}</Typography.Text>
                        </Space>
                      ),
                    },
                    { title: t('martyrs.classification'), width: 100, render: (_, v) => <ClassificationTag value={v.martyr.classification} /> },
                    { title: t('visits.contact'), render: (_, v) => [v.martyr.guardianName, v.martyr.guardianPhone].filter(Boolean).join(' · ') || '—' },
                    { title: t('visits.purpose'), dataIndex: 'purpose', ellipsis: true, render: (x) => x ?? '—' },
                    { title: t('visits.visitors'), dataIndex: 'visitors', ellipsis: true, render: (x) => x ?? '—' },
                    { title: t('common.status'), width: 120, render: (_, v) => <VisitStatusTag v={v} /> },
                    { title: t('visits.outcome'), dataIndex: 'outcome', ellipsis: true, render: (x) => x ?? '—' },
                    {
                      title: t('common.actions'), width: 100, fixed: 'right',
                      render: (_, v) => (
                        <Space size={0}>
                          {can('visits', 'update') && <Tooltip title={t('common.edit')}><Button type="text" icon={<EditOutlined />} onClick={() => setModal({ open: true, visit: v })} /></Tooltip>}
                          {can('visits', 'delete') && <DeleteButton onConfirm={() => remove(v)} />}
                        </Space>
                      ),
                    },
                  ]}
                />
              </Card>
            </>
          ),
        },
        {
          key: 'calendar',
          label: <span><CalendarOutlined /> {t('visits.calendar')}</span>,
          children: (
            <Card className="h-card" variant="borderless">
              <Calendar
                value={month}
                onPanelChange={(d) => setMonth(d)}
                onSelect={(d, info) => {
                  setMonth(d)
                  if (info.source === 'date' && can('visits', 'create') && !(byDay.get(d.format('YYYY-MM-DD'))?.length)) setModal({ open: true, date: d })
                }}
                cellRender={(d, info) => {
                  if (info.type !== 'date') return info.originNode
                  const items = byDay.get(d.format('YYYY-MM-DD')) ?? []
                  if (!items.length) return null
                  return (
                    <Popover
                      title={fmtDate(d.toDate())}
                      content={
                        <Space orientation="vertical" style={{ maxWidth: 320 }}>
                          {items.map((v) => (
                            <Space key={v.id} style={{ justifyContent: 'space-between', width: '100%' }}>
                              <Typography.Link onClick={() => setModal({ open: true, visit: v })}>{v.visitTime ? `${v.visitTime} · ` : ''}{v.martyr.fullName}</Typography.Link>
                              <VisitStatusTag v={v} />
                            </Space>
                          ))}
                        </Space>
                      }
                    >
                      <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                        {items.slice(0, 3).map((v) => (
                          <li key={v.id} style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontSize: 12 }}>
                            <Badge status={v.status === 'DONE' ? 'success' : v.status === 'CANCELLED' ? 'default' : dayjs(v.visitDate).isBefore(dayjs(), 'day') ? 'error' : 'processing'} text={v.martyr.fullName} />
                          </li>
                        ))}
                        {items.length > 3 && <li style={{ fontSize: 11 }} className="h-muted">+{items.length - 3}</li>}
                      </ul>
                    </Popover>
                  )
                }}
              />
            </Card>
          ),
        },
      ]} />

      {modal.open && (
        <VisitModal
          visit={modal.visit}
          initialDate={modal.date}
          onClose={() => setModal({ open: false })}
          onSaved={() => { setModal({ open: false }); refresh() }}
        />
      )}
    </>
  )
}
