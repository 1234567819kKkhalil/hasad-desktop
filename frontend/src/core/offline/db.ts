import Dexie, { type Table } from 'dexie'

export interface OutboxItem {
  seq?: number
  id: string
  method: 'post' | 'put' | 'patch' | 'delete'
  url: string
  data?: unknown
  /** رفع ملف بدون نت */
  file?: { blob: Blob; name: string; fields: Record<string, string> }
  label: string
  createdAt: number
  attempts: number
  lastError?: string
  failed?: boolean
}

export interface KvItem {
  key: string
  value: string
}

class HasadDB extends Dexie {
  outbox!: Table<OutboxItem, number>
  kv!: Table<KvItem, string>

  constructor() {
    super('hasad')
    this.version(1).stores({
      outbox: '++seq, id, createdAt',
      kv: 'key',
    })
  }
}

export const db = new HasadDB()

/** تخزين React Query في IndexedDB عشان البيانات تفتح بدون نت */
export const idbStorage = {
  getItem: async (key: string) => (await db.kv.get(key))?.value ?? null,
  setItem: async (key: string, value: string) => {
    await db.kv.put({ key, value })
  },
  removeItem: async (key: string) => {
    await db.kv.delete(key)
  },
}
