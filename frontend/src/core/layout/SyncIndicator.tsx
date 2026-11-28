import { useEffect, useState } from 'react'
import { Badge, Button, List, Popover, Space, Tag, Typography } from 'antd'
import { CloudOutlined, CloudSyncOutlined, DisconnectOutlined, ExclamationCircleOutlined } from '@ant-design/icons'
import { useTranslation } from 'react-i18next'
import { discardFailed, flushOutbox, listOutbox, retryFailed, useOnline, useSyncState } from '../offline/sync'
import type { OutboxItem } from '../offline/db'
import { fmtDateTime } from '../utils/format'

export function SyncIndicator() {
  const { t } = useTranslation()
  const online = useOnline()
  const s = useSyncState()
  const [items, setItems] = useState<OutboxItem[]>([])
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (open) void listOutbox().then(setItems)
  }, [open, s.pending, s.failed])

  const color = !online ? '#b5473a' : s.failed ? '#c98a2b' : s.pending ? '#c98a2b' : '#2f7d5b'
  const label = !online ? t('sync.offline') : s.syncing ? t('sync.syncing') : s.pending ? `${t('sync.pending')} (${s.pending})` : t('sync.online')
  const icon = !online ? <DisconnectOutlined /> : s.syncing || s.pending ? <CloudSyncOutlined spin={s.syncing} /> : <CloudOutlined />

  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      trigger="click"
      title={t('sync.queue')}
      content={
        <div style={{ width: 320 }}>
          <List
            size="small"
            dataSource={items}
            locale={{ emptyText: t('sync.synced') }}
            renderItem={(i) => (
              <List.Item>
                <Space orientation="vertical" size={0} style={{ width: '100%' }}>
                  <Space>
                    {i.failed ? <ExclamationCircleOutlined style={{ color: '#b5473a' }} /> : <CloudSyncOutlined />}
                    <Typography.Text strong>{i.label}</Typography.Text>
                  </Space>
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>{fmtDateTime(new Date(i.createdAt))}</Typography.Text>
                  {i.lastError && <Typography.Text type="danger" style={{ fontSize: 12 }}>{i.lastError}</Typography.Text>}
                </Space>
              </List.Item>
            )}
          />
          <Space style={{ marginTop: 8 }} wrap>
            <Button size="small" type="primary" disabled={!online} onClick={() => void flushOutbox()}>{t('sync.retry')}</Button>
            {s.failed > 0 && <Button size="small" onClick={() => void retryFailed()}>{t('sync.retry')} ({s.failed})</Button>}
            {s.failed > 0 && <Button size="small" danger onClick={() => void discardFailed()}>{t('sync.discard')}</Button>}
          </Space>
          {s.lastSync && <div className="h-muted" style={{ fontSize: 12, marginTop: 8 }}>{t('sync.lastSync')}: {fmtDateTime(new Date(s.lastSync))}</div>}
        </div>
      }
    >
      <Button type="text" style={{ paddingInline: 10 }}>
        <Badge dot={s.failed > 0} offset={[-2, 2]}>
          <Space size={6}>
            <span className="h-sync-dot" style={{ background: color, boxShadow: `0 0 0 3px ${color}22` }} />
            <span style={{ color }}>{icon}</span>
            <span className="hide-sm" style={{ fontSize: 13 }}>{label}</span>
          </Space>
        </Badge>
      </Button>
    </Popover>
  )
}

export function OfflineBanner() {
  const { t } = useTranslation()
  const online = useOnline()
  if (online) return null
  return <div className="h-offline-banner"><DisconnectOutlined /> {t('sync.offlineBanner')} <Tag color="gold" style={{ marginInlineStart: 8 }}>PWA</Tag></div>
}
