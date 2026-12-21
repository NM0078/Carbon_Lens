import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { storage } from '../local/storage.mjs'
import { catalogue, fromReport } from '../server/catalogue.mjs'
import { eligible, matchProjects, options, planNumbers } from '../src/core/matching.ts'
import { applyFile } from '../scripts/reviewed-offers.mjs'
const now = Date.parse('2026-12-18T04:00:00Z')
const a = {
  standard: 'Standard T-VER',
  reg: '456',
  seq: 1,
  series: 'TEST-A',
  lot: 'fake-A',
  first_no: 1,
  last_no: 80,
  vintage: 2025,
  balance: 71,
  status: 'active',
  verified_at: '2026-12-18T03:58:00Z',
  registry_ref: 'test only',
  seller: 'ตัวอย่าง ก',
  units: 50,
  satang: 12000,
  confirmed_at: '2026-12-18T03:50:00Z',
  expires_at: '2026-12-20T04:00:00Z',
  evidence: 'test only',
  reviewed_by: 'test',
  enabled: true,
}
const b = {
  ...a,
  reg: '622',
  series: 'TEST-B',
  lot: 'fake-B',
  seller: 'ตัวอย่าง ข',
  units: 40,
  satang: 15000,
  vintage: 2026,
}
const params = { target: '73.89655046448' }
function fixture(t) {
  const temp = mkdtempSync(join(tmpdir(), 'cl-match-'))
  const { sql } = storage(temp)
  t.after(() => {
    sql.close()
    rmSync(temp, { recursive: true, force: true })
  })
  return {
    sql,
    read: (when = now) => catalogue(async (q) => sql.prepare(q).all(), when),
    load: (...items) => applyFile(sql, { mode: 'operator-reviewed', items }, now, true),
  }
}
test('project identity, reporting rounds and plots never imply a live balance', async (t) => {
  const { read, sql } = fixture(t)
  const rows = await read()
  assert.equal(rows.length, 15)
  assert.equal(rows.filter((x) => x.rounds.length).length, 8)
  assert.equal(rows.filter(eligible).length, 5)
  assert.equal(rows.find((x) => x.reg === '456').id, '530')
  assert.equal(rows.find((x) => x.reg === '456').areas[0].rai, 3361.15)
  assert.equal(sql.prepare('SELECT count(*) AS n FROM credit_rounds').get().n, 13)
  assert.equal(sql.prepare('SELECT count(*) AS n FROM credit_areas').get().n, 11)
  const plan = matchProjects(rows, params, 'เลย')
  assert.equal(plan.candidates[0].id, '530')
  assert.equal(plan.need, 74)
  assert.equal(plan.hasOffer, false)
  assert.equal(plan.combined, null)
  assert.equal(plan.candidates[0].available, null)
  assert.equal(plan.candidates[0].single, null)
  assert.equal(
    matchProjects(rows, { ...params, type: 'สวนยางพารา', province: 'เลย' }, '').candidates.length,
    1,
  )
  assert.equal(matchProjects(rows, { ...params, province: 'บึงกาฬ' }, '').candidates.length, 0)
  assert.equal(matchProjects(rows, { ...params, type: 'ก๊าซชีวภาพ' }, '').candidates.length, 0)
})
test('sort, combine, constrain price and vintage, leave shortfall', async (t) => {
  const { load, read } = fixture(t)
  load(a, b)
  const rows = await read()
  const first = matchProjects(rows, params, 'ระยอง')
  assert.equal(first.hasOffer, true)
  assert.equal(first.candidates[0].id, '530')
  assert.equal(first.combined.cost, 960000)
  assert.deepEqual(
    first.combined.lines.map((i) => i.take),
    [50, 24],
  )
  assert.equal(first.combined.left, 0)
  const limited = matchProjects(rows, { ...params, budget: '9,599.99' }, '').combined
  assert.equal(limited.left, 1)
  assert.equal(limited.cost, 945000)
  assert.equal(matchProjects(rows, { ...params, vintage: '2025' }, '').combined.left, 24)
  assert.equal(matchProjects(rows, { ...params, vintage: '2024' }, '').hasOffer, false)
  assert.equal(matchProjects(rows, { ...params, type: 'พลังงานแสงอาทิตย์' }, '').combined.left, 34)
  assert.equal(matchProjects(rows, { ...params, budget: '0' }, '').combined.allocated, 0)
  assert.equal(matchProjects(rows, { target: '100' }, '').combined.left, 10)
})
test('refuse stale, expired, unreviewed, revoked, held or excess supply', async (t) => {
  const { load, read, sql } = fixture(t)
  for (const change of [
    { expires_at: '2026-12-18T04:00:00Z' },
    { units: 72 },
    { status: 'held' },
    { confirmed_at: '2026-12-18T04:01:00Z' },
    { reviewed_by: '' },
  ])
    assert.throws(() => load({ ...a, ...change }))
  load(a)
  assert.equal(matchProjects(await read(now + 86400000), params, '').hasOffer, false)
  sql.exec('UPDATE credit_lots SET balance=10')
  assert.equal(matchProjects(await read(), params, '').hasOffer, false)
  load({ ...a, enabled: false, status: 'retired', balance: 0 })
  assert.equal(matchProjects(await read(), params, '').hasOffer, false)
  assert.throws(() => load(a))
})
test('reject overlaps, wrong vintage, missing proof, excess issuance and roll back batch', async (t) => {
  const { load, read, sql } = fixture(t)
  for (const change of [
    { lot: 'copy', first_no: 70, last_no: 165 },
    { reg: '143' },
    { vintage: 2023 },
    { last_no: 16164 },
    { reg: '639' },
  ])
    assert.throws(() => load(a, { ...a, ...change, lot: 'other' }))
  assert.equal(sql.prepare('SELECT COUNT(*) n FROM credit_lots').get().n, 0)
  applyFile(sql, { mode: 'operator-reviewed', items: [a] }, now)
  assert.equal(matchProjects(await read(), params, '').hasOffer, false)
  load(a, { ...a, lot: 'next', first_no: 81, last_no: 160 })
  assert.equal(matchProjects(await read(), params, '').candidates[0].single.left, 0)
})
test('integer planning, safe numeric input, mismatched target rejected', () => {
  for (const [target, n] of [
    ['1', 1],
    ['36.948275', 37],
    ['0.000000000001', 1],
    ['1,234.000000000001', 1235],
  ])
    assert.equal(planNumbers(options({ target })).need, n)
  for (const target of ['0', '1e6', '-1', '1,23', '1000000000001', '1.1234567890123'])
    assert.throws(() => planNumbers(options({ target })))
  const latest = { rev: 2, total: 10, profile: '{"province":"เลย"}' }
  assert.throws(() => fromReport([], params, latest))
  assert.throws(() => fromReport([], { target: '1' }, { ...latest, total: null }))
  assert.throws(() => fromReport([], { target: '1', budget: '1.234' }, latest))
})
