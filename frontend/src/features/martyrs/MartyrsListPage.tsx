import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Card, Col, Collapse, DatePicker, Input, Row, Select, Space, Table, Tag, Tooltip, Typography } from 'antd'
import { EditOutlined, EyeOutlined, FilePdfOutlined, PlusOutlined, ClearOutlined, FilterOutlined } from '@ant-design/icons'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useMartyrs, type MartyrFilters } from './api'
import { ClassificationTag, CompletenessBar, DeleteButton, ExportButtons, PageHeader } from '../../core/components/ui'
import { useAuth } from '../../core/auth/AuthContext'
import { openFile, write } from '../../core/api/client'
import { cleanParams, fmtDate, toIsoDate } from '../../core/utils/format'
import { useSaveFeedback } from '../../core/hooks/useSaveFeedback'
import type { Martyr } from '../../core/types'

export default function MartyrsListPage() {
  const { t } = useTranslation()
  const nav = useNavigate()
  const { can } = useAuth()
  const qc = useQueryClient()
  const fb = useSaveFeedback()
  const [f, setF] = useState<MartyrFilters>({ page: 1, pageSize: 20 })
  const [q, setQ] = useState('')
  const filters = cleanParams(f)
  const { data, isFetching } = useMartyrs(filters)
  const advCount = (['personStatus', 'incomeSource', 'housingType', 'housingOwnership', 'employer', 'address', 'hasGuardian', 'hasWallet', 'hasPhoto', 'hasWives'] as const).filter((k) => f[k]).length
  const set = (patch: Partial<MartyrFilters>) => setF((p) => ({ ...p, ...patch, page: patch.page ?? 1 }))

  const remove = async (m: Martyr) => {
    try {
      fb.done(await write('delete', `/martyrs/${m.id}`, undefined, `${t('common.delete')}: ${m.fullName}`), 'common.deleted')
      await qc.invalidateQueries({ queryKey: ['martyrs'] })
    } catch (e) {
      fb.fail(e)
    }
  }

  return (
    <>
      <PageHeader
        title={t('martyrs.title')}
        subtitle={t('martyrs.subtitle')}
        extra={
          <>
            <ExportButtons url="/martyrs/export" params={filters} section="martyrs" />
            {can('martyrs', 'create') && <Button type="primary" icon={<PlusOutlined />} onClick={() => nav('/martyrs/new')}>{t('martyrs.add')}</Button>}
          </>
        }
      />
      <Card className="h-card" variant="borderless" style={{ marginBottom: 16 }}>
        <Row gutter={[12, 12]}>
          <Col xs={24} md={8}>
            <Input.Search allowClear placeholder={t('common.searchPlaceholder')} value={q} onChange={(e) => setQ(e.target.value)} onSearch={(v) => set({ q: v })} enterButton />
          </Col>
          <Col xs={12} md={4}>
            <Select allowClear style={{ width: '100%' }} placeholder={t('martyrs.classification')} value={f.classification}
              onChange={(v) => set({ classification: v })}
              options={(['NEEDY', 'MEDIUM', 'GOOD', 'EXCELLENT'] as const).map((c) => ({ value: c, label: t(`enums.classification.${c}`) }))} />
          </Col>
          <Col xs={12} md={4}>
            <Select allowClear style={{ width: '100%' }} placeholder={t('martyrs.maritalStatus')} value={f.maritalStatus}
              onChange={(v) => set({ maritalStatus: v })}
              options={(['SINGLE', 'MARRIED', 'DIVORCED', 'WIDOWER'] as const).map((c) => ({ value: c, label: t(`enums.marital.${c}`) }))} />
          </Col>
          <Col xs={12} md={4}>
            <Select allowClear style={{ width: '100%' }} placeholder={t('martyrs.hasChildren')} value={f.hasChildren}
              onChange={(v) => set({ hasChildren: v })}
              options={[{ value: 'true', label: t('common.yes') }, { value: 'false', label: t('common.no') }]} />
          </Col>
          <Col xs={12} md={4}>
            <Button block icon={<ClearOutlined />} onClick={() => { setQ(''); setF({ page: 1, pageSize: f.pageSize }) }}>{t('common.reset')}</Button>
          </Col>
          <Col xs={24} md={12}>
            <Space.Compact style={{ width: '100%' }}>
              <Button disabled style={{ pointerEvents: 'none' }}>{t('martyrs.martyrdomRange')}</Button>
              <DatePicker.RangePicker style={{ width: '100%' }} onChange={(v) => set({ martyrdomFrom: toIsoDate(v?.[0]), martyrdomTo: toIsoDate(v?.[1]) })} />
            </Space.Compact>
          </Col>
          <Col xs={24} md={12}>
            <Space.Compact style={{ width: '100%' }}>
              <Button disabled style={{ pointerEvents: 'none' }}>{t('martyrs.addedRange')}</Button>
              <DatePicker.RangePicker style={{ width: '100%' }} onChange={(v) => set({ from: toIsoDate(v?.[0]), to: toIsoDate(v?.[1]) })} />
            </Space.Compact>
          </Col>
          <Col xs={24}>
            <Collapse ghost size="small" items={[{
              key: 'adv',
              label: <Space><FilterOutlined />{t('common.advancedFilters')}{advCount > 0 && <Tag color="gold">{advCount}</Tag>}</Space>,
              children: (
                <Row gutter={[12, 12]}>
                  <Col xs={12} md={6}>
                    <Select allowClear style={{ width: '100%' }} placeholder={t('martyrs.personStatus')} value={f.personStatus} onChange={(v) => set({ personStatus: v })}
                      options={(['MARTYR', 'PRISONER', 'MISSING'] as const).map((c) => ({ value: c, label: t(`enums.personStatus.${c}`) }))} />
                  </Col>
                  <Col xs={12} md={6}>
                    <Select allowClear style={{ width: '100%' }} placeholder={t('martyrs.incomeSource')} value={f.incomeSource} onChange={(v) => set({ incomeSource: v })}
                      options={(['UNEMPLOYED', 'FULL_TIME', 'GOVERNMENT', 'PRIVATE', 'OTHER'] as const).map((c) => ({ value: c, label: t(`enums.income.${c}`) }))} />
                  </Col>
                  <Col xs={12} md={6}>
                    <Select allowClear style={{ width: '100%' }} placeholder={t('martyrs.housingType')} value={f.housingType} onChange={(v) => set({ housingType: v })}
                      options={(['CONCRETE', 'ZINC', 'TENT'] as const).map((c) => ({ value: c, label: t(`enums.housingType.${c}`) }))} />
                  </Col>
                  <Col xs={12} md={6}>
                    <Select allowClear style={{ width: '100%' }} placeholder={t('martyrs.housingOwnership')} value={f.housingOwnership} onChange={(v) => set({ housingOwnership: v })}
                      options={(['OWNED', 'RENTED', 'CAMP'] as const).map((c) => ({ value: c, label: t(`enums.housingOwnership.${c}`) }))} />
                  </Col>
                  <Col xs={12} md={6}><Input allowClear placeholder={t('martyrs.employer')} value={f.employer} onChange={(e) => set({ employer: e.target.value || undefined })} /></Col>
                  <Col xs={12} md={6}><Input allowClear placeholder={t('martyrs.address')} value={f.address} onChange={(e) => set({ address: e.target.value || undefined })} /></Col>
                  {([
                    ['hasGuardian', 'martyrs.hasGuardian'],
                    ['hasWallet', 'martyrs.hasWallet'],
                    ['hasPhoto', 'martyrs.hasPhoto'],
                    ['hasWives', 'martyrs.hasWives'],
                  ] as const).map(([k, label]) => (
                    <Col xs={12} md={3} key={k}>
                      <Select allowClear style={{ width: '100%' }} placeholder={t(label)} value={f[k]} onChange={(v) => set({ [k]: v })}
                        options={[{ value: 'true', label: t('common.yes') }, { value: 'false', label: t('common.no') }]} />
                    </Col>
                  ))}
                </Row>
              ),
            }]} />
          </Col>
        </Row>
      </Card>

      <Card className="h-card" variant="borderless" styles={{ body: { padding: 0 } }}>
        <Table<Martyr>
          rowKey="id"
          loading={isFetching}
          dataSource={data?.items}
          scroll={{ x: 'max-content' }}
          onRow={(r) => ({ onDoubleClick: () => nav(`/martyrs/${r.id}`) })}
          onChange={(p, _f, s) => {
            const sorter = Array.isArray(s) ? s[0] : s
            setF((prev) => ({
              ...prev,
              page: p.current,
              pageSize: p.pageSize,
              sort: sorter?.order ? String(sorter.field) : undefined,
              order: sorter?.order === 'ascend' ? 'asc' : sorter?.order === 'descend' ? 'desc' : undefined,
            }))
          }}
          pagination={{ current: data?.page, pageSize: data?.pageSize, total: data?.total, showSizeChanger: true, showTotal: (n) => `${t('common.total')}: ${n}` }}
          columns={[
            { title: t('martyrs.fileNumber'), dataIndex: 'fileNumber', width: 90, sorter: true, render: (v) => <span className="h-num h-gold" style={{ fontWeight: 700 }}>#{v}</span> },
            {
              title: t('martyrs.fullName'), dataIndex: 'fullName', sorter: true,
              render: (v, r) => (
                <Space orientation="vertical" size={0}>
                  <Typography.Link strong onClick={() => nav(`/martyrs/${r.id}`)}>{v}</Typography.Link>
                  <Typography.Text type="secondary" className="h-num" style={{ fontSize: 12 }}>{r.nationalId}</Typography.Text>
                </Space>
              ),
            },
            { title: t('martyrs.martyrdomDate'), dataIndex: 'martyrdomDate', sorter: true, width: 130, render: fmtDate },
            { title: t('martyrs.maritalStatus'), dataIndex: 'maritalStatus', width: 110, render: (v) => t(`enums.marital.${v}`) },
            {
              title: t('martyrs.personStatus'), dataIndex: 'personStatus', width: 90,
              render: (v: string) => <Tag color={v === 'PRISONER' ? 'orange' : v === 'MISSING' ? 'purple' : 'red'}>{t(`enums.personStatus.${v ?? 'MARTYR'}`)}</Tag>,
            },
            { title: t('martyrs.classification'), dataIndex: 'classification', width: 110, render: (v) => <ClassificationTag value={v} /> },
            { title: t('martyrs.wives'), width: 80, align: 'center', render: (_, r) => r._count?.wives ?? 0 },
            { title: t('martyrs.orphans'), width: 90, align: 'center', render: (_, r) => <span className="h-num" style={{ fontWeight: 700 }}>{r._count?.children ?? 0}</span> },
            { title: t('martyrs.guardianName'), dataIndex: 'guardianName', render: (v, r) => v ? <Space orientation="vertical" size={0}><span>{v}</span><Typography.Text type="secondary" style={{ fontSize: 12 }}>{r.guardianPhone}</Typography.Text></Space> : '—' },
            { title: t('martyrs.completeness'), width: 140, render: (_, r) => <CompletenessBar percent={r.completeness ?? 0} small /> },
            {
              title: t('common.actions'), width: 150, fixed: 'right',
              render: (_, r) => (
                <Space size={0}>
                  <Tooltip title={t('martyrs.openFile')}><Button type="text" icon={<EyeOutlined />} onClick={() => nav(`/martyrs/${r.id}`)} /></Tooltip>
                  {can('martyrs', 'update') && <Tooltip title={t('common.edit')}><Button type="text" icon={<EditOutlined />} onClick={() => nav(`/martyrs/${r.id}/edit`)} /></Tooltip>}
                  {can('martyrs', 'pdf') && <Tooltip title={t('martyrs.familyReport')}><Button type="text" icon={<FilePdfOutlined />} onClick={() => void openFile(`/martyrs/${r.id}/report`, { format: 'pdf' })} /></Tooltip>}
                  {can('martyrs', 'delete') && <DeleteButton title={t('martyrs.deleteConfirm')} onConfirm={() => remove(r)} />}
                </Space>
              ),
            },
          ]}
        />
      </Card>
    </>
  )
}
