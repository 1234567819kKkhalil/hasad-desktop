import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Card, Col, Drawer, Empty, Input, InputNumber, Row, Select, Skeleton, Space, Table, Tabs, Tag, Typography } from 'antd'
import { ManOutlined, TeamOutlined, WomanOutlined, HomeOutlined, RiseOutlined, UnorderedListOutlined, IdcardOutlined } from '@ant-design/icons'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { DatePicker, Form, Modal, Radio } from 'antd'
import { ClearOutlined, EditOutlined } from '@ant-design/icons'
import type { Dayjs } from 'dayjs'
import { write } from '../../core/api/client'
import { DeleteButton } from '../../core/components/ui'
import { useMartyrFile } from '../martyrs/api'
import { useSaveFeedback } from '../../core/hooks/useSaveFeedback'
import { toDayjs, toIsoDate } from '../../core/utils/format'
import { useTranslation } from 'react-i18next'
import { api } from '../../core/api/client'
import { ExportButtons, PageHeader, StatCard, ClassificationTag } from '../../core/components/ui'
import { useMartyrs } from '../martyrs/api'
import { MartyrSelect } from '../../core/components/MartyrSelect'
import { DocumentsPanel, buildSlots } from '../martyrs/DocumentsPanel'
import { useAuth } from '../../core/auth/AuthContext'
import { usePrefs } from '../../app/Providers'
import { cleanParams, fmtDate, fmtNumber } from '../../core/utils/format'
import type { Child, DocumentRow, Martyr, Paged } from '../../core/types'

interface Summary { total: number; families: number; male: number; female: number; adults: number }
interface FamilyOrphans {
  martyr: { id: string; fullName: string; nationalId: string; fileNumber: number; guardianName: string | null; guardianPhone: string | null }
  orphans: (Child & { age: number | null; mother: string | null; documents: DocumentRow[] })[]
}
export type OrphanRow = Child & { age: number | null; martyr: { id: string; fullName: string; guardianName: string | null; guardianPhone: string | null }; mother: { fullName: string } | null }

export function OrphanModal({ orphan, onClose, onSaved }: { orphan: OrphanRow; onClose: () => void; onSaved: () => void }) {
  const { t } = useTranslation()
  const fb = useSaveFeedback()
  const [form] = Form.useForm()
  const [saving, setSaving] = useState(false)
  const file = useMartyrFile(orphan.martyrId)
  const submit = async (v: { fullName: string; nationalId?: string; birthDate?: Dayjs | null; gender: 'MALE' | 'FEMALE'; motherId?: string }) => {
    setSaving(true)
    try {
      fb.done(await write('post', '/orphans', {
        id: orphan.id, martyrId: orphan.martyrId, fullName: v.fullName, nationalId: v.nationalId || undefined,
        birthDate: toIsoDate(v.birthDate), gender: v.gender, motherId: v.motherId || undefined,
      }, `${t('common.edit')}: ${v.fullName}`))
      onSaved()
    } catch (e) {
      fb.fail(e)
    } finally {
      setSaving(false)
    }
  }
  return (
    <Modal open onCancel={onClose} onOk={() => form.submit()} okText={t('common.save')} confirmLoading={saving} title={t('common.edit')} destroyOnHidden>
      <Form form={form} layout="vertical" onFinish={submit}
        initialValues={{ fullName: orphan.fullName, nationalId: orphan.nationalId ?? undefined, birthDate: toDayjs(orphan.birthDate), gender: orphan.gender, motherId: orphan.motherId ?? undefined }}>
        <Form.Item name="fullName" label={t('martyrs.childName')} rules={[{ required: true, message: t('common.required') }]}><Input /></Form.Item>
        <Form.Item name="nationalId" label={t('common.nationalId')} rules={[{ pattern: /^\d{9}$/, message: t('common.invalidId') }]}><Input maxLength={9} /></Form.Item>
        <Form.Item name="birthDate" label={t('common.birthDate')}><DatePicker style={{ width: '100%' }} /></Form.Item>
        <Form.Item name="gender" label={t('common.gender')}>
          <Radio.Group optionType="button" options={[{ value: 'MALE', label: t('common.male') }, { value: 'FEMALE', label: t('common.female') }]} />
        </Form.Item>
        <Form.Item name="motherId" label={t('martyrs.mother')}>
          <Select allowClear loading={file.isFetching} options={(file.data?.wives ?? []).map((w) => ({ value: w.id, label: w.fullName }))} />
        </Form.Item>
      </Form>
    </Modal>
  )
}

function FamilyDrawer({ martyrId, onClose, onEdit, onDelete }: { martyrId: string; onClose: () => void; onEdit: (o: OrphanRow) => void; onDelete: (o: OrphanRow) => Promise<void> }) {
  const { t } = useTranslation()
  const { can } = useAuth()
  const nav = useNavigate()
  const qc = useQueryClient()
  const { data, isLoading } = useQuery({
    queryKey: ['orphans', 'family', martyrId],
    queryFn: async () => (await api.get<FamilyOrphans>(`/orphans/families/${martyrId}`)).data,
  })
  return (
    <Drawer open onClose={onClose} width={780} title={data ? `${t('orphans.orphansOf')}: ${data.martyr.fullName}` : t('common.loading')}
      extra={<Button icon={<IdcardOutlined />} onClick={() => nav(`/martyrs/${martyrId}`)}>{t('martyrs.openFile')}</Button>}>
      {isLoading || !data ? <Skeleton active /> : (
        <Space orientation="vertical" size={16} style={{ width: '100%' }}>
          <Card size="small" className="h-card">
            <Space size="large" wrap>
              <span className="h-orphan-count">{data.orphans.length}</span>
              <span>{t('martyrs.guardian')}: <b>{data.martyr.guardianName ?? '—'}</b> {data.martyr.guardianPhone}</span>
              <span>#{data.martyr.fileNumber} · {data.martyr.nationalId}</span>
            </Space>
          </Card>
          {data.orphans.length === 0 && <Empty />}
          {data.orphans.map((o) => (
            <Card key={o.id} className="h-member-card" size="small"
              extra={<Space size={0}>
                {can('orphans', 'update') && <Button type="text" icon={<EditOutlined />} onClick={() => onEdit({ ...o, martyrId } as unknown as OrphanRow)} />}
                {can('orphans', 'delete') && <DeleteButton onConfirm={() => onDelete(o as unknown as OrphanRow)} />}
              </Space>}
              title={<Space>{o.gender === 'MALE' ? <ManOutlined style={{ color: '#3f7f95' }} /> : <WomanOutlined style={{ color: '#c26d4f' }} />}<b>{o.fullName}</b>
                {o.age !== null && <Tag color={o.age >= 18 ? 'red' : o.age >= 17 ? 'orange' : 'default'}>{o.age} {t('common.years')}</Tag>}</Space>}>
              <div className="h-kv" style={{ marginBottom: 12 }}>
                <div><div className="k">{t('common.nationalId')}</div><div className="v">{o.nationalId ?? '—'}</div></div>
                <div><div className="k">{t('common.birthDate')}</div><div className="v">{fmtDate(o.birthDate)}</div></div>
                <div><div className="k">{t('common.gender')}</div><div className="v">{t(`enums.gender.${o.gender}`)}</div></div>
                <div><div className="k">{t('martyrs.mother')}</div><div className="v">{o.mother ?? '—'}</div></div>
              </div>
              <DocumentsPanel martyrId={martyrId} documents={o.documents} canEdit={can('martyrs', 'update')} onChanged={() => void qc.invalidateQueries({ queryKey: ['orphans'] })}
                slots={buildSlots(t, { children: [{ id: o.id, fullName: o.fullName }], wives: [] }).filter((s) => s.kind === 'BIRTH_CERT' || s.kind === 'CHILD_PHOTO')} />
            </Card>
          ))}
        </Space>
      )}
    </Drawer>
  )
}

export default function OrphansPage() {
  const { t } = useTranslation()
  const { lang } = usePrefs()
  const { can } = useAuth()
  const [open, setOpen] = useState<string | null>(null)
  const [fq, setFq] = useState<{ q?: string; page: number; pageSize: number }>({ page: 1, pageSize: 20 })
  const [oq, setOq] = useState<{ q?: string; gender?: string; ageFrom?: number; ageTo?: number; martyrId?: string; hasBirthCert?: string; hasPhoto?: string; hasId?: string; martyrStatus?: string; motherStatus?: string; page: number; pageSize: number }>({ page: 1, pageSize: 20 })
  const summary = useQuery({ queryKey: ['orphans', 'summary'], queryFn: async () => (await api.get<Summary>('/orphans/summary')).data })
  const families = useMartyrs(cleanParams(fq), '/orphans/families')
  const oParams = cleanParams(oq)
  const all = useQuery({
    queryKey: ['orphans', 'list', oParams],
    queryFn: async () => (await api.get<Paged<OrphanRow>>('/orphans', { params: oParams })).data,
    placeholderData: (p) => p,
  })
  const s = summary.data
  const qc = useQueryClient()
  const fb = useSaveFeedback()
  const [editing, setEditing] = useState<OrphanRow | null>(null)
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['orphans'] })
    void qc.invalidateQueries({ queryKey: ['martyr'] })
  }
  const removeOrphan = async (o: OrphanRow) => {
    try {
      fb.done(await write('delete', `/orphans/${o.id}`, undefined, `${t('common.delete')}: ${o.fullName}`), 'common.deleted')
      refresh()
    } catch (e) {
      fb.fail(e)
    }
  }

  return (
    <>
      <PageHeader title={t('orphans.title')} subtitle={t('orphans.subtitle')}
        extra={<ExportButtons url="/orphans/export" params={cleanParams({ ...oq, page: undefined, pageSize: undefined })} section="orphans" />} />
      <Row gutter={[16, 16]} style={{ marginBottom: 18 }}>
        <Col xs={12} lg={6}><StatCard label={t('orphans.total')} value={fmtNumber(s?.total ?? 0, lang)} icon={<TeamOutlined />} color="#b8935a" /></Col>
        <Col xs={12} lg={6}><StatCard label={t('orphans.families')} value={fmtNumber(s?.families ?? 0, lang)} icon={<HomeOutlined />} color="#1d6b67" /></Col>
        <Col xs={12} lg={4}><StatCard label={t('orphans.males')} value={fmtNumber(s?.male ?? 0, lang)} icon={<ManOutlined />} color="#3f7f95" /></Col>
        <Col xs={12} lg={4}><StatCard label={t('orphans.females')} value={fmtNumber(s?.female ?? 0, lang)} icon={<WomanOutlined />} color="#c26d4f" /></Col>
        <Col xs={24} lg={4}><StatCard label={t('orphans.adults')} value={fmtNumber(s?.adults ?? 0, lang)} icon={<RiseOutlined />} color="#8f5f7a" /></Col>
      </Row>

      <Tabs items={[
        {
          key: 'families',
          label: <span><HomeOutlined /> {t('orphans.byFamily')}</span>,
          children: (
            <Card className="h-card" variant="borderless">
              <Input.Search allowClear placeholder={t('common.searchPlaceholder')} style={{ maxWidth: 380, marginBottom: 14 }} onSearch={(v) => setFq({ ...fq, q: v, page: 1 })} />
              <Table<Martyr>
                rowKey="id"
                loading={families.isFetching}
                dataSource={families.data?.items}
                onRow={(r) => ({ onClick: () => setOpen(r.id), style: { cursor: 'pointer' } })}
                pagination={{ current: families.data?.page, pageSize: families.data?.pageSize, total: families.data?.total, onChange: (p, ps) => setFq({ ...fq, page: p, pageSize: ps }) }}
                columns={[
                  { title: t('orphans.count'), width: 90, render: (_, r) => <span className="h-orphan-count">{r._count?.children ?? 0}</span> },
                  { title: t('orphans.father'), dataIndex: 'fullName', render: (v, r) => <Space orientation="vertical" size={0}><b style={{ fontSize: 15 }}>{v}</b><Typography.Text type="secondary" style={{ fontSize: 12 }}>#{r.fileNumber} · {r.nationalId}</Typography.Text></Space> },
                  { title: t('martyrs.classification'), dataIndex: 'classification', render: (v) => <ClassificationTag value={v} /> },
                  { title: t('martyrs.guardian'), render: (_, r) => r.guardianName ? <Space orientation="vertical" size={0}><span>{r.guardianName}</span><Typography.Text type="secondary" style={{ fontSize: 12 }}>{r.guardianPhone}</Typography.Text></Space> : '—' },
                  { title: t('martyrs.martyrdomDate'), dataIndex: 'martyrdomDate', render: fmtDate },
                  { title: '', width: 110, render: (_, r) => <Button type="link" onClick={() => setOpen(r.id)}>{t('common.details')}</Button> },
                ]}
              />
            </Card>
          ),
        },
        {
          key: 'all',
          label: <span><UnorderedListOutlined /> {t('orphans.allOrphans')}</span>,
          children: (
            <Card className="h-card" variant="borderless">
              <Space wrap style={{ marginBottom: 14 }}>
                <Input.Search allowClear placeholder={t('common.searchPlaceholder')} style={{ width: 300 }} onSearch={(v) => setOq({ ...oq, q: v, page: 1 })} />
                <Select allowClear placeholder={t('common.gender')} style={{ width: 120 }} value={oq.gender} onChange={(v) => setOq({ ...oq, gender: v, page: 1 })}
                  options={[{ value: 'MALE', label: t('common.male') }, { value: 'FEMALE', label: t('common.female') }]} />
                <Space.Compact>
                  <InputNumber min={0} max={40} placeholder={t('orphans.ageFrom')} value={oq.ageFrom} onChange={(v) => setOq({ ...oq, ageFrom: v ?? undefined, page: 1 })} />
                  <InputNumber min={0} max={40} placeholder={t('orphans.ageTo')} value={oq.ageTo} onChange={(v) => setOq({ ...oq, ageTo: v ?? undefined, page: 1 })} />
                </Space.Compact>
                <MartyrSelect allowClear placeholder={t('orphans.father')} style={{ width: 240 }} value={oq.martyrId} onChange={(id) => setOq({ ...oq, martyrId: id, page: 1 })} />
                <Select allowClear placeholder={t('orphans.hasBirthCert')} style={{ width: 170 }} value={oq.hasBirthCert} onChange={(v) => setOq({ ...oq, hasBirthCert: v, page: 1 })}
                  options={[{ value: 'true', label: t('documents.uploaded') }, { value: 'false', label: t('documents.missing') }]} />
                <Select allowClear placeholder={t('orphans.hasPhoto')} style={{ width: 150 }} value={oq.hasPhoto} onChange={(v) => setOq({ ...oq, hasPhoto: v, page: 1 })}
                  options={[{ value: 'true', label: t('common.yes') }, { value: 'false', label: t('common.no') }]} />
                <Select allowClear placeholder={t('orphans.hasId')} style={{ width: 150 }} value={oq.hasId} onChange={(v) => setOq({ ...oq, hasId: v, page: 1 })}
                  options={[{ value: 'true', label: t('common.yes') }, { value: 'false', label: t('common.no') }]} />
                <Select allowClear placeholder={t('orphans.fatherStatus')} style={{ width: 150 }} value={oq.martyrStatus} onChange={(v) => setOq({ ...oq, martyrStatus: v, page: 1 })}
                  options={(['MARTYR', 'PRISONER', 'MISSING'] as const).map((s) => ({ value: s, label: t(`enums.personStatus.${s}`) }))} />
                <Select allowClear placeholder={t('orphans.motherStatus')} style={{ width: 150 }} value={oq.motherStatus} onChange={(v) => setOq({ ...oq, motherStatus: v, page: 1 })}
                  options={(['WIDOW', 'REMARRIED', 'DECEASED'] as const).map((s) => ({ value: s, label: t(`enums.wifeStatus.${s}`) }))} />
                <Button icon={<ClearOutlined />} onClick={() => setOq({ page: 1, pageSize: oq.pageSize })}>{t('common.reset')}</Button>
              </Space>
              <Table<OrphanRow>
                rowKey="id"
                loading={all.isFetching}
                dataSource={all.data?.items}
                scroll={{ x: 'max-content' }}
                pagination={{ current: all.data?.page, pageSize: all.data?.pageSize, total: all.data?.total, showTotal: (n) => `${t('common.total')}: ${n}`, onChange: (p, ps) => setOq({ ...oq, page: p, pageSize: ps }) }}
                columns={[
                  { title: t('common.name'), dataIndex: 'fullName', render: (v, o) => <Space>{o.gender === 'MALE' ? <ManOutlined style={{ color: '#3f7f95' }} /> : <WomanOutlined style={{ color: '#c26d4f' }} />}<b>{v}</b></Space> },
                  { title: t('common.nationalId'), dataIndex: 'nationalId', render: (v) => v ?? '—' },
                  { title: t('common.birthDate'), dataIndex: 'birthDate', render: fmtDate },
                  { title: t('common.age'), dataIndex: 'age', render: (a: number | null) => a === null ? '—' : <Tag color={a >= 18 ? 'red' : a >= 17 ? 'orange' : 'default'}>{a}</Tag> },
                  { title: t('orphans.father'), render: (_, o) => <Typography.Link onClick={() => setOpen(o.martyr.id)}>{o.martyr.fullName}</Typography.Link> },
                  { title: t('martyrs.mother'), render: (_, o) => o.mother?.fullName ?? '—' },
                  { title: t('martyrs.guardian'), render: (_, o) => [o.martyr.guardianName, o.martyr.guardianPhone].filter(Boolean).join(' · ') || '—' },
                  {
                    title: t('common.actions'), width: 100, fixed: 'right',
                    render: (_, o) => (
                      <Space size={0}>
                        {can('orphans', 'update') && <Button type="text" icon={<EditOutlined />} onClick={() => setEditing(o)} />}
                        {can('orphans', 'delete') && <DeleteButton onConfirm={() => removeOrphan(o)} />}
                      </Space>
                    ),
                  },
                ]}
              />
            </Card>
          ),
        },
      ]} />
      {open && <FamilyDrawer martyrId={open} onClose={() => setOpen(null)} onEdit={setEditing} onDelete={removeOrphan} />}
      {editing && <OrphanModal orphan={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); refresh() }} />}
    </>
  )
}
