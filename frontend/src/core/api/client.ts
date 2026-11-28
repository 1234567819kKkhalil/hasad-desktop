import axios, { AxiosError, type AxiosRequestConfig } from 'axios'
import { db } from '../offline/db'
import { notifyOutboxChanged } from '../offline/sync'

export const API_BASE = '/api/v1'
const TOKEN_KEY = 'hasad.token'

export const tokenStore = {
  get: () => {
    try {
      return localStorage.getItem(TOKEN_KEY)
    } catch {
      return null
    }
  },
  set: (t: string | null) => {
    try {
      if (t) localStorage.setItem(TOKEN_KEY, t)
      else localStorage.removeItem(TOKEN_KEY)
    } catch {
      /* ignore */
    }
  },
}

export const api = axios.create({ baseURL: API_BASE, timeout: 60_000 })

let currentLang = 'ar'
export const setApiLang = (l: string) => {
  currentLang = l
}

let onUnauthorized: (() => void) | null = null
export const setUnauthorizedHandler = (fn: () => void) => {
  onUnauthorized = fn
}

api.interceptors.request.use((cfg) => {
  const t = tokenStore.get()
  if (t) cfg.headers.Authorization = `Bearer ${t}`
  cfg.headers['Accept-Language'] = currentLang
  return cfg
})

api.interceptors.response.use(
  (r) => r,
  (err: AxiosError) => {
    if (err.response?.status === 401 && !String(err.config?.url).includes('/auth/login')) onUnauthorized?.()
    return Promise.reject(err)
  },
)

export interface ApiErrorBody {
  statusCode: number
  code: string
  message: string
  details?: string[]
}

export function errorMessage(e: unknown, fallback = 'Error'): string {
  const ax = e as AxiosError<ApiErrorBody>
  if (ax?.isAxiosError && !ax.response)
    return document.documentElement.lang === 'en'
      ? 'Cannot reach the Hasad server. Check your internet connection and try again.'
      : 'تعذّر الاتصال بسيرفر حصاد. تأكد من الإنترنت وحاول مرة ثانية.'
  const body = ax?.response?.data
  if (body?.message) return body.details?.length ? `${body.message}: ${body.details.join('، ')}` : body.message
  return (e as Error)?.message || fallback
}

export function isNetworkError(e: unknown): boolean {
  const ax = e as AxiosError
  return !!ax?.isAxiosError && !ax.response
}

/** نتيجة طلب انحفظ بالطابور لأنه ما في نت */
export interface QueuedResult {
  __queued: true
}

export function isQueued(v: unknown): v is QueuedResult {
  return !!v && typeof v === 'object' && (v as QueuedResult).__queued === true
}

/**
 * كتابة "أوفلاين أولاً": يحاول يرسل للسيرفر، وإذا ما في نت بيحفظ الطلب بالطابور
 * وبيرجع البيانات المرسلة كنتيجة مؤقتة. الطابور بيترفع تلقائياً لما يرجع النت.
 */
export async function write<T = unknown>(
  method: 'post' | 'put' | 'patch' | 'delete',
  url: string,
  data: unknown,
  label: string,
  cfg?: AxiosRequestConfig,
): Promise<T | (QueuedResult & Record<string, unknown>)> {
  const pending = await db.outbox.filter((i) => !i.failed).count().catch(() => 0)
  if (navigator.onLine && pending === 0) {
    try {
      const r = await api.request<T>({ method, url, data, ...cfg })
      return r.data
    } catch (e) {
      if (!isNetworkError(e)) throw e
    }
  }
  await db.outbox.add({
    id: crypto.randomUUID(),
    method,
    url,
    data,
    label,
    createdAt: Date.now(),
    attempts: 0,
    failed: false,
  })
  notifyOutboxChanged()
  return { ...(typeof data === 'object' && data ? (data as Record<string, unknown>) : {}), __queued: true }
}

/** رفع ملف مع دعم الطابور */
/** تصغير الصور الكبيرة قبل الرفع (الحد أونلاين 4 ميغا) */
async function shrinkImage(file: File): Promise<File> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 1.5 * 1024 * 1024) return file
  try {
    const bmp = await createImageBitmap(file)
    const scale = Math.min(1, 2200 / Math.max(bmp.width, bmp.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bmp.width * scale)
    canvas.height = Math.round(bmp.height * scale)
    canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.82))
    if (!blob || blob.size >= file.size) return file
    return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' })
  } catch {
    return file
  }
}

export async function uploadFile(url: string, original: File, fields: Record<string, string>, label: string) {
  const file = await shrinkImage(original)
  const form = new FormData()
  form.append('file', file)
  Object.entries(fields).forEach(([k, v]) => form.append(k, v))
  if (navigator.onLine) {
    try {
      return (await api.post(url, form)).data
    } catch (e) {
      if (!isNetworkError(e)) throw e
    }
  }
  await db.outbox.add({
    id: crypto.randomUUID(),
    method: 'post',
    url,
    file: { blob: file, name: file.name, fields },
    label,
    createdAt: Date.now(),
    attempts: 0,
    failed: false,
  })
  notifyOutboxChanged()
  return { __queued: true, ...fields, originalName: file.name }
}

/** تنزيل ملف (Excel/PDF/Word) مع التوكن */
export async function download(url: string, params?: Record<string, unknown>) {
  const r = await api.get(url, { params, responseType: 'blob' })
  const cd = String(r.headers['content-disposition'] ?? '')
  const m = /filename\*=UTF-8''([^;]+)/.exec(cd)
  const name = m ? decodeURIComponent(m[1]) : 'download'
  const href = URL.createObjectURL(r.data as Blob)
  const a = document.createElement('a')
  a.href = href
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(href), 10_000)
}

/** فتح ملف في تبويب جديد (PDF للطباعة) */
export async function openFile(url: string, params?: Record<string, unknown>) {
  const w = window.open('', '_blank')
  const r = await api.get(url, { params, responseType: 'blob' })
  const href = URL.createObjectURL(r.data as Blob)
  if (w) w.location.href = href
  else window.location.href = href
}

export function fileUrl(documentId: string) {
  return `${API_BASE}/documents/${documentId}/file?token=${encodeURIComponent(tokenStore.get() ?? '')}`
}
