import { useState } from 'react'
import { Alert, App, Button, Card, Popconfirm, Space, Table, Tag, Upload } from 'antd'
import { CloudDownloadOutlined, CloudUploadOutlined, DatabaseOutlined, RollbackOutlined, SafetyCertificateOutlined } from '@ant-design/icons'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { api, download, errorMessage } from '../../core/api/client'
import { PageHeader } from '../../core/components/ui'
import { useAuth } from '../../core/auth/AuthContext'
import { fmtDateTime, fmtSize } from '../../core/utils/format'

interface Rec { id: string; fileName: string; size: number; kind: 'DAILY' | 'MONTHLY' | 'MANUAL'; success: boolean; error: string | null; createdAt: string }
interface Data { health: { ok: boolean; reason: string; lastSuccess: string | null }; items: Rec[] }

export default function BackupsPage() {
  const { t } = useTranslation()
  const { can } = useAuth()
  const { message, modal } = App.useApp()
  const qc = useQueryClient()
  const [busy, setBusy] = useState(false)
  const { data, isFetching } = useQuery({ queryKey: ['backups'], queryFn: async () => (await api.get<Data>('/backups')).data })

  const create = async () => {
    setBusy(true)
    try {
      await api.post('/backups')
      message.success(t('backups.created'))
      await qc.invalidateQueries({ queryKey: ['backups'] })
    } catch (e) {
      message.error(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  const restored = () => {
    modal.success({ title: t('backups.restored'), onOk: () => window.location.reload() })
  }
  const restore = async (id: string) => {
    setBusy(true)
    try {
      await api.post(`/backups/${id}/restore`, undefined, { timeout: 600_000 })
      restored()
    } catch (e) {
      message.error(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  const restoreFile = async (file: File) => {
    const form = new FormData()
    form.append('file', file)
    setBusy(true)
    try {
      await api.post('/backups/restore-upload', form, { timeout: 600_000 })
      restored()
    } catch (e) {
      message.error(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeader title={t('backups.title')} subtitle={t('backups.subtitle')}
        extra={<>
          {can('backups', 'update') && (
            <Upload accept=".hsd" showUploadList={false} beforeUpload={(f) => {
              modal.confirm({ title: t('backups.restoreUpload'), content: t('backups.restoreConfirm'), okButtonProps: { danger: true }, onOk: () => restoreFile(f) })
              return false
            }}>
              <Button icon={<CloudUploadOutlined />} loading={busy}>{t('backups.restoreUpload')}</Button>
            </Upload>
          )}
          {can('backups', 'create') && <Button type="primary" icon={<DatabaseOutlined />} loading={busy} onClick={create}>{t('backups.create')}</Button>}
        </>} />
      {data && (
        <Alert style={{ marginBottom: 16, borderRadius: 14 }} showIcon icon={<SafetyCertificateOutlined />}
          type={data.health.ok ? 'success' : 'error'}
          message={data.health.ok ? t('backups.healthy') : data.health.reason}
          description={data.health.lastSuccess && `${t('backups.lastSuccess')}: ${fmtDateTime(data.health.lastSuccess)}`} />
      )}
      <Card className="h-card" variant="borderless" styles={{ body: { padding: 0 } }}>
        <Table<Rec>
          rowKey="id"
          loading={isFetching}
          dataSource={data?.items}
          pagination={{ pageSize: 20 }}
          columns={[
            { title: t('common.date'), dataIndex: 'createdAt', render: fmtDateTime },
            { title: t('backups.kind'), dataIndex: 'kind', render: (k) => <Tag color={k === 'MONTHLY' ? 'gold' : k === 'MANUAL' ? 'blue' : 'default'}>{t(`enums.backupKind.${k}`)}</Tag> },
            { title: t('common.status'), render: (_, r) => r.success ? <Tag color="success">{t('backups.ok')}</Tag> : <Tag color="error" title={r.error ?? ''}>{t('backups.failed')}</Tag> },
            { title: t('backups.size'), dataIndex: 'size', render: (s) => (s ? fmtSize(s) : '—') },
            { title: '', dataIndex: 'fileName', render: (v) => <code style={{ fontSize: 11 }} dir="ltr">{v}</code> },
            {
              title: t('common.actions'), render: (_, r) => r.success && (
                <Space>
                  {can('backups', 'export') && <Button size="small" icon={<CloudDownloadOutlined />} onClick={() => void download(`/backups/${r.id}/download`)}>{t('common.download')}</Button>}
                  {can('backups', 'update') && (
                    <Popconfirm title={t('backups.restore')} description={t('backups.restoreConfirm')} okButtonProps={{ danger: true }} onConfirm={() => restore(r.id)}>
                      <Button size="small" danger icon={<RollbackOutlined />}>{t('backups.restore')}</Button>
                    </Popconfirm>
                  )}
                </Space>
              ),
            },
          ]}
        />
      </Card>
    </>
  )
}
