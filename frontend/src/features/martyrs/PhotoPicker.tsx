import { useEffect, useMemo, useState } from 'react'
import { Avatar, Button, Space, Upload } from 'antd'
import { CameraOutlined, DeleteOutlined, UserOutlined } from '@ant-design/icons'
import { useTranslation } from 'react-i18next'
import { fileUrl, uploadFile, write } from '../../core/api/client'
import { useSaveFeedback } from '../../core/hooks/useSaveFeedback'
import type { DocumentRow } from '../../core/types'

interface Props {
  /** ملف الشهيد محفوظ: الصورة بترتفع فوراً */
  martyrId?: string
  existing?: DocumentRow
  onChanged?: () => void
  /** شهيد جديد: الصورة بتنحفظ لحد ما ينحفظ الملف */
  pendingFile?: File
  onPick?: (file: File | null) => void
  size?: number
  readOnly?: boolean
}

/** صورة الشهيد: معاينة + رفع/تغيير/حذف */
export function PhotoPicker({ martyrId, existing, onChanged, pendingFile, onPick, size = 112, readOnly }: Props) {
  const { t } = useTranslation()
  const fb = useSaveFeedback()
  const [busy, setBusy] = useState(false)
  const preview = useMemo(() => (pendingFile ? URL.createObjectURL(pendingFile) : null), [pendingFile])
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview)
  }, [preview])
  const src = preview ?? (existing ? fileUrl(existing.id) : undefined)

  const pick = async (file: File) => {
    if (onPick) return onPick(file)
    if (!martyrId) return
    setBusy(true)
    try {
      fb.done(await uploadFile(`/martyrs/${martyrId}/documents`, file, { kind: 'PHOTO', id: crypto.randomUUID() }, `${t('documents.upload')}: ${t('martyrs.photo')}`))
      onChanged?.()
    } catch (e) {
      fb.fail(e)
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (onPick) return onPick(null)
    if (!existing) return
    try {
      fb.done(await write('delete', `/documents/${existing.id}`, undefined, `${t('common.delete')}: ${t('martyrs.photo')}`), 'common.deleted')
      onChanged?.()
    } catch (e) {
      fb.fail(e)
    }
  }

  return (
    <Space orientation="vertical" align="center" size={8}>
      <Avatar size={size} src={src} icon={!src && <UserOutlined />} style={{ background: src ? undefined : 'var(--h-line)', border: '3px solid var(--h-gold-2)' }} />
      {!readOnly && <Space size={4}>
        <Upload accept="image/jpeg,image/png,image/webp,image/heic" showUploadList={false} beforeUpload={(f) => { void pick(f); return false }}>
          <Button size="small" icon={<CameraOutlined />} loading={busy}>{src ? t('martyrs.changePhoto') : t('martyrs.addPhoto')}</Button>
        </Upload>
        {src && <Button size="small" danger type="text" icon={<DeleteOutlined />} onClick={() => void remove()} />}
      </Space>}
    </Space>
  )
}
