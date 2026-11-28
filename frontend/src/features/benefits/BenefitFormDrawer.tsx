import { useEffect, useMemo, useState } from 'react'
import { Button, Col, DatePicker, Drawer, Form, Input, InputNumber, Row, Select, Space, Tag, Typography } from 'antd'
import { GiftOutlined, PlusOutlined } from '@ant-design/icons'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import dayjs, { type Dayjs } from 'dayjs'
import { MartyrSelect } from '../../core/components/MartyrSelect'
import { useMembers } from '../martyrs/api'
import { useBenefitTypes, useDonors } from './api'
import { write } from '../../core/api/client'
import { useSaveFeedback } from '../../core/hooks/useSaveFeedback'
import type { Benefit } from '../../core/types'

interface Props {
  open: boolean
  onClose: () => void
  onSaved: () => void
  martyrId?: string
  martyrName?: string
  benefit?: Benefit
}

interface Values {
  martyrId: string
  recipient: string
  benefitTypeId: string
  otherTypeText?: string
  amount?: number
  currency?: string
  quantity?: number
  donorId?: string
  date: Dayjs
  notes?: string
}

export function BenefitFormDrawer({ open, onClose, onSaved, martyrId: fixedMartyr, martyrName, benefit }: Props) {
  const { t } = useTranslation()
  const fb = useSaveFeedback()
  const qc = useQueryClient()
  const [form] = Form.useForm<Values>()
  const [saving, setSaving] = useState(false)
  const [newDonor, setNewDonor] = useState('')
  const martyrId = Form.useWatch('martyrId', form) ?? fixedMartyr
  const typeId = Form.useWatch('benefitTypeId', form)
  const recipient = Form.useWatch('recipient', form)
  const members = useMembers(martyrId)
  const types = useBenefitTypes()
  const donors = useDonors()
  const type = types.data?.find((x) => x.id === typeId)

  useEffect(() => {
    if (benefit) {
      form.setFieldsValue({
        martyrId: benefit.martyrId,
        recipient: benefit.recipientType === 'FAMILY' ? 'FAMILY:' : `${benefit.recipientType}:${benefit.recipientId ?? ''}`,
        benefitTypeId: benefit.benefitTypeId,
        otherTypeText: benefit.otherTypeText ?? undefined,
        amount: benefit.amount != null ? Number(benefit.amount) : undefined,
        currency: benefit.currency ?? 'ILS',
        quantity: benefit.quantity ?? undefined,
        donorId: benefit.donorId ?? undefined,
        date: dayjs(benefit.date),
        notes: benefit.notes ?? undefined,
      })
    }
  }, [benefit, form])

  const recipientOptions = useMemo(() => {
    const m = members.data ?? []
    const opt = (type: string, id: string | null, name: string, relation: string) => ({
      value: `${type}:${id ?? ''}`,
      label: (
        <Space style={{ justifyContent: 'space-between', width: '100%' }}>
          <span>{name}</span>
          <Tag color={type === 'WIFE' ? 'magenta' : type === 'CHILD' ? 'blue' : type === 'GUARDIAN' ? 'gold' : 'default'}>{relation}</Tag>
        </Space>
      ),
      search: name,
    })
    return [
      ...m.map((x) => opt(x.type, x.id, x.name, x.relation)),
      opt('FAMILY', null, `${t('enums.recipient.FAMILY')} (${martyrName ?? ''})`.replace(' ()', ''), t('enums.relation.FAMILY')),
    ]
  }, [members.data, martyrName, t])

  const selectedMember = useMemo(() => {
    if (!recipient) return null
    const [type, id] = recipient.split(':')
    return (members.data ?? []).find((m) => m.type === type && (type === 'GUARDIAN' || m.id === id)) ?? null
  }, [recipient, members.data])

  const addDonor = async () => {
    if (!newDonor.trim()) return
    try {
      const id = crypto.randomUUID()
      await write('post', '/lookups/donors', { id, name: newDonor.trim() }, `${t('lookups.addDonor')}: ${newDonor}`)
      await qc.invalidateQueries({ queryKey: ['lookups', 'donors'] })
      form.setFieldValue('donorId', id)
      setNewDonor('')
    } catch (e) {
      fb.fail(e)
    }
  }

  const submit = async (v: Values) => {
    const [recipientType, recipientId] = v.recipient.split(':')
    const payload = {
      ...(benefit ? {} : { id: crypto.randomUUID() }),
      martyrId: v.martyrId ?? fixedMartyr,
      recipientType,
      recipientId: recipientId || undefined,
      benefitTypeId: v.benefitTypeId,
      otherTypeText: type?.isOther ? v.otherTypeText : undefined,
      amount: type?.isCash ? v.amount : undefined,
      currency: type?.isCash ? v.currency ?? 'ILS' : undefined,
      quantity: v.quantity || undefined,
      donorId: v.donorId || undefined,
      date: v.date.format('YYYY-MM-DD'),
      notes: v.notes?.trim() || undefined,
      ...(benefit ? { clientUpdatedAt: benefit.updatedAt } : {}),
    }
    setSaving(true)
    try {
      const res = benefit
        ? await write('put', `/benefits/${benefit.id}`, payload, `${t('benefits.editTitle')}`)
        : await write('post', '/benefits', payload, `${t('benefits.add')}: ${selectedMember?.name ?? martyrName ?? ''}`)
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
    <Drawer
      open={open}
      onClose={onClose}
      width={560}
      title={<Space><GiftOutlined style={{ color: '#b8935a' }} />{benefit ? t('benefits.editTitle') : t('benefits.add')}</Space>}
      destroyOnHidden
      extra={<Button type="primary" loading={saving} onClick={() => form.submit()}>{t('common.save')}</Button>}
    >
      <Form<Values>
        form={form}
        layout="vertical"
        onFinish={submit}
        initialValues={{ martyrId: fixedMartyr, date: dayjs(), currency: 'ILS' }}
        requiredMark="optional"
      >
        {fixedMartyr ? (
          <>
            <Form.Item name="martyrId" hidden><Input /></Form.Item>
            <Form.Item label={t('benefits.martyr')}><Input disabled value={martyrName} /></Form.Item>
          </>
        ) : (
          <Form.Item name="martyrId" label={t('benefits.martyr')} rules={[req]}>
            <MartyrSelect initialLabel={benefit?.martyr.fullName} onChange={() => form.setFieldValue('recipient', undefined)} />
          </Form.Item>
        )}
        <Form.Item name="recipient" label={t('benefits.recipientType')} rules={[req]}
          extra={selectedMember && <Typography.Text type="secondary">{t('benefits.relation')}: <b>{selectedMember.relation}</b>{selectedMember.nationalId ? ` · ${selectedMember.nationalId}` : ''}</Typography.Text>}>
          <Select
            disabled={!martyrId}
            placeholder={martyrId ? t('common.select') : t('benefits.noRecipient')}
            loading={members.isFetching}
            options={recipientOptions}
            showSearch={{ filterOption: (input, o) => String((o as { search?: string })?.search ?? '').includes(input) }}
          />
        </Form.Item>
        <Row gutter={12}>
          <Col span={type?.isOther ? 12 : 24}>
            <Form.Item name="benefitTypeId" label={t('benefits.type')} rules={[req]}>
              <Select loading={types.isLoading} options={(types.data ?? []).map((x) => ({ value: x.id, label: x.name }))} />
            </Form.Item>
          </Col>
          {type?.isOther && (
            <Col span={12}>
              <Form.Item name="otherTypeText" label={t('benefits.otherType')} rules={[req]}><Input /></Form.Item>
            </Col>
          )}
        </Row>
        {type?.isCash && (
          <Row gutter={12}>
            <Col span={14}><Form.Item name="amount" label={t('benefits.amount')} rules={[req]}><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
            <Col span={10}>
              <Form.Item name="currency" label={t('benefits.currency')}>
                <Select options={['ILS', 'USD', 'JOD', 'EUR'].map((c) => ({ value: c, label: c }))} />
              </Form.Item>
            </Col>
          </Row>
        )}
        <Row gutter={12}>
          <Col span={12}><Form.Item name="quantity" label={t('benefits.quantity')}><InputNumber min={1} style={{ width: '100%' }} /></Form.Item></Col>
          <Col span={12}><Form.Item name="date" label={t('benefits.date')} rules={[req]}><DatePicker style={{ width: '100%' }} /></Form.Item></Col>
        </Row>
        <Form.Item name="donorId" label={t('benefits.source')}>
          <Select
            allowClear
            showSearch={{ optionFilterProp: 'label' }}
            options={(donors.data ?? []).map((d) => ({ value: d.id, label: d.name }))}
            popupRender={(menu) => (
              <>
                {menu}
                <Space style={{ padding: 8 }}>
                  <Input size="small" placeholder={t('lookups.addDonor')} value={newDonor} onChange={(e) => setNewDonor(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
                  <Button size="small" type="link" icon={<PlusOutlined />} onClick={addDonor}>{t('common.add')}</Button>
                </Space>
              </>
            )}
          />
        </Form.Item>
        <Form.Item name="notes" label={t('common.notes')}><Input.TextArea rows={3} /></Form.Item>
      </Form>
    </Drawer>
  )
}
