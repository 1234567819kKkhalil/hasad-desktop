import { useState } from 'react'
import { Alert, Button, Form, Input, Segmented, Typography } from 'antd'
import { LockOutlined, UserOutlined } from '@ant-design/icons'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../core/auth/AuthContext'
import { errorMessage } from '../../core/api/client'
import { usePrefs } from '../../app/Providers'

export default function LoginPage() {
  const { t } = useTranslation()
  const { login } = useAuth()
  const { lang, changeLang } = usePrefs()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (v: { username: string; password: string }) => {
    setBusy(true)
    setError(null)
    try {
      await login(v.username.trim(), v.password)
    } catch (e) {
      setError(navigator.onLine ? errorMessage(e, t('errors.generic')) : t('auth.offlineLogin'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="h-login">
      <div className="art">
        <div className="glow" />
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 14 }}>
          <img src="/favicon.svg" width={54} height={54} style={{ borderRadius: 14 }} alt="" />
          <div>
            <div style={{ fontSize: 30, fontWeight: 800, letterSpacing: 1 }}>{t('app.name')}</div>
            <div style={{ color: '#e2c48d' }}>{t('app.tagline')}</div>
          </div>
        </div>
        <div style={{ position: 'relative', maxWidth: 520 }}>
          <div style={{ width: 54, height: 3, borderRadius: 3, background: 'linear-gradient(90deg,#b8935a,#e2c48d)', marginBottom: 18 }} />
          <div style={{ fontSize: 34, fontWeight: 700, lineHeight: 1.5 }}>{t('auth.quote')}</div>
          <div style={{ marginTop: 18, color: 'rgba(255,255,255,.7)', fontSize: 15 }}>
            {[t('nav.martyrs'), t('nav.orphans'), t('nav.widows'), t('nav.benefits'), t('nav.dashboard')].join(' · ')}
          </div>
        </div>
        <div style={{ position: 'relative', color: 'rgba(255,255,255,.55)', fontSize: 12 }}>© {new Date().getFullYear()} {t('app.name')} · {t('app.copyright')}</div>
      </div>
      <div className="form-side">
        <div className="panel">
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 32 }}>
            <Segmented value={lang} onChange={(v) => changeLang(v as 'ar' | 'en')} options={[{ label: 'العربية', value: 'ar' }, { label: 'English', value: 'en' }]} />
          </div>
          <Typography.Title level={2} style={{ marginBottom: 4, fontWeight: 800 }}>{t('auth.welcome')}</Typography.Title>
          <Typography.Paragraph type="secondary" style={{ marginBottom: 28 }}>{t('auth.subtitle')}</Typography.Paragraph>
          {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 18 }} />}
          <Form layout="vertical" size="large" onFinish={submit} requiredMark={false}>
            <Form.Item name="username" label={t('auth.username')} rules={[{ required: true, message: t('common.required') }]}>
              <Input prefix={<UserOutlined />} autoComplete="username" autoFocus />
            </Form.Item>
            <Form.Item name="password" label={t('auth.password')} rules={[{ required: true, message: t('common.required') }]}>
              <Input.Password prefix={<LockOutlined />} autoComplete="current-password" />
            </Form.Item>
            <Button type="primary" htmlType="submit" block loading={busy} style={{ height: 50, marginTop: 8, fontSize: 16 }}>
              {busy ? t('auth.loggingIn') : t('auth.login')}
            </Button>
          </Form>
        </div>
      </div>
    </div>
  )
}
