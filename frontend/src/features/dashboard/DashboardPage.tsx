import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Card, Col, DatePicker, List, Row, Segmented, Skeleton, Space, Tag, Typography } from 'antd'
import {
  GiftOutlined, HeartOutlined, IdcardOutlined, TeamOutlined, UserAddOutlined, FieldTimeOutlined, ArrowLeftOutlined, ArrowRightOutlined,
} from '@ant-design/icons'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import dayjs, { type Dayjs } from 'dayjs'
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { api } from '../../core/api/client'
import { useAuth } from '../../core/auth/AuthContext'
import { usePrefs } from '../../app/Providers'
import { StatCard } from '../../core/components/ui'
import { chartColors, palette } from '../../app/theme'
import { fmtDate, fmtNumber } from '../../core/utils/format'
import type { Classification } from '../../core/types'

interface Stats {
  range: { from: string | null; to: string | null; unit: 'day' | 'week' | 'month' }
  totals: Record<'martyrs' | 'martyrsInRange' | 'widows' | 'orphans' | 'benefits' | 'benefitsInRange' | 'familiesServed', number>
  cash: { currency: string; total: number }[]
  martyrsTrend: { bucket: string; count: number }[]
  benefitsTrend: { bucket: string; count: number }[]
  byType: { name: string; count: number }[]
  byDonor: { name: string | null; count: number }[]
  byClassification: { key: Classification; count: number }[]
  orphansByAge: { bucket: string; gender: 'MALE' | 'FEMALE'; count: number }[]
  stale: { days: number; count: number; items: { id: string; fullName: string; fileNumber: number; last: string | null; classification: Classification }[] }
}

type Period = 'today' | 'week' | 'month' | 'year' | 'all' | 'custom'

function ChartCard({ title, children, height = 280 }: { title: React.ReactNode; children: React.ReactNode; height?: number }) {
  return (
    <Card className="h-card" variant="borderless" title={<span className="h-section-title">{title}</span>}>
      <div style={{ height }} dir="ltr">{children}</div>
    </Card>
  )
}

export default function DashboardPage() {
  const { t } = useTranslation()
  const { user, can } = useAuth()
  const { lang, mode } = usePrefs()
  const nav = useNavigate()
  const [period, setPeriod] = useState<Period>('month')
  const [custom, setCustom] = useState<[Dayjs | null, Dayjs | null] | null>(null)

  const params = period === 'custom'
    ? { period, from: custom?.[0]?.format('YYYY-MM-DD'), to: custom?.[1]?.format('YYYY-MM-DD') }
    : { period }
  const { data, isLoading } = useQuery({
    queryKey: ['stats', params],
    queryFn: async () => (await api.get<Stats>('/stats', { params })).data,
  })

  const axis = mode === 'dark' ? '#93a3a0' : '#6b7575'
  const grid = mode === 'dark' ? '#22403d' : '#ece4d6'
  const tickFmt = (v: string) => {
    const d = dayjs(v)
    return data?.range.unit === 'month' ? d.format('MM/YY') : d.format('DD/MM')
  }
  const tooltipStyle = { borderRadius: 12, border: 'none', boxShadow: '0 8px 24px -8px rgba(0,0,0,.25)', background: mode === 'dark' ? '#162826' : '#fff' }

  const ageData = useMemo(() => {
    const order = ['0-5', '6-11', '12-17', '18+', 'unknown']
    return order.map((b) => ({
      bucket: b === 'unknown' ? t('common.unknown') : b,
      male: data?.orphansByAge.find((x) => x.bucket === b && x.gender === 'MALE')?.count ?? 0,
      female: data?.orphansByAge.find((x) => x.bucket === b && x.gender === 'FEMALE')?.count ?? 0,
    })).filter((x) => x.male + x.female > 0)
  }, [data, t])

  const classData = (data?.byClassification ?? []).map((c) => ({ name: t(`enums.classification.${c.key}`), value: c.count, key: c.key }))
  const classColors: Record<Classification, string> = { NEEDY: '#c26d4f', MEDIUM: '#d0a95c', GOOD: '#3f7f95', EXCELLENT: '#4f8a4a' }
  const Arrow = lang === 'ar' ? ArrowLeftOutlined : ArrowRightOutlined

  return (
    <>
      <div className="h-hero">
        <div className="pattern" />
        <Row gutter={[16, 16]} align="middle" justify="space-between" style={{ position: 'relative', zIndex: 1 }}>
          <Col>
            <h2>{t('dashboard.greeting', { name: user?.fullName })}</h2>
            <p>{t('dashboard.subtitle')} · {dayjs().format('dddd، D MMMM YYYY')}</p>
          </Col>
          <Col>
            <Space wrap>
              <Segmented
                value={period}
                onChange={(v) => setPeriod(v as Period)}
                options={(['today', 'week', 'month', 'year', 'all', 'custom'] as Period[]).map((p) => ({ value: p, label: t(`dashboard.period.${p}`) }))}
              />
              {period === 'custom' && <DatePicker.RangePicker value={custom} onChange={(v) => setCustom(v as [Dayjs, Dayjs])} />}
            </Space>
          </Col>
        </Row>
        {can('martyrs', 'create') && (
          <Space style={{ marginTop: 18, position: 'relative', zIndex: 1 }} wrap>
            <Button icon={<UserAddOutlined />} onClick={() => nav('/martyrs/new')} style={{ background: 'linear-gradient(135deg,#b8935a,#e2c48d)', color: '#3b2a0c', border: 'none' }}>{t('martyrs.add')}</Button>
            {can('benefits', 'create') && <Button ghost icon={<GiftOutlined />} onClick={() => nav('/benefits?add=1')}>{t('benefits.add')}</Button>}
            {can('benefits', 'create') && <Button ghost icon={<TeamOutlined />} onClick={() => nav('/benefits?bulk=1')}>{t('benefits.bulk')}</Button>}
          </Space>
        )}
      </div>

      {isLoading || !data ? (
        <Skeleton active paragraph={{ rows: 10 }} />
      ) : (
        <>
          <Row gutter={[18, 18]}>
            <Col xs={24} sm={12} xl={6}>
              <StatCard label={t('dashboard.martyrs')} value={fmtNumber(data.totals.martyrs, lang)} icon={<IdcardOutlined />} color="#1d6b67"
                foot={<>+{fmtNumber(data.totals.martyrsInRange, lang)} {t('dashboard.inPeriod')}</>} onClick={() => nav('/martyrs')} />
            </Col>
            <Col xs={24} sm={12} xl={6}>
              <StatCard label={t('dashboard.orphans')} value={fmtNumber(data.totals.orphans, lang)} icon={<TeamOutlined />} color="#b8935a" onClick={() => nav('/orphans')} />
            </Col>
            <Col xs={24} sm={12} xl={6}>
              <StatCard label={t('dashboard.widows')} value={fmtNumber(data.totals.widows, lang)} icon={<HeartOutlined />} color="#8f5f7a" onClick={() => nav('/widows')} />
            </Col>
            <Col xs={24} sm={12} xl={6}>
              <StatCard label={t('dashboard.benefits')} value={fmtNumber(data.totals.benefitsInRange, lang)} icon={<GiftOutlined />} color="#3f7f95"
                foot={<>{fmtNumber(data.totals.familiesServed, lang)} {t('dashboard.familiesServed')} · {t('common.total')} {fmtNumber(data.totals.benefits, lang)}</>}
                onClick={() => nav('/benefits')} />
            </Col>
          </Row>

          {data.cash.length > 0 && (
            <Card className="h-card" variant="borderless" style={{ marginTop: 18 }}>
              <Space wrap size="large">
                <span className="h-section-title">{t('dashboard.cash')}</span>
                {data.cash.map((c) => (
                  <Tag key={c.currency} color="gold" style={{ fontSize: 15, padding: '4px 12px', fontWeight: 700 }}>
                    {fmtNumber(c.total, lang)} {c.currency}
                  </Tag>
                ))}
              </Space>
            </Card>
          )}

          <Row gutter={[18, 18]} style={{ marginTop: 18 }}>
            <Col xs={24} xl={14}>
              <ChartCard title={t('dashboard.martyrsTrend')}>
                <ResponsiveContainer>
                  <AreaChart data={data.martyrsTrend}>
                    <defs>
                      <linearGradient id="gm" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#1d6b67" stopOpacity={0.45} />
                        <stop offset="100%" stopColor="#1d6b67" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke={grid} vertical={false} />
                    <XAxis dataKey="bucket" tickFormatter={tickFmt} stroke={axis} fontSize={12} />
                    <YAxis allowDecimals={false} stroke={axis} fontSize={12} width={36} />
                    <Tooltip contentStyle={tooltipStyle} labelFormatter={(v) => fmtDate(String(v))} formatter={(v) => [v, t('dashboard.newMartyrs')]} />
                    <Area type="monotone" dataKey="count" stroke="#1d6b67" strokeWidth={2.5} fill="url(#gm)" />
                  </AreaChart>
                </ResponsiveContainer>
              </ChartCard>
            </Col>
            <Col xs={24} xl={10}>
              <ChartCard title={t('dashboard.byClassification')}>
                <ResponsiveContainer>
                  <PieChart>
                    <Pie data={classData} dataKey="value" nameKey="name" innerRadius="55%" outerRadius="85%" paddingAngle={3} stroke="none">
                      {classData.map((c) => <Cell key={c.key} fill={classColors[c.key]} />)}
                    </Pie>
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend iconType="circle" />
                  </PieChart>
                </ResponsiveContainer>
              </ChartCard>
            </Col>

            <Col xs={24} xl={14}>
              <ChartCard title={t('dashboard.benefitsTrend')}>
                <ResponsiveContainer>
                  <BarChart data={data.benefitsTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke={grid} vertical={false} />
                    <XAxis dataKey="bucket" tickFormatter={tickFmt} stroke={axis} fontSize={12} />
                    <YAxis allowDecimals={false} stroke={axis} fontSize={12} width={36} />
                    <Tooltip contentStyle={tooltipStyle} labelFormatter={(v) => fmtDate(String(v))} formatter={(v) => [v, t('dashboard.benefits')]} />
                    <Bar dataKey="count" fill={palette.gold} radius={[8, 8, 0, 0]} maxBarSize={36} />
                  </BarChart>
                </ResponsiveContainer>
              </ChartCard>
            </Col>
            <Col xs={24} xl={10}>
              <ChartCard title={t('dashboard.byType')}>
                <ResponsiveContainer>
                  <PieChart>
                    <Pie data={data.byType} dataKey="count" nameKey="name" outerRadius="85%" stroke="none" label={({ value }) => value}>
                      {data.byType.map((_, i) => <Cell key={i} fill={chartColors[i % chartColors.length]} />)}
                    </Pie>
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend iconType="circle" />
                  </PieChart>
                </ResponsiveContainer>
              </ChartCard>
            </Col>

            <Col xs={24} xl={12}>
              <ChartCard title={t('dashboard.orphansByAge')}>
                <ResponsiveContainer>
                  <BarChart data={ageData}>
                    <CartesianGrid strokeDasharray="3 3" stroke={grid} vertical={false} />
                    <XAxis dataKey="bucket" stroke={axis} fontSize={12} />
                    <YAxis allowDecimals={false} stroke={axis} fontSize={12} width={36} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend iconType="circle" />
                    <Bar dataKey="male" name={t('common.male')} stackId="a" fill="#3f7f95" radius={[0, 0, 0, 0]} maxBarSize={44} />
                    <Bar dataKey="female" name={t('common.female')} stackId="a" fill="#c26d4f" radius={[8, 8, 0, 0]} maxBarSize={44} />
                  </BarChart>
                </ResponsiveContainer>
              </ChartCard>
            </Col>
            <Col xs={24} xl={12}>
              <ChartCard title={t('dashboard.byDonor')}>
                <ResponsiveContainer>
                  <BarChart data={data.byDonor.map((d) => ({ ...d, name: d.name ?? t('dashboard.noDonor') }))} layout="vertical" margin={{ left: 12 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={grid} horizontal={false} />
                    <XAxis type="number" allowDecimals={false} stroke={axis} fontSize={12} />
                    <YAxis type="category" dataKey="name" stroke={axis} fontSize={12} width={120} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Bar dataKey="count" name={t('dashboard.benefits')} fill="#1d6b67" radius={[0, 8, 8, 0]} maxBarSize={22} />
                  </BarChart>
                </ResponsiveContainer>
              </ChartCard>
            </Col>

            <Col xs={24}>
              <Card
                className="h-card"
                variant="borderless"
                title={<span className="h-section-title"><FieldTimeOutlined /> {t('dashboard.stale', { days: data.stale.days })}</span>}
                extra={<Tag color="volcano" style={{ fontWeight: 700 }}>{t('dashboard.staleCount', { count: data.stale.count })}</Tag>}
              >
                <List
                  grid={{ gutter: 12, xs: 1, sm: 2, lg: 3, xl: 4, xxl: 5 }}
                  dataSource={data.stale.items}
                  locale={{ emptyText: t('alerts.allGood') }}
                  renderItem={(f) => (
                    <List.Item>
                      <Card size="small" hoverable onClick={() => nav(`/martyrs/${f.id}`)} style={{ borderRadius: 14 }}>
                        <Typography.Text strong ellipsis style={{ display: 'block' }}>{f.fullName}</Typography.Text>
                        <Space style={{ justifyContent: 'space-between', width: '100%', marginTop: 4 }}>
                          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                            {f.last ? `${t('alerts.lastBenefit')}: ${fmtDate(f.last)}` : t('alerts.never')}
                          </Typography.Text>
                          <Arrow style={{ color: palette.gold }} />
                        </Space>
                      </Card>
                    </List.Item>
                  )}
                />
              </Card>
            </Col>
          </Row>
        </>
      )}
    </>
  )
}
