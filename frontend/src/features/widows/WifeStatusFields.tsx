import { Col, DatePicker, Form, Radio, Row } from 'antd'
import { useTranslation } from 'react-i18next'
import type { WifeStatus } from '../../core/types'

/**
 * حالة الزوجة: أرملة / تزوجت (مع تاريخ الزواج) / متوفاة (مع تاريخ الوفاة).
 * name = المسار داخل النموذج (أو داخل Form.List)، watch = المسار الكامل للمراقبة.
 */
export function WifeStatusFields({ name = [], watch = [] }: { name?: (string | number)[]; watch?: (string | number)[] }) {
  const { t } = useTranslation()
  const form = Form.useFormInstance()
  const status = (Form.useWatch([...watch, 'status'], form) ?? 'WIDOW') as WifeStatus
  const req = { required: true, message: t('common.required') }
  return (
    <Row gutter={12}>
      <Col xs={24} md={14}>
        <Form.Item name={[...name, 'status']} label={t('widows.status')} initialValue="WIDOW">
          <Radio.Group optionType="button" buttonStyle="solid"
            options={(['WIDOW', 'REMARRIED', 'DECEASED'] as const).map((s) => ({ value: s, label: t(`enums.wifeStatus.${s}`) }))} />
        </Form.Item>
      </Col>
      {status === 'REMARRIED' && (
        <Col xs={24} md={10}>
          <Form.Item name={[...name, 'remarriedAt']} label={t('widows.remarriedAt')} rules={[req]}>
            <DatePicker style={{ width: '100%' }} />
          </Form.Item>
        </Col>
      )}
      {status === 'DECEASED' && (
        <Col xs={24} md={10}>
          <Form.Item name={[...name, 'deathDate']} label={t('widows.deathDate')} rules={[req]}>
            <DatePicker style={{ width: '100%' }} />
          </Form.Item>
        </Col>
      )}
    </Row>
  )
}
