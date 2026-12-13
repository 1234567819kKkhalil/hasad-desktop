// تطبيق حصاد للدسكتوب: كل شيء على الجهاز، بدون إنترنت
import { app, BrowserWindow, dialog, Menu, shell } from 'electron'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, accessSync, appendFileSync, constants } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { randomBytes } from 'node:crypto'
import net from 'node:net'
import { registerHooks } from 'node:module'
import { cpSync, statfsSync } from 'node:fs'

const here = dirname(fileURLToPath(import.meta.url))
const appDir = join(here, 'app')

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) app.quit()

/**
 * مكان البيانات: مجلد ثابت برّا مجلد البرنامج، عشان إلغاء التثبيت أو التحديث ما يمسح البيانات.
 * على قرص D إذا موجود، وإلا بمجلد المستخدم.
 */
function dataDir() {
  if (process.env.HASAD_DATA) return process.env.HASAD_DATA
  // مسارات بحروف إنجليزية فقط (Postgres ما بيقبل غيرها، واسم المستخدم ممكن يكون عربي)
  const candidates = ['D:\\HasadData', 'E:\\HasadData', 'F:\\HasadData', join(process.env.ProgramData ?? 'C:\\ProgramData', 'Hasad')]
  // إذا في بيانات موجودة من قبل على أي قرص، بنكمّل عليها
  for (const dir of candidates) if (existsSync(join(dir, 'db', 'PG_VERSION'))) return dir
  const MIN_FREE = 1024 * 1024 * 1024 // 1 GB على الأقل
  const usable = []
  for (const dir of candidates) {
    try {
      mkdirSync(dir, { recursive: true })
      accessSync(dir, constants.W_OK)
      const s = statfsSync(dir)
      usable.push({ dir, free: s.bavail * s.bsize })
    } catch {
      /* drive missing or read-only */
    }
  }
  const roomy = usable.find((u) => u.free >= MIN_FREE)
  if (roomy) return roomy.dir
  // ما في قرص فيه 1 GB: بنختار الأوسع
  usable.sort((a, b) => b.free - a.free)
  return usable[0]?.dir ?? candidates[candidates.length - 1]
}

function freePort(preferred) {
  return new Promise((resolve) => {
    const s = net.createServer()
    s.once('error', () => {
      const s2 = net.createServer()
      s2.listen(0, '127.0.0.1', () => {
        const p = s2.address().port
        s2.close(() => resolve(p))
      })
    })
    s.listen(preferred, '127.0.0.1', () => s.close(() => resolve(preferred)))
  })
}

function loadConfig(dir) {
  const file = join(dir, 'config.json')
  let cfg = {}
  try {
    cfg = JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    /* first run */
  }
  let changed = false
  if (!cfg.jwtSecret) {
    cfg.jwtSecret = randomBytes(48).toString('hex')
    changed = true
  }
  if (!cfg.dbPassword) {
    cfg.dbPassword = randomBytes(18).toString('hex')
    changed = true
  }
  if (changed) writeFileSync(file, JSON.stringify(cfg, null, 2))
  return cfg
}

let pgServer = null
let logFile = null
function log(...args) {
  const line = `[${new Date().toISOString()}] ${args.map((a) => (a instanceof Error ? a.stack : typeof a === 'string' ? a : JSON.stringify(a))).join(' ')}\n`
  try {
    if (logFile) appendFileSync(logFile, line)
  } catch {
    /* ignore */
  }
}
const origError = console.error
console.error = (...a) => {
  log('ERROR', ...a)
  origError(...a)
}

const isAscii = (p) => /^[\x20-\x7e]*$/.test(p)

/**
 * Postgres ما بيشتغل من مسار فيه حروف عربية (مثلاً مجلد "حصاد").
 * إذا البرنامج مثبّت بمسار هيك، بننسخ محرك قاعدة البيانات مرة وحدة لمجلد بحروف إنجليزية.
 */
function ensureAsciiPostgres(dir) {
  const pkgDir = join(here, 'node_modules', '@embedded-postgres', 'windows-x64')
  if (isAscii(pkgDir)) return
  const target = join(dir, 'engine')
  const marker = join(target, 'version.txt')
  const version = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8')).version
  if (!existsSync(marker) || readFileSync(marker, 'utf8') !== version) {
    log('copying postgres engine to', target)
    rmSync(target, { recursive: true, force: true })
    // نسخة كاملة من الحزمة (الملفات التشغيلية + السكربتات المساعدة)
    cpSync(pkgDir, target, { recursive: true })
    writeFileSync(marker, version)
  }
  const shimUrl = pathToFileURL(join(target, 'dist', 'index.js')).href
  registerHooks({
    resolve(specifier, context, next) {
      if (specifier === '@embedded-postgres/windows-x64') return { url: shimUrl, shortCircuit: true }
      return next(specifier, context)
    },
  })
}

async function startDatabase(dir, cfg) {
  ensureAsciiPostgres(dir)
  const { default: EmbeddedPostgres } = await import('embedded-postgres')
  const dbDir = join(dir, 'db')
  const port = await freePort(54329)
  pgServer = new EmbeddedPostgres({
    databaseDir: dbDir,
    user: 'hasad',
    password: cfg.dbPassword,
    port,
    persistent: true,
    initdbFlags: ['--encoding=UTF8', '--locale=C'],
    onLog: () => {},
    onError: (e) => console.error('[postgres]', e),
  })
  if (!existsSync(join(dbDir, 'PG_VERSION'))) await pgServer.initialise()
  try {
    await pgServer.start()
  } catch {
    // إذا الجهاز انطفى فجأة بيضل ملف قفل قديم
    rmSync(join(dbDir, 'postmaster.pid'), { force: true })
    await pgServer.start()
  }
  const client = pgServer.getPgClient()
  await client.connect()
  const exists = await client.query("SELECT 1 FROM pg_database WHERE datname = 'hasad'")
  if (!exists.rowCount) await client.query("CREATE DATABASE hasad ENCODING 'UTF8' LC_COLLATE 'C' LC_CTYPE 'C' TEMPLATE template0")
  await client.end()
  return `postgresql://hasad:${cfg.dbPassword}@127.0.0.1:${port}/hasad`
}

/** تطبيق ترحيلات قاعدة البيانات (نفس ملفات Prisma) مرة وحدة لكل ترحيل */
async function migrate(url) {
  const { default: pg } = await import('pg')
  const client = new pg.Client({ connectionString: url })
  await client.connect()
  await client.query('CREATE TABLE IF NOT EXISTS _hasad_migrations (name text PRIMARY KEY, applied_at timestamptz DEFAULT now())')
  const done = new Set((await client.query('SELECT name FROM _hasad_migrations')).rows.map((r) => r.name))
  const dir = join(appDir, 'migrations')
  for (const name of readdirSync(dir).filter((n) => existsSync(join(dir, n, 'migration.sql'))).sort()) {
    if (done.has(name)) continue
    const sql = readFileSync(join(dir, name, 'migration.sql'), 'utf8')
    await client.query('BEGIN')
    try {
      await client.query(sql)
      await client.query('INSERT INTO _hasad_migrations(name) VALUES ($1)', [name])
      await client.query('COMMIT')
    } catch (e) {
      await client.query('ROLLBACK')
      throw e
    }
  }
  await client.end()
}

/** أول تشغيل: بنحط بيانات المؤسسة (نسخة مرفقة مع البرنامج) بقاعدة البيانات الجديدة */
async function importSeedOnce(dir, cfg, port) {
  const seed = join(appDir, 'seed.hsd')
  if (cfg.seeded || !existsSync(seed)) return
  const base = `http://127.0.0.1:${port}/api/v1`
  try {
    const login = await fetch(`${base}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'Hasad@2026' }),
    }).then((r) => r.json())
    if (login.accessToken) {
      const fd = new FormData()
      fd.append('file', new Blob([readFileSync(seed)]), 'seed.hsd')
      const r = await fetch(`${base}/backups/restore-upload`, { method: 'POST', headers: { Authorization: `Bearer ${login.accessToken}` }, body: fd })
      log('seed import', r.status)
      if (!r.ok) return
    }
    cfg.seeded = true
    writeFileSync(join(dir, 'config.json'), JSON.stringify(cfg, null, 2))
  } catch (e) {
    console.error('seed import failed', e)
  }
}

const SPLASH = `data:text/html;charset=utf-8,${encodeURIComponent(`<!doctype html><html dir="rtl"><body style="margin:0;height:100vh;display:grid;place-items:center;background:linear-gradient(150deg,#0b2f30,#0f3d3e 45%,#1e5f5b);color:#fff;font-family:Segoe UI,Tahoma,sans-serif">
<div style="text-align:center"><div style="font-size:42px;font-weight:800;letter-spacing:1px">حصاد</div>
<div style="color:#e2c48d;margin-top:8px">جاري تشغيل النظام…</div></div></body></html>`)}`

async function boot() {
  Menu.setApplicationMenu(null)
  const win = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1000,
    minHeight: 640,
    show: true,
    backgroundColor: '#0f3d3e',
    title: 'حصاد',
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, sandbox: true },
  })
  win.loadURL(SPLASH)
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://127.0.0.1')) return { action: 'allow' }
    if (url.startsWith('blob:')) return { action: 'allow' }
    void shell.openExternal(url)
    return { action: 'deny' }
  })

  try {
    const dir = dataDir()
    for (const d of ['', 'backups', 'uploads']) mkdirSync(join(dir, d), { recursive: true })
    logFile = join(dir, 'hasad.log')
    log('starting, data dir', dir)
    const cfg = loadConfig(dir)
    const dbUrl = await startDatabase(dir, cfg)
    log('database ready')
    await migrate(dbUrl)
    log('migrations done')

    Object.assign(process.env, {
      HASAD_DESKTOP: '1',
      DATABASE_URL: dbUrl,
      JWT_SECRET: cfg.jwtSecret,
      JWT_EXPIRES: '30d',
      // نفس مفتاح النسخ الاحتياطي للنسخة الأونلاين عشان النسخ تنقرأ بين الاثنين
      BACKUP_KEY: JSON.parse(readFileSync(join(appDir, 'defaults.json'), 'utf8')).backupKey,
      ADMIN_USERNAME: 'admin',
      ADMIN_PASSWORD: 'Hasad@2026',
      BACKUP_DIR: join(dir, 'backups'),
      UPLOAD_DIR: join(dir, 'uploads'),
      WEB_DIST: join(appDir, 'web'),
    })
    const port = await freePort(37321)
    process.env.CORS_ORIGINS = `http://127.0.0.1:${port}`
    const { startServer } = await import(pathToFileURL(join(appDir, 'server.mjs')).href)
    await startServer(port)
    log('server ready on', port)
    await importSeedOnce(dir, cfg, port)
    // كل مرة بيفتح البرنامج: بنمسح الذاكرة المؤقتة للواجهة عشان ما تضل نسخة قديمة بعد التحديث
    try {
      await win.webContents.session.clearStorageData({ storages: ['serviceworkers', 'cachestorage'] })
      await win.webContents.session.clearCache()
    } catch (e) {
      log('cache clear failed', String(e))
    }
    await win.loadURL(`http://127.0.0.1:${port}/`)
  } catch (e) {
    console.error(e)
    dialog.showErrorBox('حصاد', `تعذّر تشغيل النظام:\n${e?.message ?? e}`)
    app.quit()
  }
}

app.on('second-instance', () => {
  const w = BrowserWindow.getAllWindows()[0]
  if (w) {
    if (w.isMinimized()) w.restore()
    w.focus()
  }
})

app.whenReady().then(() => {
  // نسخة ثانية من البرنامج مفتوحة: بنكتفي بإظهار الأولى
  if (gotLock) return boot()
})

let stopping = false
app.on('before-quit', async (e) => {
  if (stopping || !pgServer) return
  e.preventDefault()
  stopping = true
  try {
    await pgServer.stop()
  } catch {
    /* ignore */
  }
  app.quit()
})

app.on('window-all-closed', () => {
  log('all windows closed')
  app.quit()
})
app.on('render-process-gone', (_e, _wc, details) => log('renderer gone', details))
