// نقل كل البيانات من قاعدة الجهاز إلى النسخة الأونلاين عبر الـ API
// الاستخدام: node scripts/migrate-to-cloud.mjs https://hasad-system.vercel.app/api/v1
import 'dotenv/config'
import pg from 'pg'
import { createCipheriv, createHash, randomBytes } from 'node:crypto'
import { gzipSync } from 'node:zlib'

const base = process.argv[2]
if (!base) throw new Error('usage: migrate-to-cloud.mjs <api base>')

const db = new pg.Client({ connectionString: process.env.DATABASE_URL })
await db.connect()
const q = async (sql) => (await db.query(sql)).rows

const tables = {
  users: 'users', benefitTypes: 'benefit_types', donors: 'donors', martyrs: 'martyrs', wives: 'wives',
  children: 'children', benefits: 'benefits', auditLogs: 'audit_logs',
}
const dump = {}
for (const [k, t] of Object.entries(tables)) dump[k] = await q(`SELECT * FROM ${t}`)
// الأوراق بتنرفع لحالها بعدين (كل ملف بطلب)، عشان حد حجم الطلب أونلاين
dump.documents = []
const docs = await q('SELECT id, "martyrId", kind, "ownerId", "originalName", "mimeType", data, "deletedAt" FROM documents WHERE data IS NOT NULL')

const key = createHash('sha256').update(process.env.BACKUP_KEY).digest()
const iv = randomBytes(12)
const cipher = createCipheriv('aes-256-gcm', key, iv)
const plain = gzipSync(Buffer.from(JSON.stringify({ app: 'hasad', version: 2, createdAt: new Date().toISOString(), db: dump, files: {} })))
const enc = Buffer.concat([cipher.update(plain), cipher.final()])
const file = Buffer.concat([Buffer.from('HSD1'), iv, cipher.getAuthTag(), enc])
console.log(`payload ${Math.round(file.length / 1024)} KB, docs ${docs.length}`)

const j = async (r) => { const t = await r.text(); try { return JSON.parse(t) } catch { return t } }
const login = await j(await fetch(`${base}/auth/login`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ username: process.env.ADMIN_USERNAME, password: process.env.ADMIN_PASSWORD }),
}))
if (!login.accessToken) throw new Error('login failed: ' + JSON.stringify(login))
let H = { Authorization: `Bearer ${login.accessToken}` }

const fd = new FormData()
fd.append('file', new Blob([file]), 'migration.hsd')
const r = await fetch(`${base}/backups/restore-upload`, { method: 'POST', headers: H, body: fd })
console.log('restore', r.status, JSON.stringify(await j(r)))
if (!r.ok) process.exit(1)

// بعد الاسترجاع المستخدمين تغيّروا: دخول من جديد
const login2 = await j(await fetch(`${base}/auth/login`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ username: process.env.ADMIN_USERNAME, password: process.env.ADMIN_PASSWORD }),
}))
if (login2.accessToken) H = { Authorization: `Bearer ${login2.accessToken}` }
else console.log('note: admin password differs after restore; using old token')

let ok = 0
for (const d of docs) {
  const f = new FormData()
  f.append('file', new Blob([d.data], { type: d.mimeType }), d.originalName)
  f.append('kind', d.kind)
  f.append('id', d.id)
  if (d.ownerId) f.append('ownerId', d.ownerId)
  const u = await fetch(`${base}/martyrs/${d.martyrId}/documents`, { method: 'POST', headers: H, body: f })
  if (u.ok) ok++
  else console.log('doc failed', d.id, u.status, JSON.stringify(await j(u)))
  if (d.deletedAt && u.ok) await fetch(`${base}/documents/${d.id}`, { method: 'DELETE', headers: H })
}
console.log(`documents uploaded ${ok}/${docs.length}`)
await db.end()
