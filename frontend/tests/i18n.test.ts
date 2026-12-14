// فحص الترجمات: العربي والإنجليزي فيهم نفس المفاتيح، وكل مفتاح مستخدم بالكود موجود
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import ar from '../src/app/i18n/ar.ts'
import en from '../src/app/i18n/en.ts'

type Tree = { [k: string]: string | Tree }
const keys = (o: Tree, p = ''): string[] =>
  Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? keys(v, `${p}${k}.`) : [`${p}${k}`]))
const has = (o: Tree, key: string) => {
  let cur: unknown = o
  for (const part of key.split('.')) {
    if (!cur || typeof cur !== 'object' || !(part in cur)) return false
    cur = (cur as Tree)[part]
  }
  return true
}

test('Arabic and English have exactly the same keys', () => {
  const a = new Set(keys(ar as Tree))
  const e = new Set(keys(en as Tree))
  assert.deepEqual([...a].filter((k) => !e.has(k)), [], 'missing in English')
  assert.deepEqual([...e].filter((k) => !a.has(k)), [], 'missing in Arabic')
})

test('no empty translations', () => {
  for (const [name, dict] of [['ar', ar], ['en', en]] as const)
    for (const k of keys(dict as Tree)) {
      const v = k.split('.').reduce<unknown>((o, p) => (o as Tree)[p], dict)
      assert.ok(String(v).trim().length > 0, `${name}: ${k} is empty`)
    }
})

test('every fixed key used in the code exists', () => {
  const files: string[] = []
  const walk = (d: string) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f)
      if (statSync(p).isDirectory()) walk(p)
      else if (/\.tsx?$/.test(f) && !p.includes('i18n')) files.push(p)
    }
  }
  walk(join(import.meta.dirname, '..', 'src'))
  const missing: string[] = []
  for (const f of files) {
    const src = readFileSync(f, 'utf8')
    for (const m of src.matchAll(/\bt\(\s*'([a-zA-Z0-9_]+\.[a-zA-Z0-9_.]+)'/g))
      if (!has(ar as Tree, m[1])) missing.push(`${m[1]}  (${f.split(/[\\/]src[\\/]/)[1]})`)
  }
  assert.deepEqual(missing, [])
})
