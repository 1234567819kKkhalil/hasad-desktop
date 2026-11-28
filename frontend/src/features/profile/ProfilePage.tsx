import { useState } from 'react'
import { Button, Card, Col, Form, Input, Row, Segmented, Space, Tag, Typography } from 'antd'
import { KeyOutlined, MoonOutlined, SunOutlined, TranslationOutlined } from '@ant-design/icons'
import { useTranslation } from 'react-i18next'
import { api } from '../../core/api/client'
import { useAuth } from '../../core/auth/AuthContext'
import { useSaveFeedback } from '../../core/hooks/useSaveFeedback'
import { PageHeader } from '../../core/components/ui'
import { usePrefs } from '../../app/Providers'

export default function ProfilePage() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { mode, setMode, lang, changeLang } = usePrefs()
  const fb = useSaveFeedback()
  const [form] = Form.useForm()
  const [busy, setBusy] = useState(false)

  const submit = async (v: { currentPassword: string; newPassword: string }) => {
    setBusy(true)
    try {
      fb.done((await api.post('/auth/change-password', { currentPassword: v.currentPassword, newPassword: v.newPassword })).data)
      form.resetFields()
    } catch (e) {
      fb.fail(e)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeader title={t('profile.title')} subtitle={<Space>{user?.fullName}<Tag>@{user?.username}</Tag>{user?.isAdmin && <Tag color="gold">{t('users.admin')}</Tag>}</Space>} />
      <Row gutter={[18, 18]}>
        <Col xs={24} lg={12}>
          <Card className="h-card" variant="borderless" title={<span className="h-section-title"><KeyOutlined /> {t('auth.changePassword')}</span>}>
            <Form form={form} layout="vertical" onFinish={submit}>
              <Form.Item name="currentPassword" label={t('auth.currentPassword')} rules={[{ required: true, message: t('common.required') }]}><Input.Password /></Form.Item>
              <Form.Item name="newPassword" label={t('auth.newPassword')} rules={[{ required: true, message: t('common.required') }, { min: 8, message: t('auth.passwordMin') }]}><Input.Password /></Form.Item>
              <Form.Item name="confirm" label={t('auth.confirmPassword')} dependencies={['newPassword']}
                rules={[{ required: true, message: t('common.required') }, ({ getFieldValue }) => ({ validator: (_, v) => (v === getFieldValue('newPassword') ? Promise.resolve() : Promise.reject(new Error(t('auth.passwordMismatch')))) })]}>
                <Input.Password />
              </Form.Item>
              <Button type="primary" htmlType="submit" loading={busy}>{t('common.save')}</Button>
            </Form>
          </Card>
        </Col>
        <Col xs={24} lg={12}>
          <Card className="h-card" variant="borderless">
            <Space orientation="vertical" size="large">
              <div>
                <Typography.Text strong><TranslationOutlined /> {t('profile.language')}</Typography.Text>
                <div style={{ marginTop: 8 }}><Segmented value={lang} onChange={(v) => changeLang(v as 'ar' | 'en')} options={[{ label: 'العربية', value: 'ar' }, { label: 'English', value: 'en' }]} /></div>
              </div>
              <div>
                <Typography.Text strong>{t('profile.theme')}</Typography.Text>
                <div style={{ marginTop: 8 }}>
                  <Segmented value={mode} onChange={(v) => setMode(v as 'light' | 'dark')}
                    options={[{ label: <Space><SunOutlined />{t('profile.light')}</Space>, value: 'light' }, { label: <Space><MoonOutlined />{t('profile.dark')}</Space>, value: 'dark' }]} />
                </div>
              </div>
            </Space>
          </Card>
        </Col>
      </Row>
    </>
  )
}
