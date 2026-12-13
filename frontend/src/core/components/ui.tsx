import { useState, type ReactNode } from 'react'
import { App, Button, Card, Dropdown, Popconfirm, Progress, Space, Tag, Tooltip } from 'antd'
import {
  DeleteOutlined, DownloadOutlined, FileExcelOutlined, FilePdfOutlined, FileWordOutlined,
} from '@ant-design/icons'
import { useTranslation } from 'react-i18next'
import { download, errorMessage } from '../api/client'
import type { Classification } from '../types'
import { useAuth } from '../auth/AuthContext'
import type { Section } from '../types'

export function PageHeader({ title, subtitle, extra }: { title: ReactNode; subtitle?: ReactNode; extra?: ReactNode }) {
  return (
    <div className="h-page-head">
      <div>
        <span className="ornament" />
        <h1>{title}</h1>
        {subtitle && <div className="sub">{subtitle}</div>}
      </div>
      {extra && <Space wrap>{extra}</Space>}
    </div>
  )
}

export function StatCard({
  label, value, icon, color, foot, onClick,
}: { label: ReactNode; value: ReactNode; icon: ReactNode; color: string; foot?: ReactNode; onClick?: () => void }) {
  return (
    <Card className="h-stat" variant="borderless" hoverable={!!onClick} onClick={onClick} style={{ color }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div style={{ minWidth: 0 }}>
          <div className="label">{label}</div>
          <div className="value" style={{ color: 'var(--ant-color-text)' }}>{value}</div>
          {foot && <div className="foot">{foot}</div>}
        </div>
        <div className="icon" style={{ background: `linear-gradient(135deg, ${color}, ${color}cc)` }}>{icon}</div>
      </div>
    </Card>
  )
}

const CLASS_COLORS: Record<Classification, string> = {
  NEEDY: 'volcano',
  MEDIUM: 'gold',
  GOOD: 'cyan',
  EXCELLENT: 'green',
}

export function ClassificationTag({ value }: { value: Classification }) {
  const { t } = useTranslation()
  return <Tag color={CLASS_COLORS[value]} style={{ fontWeight: 600 }}>{t(`enums.classification.${value}`)}</Tag>
}

export function CompletenessBar({ percent, small }: { percent: number; small?: boolean }) {
  const color = percent >= 100 ? '#2f7d5b' : percent >= 50 ? '#c98a2b' : '#b5473a'
  return (
    <Tooltip title={`${percent}%`}>
      <Progress percent={percent} size={small ? 'small' : 'default'} strokeColor={color} showInfo={!small} style={{ minWidth: small ? 80 : 120, margin: 0 }} />
    </Tooltip>
  )
}

/** زر تصدير (Excel / PDF / Word) يحترم الفلاتر الحالية */
export function ExportButtons({
  url, params, section,
}: { url: string; params: Record<string, unknown>; section: Section }) {
  const { t } = useTranslation()
  const { can } = useAuth()
  const { message } = App.useApp()
  const [busy, setBusy] = useState<string | null>(null)
  if (!can(section, 'export')) return null
  const run = async (format: 'xlsx' | 'pdf' | 'doc') => {
    setBusy(format)
    try {
      await download(url, { ...params, format })
      message.success(t('common.exportDone'))
    } catch (e) {
      message.error(errorMessage(e))
    } finally {
      setBusy(null)
    }
  }
  return (
    <Dropdown
      menu={{
        // كل موظف بيشوف بس أنواع التصدير المسموحة إله
        items: [
          ...(can(section, 'excel') ? [{ key: 'xlsx', icon: <FileExcelOutlined style={{ color: '#1d6f42' }} />, label: t('common.excel'), onClick: () => run('xlsx') }] : []),
          ...(can(section, 'pdf') ? [
            { key: 'pdf', icon: <FilePdfOutlined style={{ color: '#b5473a' }} />, label: t('common.pdf'), onClick: () => run('pdf') },
            { key: 'doc', icon: <FileWordOutlined style={{ color: '#2b579a' }} />, label: t('common.word'), onClick: () => run('doc') },
          ] : []),
        ],
      }}
    >
      <Button icon={<DownloadOutlined />} loading={!!busy}>{t('common.export')}</Button>
    </Dropdown>
  )
}

export function DeleteButton({ onConfirm, title, size }: { onConfirm: () => Promise<unknown> | void; title?: string; size?: 'small' | 'middle' }) {
  const { t } = useTranslation()
  return (
    <Popconfirm
      title={title ?? t('common.confirmDelete')}
      description={t('common.deleteHint')}
      okText={t('common.delete')}
      cancelText={t('common.cancel')}
      okButtonProps={{ danger: true }}
      onConfirm={onConfirm}
    >
      <Button danger type="text" size={size} icon={<DeleteOutlined />} />
    </Popconfirm>
  )
}

export function EmptyHint({ children }: { children: ReactNode }) {
  return <div className="h-muted" style={{ textAlign: 'center', padding: 24 }}>{children}</div>
}
