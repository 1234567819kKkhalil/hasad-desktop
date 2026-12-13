// تجهيز ملفات التطبيق: السيرفر المجمّع + الواجهة المبنية + ملفات قاعدة البيانات
import { build } from 'esbuild'
import { cpSync, mkdirSync, rmSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const backend = join(root, '..', 'backend')
const frontend = join(root, '..', 'frontend')
const out = join(root, 'app')

rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })

if (!existsSync(join(backend, 'dist', 'desktop.js'))) throw new Error('build backend first (npx nest build)')
if (!existsSync(join(frontend, 'dist', 'index.html'))) throw new Error('build frontend first (npx vite build)')

await build({
  entryPoints: [join(backend, 'dist', 'desktop.js')],
  outfile: join(out, 'server.mjs'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  keepNames: true,
  banner: { js: "import { createRequire as __hsdCreateRequire } from 'node:module'; const require = __hsdCreateRequire(import.meta.url);" },
  external: [
    'pg', 'pg-native', '@prisma/*', 'puppeteer-core', 'exceljs', 'swagger-ui-dist', '@sparticuz/chromium',
    '@nestjs/microservices', '@nestjs/microservices/*', '@nestjs/websockets', '@nestjs/websockets/*',
    'class-transformer/storage', '@fastify/*', 'cache-manager',
    // لازم تكون نسخة وحدة مشتركة، عشان PartialType يورث قواعد التحقق (وإلا التعديلات بتنمسح)
    'class-validator', 'class-transformer', 'class-transformer/*',
  ],
  logLevel: 'warning',
})

cpSync(join(frontend, 'dist'), join(out, 'web'), { recursive: true })
// مفتاح النسخ الاحتياطي نفسه تبع النظام (عشان النسخ القديمة والأونلاين تنقرأ)
const envText = readFileSync(join(backend, '.env'), 'utf8')
const backupKey = /^BACKUP_KEY=("?)(.*)\1\s*$/m.exec(envText)?.[2]
if (!backupKey) throw new Error('BACKUP_KEY missing in backend/.env')
writeFileSync(join(out, 'defaults.json'), JSON.stringify({ backupKey }))
cpSync(join(backend, 'prisma', 'migrations'), join(out, 'migrations'), { recursive: true })
// بيانات المؤسسة الحالية: بتنحط تلقائياً أول ما ينفتح البرنامج
const seed = process.env.HASAD_SEED ?? 'D:\\HasadData-online-backup.hsd'
if (existsSync(seed)) cpSync(seed, join(out, 'seed.hsd'))
console.log('app prepared', existsSync(seed) ? '(with seed data)' : '(empty)')
