import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Button, Card, Col, DatePicker, Dropdown, Input, InputNumber, Row, Select, Space, Table, Tabs, Tag, Tooltip, Typography } from 'antd'
import { EditOutlined, FileExcelOutlined, GiftOutlined, PrinterOutlined, TeamOutlined, UnorderedListOutlined, FilePdfOutlined, FileWordOutlined, ClearOutlined } from '@ant-design/icons'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { api, download, openFile, write } from '../../core/api/client'
import { DeleteButton, ExportButtons, PageHeader } from '../../core/components/ui'
import { MartyrSelect } from '../../core/components/MartyrSelect'
import { useAuth } from '../../core/auth/AuthContext'
import { useSaveFeedback } from '../../core/hooks/useSaveFeedback'
import { cleanParams, fmtDate, fmtDateTime, fmtNumber, toIsoDate } from '../../core/utils/format'
import { useBenefitTypes, useDonors } from './api'
import { BenefitFormDrawer } from './BenefitFormDrawer'
import { BulkBenefitModal } from './BulkBenefitModal'
import { usePrefs } from '../../app/Providers'
import type { Benefit, Paged } from '../../core/types'

interface Filters {
  q?: string
  martyrId?: string
  benefitTypeId?: string
  donorId?: string
  recipientType?: string
  from?: string
  to?: string
  batchId?: string
  kind?: 'cash' | 'inkind'
  currency?: string
  minAmount?: number
  maxAmount?: number
  classification?: string
  personStatus?: string
  page?: number
  pageSize?: number
}

interface Batch { batchId: string; count: number; date: string; createdAt: string; type: string; donor: string | null; amount: string | null; currency: string | null }

export default function BenefitsPage() {
  const { t } = useTranslation()
  const { can } = useAuth()
  const { lang } = usePrefs()
  const nav = useNavigate()
  const qc = useQueryClient()
  const fb = useSaveFeedback()
  const [sp, setSp] = useSearchParams()
  const [tab, setTab] = useState('list')
  const [f, setF] = useState<Filters>({ page: 1, pageSize: 20 })
  const [drawer, setDrawer] = useState<{ open: boolean; benefit?: Benefit }>({ open: sp.get('add') === '1' })
  const [bulk, setBulk] = useState(sp.get('bulk') === '1')
  const types = useBenefitTypes()
  const donors = useDonors()
  const params = cleanParams(f)

  useEffect(() => {
    if (sp.get('add') || sp.get('bulk')) setSp({}, { replace: true })
  }, [sp, setSp])

  const list = useQuery({
    queryKey: ['benefits', params],
    queryFn: async () => (await api.get<Paged<Benefit>>('/benefits', { params })).data,
    placeholderData: (p) => p,
  })
  const batches = useQuery({
    queryKey: ['benefits', 'batches'],
    queryFn: async () => (await api.get<Batch[]>('/benefits/batches')).data,
    enabled: tab === 'batches',
  })
  const set = (patch: Partial<Filters>) => setF((p) => ({ ...p, ...patch, page: patch.page ?? 1 }))

  const remove = async (b: Benefit) => {
    try {
      fb.done(await write('delete', `/benefits/${b.id}`, undefined, `${t('common.delete')}: ${b.recipientName}`), 'common.deleted')
      await qc.invalidateQueries({ queryKey: ['benefits'] })
    } catch (e) {
      fb.fail(e)
    }
  }

  const refresh = () => void qc.invalidateQueries({ queryKey: ['benefits'] })
  const removeBatch = async (batchId: string, count: number) => {
    try {
      fb.done(await write('delete', `/benefits/batches/${batchId}`, undefined, `${t('common.delete')}: ${t('benefits.batches')} (${count})`), 'common.deleted')
      refresh()
    } catch (e) {
      fb.fail(e)
    }
  }

  return (
    <>
      <PageHeader
        title={t('benefits.title')}
        subtitle={t('benefits.subtitle')}
        extra={
          <>
            <ExportButtons url="/benefits/export" params={params} section="benefits" />
            {can('benefits', 'create') && <Button icon={<TeamOutlined />} onClick={() => setBulk(true)}>{t('benefits.bulk')}</Button>}
            {can('benefits', 'create') && <Button type="primary" icon={<GiftOutlined />} onClick={() => setDrawer({ open: true })}>{t('benefits.add')}</Button>}
          </>
        }
      />
      <Tabs
        activeKey={tab}
        onChange={setTab}
        items={[
          {
            key: 'list',
            label: <span><UnorderedListOutlined /> {t('benefits.list')}</span>,
            children: (
              <>
                <Card className="h-card" variant="borderless" style={{ marginBottom: 16 }}>
                  <Row gutter={[12, 12]}>
                    <Col xs={24} md={6}><Input.Search allowClear placeholder={t('common.searchPlaceholder')} onSearch={(v) => set({ q: v })} /></Col>
                    <Col xs={24} md={6}><MartyrSelect allowClear placeholder={t('benefits.martyr')} value={f.martyrId} onChange={(id) => set({ martyrId: id })} /></Col>
                    <Col xs={12} md={4}>
                      <Select allowClear style={{ width: '100%' }} placeholder={t('benefits.type')} value={f.benefitTypeId} onChange={(v) => set({ benefitTypeId: v })}
                        options={(types.data ?? []).map((x) => ({ value: x.id, label: x.name }))} />
                    </Col>
                    <Col xs={12} md={4}>
                      <Select allowClear style={{ width: '100%' }} placeholder={t('benefits.source')} value={f.donorId} onChange={(v) => set({ donorId: v })}
                        showSearch={{ optionFilterProp: 'label' }} options={(donors.data ?? []).map((x) => ({ value: x.id, label: x.name }))} />
                    </Col>
                    <Col xs={12} md={4}>
                      <Select allowClear style={{ width: '100%' }} placeholder={t('benefits.recipientType')} value={f.recipientType} onChange={(v) => set({ recipientType: v })}
                        options={(['WIFE', 'CHILD', 'GUARDIAN', 'FAMILY'] as const).map((x) => ({ value: x, label: t(`enums.recipient.${x}`) }))} />
                    </Col>
                    <Col xs={24} md={8}>
                      <DatePicker.RangePicker style={{ width: '100%' }} onChange={(v) => set({ from: toIsoDate(v?.[0]), to: toIsoDate(v?.[1]) })} />
                    </Col>
                    <Col xs={12} md={4}>
                      <Select allowClear style={{ width: '100%' }} placeholder={t('benefits.kind')} value={f.kind} onChange={(v) => set({ kind: v })}
                        options={[{ value: 'cash', label: t('benefits.kindCash') }, { value: 'inkind', label: t('benefits.kindInKind') }]} />
                    </Col>
                    <Col xs={12} md={3}>
                      <Select allowClear style={{ width: '100%' }} placeholder={t('benefits.currency')} value={f.currency} onChange={(v) => set({ currency: v })}
                        options={['ILS', 'USD', 'JOD', 'EUR'].map((c) => ({ value: c, label: c }))} />
                    </Col>
                    <Col xs={24} md={5}>
                      <Space.Compact style={{ width: '100%' }}>
                        <InputNumber min={0} style={{ width: '50%' }} placeholder={t('benefits.minAmount')} value={f.minAmount} onChange={(v) => set({ minAmount: v ?? undefined })} />
                        <InputNumber min={0} style={{ width: '50%' }} placeholder={t('benefits.maxAmount')} value={f.maxAmount} onChange={(v) => set({ maxAmount: v ?? undefined })} />
                      </Space.Compact>
                    </Col>
                    <Col xs={12} md={4}>
                      <Select allowClear style={{ width: '100%' }} placeholder={t('martyrs.classification')} value={f.classification} onChange={(v) => set({ classification: v })}
                        options={(['NEEDY', 'MEDIUM', 'GOOD', 'EXCELLENT'] as const).map((c) => ({ value: c, label: t(`enums.classification.${c}`) }))} />
                    </Col>
                    <Col xs={12} md={4}>
                      <Select allowClear style={{ width: '100%' }} placeholder={t('martyrs.personStatus')} value={f.personStatus} onChange={(v) => set({ personStatus: v })}
                        options={(['MARTYR', 'PRISONER', 'MISSING'] as const).map((c) => ({ value: c, label: t(`enums.personStatus.${c}`) }))} />
                    </Col>
                    <Col xs={12} md={4}>
                      <Button block icon={<ClearOutlined />} onClick={() => setF({ page: 1, pageSize: f.pageSize })}>{t('common.reset')}</Button>
                    </Col>
                    {f.batchId && <Col><Tag closable color="gold" onClose={() => set({ batchId: undefined })}>{t('benefits.batches')}: {f.batchId.slice(0, 8)}</Tag></Col>}
                  </Row>
                </Card>
                <Card className="h-card" variant="borderless" styles={{ body: { padding: 0 } }}>
                  <Table<Benefit>
                    rowKey="id"
                    loading={list.isFetching}
                    dataSource={list.data?.items}
                    scroll={{ x: 'max-content' }}
                    pagination={{ current: list.data?.page, pageSize: list.data?.pageSize, total: list.data?.total, showSizeChanger: true, showTotal: (n) => `${t('common.total')}: ${n}` }}
                    onChange={(p) => setF((prev) => ({ ...prev, page: p.current, pageSize: p.pageSize }))}
                    columns={[
                      { title: t('common.date'), dataIndex: 'date', width: 115, render: fmtDate },
                      { title: t('benefits.martyr'), render: (_, b) => <Typography.Link onClick={() => nav(`/martyrs/${b.martyrId}`)}>{b.martyr.fullName}</Typography.Link> },
                      { title: t('benefits.recipient'), render: (_, b) => <Space orientation="vertical" size={0}><b>{b.recipientName}</b><Typography.Text type="secondary" style={{ fontSize: 12 }}>{b.relation}</Typography.Text></Space> },
                      { title: t('benefits.type'), render: (_, b) => <Tag color="gold">{b.otherTypeText || b.benefitType.name}</Tag> },
                      { title: `${t('benefits.amount')} / ${t('benefits.quantity')}`, render: (_, b) => b.amount != null ? <b className="h-num">{fmtNumber(b.amount, lang)} {b.currency}</b> : b.quantity != null ? `× ${b.quantity}` : '—' },
                      { title: t('benefits.source'), render: (_, b) => b.donor?.name ?? '—' },
                      { title: t('common.notes'), dataIndex: 'notes', ellipsis: true },
                      {
                        title: t('common.actions'), width: 100, fixed: 'right',
                        render: (_, b) => (
                          <Space size={0}>
                            {can('benefits', 'update') && <Tooltip title={t('common.edit')}><Button type="text" icon={<EditOutlined />} onClick={() => setDrawer({ open: true, benefit: b })} /></Tooltip>}
                            {can('benefits', 'delete') && <DeleteButton onConfirm={() => remove(b)} />}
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
            key: 'batches',
            label: <span><TeamOutlined /> {t('benefits.batches')}</span>,
            children: (
              <Card className="h-card" variant="borderless" styles={{ body: { padding: 0 } }}>
                <Table<Batch>
                  rowKey="batchId"
                  loading={batches.isFetching}
                  dataSource={batches.data}
                  columns={[
                    { title: t('common.date'), dataIndex: 'date', render: fmtDate },
                    { title: t('benefits.type'), dataIndex: 'type', render: (v) => <Tag color="gold">{v}</Tag> },
                    { title: t('benefits.source'), dataIndex: 'donor', render: (v) => v ?? '—' },
                    { title: t('benefits.amount'), render: (_, b) => (b.amount ? `${fmtNumber(b.amount, lang)} ${b.currency ?? ''}` : '—') },
                    { title: t('benefits.batchItems'), dataIndex: 'count', render: (v) => <b>{v}</b> },
                    { title: t('common.createdAt'), dataIndex: 'createdAt', render: fmtDateTime },
                    {
                      title: t('common.actions'),
                      render: (_, b) => (
                        <Space wrap>
                          <Button size="small" onClick={() => { set({ batchId: b.batchId }); setTab('list') }}>{t('common.view')}</Button>
                          {can('benefits', 'delete') && <DeleteButton size="small" onConfirm={() => removeBatch(b.batchId, b.count)} />}
                          {can('benefits', 'export') && (
                            <Dropdown menu={{
                              items: [
                                ...(can('benefits', 'pdf') ? [
                                  { key: 'p', icon: <PrinterOutlined />, label: t('common.print'), onClick: () => void openFile('/benefits/export', { batchId: b.batchId, signature: 'true', format: 'pdf' }) },
                                  { key: 'pdf', icon: <FilePdfOutlined />, label: t('common.pdf'), onClick: () => void download('/benefits/export', { batchId: b.batchId, signature: 'true', format: 'pdf' }) },
                                  { key: 'doc', icon: <FileWordOutlined />, label: t('common.word'), onClick: () => void download('/benefits/export', { batchId: b.batchId, signature: 'true', format: 'doc' }) },
                                ] : []),
                                ...(can('benefits', 'excel') ? [
                                  { key: 'x', icon: <FileExcelOutlined />, label: t('common.excel'), onClick: () => void download('/benefits/export', { batchId: b.batchId, signature: 'true', format: 'xlsx' }) },
                                ] : []),
                              ],
                            }}>
                              <Button size="small" type="primary" icon={<PrinterOutlined />}>{t('benefits.signatureSheet')}</Button>
                            </Dropdown>
                          )}
                        </Space>
                      ),
                    },
                  ]}
                />
              </Card>
            ),
          },
        ]}
      />

      {drawer.open && (
        <BenefitFormDrawer open benefit={drawer.benefit} onClose={() => setDrawer({ open: false })} onSaved={() => { setDrawer({ open: false }); refresh() }} />
      )}
      <BulkBenefitModal
        open={bulk}
        onClose={() => setBulk(false)}
        onDone={(batchId) => {
          setBulk(false)
          refresh()
          if (batchId) setTab('batches')
        }}
      />
    </>
  )
}
