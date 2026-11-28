import { useMemo, useState } from 'react'
import { Alert, Button, Col, DatePicker, Form, Input, InputNumber, Modal, Radio, Row, Select, Space, Table, Tag, Typography } from 'antd'
import { TeamOutlined } from '@ant-design/icons'
import { useTranslation } from 'react-i18next'
import dayjs, { type Dayjs } from 'dayjs'
import { useBenefitTypes, useDonors } from './api'
import { useMartyrs } from '../martyrs/api'
import { api, isQueued, write } from '../../core/api/client'
import { useSaveFeedback } from '../../core/hooks/useSaveFeedback'
import { ClassificationTag } from '../../core/components/ui'
import type { Martyr, Paged } from '../../core/types'

interface Values {
  benefitTypeId: string
  otherTypeText?: string
  amount?: number
  currency?: string
  quantity?: number
  donorId?: string
  date: Dayjs
  notes?: string
  recipientMode: 'GUARDIAN' | 'WIFE' | 'FAMILY'
}

export function BulkBenefitModal({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: (batchId?: string) => void }) {
  const { t } = useTranslation()
  const fb = useSaveFeedback()
  const [form] = Form.useForm<Values>()
  const [q, setQ] = useState('')
  const [classification, setClassification] = useState<string>()
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const filters = { q: q || undefined, classification, page, pageSize: 10 }
  const { data, isFetching } = useMartyrs(filters)
  const types = useBenefitTypes()
  const donors = useDonors()
  const typeId = Form.useWatch('benefitTypeId', form)
  const type = useMemo(() => types.data?.find((x) => x.id === typeId), [types.data, typeId])

  const selectAllFiltered = async () => {
    const all = await api.get<Paged<Martyr>>('/martyrs', { params: { q: q || undefined, classification, pageSize: 200 } })
    setSelected((s) => [...new Set([...s, ...all.data.items.map((m) => m.id)])])
  }

  const submit = async (v: Values) => {
    if (!selected.length) return
    setSaving(true)
    try {
      const batchId = crypto.randomUUID()
      const res = await write<{ batchId: string; count: number }>('post', '/benefits/bulk', {
        batchId,
        martyrIds: selected,
        recipientMode: v.recipientMode,
        benefitTypeId: v.benefitTypeId,
        otherTypeText: type?.isOther ? v.otherTypeText : undefined,
        amount: type?.isCash ? v.amount : undefined,
        currency: type?.isCash ? v.currency : undefined,
        quantity: v.quantity || undefined,
        donorId: v.donorId || undefined,
        date: v.date.format('YYYY-MM-DD'),
        notes: v.notes || undefined,
      }, `${t('benefits.bulk')} (${selected.length})`)
      if (isQueued(res)) fb.done(res)
      else Modal.success({ title: t('benefits.bulkDone', { count: (res as { count: number }).count }) })
      setSelected([])
      form.resetFields()
      onDone(isQueued(res) ? undefined : batchId)
    } catch (e) {
      fb.fail(e)
    } finally {
      setSaving(false)
    }
  }

  const req = { required: true, message: t('common.required') }

  return (
    <Modal
      open={open}
      onCancel={onClose}
      width={1100}
      title={<Space><TeamOutlined style={{ color: '#b8935a' }} />{t('benefits.bulk')}</Space>}
      okText={`${t('common.save')} (${selected.length})`}
      okButtonProps={{ disabled: !selected.length, loading: saving }}
      onOk={() => form.submit()}
      destroyOnHidden
    >
      <Row gutter={20}>
        <Col xs={24} lg={13}>
          <Typography.Title level={5}>{t('benefits.pickFamilies')}</Typography.Title>
          <Space style={{ marginBottom: 10 }} wrap>
            <Input.Search allowClear placeholder={t('common.searchPlaceholder')} onSearch={(v) => { setQ(v); setPage(1) }} style={{ width: 240 }} />
            <Select allowClear placeholder={t('martyrs.classification')} style={{ width: 140 }} value={classification} onChange={(v) => { setClassification(v); setPage(1) }}
              options={(['NEEDY', 'MEDIUM', 'GOOD', 'EXCELLENT'] as const).map((c) => ({ value: c, label: t(`enums.classification.${c}`) }))} />
            <Button onClick={selectAllFiltered}>{t('benefits.selectFiltered')}</Button>
            <Tag color="gold" style={{ fontWeight: 700 }}>{selected.length} {t('benefits.selected')}</Tag>
          </Space>
          <Table<Martyr>
            size="small"
            rowKey="id"
            loading={isFetching}
            dataSource={data?.items}
            rowSelection={{
              selectedRowKeys: selected,
              preserveSelectedRowKeys: true,
              onChange: (keys) => setSelected(keys as string[]),
            }}
            pagination={{ current: page, pageSize: 10, total: data?.total, onChange: setPage, size: 'small' }}
            columns={[
              { title: t('common.name'), dataIndex: 'fullName', render: (v, r) => <Space orientation="vertical" size={0}><b>{v}</b><span className="h-muted" style={{ fontSize: 12 }}>{r.guardianName ?? '—'}</span></Space> },
              { title: t('martyrs.classification'), dataIndex: 'classification', render: (v) => <ClassificationTag value={v} /> },
              { title: t('martyrs.orphans'), align: 'center', render: (_, r) => r._count?.children ?? 0 },
            ]}
          />
        </Col>
        <Col xs={24} lg={11}>
          <Form<Values> form={form} layout="vertical" onFinish={submit} initialValues={{ date: dayjs(), currency: 'ILS', recipientMode: 'GUARDIAN' }} requiredMark="optional">
            <Form.Item name="recipientMode" label={t('benefits.recipientMode')}>
              <Radio.Group optionType="button" buttonStyle="solid" options={[
                { value: 'GUARDIAN', label: t('benefits.modeGuardian') },
                { value: 'WIFE', label: t('benefits.modeWife') },
                { value: 'FAMILY', label: t('benefits.modeFamily') },
              ]} />
            </Form.Item>
            <Row gutter={12}>
              <Col span={type?.isOther ? 12 : 24}>
                <Form.Item name="benefitTypeId" label={t('benefits.type')} rules={[req]}>
                  <Select options={(types.data ?? []).map((x) => ({ value: x.id, label: x.name }))} />
                </Form.Item>
              </Col>
              {type?.isOther && <Col span={12}><Form.Item name="otherTypeText" label={t('benefits.otherType')} rules={[req]}><Input /></Form.Item></Col>}
            </Row>
            {type?.isCash && (
              <Row gutter={12}>
                <Col span={14}><Form.Item name="amount" label={t('benefits.amount')} rules={[req]}><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
                <Col span={10}><Form.Item name="currency" label={t('benefits.currency')}><Select options={['ILS', 'USD', 'JOD', 'EUR'].map((c) => ({ value: c, label: c }))} /></Form.Item></Col>
              </Row>
            )}
            <Row gutter={12}>
              <Col span={12}><Form.Item name="quantity" label={t('benefits.quantity')}><InputNumber min={1} style={{ width: '100%' }} /></Form.Item></Col>
              <Col span={12}><Form.Item name="date" label={t('benefits.date')} rules={[req]}><DatePicker style={{ width: '100%' }} /></Form.Item></Col>
            </Row>
            <Form.Item name="donorId" label={t('benefits.source')}>
              <Select allowClear showSearch={{ optionFilterProp: 'label' }} options={(donors.data ?? []).map((d) => ({ value: d.id, label: d.name }))} />
            </Form.Item>
            <Form.Item name="notes" label={t('common.notes')}><Input.TextArea rows={2} /></Form.Item>
            {!selected.length && <Alert type="info" showIcon title={t('benefits.pickFamilies')} />}
          </Form>
        </Col>
      </Row>
    </Modal>
  )
}
