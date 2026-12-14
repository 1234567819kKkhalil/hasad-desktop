import { useState } from 'react'
import { Alert, App, Button, Card, Col, Descriptions, Radio, Result, Row, Space, Table, Tag, Typography, Upload } from 'antd'
import { CloudDownloadOutlined, CloudUploadOutlined, SwapOutlined, UsbOutlined } from '@ant-design/icons'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { api, download, errorMessage } from '../../core/api/client'
import { PageHeader } from '../../core/components/ui'
import { useAuth } from '../../core/auth/AuthContext'
import { fmtDateTime } from '../../core/utils/format'

type Counter = { added: number; updated: number; skipped: number }
interface SyncLog {
  id: string
  direction: 'EXPORT' | 'IMPORT'
  sinceAt: string | null
  packedAt: string
  fileName: string
  userCode: string | null
  userName: string | null
  summary: Record<string, Counter | number | string[]>
  createdAt: string
}
interface ImportResult {
  from: { code: string | null; name: string; host: string }
  packedAt: string
  since: string | null
  summary: Record<string, Counter>
  merged: string[]
}

const TABLES = ['martyrs', 'wives', 'children', 'documents', 'benefits', 'visits', 'donors', 'benefitTypes'] as const

/** نقل البيانات بالفلاشة: الموظف بيصدّر، والأدمن بيستورد */
export default function SyncPage() {
  const { t } = useTranslation()
  const { can, user } = useAuth()
  const { message, modal } = App.useApp()
  const qc = useQueryClient()
  const [mode, setMode] = useState<'changes' | 'all'>('changes')
  const [busy, setBusy] = useState<'export' | 'import' | null>(null)
  const [result, setResult] = useState<ImportResult | null>(null)
  const status = useQuery({ queryKey: ['sync'], queryFn: async () => (await api.get<{ lastExportAt: string | null; history: SyncLog[] }>('/sync/status')).data })

  const doExport = async () => {
    setBusy('export')
    try {
      await download('/sync/export', { mode })
      message.success(t('sync2.exported'))
      await qc.invalidateQueries({ queryKey: ['sync'] })
    } catch (e) {
      message.error(errorMessage(e))
    } finally {
      setBusy(null)
    }
  }

  const doImport = async (file: File) => {
    const form = new FormData()
    form.append('file', file)
    setBusy('import')
    setResult(null)
    try {
      const r = await api.post<ImportResult>('/sync/import', form, { timeout: 600_000 })
      setResult(r.data)
      await qc.invalidateQueries()
    } catch (e) {
      modal.error({ title: t('sync2.importFailed'), content: errorMessage(e) })
    } finally {
      setBusy(null)
    }
  }

  const tableLabel = (k: string) => t(`sync2.tables.${k}`)
  const last = status.data?.lastExportAt

  return (
    <>
      <PageHeader title={t('sync2.title')} subtitle={t('sync2.subtitle')} />
      <Alert type="info" showIcon icon={<UsbOutlined />} style={{ marginBottom: 16, borderRadius: 14 }} title={t('sync2.howTitle')} description={t('sync2.how')} />

      <Row gutter={[18, 18]}>
        <Col xs={24} lg={12}>
          <Card className="h-card" variant="borderless" title={<span className="h-section-title"><CloudDownloadOutlined /> {t('sync2.exportTitle')}</span>}>
            <Typography.Paragraph type="secondary">{t('sync2.exportHint')}</Typography.Paragraph>
            <Radio.Group value={mode} onChange={(e) => setMode(e.target.value)} style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
              <Radio value="changes">
                {t('sync2.modeChanges')}{' '}
                <Typography.Text type="secondary">({last ? `${t('sync2.since')} ${fmtDateTime(last)}` : t('sync2.firstTime')})</Typography.Text>
              </Radio>
              <Radio value="all">{t('sync2.modeAll')}</Radio>
            </Radio.Group>
            <Space orientation="vertical">
              <Button type="primary" size="large" icon={<CloudDownloadOutlined />} loading={busy === 'export'} onClick={() => void doExport()}>
                {t('sync2.exportBtn')}
              </Button>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>{t('sync2.exportNote', { code: user?.code ?? user?.username })}</Typography.Text>
            </Space>
          </Card>
        </Col>

        <Col xs={24} lg={12}>
          <Card className="h-card" variant="borderless" title={<span className="h-section-title"><CloudUploadOutlined /> {t('sync2.importTitle')}</span>}>
            {can('sync', 'create') ? (
              <>
                <Typography.Paragraph type="secondary">{t('sync2.importHint')}</Typography.Paragraph>
                <Upload.Dragger accept=".hsy" showUploadList={false} disabled={busy === 'import'} beforeUpload={(f) => { void doImport(f); return false }}>
                  <p className="ant-upload-drag-icon"><SwapOutlined /></p>
                  <p className="ant-upload-text">{busy === 'import' ? t('common.loading') : t('sync2.drop')}</p>
                  <p className="ant-upload-hint">{t('sync2.dropHint')}</p>
                </Upload.Dragger>
              </>
            ) : (
              <Result status="info" title={t('sync2.adminOnly')} />
            )}
          </Card>
        </Col>
      </Row>

      {result && (
        <Card className="h-card" variant="borderless" style={{ marginTop: 18 }} title={<span className="h-section-title">{t('sync2.resultTitle')}</span>}>
          <Descriptions size="small" column={{ xs: 1, md: 3 }} style={{ marginBottom: 12 }}>
            <Descriptions.Item label={t('sync2.employee')}><Tag color="geekblue">{result.from.code ?? '—'}</Tag>{result.from.name}</Descriptions.Item>
            <Descriptions.Item label={t('sync2.packedAt')}>{fmtDateTime(result.packedAt)}</Descriptions.Item>
            <Descriptions.Item label={t('sync2.content')}>{result.since ? `${t('sync2.since')} ${fmtDateTime(result.since)}` : t('sync2.modeAll')}</Descriptions.Item>
          </Descriptions>
          <Table
            size="small"
            pagination={false}
            rowKey="k"
            dataSource={TABLES.map((k) => ({ k, ...(result.summary[k] ?? { added: 0, updated: 0, skipped: 0 }) }))}
            columns={[
              { title: '', dataIndex: 'k', render: (k: string) => <b>{tableLabel(k)}</b> },
              { title: t('sync2.added'), dataIndex: 'added', render: (v: number) => <Tag color={v ? 'green' : 'default'}>{v}</Tag> },
              { title: t('sync2.updated'), dataIndex: 'updated', render: (v: number) => <Tag color={v ? 'blue' : 'default'}>{v}</Tag> },
              { title: t('sync2.skipped'), dataIndex: 'skipped', render: (v: number) => <Tag>{v}</Tag> },
            ]}
          />
          {result.merged.length > 0 && (
            <Alert style={{ marginTop: 12 }} type="warning" showIcon title={t('sync2.mergedTitle')} description={result.merged.join('، ')} />
          )}
        </Card>
      )}

      <Card className="h-card" variant="borderless" style={{ marginTop: 18 }} title={<span className="h-section-title">{t('sync2.history')}</span>}>
        <Table<SyncLog>
          rowKey="id"
          size="small"
          loading={status.isFetching}
          dataSource={status.data?.history}
          scroll={{ x: 'max-content' }}
          pagination={{ pageSize: 10 }}
          columns={[
            { title: t('common.date'), dataIndex: 'createdAt', render: fmtDateTime },
            { title: t('sync2.operation'), dataIndex: 'direction', render: (d: string) => <Tag color={d === 'EXPORT' ? 'gold' : 'green'}>{d === 'EXPORT' ? t('sync2.export') : t('sync2.import')}</Tag> },
            { title: t('sync2.employee'), render: (_, r) => <Space>{r.userCode && <Tag color="geekblue">{r.userCode}</Tag>}{r.userName}</Space> },
            { title: t('sync2.content'), render: (_, r) => (r.sinceAt ? `${t('sync2.since')} ${fmtDateTime(r.sinceAt)}` : t('sync2.modeAll')) },
            {
              title: t('sync2.records'), render: (_, r) => {
                const parts = TABLES.map((k) => {
                  const v = r.summary?.[k]
                  const n = typeof v === 'number' ? v : v && !Array.isArray(v) ? (v as Counter).added + (v as Counter).updated : 0
                  return n ? `${tableLabel(k)}: ${n}` : null
                }).filter(Boolean)
                return <Typography.Text style={{ fontSize: 12 }}>{parts.join(' · ') || '—'}</Typography.Text>
              },
            },
            { title: '', dataIndex: 'fileName', render: (v: string) => <code style={{ fontSize: 11 }} dir="ltr">{v}</code> },
          ]}
        />
      </Card>
    </>
  )
}
