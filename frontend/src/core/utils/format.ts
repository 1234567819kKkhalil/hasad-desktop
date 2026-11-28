import dayjs from 'dayjs'

export const fmtDate = (d?: string | Date | null) => (d ? dayjs(d).format('YYYY/MM/DD') : '—')
export const fmtDateTime = (d?: string | Date | null) => (d ? dayjs(d).format('YYYY/MM/DD HH:mm') : '—')
export const toIsoDate = (d?: dayjs.Dayjs | null) => (d ? d.format('YYYY-MM-DD') : undefined)
export const toDayjs = (d?: string | null) => (d ? dayjs(d) : null)

export function ageOf(birth?: string | null): number | null {
  if (!birth) return null
  return dayjs().diff(dayjs(birth), 'year')
}

export function fmtNumber(n: number | string | null | undefined, lang = 'ar') {
  if (n === null || n === undefined || n === '') return '—'
  return new Intl.NumberFormat(lang === 'ar' ? 'ar-EG' : 'en-US').format(Number(n))
}

export function fmtSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

/** يشيل المفاتيح الفاضية من الفلاتر قبل إرسالها */
export function cleanParams<T extends object>(p: T): Partial<T> {
  return Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined && v !== null && v !== '')) as Partial<T>
}

export const ID_RULE = { pattern: /^\d{9}$/, messageKey: 'common.invalidId' }
export const PHONE_RULE = { pattern: /^[0-9+\- ]{6,20}$/, messageKey: 'common.invalidPhone' }
