// نقل الملفات المرفوعة سابقاً من مجلد uploads إلى قاعدة البيانات (مرة وحدة)
import 'dotenv/config'
import pg from 'pg'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const dir = process.env.UPLOAD_DIR ?? join(process.cwd(), 'uploads')
const client = new pg.Client({ connectionString: process.env.DATABASE_URL })
await client.connect()
const { rows } = await client.query('SELECT id, "fileName" FROM documents WHERE data IS NULL')
let moved = 0
let missing = 0
for (const r of rows) {
  const p = join(dir, r.fileName)
  if (!existsSync(p)) { missing++; continue }
  await client.query('UPDATE documents SET data = $1 WHERE id = $2', [readFileSync(p), r.id])
  moved++
}
console.log(`moved ${moved}, missing ${missing}, total ${rows.length}`)
await client.end()
