import { Button, Card, Table, Tabs } from 'antd'
import { RollbackOutlined } from '@ant-design/icons'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { api } from '../../core/api/client'
import { PageHeader } from '../../core/components/ui'
import { useAuth } from '../../core/auth/AuthContext'
import { useSaveFeedback } from '../../core/hooks/useSaveFeedback'
import { fmtDate, fmtDateTime } from '../../core/utils/format'
import type { Benefit, Martyr, Paged, UserRow } from '../../core/types'

export default function ArchivePage() {
  const { t } = useTranslation()
  const { can } = useAuth()
  const qc = useQueryClient()
  const fb = useSaveFeedback()
  const martyrs = useQuery({ queryKey: ['archive', 'martyrs'], queryFn: async () => (await api.get<Paged<Martyr>>('/martyrs', { params: { deleted: 'true', pageSize: 200 } })).data })
  const benefits = useQuery({ queryKey: ['archive', 'benefits'], enabled: can('benefits'), queryFn: async () => (await api.get<Paged<Benefit>>('/benefits', { params: { deleted: 'true', pageSize: 200 } })).data })
  const users = useQuery({ queryKey: ['archive', 'users'], enabled: can('users'), queryFn: async () => (await api.get<Paged<UserRow>>('/users', { params: { deleted: 'true', pageSize: 200 } })).data })

  const restore = async (url: string) => {
    try {
      fb.done((await api.post(url)).data, 'common.restored')
      await qc.invalidateQueries()
    } catch (e) {
      fb.fail(e)
    }
  }
  const btn = (url: string, allowed: boolean) => allowed && <Button icon={<RollbackOutlined />} onClick={() => void restore(url)}>{t('common.restore')}</Button>

  return (
    <>
      <PageHeader title={t('archive.title')} subtitle={t('archive.subtitle')} />
      <Card className="h-card" variant="borderless">
        <Tabs items={[
          {
            key: 'm', label: `${t('archive.martyrs')} (${martyrs.data?.total ?? 0})`,
            children: <Table<Martyr> rowKey="id" loading={martyrs.isFetching} dataSource={martyrs.data?.items} columns={[
              { title: t('martyrs.fileNumber'), dataIndex: 'fileNumber' },
              { title: t('martyrs.fullName'), dataIndex: 'fullName' },
              { title: t('common.nationalId'), dataIndex: 'nationalId' },
              { title: t('archive.deletedAt'), dataIndex: 'deletedAt', render: fmtDateTime },
              { title: '', render: (_, r) => btn(`/martyrs/${r.id}/restore`, can('martyrs', 'delete')) },
            ]} />,
          },
          ...(can('benefits') ? [{
            key: 'b', label: `${t('archive.benefits')} (${benefits.data?.total ?? 0})`,
            children: <Table<Benefit> rowKey="id" loading={benefits.isFetching} dataSource={benefits.data?.items} columns={[
              { title: t('common.date'), dataIndex: 'date', render: fmtDate },
              { title: t('benefits.martyr'), render: (_, b) => b.martyr.fullName },
              { title: t('benefits.recipient'), dataIndex: 'recipientName' },
              { title: t('benefits.type'), render: (_, b) => b.otherTypeText || b.benefitType.name },
              { title: t('archive.deletedAt'), dataIndex: 'deletedAt', render: fmtDateTime },
              { title: '', render: (_, r) => btn(`/benefits/${r.id}/restore`, can('benefits', 'delete')) },
            ]} />,
          }] : []),
          ...(can('users') ? [{
            key: 'u', label: `${t('archive.users')} (${users.data?.total ?? 0})`,
            children: <Table<UserRow> rowKey="id" loading={users.isFetching} dataSource={users.data?.items} columns={[
              { title: t('users.fullName'), dataIndex: 'fullName' },
              { title: t('users.username'), dataIndex: 'username' },
              { title: t('archive.deletedAt'), dataIndex: 'deletedAt', render: fmtDateTime },
              { title: '', render: (_, r) => btn(`/users/${r.id}/restore`, can('users', 'update')) },
            ]} />,
          }] : []),
        ]} />
      </Card>
    </>
  )
}
