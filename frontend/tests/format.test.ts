import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cleanParams, fmtDate, fmtSize, ID_RULE, PHONE_RULE } from '../src/core/utils/format.ts'

test('fmtDate', () => {
  assert.equal(fmtDate('2024-03-09'), '2024/03/09')
  assert.equal(fmtDate(null), '—')
})

test('fmtSize', () => {
  assert.equal(fmtSize(500), '500 B')
  assert.equal(fmtSize(2048), '2 KB')
  assert.equal(fmtSize(5 * 1024 * 1024), '5.0 MB')
})

test('cleanParams drops empty filters', () => {
  assert.deepEqual(cleanParams({ a: 1, b: '', c: null, d: undefined, e: 0, f: false }), { a: 1, e: 0, f: false })
})

test('ID and phone rules match the server', () => {
  assert.ok(ID_RULE.pattern.test('123456789'))
  assert.ok(!ID_RULE.pattern.test('12345678'))
  assert.ok(!ID_RULE.pattern.test('12345678a'))
  assert.ok(PHONE_RULE.pattern.test('0599-123 456'))
  assert.ok(!PHONE_RULE.pattern.test('abc'))
})
