// تشغيل الملف المجمّع محلياً للتأكد قبل الرفع
import 'dotenv/config'
import { createServer } from 'node:http'
const { default: handler } = await import('../api/server.mjs')
createServer((req, res) => handler(req, res)).listen(3999, () => console.log('bundle on 3999'))
