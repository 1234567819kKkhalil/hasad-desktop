import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  Alert, Button, Card, Col, DatePicker, Descriptions, Divider, Empty, Form, Input, Radio, Row, Select, Skeleton, Space, Steps, Tag, Typography,
} from 'antd'
import {
  CheckOutlined, DeleteOutlined, IdcardOutlined, ManOutlined, PlusOutlined, SaveOutlined, TeamOutlined, UserOutlined, WalletOutlined, WomanOutlined, FileProtectOutlined, AuditOutlined,
} from '@ant-design/icons'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import type { Dayjs } from 'dayjs'
import { checkNationalId, useMartyrFile } from './api'
import { DocumentsPanel, buildSlots, slotKey } from './DocumentsPanel'
import { PageHeader, ClassificationTag } from '../../core/components/ui'
import { isQueued, uploadFile, write } from '../../core/api/client'
import { useSaveFeedback } from '../../core/hooks/useSaveFeedback'
import { ageOf, fmtDate, toDayjs, toIsoDate } from '../../core/utils/format'
import type { Classification, HousingOwnership, HousingType, IncomeSource, MaritalStatus, MartyrFile, PersonStatus, WifeStatus } from '../../core/types'
import { WifeStatusFields } from '../widows/WifeStatusFields'
import type { PendingOther } from './DocumentsPanel'
import { PhotoPicker } from './PhotoPicker'

interface WifeForm { id: string; fullName: string; nationalId?: string; phone?: string; walletNumber?: string; status?: WifeStatus; remarriedAt?: Dayjs | null; deathDate?: Dayjs | null }
interface ChildForm { id: string; fullName: string; nationalId?: string; birthDate?: Dayjs | null; gender: 'MALE' | 'FEMALE'; motherId?: string }
interface FormValues {
  id: string
  fullName: string
  nationalId: string
  birthDate?: Dayjs | null
  martyrdomDate?: Dayjs | null
  maritalStatus: MaritalStatus
  classification: Classification
  address?: string
  notes?: string
  personStatus: PersonStatus
  incomeSource?: IncomeSource | null
  employer?: string
  rank?: string
  housingType?: HousingType | null
  housingOwnership?: HousingOwnership | null
  wives: WifeForm[]
  children: ChildForm[]
  guardianName?: string
  guardianRelation?: string
  guardianNationalId?: string
  guardianPhone?: string
  guardianAltPhone?: string
  palpayWallet?: string
  jawwalPay?: string
  bankName?: string
  bankAccount?: string
}

const STEP_FIELDS: (string | (string | number)[])[][] = [
  ['fullName', 'nationalId', 'birthDate', 'martyrdomDate', 'maritalStatus', 'classification', 'address', 'personStatus', 'incomeSource', 'employer', 'rank', 'housingType', 'housingOwnership'],
  ['wives'],
  ['children'],
  ['guardianName', 'guardianRelation', 'guardianNationalId', 'guardianPhone', 'guardianAltPhone', 'palpayWallet', 'jawwalPay', 'bankName', 'bankAccount'],
  [],
  [],
]

function fromFile(f: MartyrFile): FormValues {
  return {
    id: f.id,
    fullName: f.fullName,
    nationalId: f.nationalId,
    birthDate: toDayjs(f.birthDate),
    martyrdomDate: toDayjs(f.martyrdomDate),
    maritalStatus: f.maritalStatus,
    classification: f.classification,
    address: f.address ?? undefined,
    notes: f.notes ?? undefined,
    personStatus: f.personStatus ?? 'MARTYR',
    incomeSource: f.incomeSource ?? undefined,
    employer: f.employer ?? undefined,
    rank: f.rank ?? undefined,
    housingType: f.housingType ?? undefined,
    housingOwnership: f.housingOwnership ?? undefined,
    wives: f.wives.map((w) => ({ id: w.id, fullName: w.fullName, nationalId: w.nationalId ?? undefined, phone: w.phone ?? undefined, walletNumber: w.walletNumber ?? undefined, status: w.status ?? (w.isRemarried ? 'REMARRIED' : 'WIDOW'), remarriedAt: toDayjs(w.remarriedAt), deathDate: toDayjs(w.deathDate) })),
    children: f.children.map((c) => ({ id: c.id, fullName: c.fullName, nationalId: c.nationalId ?? undefined, birthDate: toDayjs(c.birthDate), gender: c.gender, motherId: c.motherId ?? undefined })),
    guardianName: f.guardianName ?? undefined,
    guardianRelation: f.guardianRelation ?? undefined,
    guardianNationalId: f.guardianNationalId ?? undefined,
    guardianPhone: f.guardianPhone ?? undefined,
    guardianAltPhone: f.guardianAltPhone ?? undefined,
    palpayWallet: f.palpayWallet ?? undefined,
    jawwalPay: f.jawwalPay ?? undefined,
    bankName: f.bankName ?? undefined,
    bankAccount: f.bankAccount ?? undefined,
  }
}

function toPayload(v: FormValues, clientUpdatedAt?: string) {
  const s = (x?: string) => (x && x.trim() ? x.trim() : undefined)
  return {
    id: v.id,
    fullName: v.fullName.trim(),
    nationalId: v.nationalId.trim(),
    birthDate: toIsoDate(v.birthDate),
    martyrdomDate: toIsoDate(v.martyrdomDate),
    maritalStatus: v.maritalStatus,
    classification: v.classification,
    address: s(v.address),
    notes: s(v.notes),
    personStatus: v.personStatus ?? 'MARTYR',
    // null = مسح القيمة عند التعديل
    incomeSource: v.incomeSource ?? null,
    employer: s(v.employer) ?? null,
    rank: s(v.rank) ?? null,
    housingType: v.housingType ?? null,
    housingOwnership: v.housingOwnership ?? null,
    guardianName: s(v.guardianName),
    guardianRelation: s(v.guardianRelation),
    guardianNationalId: s(v.guardianNationalId),
    guardianPhone: s(v.guardianPhone),
    guardianAltPhone: s(v.guardianAltPhone),
    palpayWallet: s(v.palpayWallet),
    jawwalPay: s(v.jawwalPay),
    bankName: s(v.bankName),
    bankAccount: s(v.bankAccount),
    wives: (v.wives ?? []).map((w) => ({ id: w.id, fullName: w.fullName.trim(), nationalId: s(w.nationalId), phone: s(w.phone), walletNumber: s(w.walletNumber), status: w.status ?? 'WIDOW', remarriedAt: w.status === 'REMARRIED' ? toIsoDate(w.remarriedAt) : undefined, deathDate: w.status === 'DECEASED' ? toIsoDate(w.deathDate) : undefined })),
    children: (v.children ?? []).map((c) => ({ id: c.id, fullName: c.fullName.trim(), nationalId: s(c.nationalId), birthDate: toIsoDate(c.birthDate), gender: c.gender, motherId: c.motherId || undefined })),
    ...(clientUpdatedAt ? { clientUpdatedAt } : {}),
  }
}

export default function MartyrWizardPage() {
  const { t } = useTranslation()
  const { id: editId } = useParams()
  const nav = useNavigate()
  const qc = useQueryClient()
  const fb = useSaveFeedback()
  const [form] = Form.useForm<FormValues>()
  const [step, setStep] = useState(0)
  const [saving, setSaving] = useState(false)
  const [pending, setPending] = useState<Record<string, File>>({})
  const [dupWarn, setDupWarn] = useState<string | null>(null)
  const { data: file, isLoading } = useMartyrFile(editId)
  const editing = !!editId

  const [newId] = useState(() => crypto.randomUUID())
  useEffect(() => {
    if (file) form.setFieldsValue(fromFile(file))
  }, [file, form])

  const marital = Form.useWatch('maritalStatus', form)
  const wives = (Form.useWatch('wives', form) ?? []) as WifeForm[]
  const children = (Form.useWatch('children', form) ?? []) as ChildForm[]
  const guardianName = Form.useWatch('guardianName', form)
  const personStatus = (Form.useWatch('personStatus', form) ?? 'MARTYR') as PersonStatus
  const isSingle = marital === 'SINGLE'
  const [pendingOther, setPendingOther] = useState<PendingOther[]>([])
  const pickPending = (key: string, f: File | null) =>
    setPending((p) => {
      const n = { ...p }
      if (f) n[key] = f
      else delete n[key]
      return n
    })

  const slots = useMemo(
    () => buildSlots(t, {
      guardianName,
      children: children.filter((c) => c?.fullName).map((c) => ({ id: c.id, fullName: c.fullName })),
      wives: wives.filter((w) => w?.fullName).map((w) => ({ id: w.id, fullName: w.fullName })),
    }),
    [t, guardianName, children, wives],
  )

  const steps = [
    { key: 'basic', icon: <UserOutlined />, title: t('martyrs.steps.basic') },
    { key: 'wives', icon: <WomanOutlined />, title: t('martyrs.steps.wives') },
    { key: 'children', icon: <TeamOutlined />, title: t('martyrs.steps.children') },
    { key: 'guardian', icon: <WalletOutlined />, title: t('martyrs.steps.guardian') },
    { key: 'documents', icon: <FileProtectOutlined />, title: t('martyrs.steps.documents') },
    { key: 'review', icon: <AuditOutlined />, title: t('martyrs.steps.review') },
  ]

  const validateStep = async (i: number) => {
    const names = STEP_FIELDS[i]
    if (i === 1 || i === 2) {
      const list = form.getFieldValue(names[0] as never) as unknown[] | undefined
      const fields: (string | number)[][] = []
      ;(list ?? []).forEach((_, idx) => {
        const base = names[0] as string
        ;(i === 1 ? ['fullName', 'nationalId', 'phone', 'remarriedAt', 'deathDate'] : ['fullName', 'nationalId', 'gender']).forEach((k) => fields.push([base, idx, k]))
      })
      await form.validateFields(fields as never)
    } else if (names.length) await form.validateFields(names as never)
  }

  const go = async (to: number) => {
    if (to > step) {
      try {
        for (let i = step; i < to; i++) await validateStep(i)
      } catch {
        return
      }
    }
    setStep(to)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const onIdBlur = async () => {
    const v = (form.getFieldValue('nationalId') as string | undefined)?.trim()
    setDupWarn(null)
    if (!v || !/^\d{9}$/.test(v) || !navigator.onLine) return
    try {
      const r = await checkNationalId(v, editId)
      if (r.martyr) setDupWarn(`${t('martyrs.duplicateWarning')}: ${r.martyr.fullName}`)
      else if (r.wife || r.child) setDupWarn(`${t('martyrs.memberElsewhere')}: ${(r.wife ?? r.child)!.fullName} (${(r.wife ?? r.child)!.martyrName})`)
    } catch {
      /* ignore */
    }
  }

  const save = async () => {
    try {
      for (let i = 0; i < 4; i++) await validateStep(i)
    } catch {
      return
    }
    const v = form.getFieldsValue(true) as FormValues
    setSaving(true)
    try {
      const payload = toPayload({ ...v, wives: isSingle ? [] : v.wives }, editing ? file?.updatedAt : undefined)
      const res = editing
        ? await write('put', `/martyrs/${editId}`, payload, `${t('common.edit')}: ${payload.fullName}`)
        : await write('post', '/martyrs', payload, `${t('martyrs.add')}: ${payload.fullName}`)
      const martyrId = editing ? editId! : payload.id
      for (const [key, f] of Object.entries(pending)) {
        const [kind, ownerId] = key.split(':')
        await uploadFile(`/martyrs/${martyrId}/documents`, f, { kind, id: crypto.randomUUID(), ...(ownerId ? { ownerId } : {}) }, `${t('documents.upload')}: ${t(`enums.doc.${kind}`)}`)
      }
      for (const o of pendingOther) {
        await uploadFile(`/martyrs/${martyrId}/documents`, o.file, { kind: 'OTHER', id: o.id, title: o.title }, `${t('documents.upload')}: ${o.title}`)
      }
      fb.done(res, editing ? 'common.saved' : 'martyrs.created')
      await qc.invalidateQueries({ queryKey: ['martyrs'] })
      await qc.invalidateQueries({ queryKey: ['martyr', martyrId] })
      nav(isQueued(res) ? '/martyrs' : `/martyrs/${martyrId}`)
    } catch (e) {
      fb.fail(e)
    } finally {
      setSaving(false)
    }
  }

  if (editing && isLoading) return <Skeleton active paragraph={{ rows: 12 }} />

  const idRule = { pattern: /^\d{9}$/, message: t('common.invalidId') }
  const phoneRule = { pattern: /^[0-9+\- ]{6,20}$/, message: t('common.invalidPhone') }
  const req = { required: true, message: t('common.required') }
  const v = form.getFieldsValue(true) as FormValues

  return (
    <>
      <PageHeader
        title={editing ? t('martyrs.editTitle') : t('martyrs.add')}
        subtitle={editing ? file?.fullName : t('martyrs.subtitle')}
        extra={editing && <Button type="primary" icon={<SaveOutlined />} loading={saving} onClick={save}>{t('common.save')}</Button>}
      />
      <div className="h-wizard-steps">
        <Steps current={step} onChange={(i) => void go(i)} items={steps.map((s) => ({ title: s.title, icon: s.icon }))} size="small" responsive />
      </div>

      <Form<FormValues>
        form={form}
        layout="vertical"
        requiredMark="optional"
        initialValues={{ id: newId, personStatus: 'MARTYR', maritalStatus: 'MARRIED', classification: 'MEDIUM', wives: [], children: [] }}
        scrollToFirstError
      >
        <Form.Item name="id" hidden><Input /></Form.Item>

        {/* 1. بيانات الشهيد */}
        <Card className="h-card" variant="borderless" style={{ display: step === 0 ? undefined : 'none' }} title={<span className="h-section-title"><IdcardOutlined /> {t('martyrs.personal')}</span>}>
          <Row gutter={16}>
            <Col xs={24} md={6} style={{ display: 'flex', justifyContent: 'center', marginBottom: 16 }}>
              <PhotoPicker
                martyrId={editing ? editId : undefined}
                existing={editing ? file?.documents.find((d) => d.kind === 'PHOTO') : undefined}
                onChanged={() => void qc.invalidateQueries({ queryKey: ['martyr', editId] })}
                {...(editing ? {} : { pendingFile: pending['PHOTO:'], onPick: (f: File | null) => pickPending('PHOTO:', f) })}
              />
            </Col>
            <Col xs={24} md={18}>
              <Form.Item name="personStatus" label={t('martyrs.personStatus')} rules={[req]}>
                <Radio.Group optionType="button" buttonStyle="solid" size="large"
                  options={(['MARTYR', 'PRISONER', 'MISSING'] as const).map((m) => ({ value: m, label: t(`enums.personStatus.${m}`) }))} />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="fullName" label={t('martyrs.fullName')} rules={[req, { min: 3 }]}>
                <Input size="large" />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="nationalId" label={t('common.nationalId')} rules={[req, idRule]} extra={dupWarn && <Typography.Text type="warning">{dupWarn}</Typography.Text>}>
                <Input size="large" maxLength={9} inputMode="numeric" onBlur={onIdBlur} className="h-num" />
              </Form.Item>
            </Col>
            <Col xs={24} md={6}>
              <Form.Item name="birthDate" label={t('common.birthDate')}><DatePicker style={{ width: '100%' }} /></Form.Item>
            </Col>
            <Col xs={24} md={6}>
              <Form.Item name="martyrdomDate" label={t('martyrs.martyrdomDate')} rules={personStatus === 'MARTYR' ? [req] : []}><DatePicker style={{ width: '100%' }} /></Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="maritalStatus" label={t('martyrs.maritalStatus')} rules={[req]}>
                <Radio.Group optionType="button" buttonStyle="solid"
                  options={(['MARRIED', 'SINGLE', 'DIVORCED', 'WIDOWER'] as const).map((m) => ({ value: m, label: t(`enums.marital.${m}`) }))} />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="classification" label={t('martyrs.classification')} rules={[req]}>
                <Radio.Group optionType="button" buttonStyle="solid"
                  options={(['NEEDY', 'MEDIUM', 'GOOD', 'EXCELLENT'] as const).map((m) => ({ value: m, label: t(`enums.classification.${m}`) }))} />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="address" label={t('martyrs.address')}><Input /></Form.Item>
            </Col>
            <Col xs={24}>
              <Divider titlePlacement="start" style={{ marginTop: 4 }}><span className="h-section-title">{t('martyrs.workHousing')}</span></Divider>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="incomeSource" label={t('martyrs.incomeSource')}>
                <Select allowClear placeholder={t('common.optional')}
                  options={(['UNEMPLOYED', 'FULL_TIME', 'GOVERNMENT', 'PRIVATE', 'OTHER'] as const).map((m) => ({ value: m, label: t(`enums.income.${m}`) }))} />
              </Form.Item>
            </Col>
            <Col xs={24} md={10}>
              <Form.Item name="employer" label={t('martyrs.employer')}><Input maxLength={150} /></Form.Item>
            </Col>
            <Col xs={24} md={6}>
              <Form.Item name="rank" label={t('martyrs.rank')}><Input maxLength={80} /></Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="housingType" label={t('martyrs.housingType')}>
                <Radio.Group optionType="button" buttonStyle="solid"
                  options={(['CONCRETE', 'ZINC', 'TENT'] as const).map((m) => ({ value: m, label: t(`enums.housingType.${m}`) }))} />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="housingOwnership" label={t('martyrs.housingOwnership')}>
                <Radio.Group optionType="button" buttonStyle="solid"
                  options={(['OWNED', 'RENTED', 'CAMP'] as const).map((m) => ({ value: m, label: t(`enums.housingOwnership.${m}`) }))} />
              </Form.Item>
            </Col>
            <Col xs={24}>
              <Form.Item name="notes" label={t('common.notes')}><Input.TextArea rows={3} /></Form.Item>
            </Col>
          </Row>
        </Card>

        {/* 2. الزوجات */}
        <div style={{ display: step === 1 ? undefined : 'none' }}>
          {isSingle && <Alert type="info" showIcon title={t('martyrs.notMarriedHint')} style={{ marginBottom: 16 }} />}
          <Form.List name="wives">
            {(fields, { add, remove }) => (
              <>
                <Row gutter={[16, 16]}>
                  {fields.map((f, i) => (
                    <Col xs={24} lg={12} key={f.key}>
                      <Card className="h-member-card" size="small" title={<Space><WomanOutlined style={{ color: '#8f5f7a' }} />{t('martyrs.wife')} {i + 1}</Space>}
                        extra={<Button type="text" danger icon={<DeleteOutlined />} onClick={() => remove(f.name)} />}>
                        <Form.Item name={[f.name, 'id']} hidden><Input /></Form.Item>
                        <Row gutter={12}>
                          <Col xs={24} md={14}><Form.Item name={[f.name, 'fullName']} label={t('martyrs.wifeName')} rules={[req]}><Input /></Form.Item></Col>
                          <Col xs={24} md={10}><Form.Item name={[f.name, 'nationalId']} label={t('martyrs.wifeId')} rules={[idRule]}><Input maxLength={9} inputMode="numeric" /></Form.Item></Col>
                          <Col xs={24} md={12}><Form.Item name={[f.name, 'phone']} label={t('common.phone')} rules={[phoneRule]}><Input inputMode="tel" /></Form.Item></Col>
                          <Col xs={24} md={12}><Form.Item name={[f.name, 'walletNumber']} label={t('widows.wallet')}><Input /></Form.Item></Col>
                        </Row>
                        <WifeStatusFields name={[f.name]} watch={['wives', f.name]} />
                      </Card>
                    </Col>
                  ))}
                </Row>
                {!isSingle && fields.length < 4 && (
                  <Button type="dashed" block size="large" icon={<PlusOutlined />} style={{ marginTop: 16, height: 56 }} onClick={() => add({ id: crypto.randomUUID() })}>
                    {t('martyrs.addWife')}
                  </Button>
                )}
              </>
            )}
          </Form.List>
        </div>

        {/* 3. الأبناء */}
        <div style={{ display: step === 2 ? undefined : 'none' }}>
          <Card size="small" className="h-card" variant="borderless" style={{ marginBottom: 16 }}>
            <Space size="large">
              <span className="h-section-title"><TeamOutlined /> {t('martyrs.childrenCount')}</span>
              <span className="h-orphan-count">{children.length}</span>
              <Tag color="blue" icon={<ManOutlined />}>{children.filter((c) => c?.gender === 'MALE').length}</Tag>
              <Tag color="magenta" icon={<WomanOutlined />}>{children.filter((c) => c?.gender === 'FEMALE').length}</Tag>
            </Space>
          </Card>
          <Form.List name="children">
            {(fields, { add, remove }) => (
              <>
                <Row gutter={[16, 16]}>
                  {fields.map((f, i) => (
                    <Col xs={24} lg={12} key={f.key}>
                      <Card className="h-member-card" size="small" title={<Space><TeamOutlined style={{ color: '#b8935a' }} />{t('martyrs.child')} {i + 1}{children[i]?.birthDate && <Tag>{ageOf(children[i]?.birthDate?.format('YYYY-MM-DD'))} {t('common.years')}</Tag>}</Space>}
                        extra={<Button type="text" danger icon={<DeleteOutlined />} onClick={() => remove(f.name)} />}>
                        <Form.Item name={[f.name, 'id']} hidden><Input /></Form.Item>
                        <Row gutter={12}>
                          <Col xs={24} md={14}><Form.Item name={[f.name, 'fullName']} label={t('martyrs.childName')} rules={[req]}><Input /></Form.Item></Col>
                          <Col xs={24} md={10}><Form.Item name={[f.name, 'nationalId']} label={t('common.nationalId')} rules={[idRule]}><Input maxLength={9} inputMode="numeric" /></Form.Item></Col>
                          <Col xs={24} md={8}><Form.Item name={[f.name, 'birthDate']} label={t('common.birthDate')}><DatePicker style={{ width: '100%' }} /></Form.Item></Col>
                          <Col xs={24} md={8}>
                            <Form.Item name={[f.name, 'gender']} label={t('common.gender')} rules={[req]}>
                              <Radio.Group optionType="button" options={[{ value: 'MALE', label: t('common.male') }, { value: 'FEMALE', label: t('common.female') }]} />
                            </Form.Item>
                          </Col>
                          <Col xs={24} md={8}>
                            <Form.Item name={[f.name, 'motherId']} label={t('martyrs.mother')}>
                              <Select allowClear options={wives.filter((w) => w?.fullName).map((w) => ({ value: w.id, label: w.fullName }))} />
                            </Form.Item>
                          </Col>
                        </Row>
                      </Card>
                    </Col>
                  ))}
                </Row>
                <Button type="dashed" block size="large" icon={<PlusOutlined />} style={{ marginTop: 16, height: 56 }}
                  onClick={() => add({ id: crypto.randomUUID(), gender: 'MALE', motherId: wives.length === 1 ? wives[0].id : undefined })}>
                  {t('martyrs.addChild')}
                </Button>
              </>
            )}
          </Form.List>
        </div>

        {/* 4. الوكيل والدفع */}
        <Row gutter={[16, 16]} style={{ display: step === 3 ? undefined : 'none' }}>
          <Col xs={24} lg={12}>
            <Card className="h-card" variant="borderless" title={<span className="h-section-title"><UserOutlined /> {t('martyrs.guardian')}</span>}>
              <Form.Item name="guardianName" label={t('martyrs.guardianName')}><Input /></Form.Item>
              <Row gutter={12}>
                <Col span={12}><Form.Item name="guardianRelation" label={t('martyrs.guardianRelation')}><Input placeholder="أخ، أب، عم…" /></Form.Item></Col>
                <Col span={12}><Form.Item name="guardianNationalId" label={t('martyrs.guardianId')} rules={[idRule]}><Input maxLength={9} inputMode="numeric" /></Form.Item></Col>
                <Col span={12}><Form.Item name="guardianPhone" label={t('martyrs.guardianPhone')} rules={[phoneRule]}><Input inputMode="tel" /></Form.Item></Col>
                <Col span={12}><Form.Item name="guardianAltPhone" label={t('martyrs.guardianAltPhone')} rules={[phoneRule]}><Input inputMode="tel" /></Form.Item></Col>
              </Row>
            </Card>
          </Col>
          <Col xs={24} lg={12}>
            <Card className="h-card" variant="borderless" title={<span className="h-section-title"><WalletOutlined /> {t('martyrs.payment')}</span>}>
              <Row gutter={12}>
                <Col span={12}><Form.Item name="palpayWallet" label={t('martyrs.palpay')}><Input /></Form.Item></Col>
                <Col span={12}><Form.Item name="jawwalPay" label={t('martyrs.jawwalPay')}><Input /></Form.Item></Col>
                <Col span={12}><Form.Item name="bankName" label={t('martyrs.bankName')}><Input placeholder="بنك فلسطين…" /></Form.Item></Col>
                <Col span={12}><Form.Item name="bankAccount" label={t('martyrs.bankAccount')}><Input /></Form.Item></Col>
              </Row>
            </Card>
          </Col>
        </Row>
      </Form>

      {/* 5. الأوراق */}
      {step === 4 && (
        <Card className="h-card" variant="borderless" title={<span className="h-section-title"><FileProtectOutlined /> {t('documents.title')}</span>}>
          <Alert type="info" showIcon title={editing ? t('martyrs.docsHint') : `${t('martyrs.docsHint')} ${t('martyrs.saveFirst')}`} style={{ marginBottom: 16 }} />
          <DocumentsPanel
            martyrId={editing ? editId! : newId}
            documents={editing ? file?.documents ?? [] : []}
            slots={slots}
            canEdit
            onChanged={() => void qc.invalidateQueries({ queryKey: ['martyr', editId] })}
            showOther
            {...(editing ? {} : { pending, onPick: pickPending, pendingOther, onPendingOtherChange: setPendingOther })}
          />
        </Card>
      )}

      {/* 6. المراجعة */}
      {step === 5 && (
        <Card className="h-card" variant="borderless" title={<span className="h-section-title"><CheckOutlined /> {t('martyrs.reviewHint')}</span>}>
          <Descriptions bordered size="small" column={{ xs: 1, md: 2, xl: 3 }}>
            <Descriptions.Item label={t('martyrs.fullName')}>{v.fullName}</Descriptions.Item>
            <Descriptions.Item label={t('common.nationalId')}>{v.nationalId}</Descriptions.Item>
            <Descriptions.Item label={t('martyrs.martyrdomDate')}>{fmtDate(v.martyrdomDate?.toDate())}</Descriptions.Item>
            <Descriptions.Item label={t('martyrs.maritalStatus')}>{v.maritalStatus && t(`enums.marital.${v.maritalStatus}`)}</Descriptions.Item>
            <Descriptions.Item label={t('martyrs.classification')}>{v.classification && <ClassificationTag value={v.classification} />}</Descriptions.Item>
            <Descriptions.Item label={t('martyrs.personStatus')}>{t(`enums.personStatus.${v.personStatus ?? 'MARTYR'}`)}</Descriptions.Item>
            <Descriptions.Item label={t('martyrs.incomeSource')}>{v.incomeSource ? t(`enums.income.${v.incomeSource}`) : '—'}</Descriptions.Item>
            <Descriptions.Item label={t('martyrs.employer')}>{[v.employer, v.rank].filter(Boolean).join(' · ') || '—'}</Descriptions.Item>
            <Descriptions.Item label={t('martyrs.housing')}>
              {[v.housingType && t(`enums.housingType.${v.housingType}`), v.housingOwnership && t(`enums.housingOwnership.${v.housingOwnership}`)].filter(Boolean).join(' · ') || '—'}
            </Descriptions.Item>
            <Descriptions.Item label={t('martyrs.guardian')}>{v.guardianName ? `${v.guardianName} (${v.guardianRelation ?? ''}) ${v.guardianPhone ?? ''}` : '—'}</Descriptions.Item>
            <Descriptions.Item label={t('martyrs.wives')} span={3}>{isSingle ? '—' : (v.wives ?? []).map((w) => w.fullName).join('، ') || '—'}</Descriptions.Item>
            <Descriptions.Item label={`${t('martyrs.childrenCount')} (${(v.children ?? []).length})`} span={3}>
              {(v.children ?? []).map((c) => `${c.fullName}${c.birthDate ? ` (${ageOf(c.birthDate.format('YYYY-MM-DD'))})` : ''}`).join('، ') || '—'}
            </Descriptions.Item>
            <Descriptions.Item label={t('martyrs.payment')} span={3}>
              {[v.palpayWallet && `PalPay: ${v.palpayWallet}`, v.jawwalPay && `Jawwal Pay: ${v.jawwalPay}`, v.bankAccount && `${v.bankName ?? ''} ${v.bankAccount}`].filter(Boolean).join(' · ') || '—'}
            </Descriptions.Item>
            {!editing && <Descriptions.Item label={t('documents.title')} span={3}>{slots.filter((s) => s.required && pending[slotKey(s.kind, s.ownerId)]).length} / {slots.filter((s) => s.required).length}{pendingOther.length ? ` · ${t('documents.otherDocs')}: ${pendingOther.length}` : ''}</Descriptions.Item>}
          </Descriptions>
          {(v.children ?? []).length === 0 && (v.wives ?? []).length === 0 && <Empty style={{ marginTop: 16 }} image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('common.noData')} />}
        </Card>
      )}

      <Divider />
      <Space style={{ display: 'flex', justifyContent: 'space-between' }}>
        <Button size="large" disabled={step === 0} onClick={() => void go(step - 1)}>{t('common.back')}</Button>
        {step < steps.length - 1 ? (
          <Button size="large" type="primary" onClick={() => void go(step + 1)}>{t('common.next')}</Button>
        ) : (
          <Button size="large" type="primary" icon={<SaveOutlined />} loading={saving} onClick={save}>{t('common.finish')}</Button>
        )}
      </Space>
    </>
  )
}
