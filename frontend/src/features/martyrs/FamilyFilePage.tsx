import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  Button, Card, Col, Dropdown, Empty, Progress, Row, Skeleton, Space, Table, Tabs, Tag, Timeline, Typography, Result,
} from 'antd'
import {
  EditOutlined, FilePdfOutlined, FileWordOutlined, GiftOutlined, PrinterOutlined, TeamOutlined, WomanOutlined, ManOutlined,
  IdcardOutlined, WalletOutlined, FileProtectOutlined, HistoryOutlined, UserOutlined, CalendarOutlined,
} from '@ant-design/icons'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useMartyrFile } from './api'
import { DocumentsPanel, buildSlots } from './DocumentsPanel'
import { PhotoPicker } from './PhotoPicker'
import { ClassificationTag, DeleteButton } from '../../core/components/ui'
import { useAuth } from '../../core/auth/AuthContext'
import { api, download, openFile, write } from '../../core/api/client'
import { useSaveFeedback } from '../../core/hooks/useSaveFeedback'
import { ageOf, fmtDate, fmtDateTime, fmtNumber } from '../../core/utils/format'
import { BenefitFormDrawer } from '../benefits/BenefitFormDrawer'
import { usePrefs } from '../../app/Providers'
import type { Benefit, Child, Paged, Visit, Wife } from '../../core/types'
import { VisitModal, VisitStatusTag } from '../visits/VisitsPage'
import { WidowModal, WifeStatusTag, type WidowRow } from '../widows/WidowsPage'
import { OrphanModal, type OrphanRow } from '../orphans/OrphansPage'

function KV({ items }: { items: [string, React.ReactNode][] }) {
  return (
    <div className="h-kv">
      {items.map(([k, v]) => (
        <div key={k}>
          <div className="k">{k}</div>
          <div className="v">{v || '—'}</div>
        </div>
      ))}
    </div>
  )
}

export default function FamilyFilePage() {
  const { t } = useTranslation()
  const { id } = useParams()
  const nav = useNavigate()
  const { can } = useAuth()
  const { lang } = usePrefs()
  const qc = useQueryClient()
  const fb = useSaveFeedback()
  const [benefitOpen, setBenefitOpen] = useState(false)
  const [editWife, setEditWife] = useState<Wife | null>(null)
  const [editChild, setEditChild] = useState<Child | null>(null)
  const [editBenefit, setEditBenefit] = useState<Benefit | null>(null)
  const { data: f, isLoading, error } = useMartyrFile(id)
  const benefits = useQuery({
    queryKey: ['benefits', { martyrId: id }],
    queryFn: async () => (await api.get<Paged<Benefit>>('/benefits', { params: { martyrId: id, pageSize: 200 } })).data,
    enabled: !!id && can('benefits'),
  })
  const [visitModal, setVisitModal] = useState<{ open: boolean; visit?: Visit }>({ open: false })
  const visits = useQuery({
    queryKey: ['visits', { martyrId: id }],
    queryFn: async () => (await api.get<Paged<Visit>>('/visits', { params: { martyrId: id, pageSize: 200 } })).data,
    enabled: !!id && can('visits'),
  })

  if (isLoading) return <Skeleton active paragraph={{ rows: 14 }} />
  if (error || !f) return <Result status="404" title={t('errors.notFound')} />

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['martyr', id] })
    void qc.invalidateQueries({ queryKey: ['benefits'] })
    void qc.invalidateQueries({ queryKey: ['orphans'] })
    void qc.invalidateQueries({ queryKey: ['widows'] })
    void qc.invalidateQueries({ queryKey: ['visits'] })
  }
  const removeAt = async (url: string, name: string) => {
    try {
      fb.done(await write('delete', url, undefined, `${t('common.delete')}: ${name}`), 'common.deleted')
      refresh()
    } catch (e) {
      fb.fail(e)
    }
  }
  const remove = async () => {
    try {
      fb.done(await write('delete', `/martyrs/${f.id}`, undefined, `${t('common.delete')}: ${f.fullName}`), 'common.deleted')
      await qc.invalidateQueries({ queryKey: ['martyrs'] })
      nav('/martyrs')
    } catch (e) {
      fb.fail(e)
    }
  }
  const slots = buildSlots(t, { guardianName: f.guardianName, children: f.children, wives: f.wives })
  const pct = f.completeness.percent
  const lastBenefit = benefits.data?.items[0]

  return (
    <>
      <div className="h-profile-head" style={{ marginBottom: 20 }}>
        <div className="pattern" style={{ position: 'absolute', inset: 0, opacity: 0.07, backgroundImage: 'radial-gradient(circle at 1px 1px,#fff 1px,transparent 0)', backgroundSize: '22px 22px' }} />
        <Row gutter={[24, 16]} align="middle" style={{ position: 'relative' }}>
          <Col flex="none">
            <PhotoPicker
              martyrId={f.id}
              existing={f.documents.find((d) => d.kind === 'PHOTO')}
              onChanged={refresh}
              size={96}
              readOnly={!can('martyrs', 'update')}
            />
          </Col>
          <Col flex="none">
            <Progress type="circle" percent={pct} size={92} strokeColor={{ '0%': '#e2c48d', '100%': '#b8935a' }} trailColor="rgba(255,255,255,.15)"
              format={(p) => <span style={{ color: '#fff', fontWeight: 800 }}>{p}%<div style={{ fontSize: 10, fontWeight: 400, opacity: 0.8 }}>{t('martyrs.completeness')}</div></span>} />
          </Col>
          <Col flex="auto">
            <Space size={8} wrap>
              <Tag color="gold" style={{ fontWeight: 700 }}>#{f.fileNumber}</Tag>
              {f.enteredBy && <Tag color="geekblue">{t('martyrs.enteredBy')}: {f.enteredBy}</Tag>}
              <Tag color={f.personStatus === 'PRISONER' ? 'orange' : f.personStatus === 'MISSING' ? 'purple' : 'red'} style={{ fontWeight: 700 }}>
                {t(`enums.personStatus.${f.personStatus ?? 'MARTYR'}`)}
              </Tag>
              <ClassificationTag value={f.classification} />
              <Tag>{t(`enums.marital.${f.maritalStatus}`)}</Tag>
            </Space>
            <Typography.Title level={2} style={{ margin: '8px 0 4px', fontWeight: 800 }}>{f.fullName}</Typography.Title>
            <Space size="large" wrap style={{ color: 'rgba(255,255,255,.8)' }}>
              <span><IdcardOutlined /> {f.nationalId}</span>
              <span>{t('martyrs.martyrdomDate')}: {fmtDate(f.martyrdomDate)}</span>
              <span><TeamOutlined /> {t('martyrs.orphans')}: <b>{f.orphansCount}</b></span>
              <span><WomanOutlined /> {t('martyrs.wives')}: <b>{f.wives.length}</b></span>
              {lastBenefit && <span><GiftOutlined /> {t('martyrs.lastBenefit')}: {fmtDate(lastBenefit.date)}</span>}
            </Space>
          </Col>
          <Col flex="none">
            <Space wrap>
              {can('benefits', 'create') && (
                <Button icon={<GiftOutlined />} onClick={() => setBenefitOpen(true)} style={{ background: 'linear-gradient(135deg,#b8935a,#e2c48d)', color: '#3b2a0c', border: 'none' }}>
                  {t('benefits.add')}
                </Button>
              )}
              {can('martyrs', 'pdf') && (
                <Dropdown menu={{
                  items: [
                    { key: 'pdf', icon: <PrinterOutlined />, label: t('common.print'), onClick: () => void openFile(`/martyrs/${f.id}/report`, { format: 'pdf' }) },
                    { key: 'dl', icon: <FilePdfOutlined />, label: t('common.pdf'), onClick: () => void download(`/martyrs/${f.id}/report`, { format: 'pdf' }) },
                    { key: 'doc', icon: <FileWordOutlined />, label: t('common.word'), onClick: () => void download(`/martyrs/${f.id}/report`, { format: 'doc' }) },
                  ],
                }}>
                  <Button ghost icon={<FilePdfOutlined />}>{t('martyrs.familyReport')}</Button>
                </Dropdown>
              )}
              {can('martyrs', 'update') && <Button ghost icon={<EditOutlined />} onClick={() => nav(`/martyrs/${f.id}/edit`)}>{t('common.edit')}</Button>}
              {can('martyrs', 'delete') && <span style={{ background: 'rgba(255,255,255,.9)', borderRadius: 10, display: 'inline-block' }}><DeleteButton title={t('martyrs.deleteConfirm')} onConfirm={remove} /></span>}
            </Space>
          </Col>
        </Row>
      </div>

      <Tabs
        size="large"
        items={[
          {
            key: 'overview',
            label: <span><UserOutlined /> {t('martyrs.familyFile')}</span>,
            children: (
              <Row gutter={[18, 18]}>
                <Col xs={24} xl={14}>
                  <Card className="h-card" variant="borderless" title={<span className="h-section-title"><IdcardOutlined /> {t('martyrs.personal')}</span>}>
                    <KV items={[
                      [t('martyrs.fullName'), f.fullName],
                      [t('common.nationalId'), f.nationalId],
                      [t('common.birthDate'), fmtDate(f.birthDate)],
                      [t('martyrs.martyrdomDate'), fmtDate(f.martyrdomDate)],
                      [t('martyrs.maritalStatus'), t(`enums.marital.${f.maritalStatus}`)],
                      [t('martyrs.classification'), <ClassificationTag key="cls" value={f.classification} />],
                      [t('martyrs.address'), f.address],
                      [t('martyrs.personStatus'), t(`enums.personStatus.${f.personStatus ?? 'MARTYR'}`)],
                      [t('martyrs.incomeSource'), f.incomeSource && t(`enums.income.${f.incomeSource}`)],
                      [t('martyrs.employer'), f.employer],
                      [t('martyrs.rank'), f.rank],
                      [t('martyrs.housingType'), f.housingType && t(`enums.housingType.${f.housingType}`)],
                      [t('martyrs.housingOwnership'), f.housingOwnership && t(`enums.housingOwnership.${f.housingOwnership}`)],
                      [t('common.createdAt'), fmtDateTime(f.createdAt)],
                    ]} />
                    {f.notes && <Typography.Paragraph style={{ marginTop: 16 }} type="secondary">{f.notes}</Typography.Paragraph>}
                  </Card>
                </Col>
                <Col xs={24} xl={10}>
                  <Card className="h-card" variant="borderless" title={<span className="h-section-title"><WalletOutlined /> {t('martyrs.steps.guardian')}</span>}>
                    <KV items={[
                      [t('martyrs.guardianName'), f.guardianName],
                      [t('martyrs.guardianRelation'), f.guardianRelation],
                      [t('martyrs.guardianId'), f.guardianNationalId],
                      [t('martyrs.guardianPhone'), f.guardianPhone && <a href={`tel:${f.guardianPhone}`}>{f.guardianPhone}</a>],
                      [t('martyrs.guardianAltPhone'), f.guardianAltPhone],
                      [t('martyrs.palpay'), f.palpayWallet],
                      [t('martyrs.jawwalPay'), f.jawwalPay],
                      [t('martyrs.bankAccount'), [f.bankName, f.bankAccount].filter(Boolean).join(' - ')],
                    ]} />
                  </Card>
                </Col>
                <Col xs={24}>
                  <Card className="h-card" variant="borderless" title={<span className="h-section-title"><WomanOutlined /> {t('martyrs.wives')} ({f.wives.length})</span>}>
                    <Table size="small" rowKey="id" pagination={false} dataSource={f.wives} locale={{ emptyText: t('common.none') }}
                      columns={[
                        { title: t('common.name'), dataIndex: 'fullName', render: (v) => <b>{v}</b> },
                        { title: t('widows.status'), render: (_, w) => <WifeStatusTag w={w} /> },
                        { title: t('common.nationalId'), dataIndex: 'nationalId' },

                        { title: t('common.phone'), dataIndex: 'phone' },
                        { title: t('widows.wallet'), dataIndex: 'walletNumber' },
                        { title: t('widows.children'), render: (_, w) => f.children.filter((c) => c.motherId === w.id).length },
                        {
                          title: t('common.actions'), width: 100, render: (_, w) => (
                            <Space size={0}>
                              {can('widows', 'update') && <Button type="text" icon={<EditOutlined />} onClick={() => setEditWife(w)} />}
                              {can('widows', 'delete') && <DeleteButton onConfirm={() => removeAt(`/widows/${w.id}`, w.fullName)} />}
                            </Space>
                          ),
                        },
                      ]} />
                  </Card>
                </Col>
              </Row>
            ),
          },
          {
            key: 'children',
            label: <span><TeamOutlined /> {t('martyrs.orphans')} ({f.children.length})</span>,
            children: (
              <Card className="h-card" variant="borderless">
                <Table size="middle" rowKey="id" pagination={false} dataSource={f.children} locale={{ emptyText: t('common.none') }}
                  columns={[
                    { title: t('common.name'), dataIndex: 'fullName', render: (v, c) => <Space>{c.gender === 'MALE' ? <ManOutlined style={{ color: '#3f7f95' }} /> : <WomanOutlined style={{ color: '#c26d4f' }} />}<b>{v}</b></Space> },
                    { title: t('common.nationalId'), dataIndex: 'nationalId' },
                    { title: t('common.birthDate'), dataIndex: 'birthDate', render: fmtDate },
                    {
                      title: t('common.age'), render: (_, c) => {
                        const a = ageOf(c.birthDate)
                        return a === null ? '—' : <Tag color={a >= 18 ? 'red' : a >= 17 ? 'orange' : 'default'}>{a} {t('common.years')}</Tag>
                      },
                    },
                    { title: t('common.gender'), dataIndex: 'gender', render: (g) => t(`enums.gender.${g}`) },
                    { title: t('martyrs.mother'), render: (_, c) => f.wives.find((w) => w.id === c.motherId)?.fullName ?? '—' },
                    {
                      title: t('enums.doc.BIRTH_CERT'),
                      render: (_, c) => f.documents.some((d) => d.kind === 'BIRTH_CERT' && d.ownerId === c.id)
                        ? <Tag color="success">{t('documents.uploaded')}</Tag> : <Tag color="error">{t('documents.missing')}</Tag>,
                    },
                    {
                      title: t('common.actions'), width: 100, render: (_, c) => (
                        <Space size={0}>
                          {can('orphans', 'update') && <Button type="text" icon={<EditOutlined />} onClick={() => setEditChild(c)} />}
                          {can('orphans', 'delete') && <DeleteButton onConfirm={() => removeAt(`/orphans/${c.id}`, c.fullName)} />}
                        </Space>
                      ),
                    },
                  ]} />
              </Card>
            ),
          },
          {
            key: 'documents',
            label: <span><FileProtectOutlined /> {t('documents.title')} ({pct}%)</span>,
            children: (
              <Card className="h-card" variant="borderless">
                <DocumentsPanel martyrId={f.id} documents={f.documents} slots={slots} canEdit={can('martyrs', 'update')} onChanged={refresh} showOther />
              </Card>
            ),
          },
          ...(can('benefits') ? [{
            key: 'benefits',
            label: <span><GiftOutlined /> {t('martyrs.benefitsHistory')} ({benefits.data?.total ?? 0})</span>,
            children: (
              <Card className="h-card" variant="borderless" extra={can('benefits', 'create') && <Button type="primary" icon={<GiftOutlined />} onClick={() => setBenefitOpen(true)}>{t('benefits.add')}</Button>}>
                <Table size="middle" rowKey="id" loading={benefits.isFetching} dataSource={benefits.data?.items} pagination={{ pageSize: 15 }} locale={{ emptyText: t('common.none') }}
                  columns={[
                    { title: t('common.date'), dataIndex: 'date', render: fmtDate, width: 120 },
                    { title: t('benefits.type'), render: (_, b) => <Tag color="gold">{b.otherTypeText || b.benefitType.name}</Tag> },
                    { title: t('benefits.recipient'), render: (_, b) => <Space orientation="vertical" size={0}><b>{b.recipientName}</b><Typography.Text type="secondary" style={{ fontSize: 12 }}>{b.relation}</Typography.Text></Space> },
                    { title: `${t('benefits.amount')} / ${t('benefits.quantity')}`, render: (_, b) => b.amount != null ? `${fmtNumber(b.amount, lang)} ${b.currency ?? ''}` : b.quantity != null ? `× ${b.quantity}` : '—' },
                    { title: t('benefits.source'), render: (_, b) => b.donor?.name ?? '—' },
                    { title: t('common.notes'), dataIndex: 'notes', ellipsis: true },
                    {
                      title: t('common.actions'), width: 100, render: (_, b) => (
                        <Space size={0}>
                          {can('benefits', 'update') && <Button type="text" icon={<EditOutlined />} onClick={() => setEditBenefit(b)} />}
                          {can('benefits', 'delete') && <DeleteButton onConfirm={() => removeAt(`/benefits/${b.id}`, b.recipientName)} />}
                        </Space>
                      ),
                    },
                  ]} />
              </Card>
            ),
          }] : []),
          ...(can('visits') ? [{
            key: 'visits',
            label: <span><CalendarOutlined /> {t('nav.visits')} ({visits.data?.total ?? 0})</span>,
            children: (
              <Card className="h-card" variant="borderless" extra={can('visits', 'create') && <Button type="primary" icon={<CalendarOutlined />} onClick={() => setVisitModal({ open: true })}>{t('visits.add')}</Button>}>
                <Table<Visit> size="middle" rowKey="id" loading={visits.isFetching} dataSource={visits.data?.items} pagination={{ pageSize: 15 }} locale={{ emptyText: t('common.none') }}
                  columns={[
                    { title: t('visits.date'), width: 140, render: (_, v) => `${fmtDate(v.visitDate)}${v.visitTime ? ` · ${v.visitTime}` : ''}` },
                    { title: t('visits.purpose'), dataIndex: 'purpose', render: (x) => x ?? '—' },
                    { title: t('visits.visitors'), dataIndex: 'visitors', render: (x) => x ?? '—' },
                    { title: t('common.status'), width: 120, render: (_, v) => <VisitStatusTag v={v} /> },
                    { title: t('visits.outcome'), dataIndex: 'outcome', ellipsis: true, render: (x) => x ?? '—' },
                    {
                      title: t('common.actions'), width: 100, render: (_, v) => (
                        <Space size={0}>
                          {can('visits', 'update') && <Button type="text" icon={<EditOutlined />} onClick={() => setVisitModal({ open: true, visit: v })} />}
                          {can('visits', 'delete') && <DeleteButton onConfirm={() => removeAt(`/visits/${v.id}`, fmtDate(v.visitDate))} />}
                        </Space>
                      ),
                    },
                  ]} />
              </Card>
            ),
          }] : []),
          {
            key: 'timeline',
            label: <span><HistoryOutlined /> {t('martyrs.timeline')}</span>,
            children: (
              <Card className="h-card" variant="borderless">
                {f.history.length === 0 ? <Empty /> : (
                  <Timeline
                    items={[
                      ...(benefits.data?.items ?? []).map((b) => ({ at: b.createdAt, color: 'gold', node: <><b>{t('benefits.add')}</b>: {b.otherTypeText || b.benefitType.name} ← {b.recipientName}</> })),
                      ...f.history.map((h) => ({ at: h.createdAt, color: h.action === 'DELETE' ? 'red' : h.action === 'CREATE' ? 'green' : h.action === 'CONFLICT' ? 'orange' : 'blue', node: <><b>{t(`enums.action.${h.action}`, { defaultValue: h.action })}</b> · {h.userName ?? t('audit.system')}</> })),
                    ]
                      .sort((a, b) => (a.at < b.at ? 1 : -1))
                      .map((i) => ({ color: i.color, children: <div className="h-timeline-item"><div>{i.node}</div><div className="meta">{fmtDateTime(i.at)}</div></div> }))}
                  />
                )}
              </Card>
            ),
          },
        ]}
      />

      {visitModal.open && (
        <VisitModal visit={visitModal.visit} martyrId={f.id} martyrName={f.fullName} onClose={() => setVisitModal({ open: false })}
          onSaved={() => { setVisitModal({ open: false }); void qc.invalidateQueries({ queryKey: ['visits'] }) }} />
      )}
      {editWife && (
        <WidowModal
          widow={{ ...editWife, updatedAt: editWife.updatedAt ?? '', martyr: { id: f.id, fullName: f.fullName, nationalId: f.nationalId, fileNumber: f.fileNumber, martyrdomDate: f.martyrdomDate }, _count: { children: 0 } } as WidowRow}
          onClose={() => setEditWife(null)}
          onSaved={() => { setEditWife(null); refresh() }}
        />
      )}
      {editChild && <OrphanModal orphan={editChild as unknown as OrphanRow} onClose={() => setEditChild(null)} onSaved={() => { setEditChild(null); refresh() }} />}
      {editBenefit && (
        <BenefitFormDrawer open benefit={editBenefit} onClose={() => setEditBenefit(null)} onSaved={() => { setEditBenefit(null); refresh() }} />
      )}
      {benefitOpen && (
        <BenefitFormDrawer
          open
          martyrId={f.id}
          martyrName={f.fullName}
          onClose={() => setBenefitOpen(false)}
          onSaved={() => {
            setBenefitOpen(false)
            void qc.invalidateQueries({ queryKey: ['benefits'] })
          }}
        />
      )}
    </>
  )
}
