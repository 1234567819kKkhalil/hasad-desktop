import { useMemo, useState } from 'react'
import { Select, Space, Typography } from 'antd'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { api } from '../api/client'
import type { Martyr, Paged } from '../types'

interface Props {
  value?: string
  onChange?: (id: string, martyr?: Martyr) => void
  placeholder?: string
  style?: React.CSSProperties
  allowClear?: boolean
  initialLabel?: string
}

/** اختيار شهيد بالبحث بالاسم أو رقم الهوية */
export function MartyrSelect({ value, onChange, placeholder, style, allowClear, initialLabel }: Props) {
  const { t } = useTranslation()
  const [q, setQ] = useState('')
  const { data, isFetching } = useQuery({
    queryKey: ['martyrs', 'pick', q],
    queryFn: async () => (await api.get<Paged<Martyr>>('/martyrs', { params: { q: q || undefined, pageSize: 30 } })).data,
  })
  const options = useMemo(() => {
    const items = data?.items ?? []
    const opts = items.map((m) => ({
      value: m.id,
      label: m.fullName,
      martyr: m,
      render: (
        <Space orientation="vertical" size={0}>
          <Typography.Text strong>{m.fullName}</Typography.Text>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {m.nationalId} · #{m.fileNumber} · {t('martyrs.orphans')}: {m._count?.children ?? 0}
          </Typography.Text>
        </Space>
      ),
    }))
    if (value && initialLabel && !opts.some((o) => o.value === value))
      opts.unshift({ value, label: initialLabel, martyr: undefined as unknown as Martyr, render: <span>{initialLabel}</span> })
    return opts
  }, [data, value, initialLabel, t])

  return (
    <Select
      showSearch={{ filterOption: false, onSearch: setQ }}
      value={value}
      allowClear={allowClear}
      loading={isFetching}
      placeholder={placeholder ?? t('widows.pickMartyr')}
      style={{ width: '100%', ...style }}
      options={options}
      optionRender={(o) => (o.data as { render: React.ReactNode }).render}
      onChange={(id, opt) => onChange?.(id, (opt as { martyr?: Martyr } | undefined)?.martyr)}
      notFoundContent={t('common.noData')}
    />
  )
}
