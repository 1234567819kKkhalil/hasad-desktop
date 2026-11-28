import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Card, Col, DatePicker, Form, Input, Modal, Row, Select, Space, Switch, Table, Tag, Tooltip, Typography } from 'antd'
import { EditOutlined, HeartOutlined, PlusOutlined, WalletOutlined, UserSwitchOutlined } from '@ant-design/icons'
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
import type { Paged, Wife } from '../../core/types'

export type WidowRow = Wife & { martyr: { id: string; fullName: string; nationalId: string; fileNumber: number; martyrdomDate: string | null }; _count: { children: number }; updatedAt: string }

interface FormV { martyrId: string; wifeId?: string; fullName: string; nationalId?: string; birthDate?: Dayjs | null; phone?: string; walletNumber?: string; isRemarried?: boolean; notes?: string }

export function WidowModal({ widow, onClose, onSaved }: { widow?: WidowRow; onClose: () => void; onSaved: () => void }) {
  const { t } = useTranslation()
  const fb = useSaveFeedback()
  const [form] = Form.useForm<FormV>()
  const [saving, setSaving] = useState(false)
  const martyrId = Form.useWatch('martyrId', form)
  const wifeId = Form.useWatch('wifeId', form)
  const file = useMartyrFile(widow ? undefined : martyrId)

  const pickWife = (id?: string) => {
    const w = file.data?.wives.find((x) => x.id === id)
    form.setFieldsValue(w
      ? { fullName: w.fullName, nationalId: w.nationalId ?? undefined, birthDate: toDayjs(w.birthDate), phone: w.phone ?? undefined, walletNumber: w.walletNumber ?? undefined, isRemarried: w.isRemarried }
      : { fullName: undefined, nationalId: undefined, birthDate: null, phone: undefined, walletNumber: undefined, isRemarried: false })
  }

  const submit = async (v: FormV) => {
    setSaving(true)
    try {
      const existing = widow ?? file.data?.wives.find((w) => w.id === v.wifeId)
      const res = await write('post', '/widows', {
        id: existing?.id ?? crypto.randomUUID(),
        martyrId: widow?.martyrId ?? v.martyrId,
        fullName: v.fullName,
        nationalId: v.nationalId || undefined,
        birthDate: toIsoDate(v.birthDate),
        phone: v.phone || undefined,
        walletNumber: v.walletNumber || undefined,
        isRemarried: !!v.isRemarried,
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
    <Modal open onCancel={onClose} onOk={() => form.submit()} okText={t('common.save')} confirmLoading={saving} width={640}
      title={<Space><HeartOutlined style={{ color: '#8f5f7a' }} />{widow ? t('widows.edit') : t('widows.add')}</Space>} destroyOnHidden>
      <Form<FormV> form={form} layout="vertical" onFinish={submit} requiredMark="optional"
        initialValues={widow ? {
          martyrId: widow.martyrId, fullName: widow.fullName, nationalId: widow.nationalId ?? undefined, birthDate: toDayjs(widow.birthDate),
          phone: widow.phone ?? undefined, walletNumber: widow.walletNumber ?? undefined, isRemarried: widow.isRemarried, notes: widow.notes ?? undefined,
        } : { isRemarried: false }}>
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
          <Col span={14}><Form.Item name="fullName" label={t('widows.widowName')} rules={[req]}><Input disabled={!!wifeId && !widow ? false : false} /></Form.Item></Col>
          <Col span={10}><Form.Item name="nationalId" label={t('widows.widowId')} rules={[{ pattern: /^\d{9}$/, message: t('common.invalidId') }]}><Input maxLength={9} /></Form.Item></Col>
          <Col span={12}><Form.Item name="phone" label={t('widows.contact')} rules={[{ pattern: /^[0-9+\- ]{6,20}$/, message: t('common.invalidPhone') }]}><Input inputMode="tel" /></Form.Item></Col>
          <Col span={12}><Form.Item name="walletNumber" label={t('widows.wallet')}><Input prefix={<WalletOutlined />} /></Form.Item></Col>
          <Col span={12}><Form.Item name="birthDate" label={t('common.birthDate')}><DatePicker style={{ width: '100%' }} /></Form.Item></Col>
          <Col span={12}><Form.Item name="isRemarried" label={t('martyrs.remarried')} valuePropName="checked"><Switch /></Form.Item></Col>
        </Row>
        <Form.Item name="notes" label={t('common.notes')}><Input.TextArea rows={2} /></Form.Item>
      </Form>
    </Modal>
  )
}

export default function WidowsPage() {
  const { t } = useTranslation()
  const { lang } = usePrefs()
  const { can } = useAuth()
  const nav = useNavigate()
  const qc = useQueryClient()
  const fb = useSaveFeedback()
  const [f, setF] = useState<{ q?: string; includeRemarried?: string; hasWallet?: string; page: number; pageSize: number }>({ page: 1, pageSize: 20 })
  const [modal, setModal] = useState<{ open: boolean; widow?: WidowRow }>({ open: false })
  const params = cleanParams(f)
  const summary = useQuery({ queryKey: ['widows', 'summary'], queryFn: async () => (await api.get<{ total: number; remarried: number; withWallet: number }>('/widows/summary')).data })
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

  return (
    <>
      <PageHeader title={t('widows.title')} subtitle={t('widows.subtitle')}
        extra={<>
          <ExportButtons url="/widows/export" params={params} section="widows" />
          {can('widows', 'create') && <Button type="primary" icon={<PlusOutlined />} onClick={() => setModal({ open: true })}>{t('widows.add')}</Button>}
        </>} />
      <Row gutter={[16, 16]} style={{ marginBottom: 18 }}>
        <Col xs={24} md={8}><StatCard label={t('widows.total')} value={fmtNumber(summary.data?.total ?? 0, lang)} icon={<HeartOutlined />} color="#8f5f7a" /></Col>
        <Col xs={12} md={8}><StatCard label={t('widows.withWallet')} value={fmtNumber(summary.data?.withWallet ?? 0, lang)} icon={<WalletOutlined />} color="#1d6b67" /></Col>
        <Col xs={12} md={8}><StatCard label={t('widows.remarried')} value={fmtNumber(summary.data?.remarried ?? 0, lang)} icon={<UserSwitchOutlined />} color="#b8935a" /></Col>
      </Row>
      <Card className="h-card" variant="borderless">
        <Space wrap style={{ marginBottom: 14 }}>
          <Input.Search allowClear placeholder={t('common.searchPlaceholder')} style={{ width: 320 }} onSearch={(v) => setF({ ...f, q: v, page: 1 })} />
          <Select allowClear placeholder={t('widows.withWallet')} style={{ width: 160 }} value={f.hasWallet} onChange={(v) => setF({ ...f, hasWallet: v, page: 1 })}
            options={[{ value: 'true', label: t('common.yes') }, { value: 'false', label: t('common.no') }]} />
          <Space><Switch checked={f.includeRemarried === 'true'} onChange={(c) => setF({ ...f, includeRemarried: c ? 'true' : undefined, page: 1 })} />{t('widows.includeRemarried')}</Space>
        </Space>
        <Table<WidowRow>
          rowKey="id"
          loading={list.isFetching}
          dataSource={list.data?.items}
          scroll={{ x: 1000 }}
          pagination={{ current: list.data?.page, pageSize: list.data?.pageSize, total: list.data?.total, showTotal: (n) => `${t('common.total')}: ${n}`, onChange: (p, ps) => setF({ ...f, page: p, pageSize: ps }) }}
          columns={[
            { title: t('widows.widowName'), dataIndex: 'fullName', render: (v, w) => <Space orientation="vertical" size={0}><b>{v}</b>{w.isRemarried && <Tag>{t('martyrs.remarried')}</Tag>}</Space> },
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
