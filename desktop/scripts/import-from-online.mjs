// نقل البيانات من النسخة الأونلاين إلى تطبيق الدسكتوب (مرة وحدة)
// الاستخدام: node scripts/import-from-online.mjs <online api> <desktop api>
// كلمات السر من المتغيرات: ONLINE_USER ONLINE_PASS DESKTOP_USER DESKTOP_PASS
import { writeFileSync } from 'node:fs'

const [online, desktop] = process.argv.slice(2)
const j = async (r) => { const t = await r.text(); try { return JSON.parse(t) } catch { return t } }
async function login(base, username, password) {
  const r = await j(await fetch(`${base}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }) }))
  if (!r.accessToken) throw new Error(`login failed at ${base}: ${JSON.stringify(r)}`)
  return { Authorization: `Bearer ${r.accessToken}` }
}

const H1 = await login(online, process.env.ONLINE_USER, process.env.ONLINE_PASS)
const rec = await j(await fetch(`${online}/backups`, { method: 'POST', headers: H1 }))
if (!rec.id) throw new Error('online backup failed: ' + JSON.stringify(rec))
const file = Buffer.from(await (await fetch(`${online}/backups/${rec.id}/download`, { headers: H1 })).arrayBuffer())
writeFileSync('D:\\HasadData-online-backup.hsd', file)
console.log(`downloaded ${Math.round(file.length / 1024)} KB`)

const H2 = await login(desktop, process.env.DESKTOP_USER, process.env.DESKTOP_PASS)
const fd = new FormData()
fd.append('file', new Blob([file]), 'online.hsd')
const r = await fetch(`${desktop}/backups/restore-upload`, { method: 'POST', headers: H2, body: fd })
console.log('restore', r.status, JSON.stringify(await j(r)))
