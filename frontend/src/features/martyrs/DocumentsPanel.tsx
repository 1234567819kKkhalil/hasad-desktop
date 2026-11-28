import { useState } from 'react'
import { Button, Col, Image, Row, Space, Tag, Tooltip, Typography, Upload } from 'antd'
import {
  CheckCircleFilled, ClockCircleOutlined, CloudUploadOutlined, DeleteOutlined, EyeOutlined, FileImageOutlined, FilePdfOutlined, WarningOutlined,
} from '@ant-design/icons'
import { useTranslation } from 'react-i18next'
import { fileUrl, uploadFile, write } from '../../core/api/client'
import { useSaveFeedback } from '../../core/hooks/useSaveFeedback'
import type { DocKind, DocumentRow } from '../../core/types'

export interface DocSlot {
  kind: DocKind
  ownerId?: string
  title: string
  subtitle?: string
  required?: boolean
}

interface Props {
  martyrId: string
  documents: DocumentRow[]
  slots: DocSlot[]
  canEdit: boolean
  onChanged?: () => void
  /** وضع الإدخال (المعالج): الملفات بتنحفظ محلياً وبترتفع بعد حفظ الملف */
  pending?: Record<string, File>
  onPick?: (key: string, file: File | null) => void
}

export const slotKey = (kind: DocKind, ownerId?: string) => `${kind}:${ownerId ?? ''}`
const ACCEPT = 'image/jpeg,image/png,image/webp,image/heic,application/pdf'

function Thumb({ doc, file }: { doc?: DocumentRow; file?: File }) {
  if (file) {
    if (file.type.startsWith('image/'))
      return <img className="h-doc-thumb" src={URL.createObjectURL(file)} alt="" />
    return <div className="h-doc-thumb"><FilePdfOutlined style={{ fontSize: 22, color: '#b5473a' }} /></div>
  }
  if (doc && !doc.__queued) {
    if (doc.mimeType.startsWith('image/'))
      return <Image className="h-doc-thumb" width={52} height={52} src={fileUrl(doc.id)} preview={{ mask: <EyeOutlined /> }} />
    return <div className="h-doc-thumb"><FilePdfOutlined style={{ fontSize: 22, color: '#b5473a' }} /></div>
  }
  return <div className="h-doc-thumb"><FileImageOutlined style={{ fontSize: 22, opacity: 0.4 }} /></div>
}

export function DocumentsPanel({ martyrId, documents, slots, canEdit, onChanged, pending, onPick }: Props) {
  const { t } = useTranslation()
  const fb = useSaveFeedback()
  const [busy, setBusy] = useState<string | null>(null)
  const [queued, setQueued] = useState<Record<string, boolean>>({})

  const upload = async (slot: DocSlot, file: File) => {
    const key = slotKey(slot.kind, slot.ownerId)
    if (onPick) {
      onPick(key, file)
      return
    }
    setBusy(key)
    try {
      const res = await uploadFile(
        `/martyrs/${martyrId}/documents`,
        file,
        { kind: slot.kind, id: crypto.randomUUID(), ...(slot.ownerId ? { ownerId: slot.ownerId } : {}) },
        `${t('documents.upload')}: ${slot.title}`,
      )
      if ((res as { __queued?: boolean }).__queued) setQueued((q) => ({ ...q, [key]: true }))
      fb.done(res)
      onChanged?.()
    } catch (e) {
      fb.fail(e)
    } finally {
      setBusy(null)
    }
  }

  const remove = async (doc: DocumentRow) => {
    try {
      fb.done(await write('delete', `/documents/${doc.id}`, undefined, `${t('common.delete')}: ${doc.originalName}`), 'common.deleted')
      onChanged?.()
    } catch (e) {
      fb.fail(e)
    }
  }

  return (
    <Row gutter={[12, 12]}>
      {slots.map((slot) => {
        const key = slotKey(slot.kind, slot.ownerId)
        const doc = documents.find((d) => d.kind === slot.kind && (d.ownerId ?? '') === (slot.ownerId ?? ''))
        const file = pending?.[key]
        const isQueued = queued[key]
        const ok = !!doc || !!file
        return (
          <Col xs={24} md={12} xl={8} key={key}>
            <div className={`h-doc-tile ${isQueued ? 'queued' : ok ? 'ok' : ''}`}>
              <Thumb doc={doc} file={file} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <Typography.Text strong ellipsis style={{ display: 'block' }}>{slot.title}</Typography.Text>
                {slot.subtitle && <Typography.Text type="secondary" ellipsis style={{ display: 'block', fontSize: 12 }}>{slot.subtitle}</Typography.Text>}
                <div style={{ marginTop: 4 }}>
                  {isQueued ? (
                    <Tag icon={<ClockCircleOutlined />} color="warning">{t('documents.queued')}</Tag>
                  ) : ok ? (
                    <Tag icon={<CheckCircleFilled />} color="success">{file ? file.name.slice(0, 22) : t('documents.uploaded')}</Tag>
                  ) : (
                    <Tag icon={<WarningOutlined />} color={slot.required ? 'error' : 'default'}>{t('documents.missing')}</Tag>
                  )}
                </div>
              </div>
              <Space orientation="vertical" size={4}>
                {canEdit && (
                  <Upload accept={ACCEPT} showUploadList={false} beforeUpload={(f) => { void upload(slot, f); return false }}>
                    <Tooltip title={ok ? t('documents.replace') : t('documents.upload')}>
                      <Button size="small" type={ok ? 'default' : 'primary'} icon={<CloudUploadOutlined />} loading={busy === key} />
                    </Tooltip>
                  </Upload>
                )}
                {doc && !doc.mimeType.startsWith('image/') && (
                  <Button size="small" icon={<EyeOutlined />} href={fileUrl(doc.id)} target="_blank" />
                )}
                {canEdit && (doc || file) && (
                  <Button size="small" danger type="text" icon={<DeleteOutlined />}
                    onClick={() => (file ? onPick?.(key, null) : doc && remove(doc))} />
                )}
              </Space>
            </div>
          </Col>
        )
      })}
    </Row>
  )
}

/** يبني خانات الأوراق المطلوبة للأسرة */
export function buildSlots(
  t: (k: string) => string,
  opts: { guardianName?: string | null; children: { id: string; fullName: string }[]; wives: { id: string; fullName: string }[] },
): DocSlot[] {
  const slots: DocSlot[] = [
    { kind: 'DEATH_CERT', title: t('enums.doc.DEATH_CERT'), required: true },
    { kind: 'MARTYR_ID', title: t('enums.doc.MARTYR_ID'), required: true },
  ]
  if (opts.guardianName) slots.push({ kind: 'GUARDIAN_ID', title: t('enums.doc.GUARDIAN_ID'), subtitle: opts.guardianName, required: true })
  for (const c of opts.children) slots.push({ kind: 'BIRTH_CERT', ownerId: c.id, title: t('enums.doc.BIRTH_CERT'), subtitle: c.fullName, required: true })
  for (const w of opts.wives) slots.push({ kind: 'WIFE_ID', ownerId: w.id, title: t('enums.doc.WIFE_ID'), subtitle: w.fullName })
  return slots
}
