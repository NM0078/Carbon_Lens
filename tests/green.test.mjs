import { VERSION, factors } from '../src/config/factors.ts'
import { calculate } from '../src/core/calculate.ts'
import { validateBook } from '../src/validation/book.ts'
import { summary } from '../src/core/summary.ts'
import { createEntry } from '../src/data/defaults.ts'
import { demoBook } from '../src/data/demo.ts'
import { parseTgo } from '../src/integrations/tgo.ts'
import { csv } from '../src/reports/exports.ts'
import { fetchEF } from '../scripts/fetch-tgo.mjs'

import { test } from 'node:test'
import assert from 'node:assert/strict'
const b = demoBook()
function row(k, values, extra = {}) {
  const e = createEntry(b.profile, k)
  return { ...e, title: k, values: { ...e.values, ...values }, ...extra }
}
const book = (...items) => ({ ...b, items })
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-10, a + ' ≠ ' + b)
const grid = (data) => row('grid', { quantity: '1000', ...data })
const supply = { market: 'supplier', marketEf: '0.3', contract: 'ทดสอบเท่านั้น' }
const travel = (values) =>
  row('travel', { quantity: '140', people: '2', ef: '0.05', ref: 'ค่าทดสอบ', ...values })
test('นำเข้าร่างเก่าโดยไม่ปนหน่วย ไม่เปลี่ยนยอด และไม่เขียนทับต้นฉบับ', () => {
  const original = structuredClone(b)
  original.version = 'TH-CFO-2026.1'
  original.items.find((x) => x.method === 'grid').values = {
    meter: 'main',
    provider: 'pea',
    quantity: '47200',
  }
  const loaded = validateBook(original)
  assert.equal(loaded.version, VERSION)
  near(summary(loaded).total, 73.89655046448)
  assert.equal(summary(loaded).market, null)
  assert.equal(original.version, 'TH-CFO-2026.1')
})
test('GreenCalculus เครื่องจักรใช้ปริมาณจริงในงวดไม่คูณ 12', () => {
  const r = calculate(row('generator', { quantity: '1000' }))
  near(r.tonnes, 2.518436988)
  assert.equal(r.engine, 'generator')
})
test('ไฟฟ้า 1 MWh ได้ผลอิงพื้นที่เท่า 1000 kWh และแยกอิงสัญญา', () => {
  const m = calculate(grid({ ...supply, energyUnit: 'mwh', quantity: '1' }))
  near(m.tonnes, calculate(grid()).tonnes)
  near(m.tonnes, 0.475)
  near(m.market.tonnes, 0.3)
})
test('สัญญาบางส่วน ใช้ค่า EF สัญญาจริงกับส่วนที่เหลือ', () => {
  const x = grid({ market: 'partial', marketEf: '0.1', coverage: '60', residual: '0.5', contract: 'test' })
  near(calculate(x).market.tonnes, 0.26)
  x.values.marketEf = '0'
  near(calculate(x).market.tonnes, 0.2)
  x.values.coverage = '100'
  assert.throws(() => calculate(x), /100/)
  x.values.coverage = '20'
  x.values.residual = ''
  assert.throws(() => calculate(x), /ส่วนที่เหลือ/)
})
test('ไม่มีเอกสาร EF ห้ามแสดงยอดอิงสัญญา แต่รับศูนย์ที่มีที่มา', () => {
  assert.throws(() => calculate(grid({ ...supply, contract: '' })))
  assert.equal(calculate(grid({ ...supply, marketEf: '0' })).market.tonnes, 0)
  assert.equal(calculate(grid()).market, undefined)
})
test('กำลังความร้อนซื้อ แปลง MWh และใช้ EF แยก 2 ฐาน', () => {
  const r = calculate(row('steam', { ...supply, quantity: '2.5', energyUnit: 'mwh', ef: '0.4', ref: 'test' }))
  near(r.tonnes, 1)
  near(r.market.tonnes, 0.75)
})
test('คน-กม. และห้อง-คืน ไม่เพิ่มตัวคูณการบินอัตโนมัติ', () => {
  const f = calculate(travel({ mode: 'flight' }))
  near(f.tonnes, 0.014)
  const h = calculate(travel({ mode: 'hotel', quantity: '3', ef: '15' }))
  near(h.tonnes, 0.09)
  assert.throws(() => calculate(travel({ people: '0' })))
  assert.throws(() => calculate(travel({ mode: 'hotel', quantity: '2.5' })))
  assert.throws(() => calculate(travel({ ref: '' })))
})
test('รวม Scope 1 และ 3 เดิมเข้ากับ Scope 2 ทีละฐานโดยไม่บวกสองฐาน', () => {
  const b = book(row('generator', { quantity: '1000' }), grid(supply), travel(), grid({ meter: 'included' }))
  const s = summary(b)
  near(s.total, 2.518436988 + 0.475 + 0.014)
  near(s.totalMkt, 2.518436988 + 0.3 + 0.014)
  assert.equal(s.energy.length, 1)
  assert.match(csv(b), /scope-2-electricity.html/)
  assert.match(csv(b), /scope-3-business-travel.html/)
})
test('ถ้ายังมีบิลรอข้อมูลหรือขาด EF ไม่รวมยอดสัญญาบางส่วน', () => {
  for (const second of [grid(), row('steam', {}, { status: 'missing' })]) {
    const s = summary(book(grid(supply), second))
    assert.equal(s.totalMkt, null)
    assert.equal(s.pending.length, 1)
  }
})
test('ก๊าซชีวภาพแสดงต่างหากและยอดกิจกรรมเดิมตรงก่อนปรับ', () => {
  const s = summary(b)
  near(s.total, 73.89655046448)
  near(s.bio, (0.11507832 * 14200) / 1000)
  assert.equal(s.active.length, 7)
})
// ข้อมูลข้างล่างจำลองไว้ทดสอบโครงสร้าง ไม่ใช้เป็น EF ของหน่วยงานจริง
const fixture = {
  resCode: '00',
  resData: [
    { name: 'หัวข้อ', type: 0, units: 'kWh', volumn_total: '0' },
    { name: 'test power', type: '1', units: 'kWh', volumn_total: '0.481', code: 'TEST-E' },
    { name: 'ไม่มีค่า', type: '1', units: 'Liter', volumn_total: '' },
    { name: 'ไม่รู้หน่วย', type: '1', units: 'UNKNOWN', volumn_total: '10' },
  ],
}
test('TGO CFO เลือกเฉพาะค่าใช้งานและไม่เขียนทับค่าในแอป', () => {
  const { refs, ignored } = parseTgo(fixture)
  assert.equal(refs[0].value, 0.481)
  assert.equal(ignored, 3)
  assert.equal(factors.grid.value, 0.475)
})
test('TGO CFP อ่าน volumn กับหน่วยและเลขศูนย์จริง', () => {
  const { refs } = parseTgo({ resCode: '00', resData: [{ name: 'test', units: 'm³', volumn: 0 }] })
  assert.equal(refs[0].value, 0)
  assert.equal(refs[0].unit, 'ม³')
  assert.equal(refs[0].label, 'CFP')
})
test('ห้ามใช้ไฟล์คำขอหรือผลลัพธ์ที่ไม่สำเร็จ', () => {
  for (const data of [
    { ...fixture, reqToken: 'fake' },
    { resCode: '01' },
    { resCode: '00', resData: [] },
    {},
  ])
    assert.throws(() => parseTgo(data))
})
test('จำลอง TGO API ตรวจปลายทาง พารามิเตอร์ และการตัดข้อมูลลับ', async () => {
  let requested = false
  const output = await fetchEF('CFO', 'mock-partner-01', async (url, opts) => {
    requested = true
    assert.equal(url, 'https://thaicarbonlabel.tgo.or.th/gateway/')
    assert.equal(opts.redirect, 'error')
    assert.equal(opts.method, 'POST')
    assert.deepEqual(JSON.parse(opts.body), { reqMod: 'EF', reqToken: 'mock-partner-01', reqLabel: 'CFO' })
    return Response.json({ ...fixture, internal: 'mock-partner-01' })
  })
  assert.ok(requested)
  assert.equal(parseTgo(output).refs.length, 1)
  assert.ok(!JSON.stringify(output).includes('mock-partner-01'))
})
test('ไม่มีสิทธิ์ต้องไม่ส่งคำขอและไม่บันทึกผลล้มเหลว', async () => {
  let calls = 0
  const stub = async () => {
    calls++
    return Response.json({ resCode: '01' })
  }
  await assert.rejects(fetchEF('CFO', '', stub))
  assert.equal(calls, 0)
  await assert.rejects(fetchEF('CFO', 'mock-token', stub), /Token/)
  assert.equal(calls, 1)
})
