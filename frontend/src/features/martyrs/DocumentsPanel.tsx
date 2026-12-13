import { useState } from 'react'
import { Button, Col, Divider, Empty, Image, Input, Row, Space, Tag, Tooltip, Typography, Upload } from 'antd'
import {
  CheckCircleFilled, ClockCircleOutlined, CloudUploadOutlined, DeleteOutlined, EyeOutlined, FileImageOutlined, FilePdfOutlined,
  FileWordOutlined, PaperClipOutlined, PlusOutlined, WarningOutlined,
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

/** ورقة إضافية بعنوان، قبل ما ينحفظ ملف الشهيد */
export interface PendingOther {
  id: string
  title: string
  file: File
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
  /** إظهار قسم "أوراق أخرى" (بعنوان) */
  showOther?: boolean
  pendingOther?: PendingOther[]
  onPendingOtherChange?: (list: PendingOther[]) => void
}

export const slotKey = (kind: DocKind, ownerId?: string) => `${kind}:${ownerId ?? ''}`
const IMAGES = 'image/jpeg,image/png,image/webp,image/heic'
const WORD = '.doc,.docx,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document'
const ACCEPT: Partial<Record<DocKind, string>> = {
  PHOTO: IMAGES,
  CHILD_PHOTO: IMAGES,
  BIOGRAPHY: `application/pdf,${WORD}`,
}
const DEFAULT_ACCEPT = `${IMAGES},application/pdf`
const OTHER_ACCEPT = `${IMAGES},application/pdf,${WORD}`

const isWord = (mime: string) => mime.includes('word')

function FileIcon({ mime }: { mime: string }) {
  return (
    <div className="h-doc-thumb">
      {isWord(mime) ? <FileWordOutlined style={{ fontSize: 22, color: '#2b579a' }} /> : <FilePdfOutlined style={{ fontSize: 22, color: '#b5473a' }} />}
    </div>
  )
}

function Thumb({ doc, file }: { doc?: DocumentRow; file?: File }) {
  if (file) {
    if (file.type.startsWith('image/')) return <img className="h-doc-thumb" src={URL.createObjectURL(file)} alt="" />
    return <FileIcon mime={file.type} />
  }
  if (doc && !doc.__queued) {
    if (doc.mimeType.startsWith('image/'))
      return <Image className="h-doc-thumb" width={52} height={52} src={fileUrl(doc.id)} preview={{ mask: <EyeOutlined /> }} />
    return <FileIcon mime={doc.mimeType} />
  }
  return <div className="h-doc-thumb"><FileImageOutlined style={{ fontSize: 22, opacity: 0.4 }} /></div>
}

export function DocumentsPanel({
  martyrId, documents, slots, canEdit, onChanged, pending, onPick, showOther, pendingOther, onPendingOtherChange,
}: Props) {
  const { t } = useTranslation()
  const fb = useSaveFeedback()
  const [busy, setBusy] = useState<string | null>(null)
  const [queued, setQueued] = useState<Record<string, boolean>>({})
  const [otherTitle, setOtherTitle] = useState('')
  const [otherFile, setOtherFile] = useState<File | null>(null)
  const draftMode = !!onPick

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
      fb.done(await write('delete', `/documents/${doc.id}`, undefined, `${t('common.delete')}: ${doc.title ?? doc.originalName}`), 'common.deleted')
      onChanged?.()
    } catch (e) {
      fb.fail(e)
    }
  }

  const addOther = async () => {
    if (!otherFile || !otherTitle.trim()) return
    const title = otherTitle.trim()
    if (draftMode) {
      onPendingOtherChange?.([...(pendingOther ?? []), { id: crypto.randomUUID(), title, file: otherFile }])
    } else {
      setBusy('OTHER')
      try {
        fb.done(await uploadFile(`/martyrs/${martyrId}/documents`, otherFile, { kind: 'OTHER', id: crypto.randomUUID(), title }, `${t('documents.upload')}: ${title}`))
        onChanged?.()
      } catch (e) {
        fb.fail(e)
        return
      } finally {
        setBusy(null)
      }
    }
    setOtherTitle('')
    setOtherFile(null)
  }

  const otherDocs = documents.filter((d) => d.kind === 'OTHER')

  return (
    <>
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
                      <Tag icon={<WarningOutlined />} color={slot.required ? 'error' : 'default'}>{slot.required ? t('documents.missing') : t('common.optional')}</Tag>
                    )}
                  </div>
                </div>
                <Space orientation="vertical" size={4}>
                  {canEdit && (
                    <Upload accept={ACCEPT[slot.kind] ?? DEFAULT_ACCEPT} showUploadList={false} beforeUpload={(f) => { void upload(slot, f); return false }}>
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

      {showOther && (
        <>
          <Divider titlePlacement="start"><Space><PaperClipOutlined />{t('documents.otherDocs')}</Space></Divider>
          <Row gutter={[12, 12]}>
            {otherDocs.map((d) => (
              <Col xs={24} md={12} xl={8} key={d.id}>
                <div className="h-doc-tile ok">
                  <Thumb doc={d} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <Typography.Text strong ellipsis style={{ display: 'block' }}>{d.title || d.originalName}</Typography.Text>
                    <Typography.Text type="secondary" ellipsis style={{ display: 'block', fontSize: 12 }}>{d.originalName}</Typography.Text>
                  </div>
                  <Space orientation="vertical" size={4}>
                    {!d.mimeType.startsWith('image/') && <Button size="small" icon={<EyeOutlined />} href={fileUrl(d.id)} target="_blank" />}
                    {canEdit && <Button size="small" danger type="text" icon={<DeleteOutlined />} onClick={() => void remove(d)} />}
                  </Space>
                </div>
              </Col>
            ))}
            {(pendingOther ?? []).map((p) => (
              <Col xs={24} md={12} xl={8} key={p.id}>
                <div className="h-doc-tile ok">
                  <Thumb file={p.file} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <Typography.Text strong ellipsis style={{ display: 'block' }}>{p.title}</Typography.Text>
                    <Typography.Text type="secondary" ellipsis style={{ display: 'block', fontSize: 12 }}>{p.file.name}</Typography.Text>
                  </div>
                  <Button size="small" danger type="text" icon={<DeleteOutlined />}
                    onClick={() => onPendingOtherChange?.((pendingOther ?? []).filter((x) => x.id !== p.id))} />
                </div>
              </Col>
            ))}
            {!otherDocs.length && !(pendingOther ?? []).length && !canEdit && (
              <Col span={24}><Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('common.none')} /></Col>
            )}
          </Row>
          {canEdit && (
            <Space.Compact style={{ width: '100%', marginTop: 12 }}>
              <Input placeholder={t('documents.docTitle')} value={otherTitle} onChange={(e) => setOtherTitle(e.target.value)} maxLength={150} />
              <Upload accept={OTHER_ACCEPT} showUploadList={false} beforeUpload={(f) => { setOtherFile(f); return false }}>
                <Button icon={<PaperClipOutlined />}>{otherFile ? otherFile.name.slice(0, 24) : t('documents.chooseFile')}</Button>
              </Upload>
              <Button type="primary" icon={<PlusOutlined />} disabled={!otherFile || !otherTitle.trim()} loading={busy === 'OTHER'} onClick={() => void addOther()}>
                {t('documents.addOther')}
              </Button>
            </Space.Compact>
          )}
        </>
      )}
    </>
  )
}

/** يبني خانات الأوراق المطلوبة للأسرة (الصورة والسيرة اختيارية) */
export function buildSlots(
  t: (k: string) => string,
  opts: { guardianName?: string | null; children: { id: string; fullName: string }[]; wives: { id: string; fullName: string }[] },
): DocSlot[] {
  const slots: DocSlot[] = [
    { kind: 'PHOTO', title: t('enums.doc.PHOTO') },
    { kind: 'BIOGRAPHY', title: t('enums.doc.BIOGRAPHY'), subtitle: t('martyrs.biographyHint') },
    { kind: 'DEATH_CERT', title: t('enums.doc.DEATH_CERT'), required: true },
    { kind: 'MARTYR_ID', title: t('enums.doc.MARTYR_ID'), required: true },
  ]
  if (opts.guardianName) slots.push({ kind: 'GUARDIAN_ID', title: t('enums.doc.GUARDIAN_ID'), subtitle: opts.guardianName, required: true })
  for (const c of opts.children) {
    slots.push({ kind: 'BIRTH_CERT', ownerId: c.id, title: t('enums.doc.BIRTH_CERT'), subtitle: c.fullName, required: true })
    slots.push({ kind: 'CHILD_PHOTO', ownerId: c.id, title: t('enums.doc.CHILD_PHOTO'), subtitle: c.fullName })
  }
  for (const w of opts.wives) slots.push({ kind: 'WIFE_ID', ownerId: w.id, title: t('enums.doc.WIFE_ID'), subtitle: w.fullName })
  return slots
}
