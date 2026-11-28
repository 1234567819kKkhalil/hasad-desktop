import { useEffect, useState, useSyncExternalStore } from 'react'
import { db, type OutboxItem } from './db'
import { api, isNetworkError } from '../api/client'

type Listener = () => void
const listeners = new Set<Listener>()
let pendingCount = 0
let failedCount = 0
let syncing = false
let lastSync: number | null = null
let onSynced: (() => void) | null = null

export function setOnSynced(fn: () => void) {
  onSynced = fn
}

function emit() {
  listeners.forEach((l) => l())
}

async function refreshCounts() {
  const all = await db.outbox.toArray().catch(() => [] as OutboxItem[])
  pendingCount = all.filter((i) => !i.failed).length
  failedCount = all.filter((i) => i.failed).length
  emit()
}

export function notifyOutboxChanged() {
  void refreshCounts().then(() => {
    if (navigator.onLine) void flushOutbox()
  })
}

/** يرفع الطلبات المحفوظة بالترتيب. خطأ شبكة = نوقف ونحاول لاحقاً. خطأ من السيرفر = نعلّم الطلب كفاشل */
export async function flushOutbox(): Promise<void> {
  if (syncing || !navigator.onLine) return
  syncing = true
  emit()
  let changed = false
  try {
    const items = await db.outbox.orderBy('seq').toArray()
    for (const item of items) {
      if (item.failed) continue
      try {
        if (item.file) {
          const form = new FormData()
          form.append('file', item.file.blob, item.file.name)
          Object.entries(item.file.fields).forEach(([k, v]) => form.append(k, v))
          await api.post(item.url, form)
        } else {
          await api.request({ method: item.method, url: item.url, data: item.data })
        }
        await db.outbox.delete(item.seq!)
        changed = true
      } catch (e) {
        if (isNetworkError(e)) break
        const msg = (e as { response?: { data?: { message?: string } } }).response?.data?.message ?? String(e)
        await db.outbox.update(item.seq!, { failed: true, attempts: item.attempts + 1, lastError: msg })
        changed = true
      }
    }
  } finally {
    syncing = false
    lastSync = Date.now()
    await refreshCounts()
    if (changed) onSynced?.()
  }
}

export async function retryFailed() {
  const failed = await db.outbox.filter((i) => !!i.failed).toArray()
  for (const f of failed) await db.outbox.update(f.seq!, { failed: false })
  notifyOutboxChanged()
}

export async function discardFailed() {
  const failed = await db.outbox.filter((i) => !!i.failed).toArray()
  await db.outbox.bulkDelete(failed.map((f) => f.seq!))
  await refreshCounts()
}

export function listOutbox() {
  return db.outbox.orderBy('seq').toArray()
}

function subscribe(l: Listener) {
  listeners.add(l)
  return () => listeners.delete(l)
}

let snapshot = { pending: 0, failed: 0, syncing: false, lastSync: null as number | null }
function getSnapshot() {
  if (
    snapshot.pending !== pendingCount ||
    snapshot.failed !== failedCount ||
    snapshot.syncing !== syncing ||
    snapshot.lastSync !== lastSync
  )
    snapshot = { pending: pendingCount, failed: failedCount, syncing, lastSync }
  return snapshot
}

export function useSyncState() {
  return useSyncExternalStore(subscribe, getSnapshot)
}

export function useOnline() {
  const [online, setOnline] = useState(navigator.onLine)
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  return online
}

export function startSyncLoop() {
  void refreshCounts()
  window.addEventListener('online', () => void flushOutbox())
  setInterval(() => void flushOutbox(), 30_000)
  void flushOutbox()
}
