import { useState } from 'react'
import { Button, Card, Col, Form, Input, InputNumber, Modal, Row, Space, Switch, Table, Tag } from 'antd'
import { AppstoreOutlined, EditOutlined, PlusOutlined, BankOutlined } from '@ant-design/icons'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { write } from '../../core/api/client'
import { DeleteButton, PageHeader } from '../../core/components/ui'
import { useAuth } from '../../core/auth/AuthContext'
import { useSaveFeedback } from '../../core/hooks/useSaveFeedback'
import { useBenefitTypes, useDonors } from '../benefits/api'
import type { BenefitType, Donor } from '../../core/types'

type Editing = { kind: 'type'; row?: BenefitType } | { kind: 'donor'; row?: Donor } | null

export default function LookupsPage() {
  const { t } = useTranslation()
  const { can } = useAuth()
  const qc = useQueryClient()
  const fb = useSaveFeedback()
  const types = useBenefitTypes()
  const donors = useDonors()
  const [editing, setEditing] = useState<Editing>(null)
  const [form] = Form.useForm()

  const refresh = () => void qc.invalidateQueries({ queryKey: ['lookups'] })
  const open = (e: Editing) => {
    setEditing(e)
    form.resetFields()
    if (e?.row) form.setFieldsValue(e.row)
  }
  const save = async (v: Record<string, unknown>) => {
    if (!editing) return
    const base = editing.kind === 'type' ? '/lookups/benefit-types' : '/lookups/donors'
    try {
      const res = editing.row
        ? await write('patch', `${base}/${editing.row.id}`, v, `${t('common.edit')}: ${v.name}`)
        : await write('post', base, { ...v, id: crypto.randomUUID() }, `${t('common.add')}: ${v.name}`)
      fb.done(res)
      setEditing(null)
      refresh()
    } catch (e) {
      fb.fail(e)
    }
  }
  const remove = async (kind: 'type' | 'donor', id: string, name: string) => {
    try {
      fb.done(await write('delete', `${kind === 'type' ? '/lookups/benefit-types' : '/lookups/donors'}/${id}`, undefined, `${t('common.delete')}: ${name}`), 'common.deleted')
      refresh()
    } catch (e) {
      fb.fail(e)
    }
  }

  return (
    <>
      <PageHeader title={t('lookups.title')} />
      <Row gutter={[18, 18]}>
        <Col xs={24} xl={11}>
          <Card className="h-card" variant="borderless" title={<span className="h-section-title"><AppstoreOutlined /> {t('lookups.types')}</span>}
            extra={can('lookups', 'create') && <Button type="primary" icon={<PlusOutlined />} onClick={() => open({ kind: 'type' })}>{t('lookups.addType')}</Button>}>
            <Table<BenefitType> rowKey="id" size="middle" pagination={false} loading={types.isFetching} dataSource={types.data}
              columns={[
                { title: t('common.name'), dataIndex: 'name', render: (v) => <b>{v}</b> },
                { title: '', render: (_, r) => <Space>{r.isCash && <Tag color="green">{t('lookups.isCash')}</Tag>}{r.isOther && <Tag color="purple">{t('lookups.isOther')}</Tag>}</Space> },
                { title: t('lookups.sortOrder'), dataIndex: 'sortOrder', width: 80 },
                {
                  title: '', width: 90, render: (_, r) => (
                    <Space size={0}>
                      {can('lookups', 'update') && <Button type="text" icon={<EditOutlined />} onClick={() => open({ kind: 'type', row: r })} />}
                      {can('lookups', 'delete') && <DeleteButton onConfirm={() => remove('type', r.id, r.name)} />}
                    </Space>
                  ),
                },
              ]} />
          </Card>
        </Col>
        <Col xs={24} xl={13}>
          <Card className="h-card" variant="borderless" title={<span className="h-section-title"><BankOutlined /> {t('lookups.donors')}</span>}
            extra={can('lookups', 'create') && <Button type="primary" icon={<PlusOutlined />} onClick={() => open({ kind: 'donor' })}>{t('lookups.addDonor')}</Button>}>
            <Table<Donor> rowKey="id" size="middle" loading={donors.isFetching} dataSource={donors.data} pagination={{ pageSize: 12 }}
              columns={[
                { title: t('common.name'), dataIndex: 'name', render: (v) => <b>{v}</b> },
                { title: t('common.phone'), dataIndex: 'phone', render: (v) => v ?? '—' },
                { title: t('common.notes'), dataIndex: 'notes', ellipsis: true },
                {
                  title: '', width: 90, render: (_, r) => (
                    <Space size={0}>
                      {can('lookups', 'update') && <Button type="text" icon={<EditOutlined />} onClick={() => open({ kind: 'donor', row: r })} />}
                      {can('lookups', 'delete') && <DeleteButton onConfirm={() => remove('donor', r.id, r.name)} />}
                    </Space>
                  ),
                },
              ]} />
          </Card>
        </Col>
      </Row>
      <Modal open={!!editing} onCancel={() => setEditing(null)} onOk={() => form.submit()} okText={t('common.save')} destroyOnHidden
        title={editing?.kind === 'type' ? t('lookups.types') : t('lookups.donors')}>
        <Form form={form} layout="vertical" onFinish={save} initialValues={{ isCash: false, isOther: false, sortOrder: 10 }}>
          <Form.Item name="name" label={t('common.name')} rules={[{ required: true, message: t('common.required') }]}><Input /></Form.Item>
          {editing?.kind === 'type' ? (
            <Row gutter={12}>
              <Col span={8}><Form.Item name="isCash" label={t('lookups.isCash')} valuePropName="checked"><Switch /></Form.Item></Col>
              <Col span={8}><Form.Item name="isOther" label={t('lookups.isOther')} valuePropName="checked"><Switch /></Form.Item></Col>
              <Col span={8}><Form.Item name="sortOrder" label={t('lookups.sortOrder')}><InputNumber style={{ width: '100%' }} /></Form.Item></Col>
            </Row>
          ) : (
            <>
              <Form.Item name="phone" label={t('common.phone')}><Input /></Form.Item>
              <Form.Item name="notes" label={t('common.notes')}><Input.TextArea rows={2} /></Form.Item>
            </>
          )}
        </Form>
      </Modal>
    </>
  )
}
