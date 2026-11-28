import { useState } from 'react'
import { Card, Col, DatePicker, Descriptions, Modal, Row, Select, Table, Tag, Typography } from 'antd'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { api } from '../../core/api/client'
import { PageHeader } from '../../core/components/ui'
import { cleanParams, fmtDateTime, toIsoDate } from '../../core/utils/format'
import type { AuditEntry, Paged } from '../../core/types'

const ACTION_COLORS: Record<string, string> = {
  CREATE: 'green', UPDATE: 'blue', DELETE: 'red', RESTORE: 'cyan', LOGIN: 'default', LOGIN_FAILED: 'volcano',
  EXPORT: 'purple', BACKUP: 'gold', RESTORE_BACKUP: 'magenta', CONFLICT: 'orange',
}
const SKIP = new Set(['updatedAt', 'createdAt', 'nameNorm', 'passwordHash'])

function diff(before: unknown, after: unknown) {
  const b = (before ?? {}) as Record<string, unknown>
  const a = (after ?? {}) as Record<string, unknown>
  const keys = [...new Set([...Object.keys(b), ...Object.keys(a)])].filter((k) => !SKIP.has(k))
  return keys
    .filter((k) => JSON.stringify(b[k]) !== JSON.stringify(a[k]))
    .map((k) => ({ k, before: b[k], after: a[k] }))
}

const show = (v: unknown) => {
  if (v === null || v === undefined || v === '') return '—'
  if (Array.isArray(v)) return `[${v.length}]`
  if (typeof v === 'object') return JSON.stringify(v).slice(0, 120)
  return String(v)
}

export default function AuditPage() {
  const { t } = useTranslation()
  const [f, setF] = useState<{ entity?: string; action?: string; from?: string; to?: string; page: number; pageSize: number }>({ page: 1, pageSize: 25 })
  const [detail, setDetail] = useState<AuditEntry | null>(null)
  const params = cleanParams(f)
  const list = useQuery({ queryKey: ['audit', params], queryFn: async () => (await api.get<Paged<AuditEntry>>('/audit', { params })).data, placeholderData: (p) => p })
  const entities = useQuery({ queryKey: ['audit', 'entities'], queryFn: async () => (await api.get<string[]>('/audit/entities')).data })

  return (
    <>
      <PageHeader title={t('audit.title')} subtitle={t('audit.subtitle')} />
      <Card className="h-card" variant="borderless" style={{ marginBottom: 16 }}>
        <Row gutter={12}>
          <Col xs={12} md={6}>
            <Select allowClear style={{ width: '100%' }} placeholder={t('audit.entity')} value={f.entity} onChange={(v) => setF({ ...f, entity: v, page: 1 })}
              options={(entities.data ?? []).map((e) => ({ value: e, label: t(`enums.entity.${e}`, { defaultValue: e }) }))} />
          </Col>
          <Col xs={12} md={6}>
            <Select allowClear style={{ width: '100%' }} placeholder={t('audit.action')} value={f.action} onChange={(v) => setF({ ...f, action: v, page: 1 })}
              options={Object.keys(ACTION_COLORS).map((a) => ({ value: a, label: t(`enums.action.${a}`) }))} />
          </Col>
          <Col xs={24} md={12}>
            <DatePicker.RangePicker style={{ width: '100%' }} onChange={(v) => setF({ ...f, from: toIsoDate(v?.[0]), to: toIsoDate(v?.[1]), page: 1 })} />
          </Col>
        </Row>
      </Card>
      <Card className="h-card" variant="borderless" styles={{ body: { padding: 0 } }}>
        <Table<AuditEntry>
          rowKey="id"
          loading={list.isFetching}
          dataSource={list.data?.items}
          onRow={(r) => ({ onClick: () => setDetail(r), style: { cursor: 'pointer' } })}
          pagination={{ current: list.data?.page, pageSize: list.data?.pageSize, total: list.data?.total, showSizeChanger: true, onChange: (p, ps) => setF({ ...f, page: p, pageSize: ps }) }}
          columns={[
            { title: t('audit.time'), dataIndex: 'createdAt', width: 160, render: fmtDateTime },
            { title: t('audit.user'), dataIndex: 'userName', render: (v) => v ?? <Typography.Text type="secondary">{t('audit.system')}</Typography.Text> },
            { title: t('audit.action'), dataIndex: 'action', render: (v) => <Tag color={ACTION_COLORS[v]}>{t(`enums.action.${v}`, { defaultValue: v })}</Tag> },
            { title: t('audit.entity'), dataIndex: 'entity', render: (v) => t(`enums.entity.${v}`, { defaultValue: v }) },
            { title: t('audit.summary'), dataIndex: 'summary', ellipsis: true },
            { title: t('audit.changes'), render: (_, r) => r.action === 'UPDATE' ? diff(r.before, r.after).length : '' },
            { title: t('audit.ip'), dataIndex: 'ip', width: 130, render: (v) => <span dir="ltr">{v}</span> },
          ]}
        />
      </Card>
      <Modal open={!!detail} onCancel={() => setDetail(null)} footer={null} width={820} title={detail && `${t(`enums.action.${detail.action}`)} · ${detail.summary ?? ''}`}>
        {detail && (
          <>
            <Descriptions size="small" column={2} bordered style={{ marginBottom: 16 }}>
              <Descriptions.Item label={t('audit.user')}>{detail.userName ?? t('audit.system')}</Descriptions.Item>
              <Descriptions.Item label={t('audit.time')}>{fmtDateTime(detail.createdAt)}</Descriptions.Item>
              <Descriptions.Item label={t('audit.entity')}>{t(`enums.entity.${detail.entity}`, { defaultValue: detail.entity })}</Descriptions.Item>
              <Descriptions.Item label={t('audit.ip')}>{detail.ip}</Descriptions.Item>
            </Descriptions>
            <Table size="small" pagination={false} rowKey="k" dataSource={diff(detail.before, detail.after)}
              columns={[
                { title: '', dataIndex: 'k', width: 160, render: (v) => <code>{v}</code> },
                { title: t('audit.before'), dataIndex: 'before', render: (v) => <Typography.Text type="danger">{show(v)}</Typography.Text> },
                { title: t('audit.after'), dataIndex: 'after', render: (v) => <Typography.Text type="success">{show(v)}</Typography.Text> },
              ]} />
          </>
        )}
      </Modal>
    </>
  )
}
