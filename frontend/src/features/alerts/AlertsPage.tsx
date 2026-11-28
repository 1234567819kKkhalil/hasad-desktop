import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Badge, Card, Col, Empty, List, Progress, Result, Row, Segmented, Skeleton, Space, Tag, Typography } from 'antd'
import {
  CloudServerOutlined, CopyOutlined, FieldTimeOutlined, FileExclamationOutlined, RiseOutlined, UserSwitchOutlined,
} from '@ant-design/icons'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { api } from '../../core/api/client'
import { PageHeader, StatCard } from '../../core/components/ui'
import { fmtDate } from '../../core/utils/format'

type AlertType = 'missingDocs' | 'nearAdult' | 'staleFamily' | 'duplicateId' | 'duplicateName' | 'backup'
interface AlertItem { type: AlertType; severity: 'high' | 'medium' | 'low'; martyrId?: string; title: string; meta?: Record<string, unknown> }
interface Alerts { total: number; counts: Partial<Record<AlertType, number>>; adults: number; staleTotal: number; items: AlertItem[] }

const META: Record<AlertType, { icon: React.ReactNode; color: string }> = {
  missingDocs: { icon: <FileExclamationOutlined />, color: '#b5473a' },
  nearAdult: { icon: <RiseOutlined />, color: '#8f5f7a' },
  staleFamily: { icon: <FieldTimeOutlined />, color: '#c98a2b' },
  duplicateId: { icon: <CopyOutlined />, color: '#b5473a' },
  duplicateName: { icon: <UserSwitchOutlined />, color: '#3f7f95' },
  backup: { icon: <CloudServerOutlined />, color: '#b5473a' },
}

export default function AlertsPage() {
  const { t } = useTranslation()
  const nav = useNavigate()
  const [type, setType] = useState<AlertType | 'all'>('all')
  const { data, isLoading } = useQuery({ queryKey: ['alerts', 'all'], queryFn: async () => (await api.get<Alerts>('/alerts')).data })
  const items = useMemo(() => (data?.items ?? []).filter((i) => type === 'all' || i.type === type), [data, type])

  const describe = (a: AlertItem) => {
    const m = a.meta ?? {}
    switch (a.type) {
      case 'missingDocs': {
        const missing = (m.missing as { kind: string; ownerName?: string }[]) ?? []
        return (
          <Space orientation="vertical" size={4} style={{ width: '100%' }}>
            <Progress percent={m.percent as number} size="small" strokeColor={(m.percent as number) < 50 ? '#b5473a' : '#c98a2b'} />
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {missing.map((x) => t(`enums.doc.${x.kind}`) + (x.ownerName ? ` (${x.ownerName})` : '')).join('، ')}
            </Typography.Text>
          </Space>
        )
      }
      case 'nearAdult':
        return <span>{t('orphans.father')}: {String(m.martyr)} · {t('alerts.turns18')} <b>{fmtDate(m.turns18On as string)}</b></span>
      case 'staleFamily':
        return <span>{m.lastBenefit ? `${t('alerts.lastBenefit')}: ${fmtDate(m.lastBenefit as string)}` : t('alerts.never')}</span>
      case 'duplicateId':
      case 'duplicateName':
        return <span>{((m.names as string[]) ?? []).join(' · ')}</span>
      case 'backup':
        return <span>{a.title}</span>
    }
  }

  if (isLoading || !data) return <Skeleton active paragraph={{ rows: 10 }} />

  return (
    <>
      <PageHeader title={t('alerts.title')} subtitle={t('alerts.subtitle')} />
      <Row gutter={[14, 14]} style={{ marginBottom: 18 }}>
        {(Object.keys(META) as AlertType[]).filter((k) => k !== 'backup' || data.counts.backup).map((k) => (
          <Col xs={12} md={8} xl={4} key={k}>
            <StatCard label={t(`alerts.${k}`)} value={data.counts[k] ?? 0} icon={META[k].icon} color={META[k].color} onClick={() => setType(k)} />
          </Col>
        ))}
      </Row>
      <Card className="h-card" variant="borderless"
        title={<Segmented value={type} onChange={(v) => setType(v as AlertType | 'all')}
          options={[{ value: 'all', label: `${t('common.all')} (${data.total})` }, ...(Object.keys(META) as AlertType[]).filter((k) => data.counts[k]).map((k) => ({ value: k, label: `${t(`alerts.${k}`)} (${data.counts[k]})` }))]} />}>
        {data.total === 0 ? (
          <Result status="success" title={t('alerts.allGood')} />
        ) : items.length === 0 ? <Empty /> : (
          <List
            itemLayout="horizontal"
            pagination={{ pageSize: 20, hideOnSinglePage: true }}
            dataSource={items}
            renderItem={(a) => (
              <List.Item
                style={{ cursor: a.martyrId ? 'pointer' : 'default' }}
                onClick={() => a.martyrId && nav(`/martyrs/${a.martyrId}`)}
                extra={<Tag color={a.severity === 'high' ? 'red' : a.severity === 'medium' ? 'orange' : 'blue'}>{t(`alerts.severity.${a.severity}`)}</Tag>}
              >
                <List.Item.Meta
                  avatar={<Badge dot color={META[a.type].color}><span style={{ fontSize: 22, color: META[a.type].color }}>{META[a.type].icon}</span></Badge>}
                  title={<Space><b>{a.title}</b><Tag>{t(`alerts.${a.type}`)}</Tag></Space>}
                  description={describe(a)}
                />
              </List.Item>
            )}
          />
        )}
      </Card>
    </>
  )
}
