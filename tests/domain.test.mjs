import { factors } from '../src/config/factors.ts'
import { industries, methods } from '../src/config/methods.ts'
import { amount } from '../src/validation/input.ts'
import { calculate } from '../src/core/calculate.ts'
import { validateBook } from '../src/validation/book.ts'
import { summary } from '../src/core/summary.ts'
import { createEntry } from '../src/data/defaults.ts'
import { demoBook } from '../src/data/demo.ts'
import { directRows } from '../src/core/gases.ts'
import { csv } from '../src/reports/exports.ts'

import { test } from 'node:test'
import assert from 'node:assert/strict'

function entry(k, values = {}, overrides = {}) {
  const base = createEntry(demoBook().profile, k)
  return { ...base, title: methods[k].name, doc: 'Q1', values: { ...base.values, ...values }, ...overrides }
}
function book(...items) {
  return { ...demoBook(), items }
}
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, actual + ' ≠ ' + expected)
const tonnes = (k, v) => calculate(entry(k, v)).tonnes
test('ตัวอย่าง 7 รายการรวมก่อนปัดเศษและแยก CO₂ ชีวภาพ', () => {
  const s = summary(validateBook(demoBook()))
  assert.equal(s.active.length, 7)
  near(s.total, 73.89655046448)
  near(s.bio, (14200 * 0.11507832) / 1000)
  assert.equal(s.totals[1].tonnes, 22.42)
})
test('ยอดน้ำมันรวม 5000 ลิตรของรถ 20 คัน', () => {
  near(tonnes('road', { quantity: '5,000', count: '20' }), 12.751863696)
  near(tonnes('road', { quantity: '250', basis: 'each', count: '20' }), 12.751863696)
})
test('รถและเครื่องอยู่กับที่ใช้ค่า B7 ต่างกัน', () => {
  near(tonnes('road', { quantity: '1000' }), 2.5503727392)
  near(tonnes('generator', { quantity: '1000' }), 2.518436988)
})
test('รวมรายก๊าซได้ตรงกับค่า EF ทุกตัวที่มีค่าแยก', () => {
  for (const f of Object.values(factors))
    if (f.gases)
      near(
        Object.values(f.gases).reduce((s, v) => s + v, 0),
        f.value,
      )
})
test('ไม่คูณ GWP ซ้ำกับ R-410A', () => near(tonnes('refrigerant', { quantity: '2', factor: 'r410' }), 3.847))
test('ยอดเติมและรั่วจากใบงานซ่อมเดียวกันห้ามซ้ำ', () => {
  assert.throws(
    () =>
      validateBook(
        book(
          entry('refrigerant', { quantity: '1' }),
          entry('refrigerant', { basis: 'service', quantity: '1' }, { date: '2026-11-12' }),
        ),
      ),
    /ซ้ำ/,
  )
})
test('ยกเว้นมิเตอร์ย่อย แต่รวมการชาร์จแยกบิล', () => {
  const s = summary(
    book(...['main', 'ev', 'included'].map((meter) => entry('grid', { quantity: '1000', meter }))),
  )
  near(s.total, 0.95)
  assert.equal(s.active.length, 2)
})
test('ระบุศูนย์จริง ต่างจากยังไม่มีข้อมูล', () => {
  const zero = entry('water', { quantity: '0' }),
    missing = entry('water', {}, { status: 'missing' })
  assert.equal(calculate(zero).tonnes, 0)
  assert.equal(calculate(missing), null)
  assert.equal(summary(book(zero, missing)).issues.length, 1)
})
test('น้ำประปาคิดตามผู้ให้บริการ', () => {
  near(tonnes('water', { quantity: '1000' }), 0.7836)
  near(tonnes('water', { quantity: '1000', factor: 'pwa' }), 0.5167)
})
test('A4 แปลงรีมเป็นกิโลกรัมก่อนคูณ EF', () => near(tonnes('paper', { quantity: '200' }), (498.96 * 2.102) / 1000))
test('รถรับจ้างเลือก EF ต่อหน่วยตัน-กม. และอ้างอิงผู้ขนส่ง', () => {
  near(tonnes('freight', { factor: 'threeQuarter', quantity: '1400', km: '120' }), 11.592)
  assert.throws(() => tonnes('freight', { factor: 'supplier', ef: '1', quantity: '10', km: '200' }), /ที่มา/)
  near(tonnes('freight', { factor: 'supplier', ef: '0.2', ref: 'test', quantity: '10', km: '200' }), 0.4)
})
test('วัตถุดิบมี EF ของผู้ขาย', () => near(tonnes('purchase', { quantity: '8', ef: '100', ref: 'test' }), 0.8))
test('อะลูมิเนียม ถลุงปฐมภูมิรายก๊าซ', () => near(tonnes('pfc', { cf: '1', c2: '1' }), 17.73))
test('ปูนเม็ดและฝุ่นรายงานเพิ่ม', () => near(tonnes('clinker', { quantity: '100', dust: '2' }), 54.5))
test('กรดไนตริกใช้ฐานบริสุทธิ์และสัดส่วนการเดินระบบบำบัด', () => {
  near(
    tonnes('acid', { quantity: '100', strength: '60', eff: '80', uptime: '50', ef: '2', ref: 'test' }),
    19.08,
  )
  assert.throws(() => tonnes('acid', { quantity: '1', strength: '101' }), /100/)
})
test('เหล็ก สมดุลจาก tC หรือผลแล็บ และปฏิเสธการติดลบ', () => {
  near(tonnes('balance', { input: '4', output: '1' }), 11)
  near(tonnes('balance', { basis: 'material', input: '8', cin: '50', output: '10', cout: '10' }), 11)
  assert.throws(() => tonnes('balance', { input: '1', output: '2' }), /ขาออก/)
})
test('ป้องกันการปนกันของวิธีเฉพาะอุตสาหกรรม', () => {
  const b = book(entry('pfc', { cf: '1', c2: '0' }))
  assert.throws(() => validateBook(b), /อุตสาหกรรม/)
  b.profile.industry = industries[1]
  validateBook(b)
})
test('ระบุเหตุผลหากไม่รวมรายการ', () => {
  assert.throws(() => validateBook(book(entry('grid', {}, { status: 'excluded' }))), /เหตุผล/)
})
test('ห้ามวันที่ผิดจริงหรือนอกงวด และเอกสารซ้ำ', () => {
  const b = demoBook()
  b.items[0].date = '2026-11-31'
  assert.throws(() => validateBook(b), /วันที่/)
  b.items[0].date = '2026-10-02'
  assert.throws(() => validateBook(b), /วันที่/)
  assert.throws(
    () => validateBook(book(entry('road', { quantity: '5' }), entry('road', { quantity: '6' }))),
    /ซ้ำ/,
  )
})
test('ห้ามค่าไม่สมเหตุผล รูปแบบผิด และจำนวนนับเศษส่วน', () => {
  for (const q of ['', '-1', '1,2', '1e9', 'Infinity', 'NaN', '+5', '12,345,67', '0x80'])
    assert.throws(() => amount(q, 'จำนวน'))
  assert.throws(() => tonnes('road', { count: '1.5', quantity: '2' }))
  assert.throws(() => tonnes('road', { factor: 'grid', quantity: '2' }))
})
test('นำเข้า JSON ตรวจโครงสร้าง รุ่น และคำนวณใหม่แม้แก้ผลในไฟล์', () => {
  const b = JSON.parse(JSON.stringify(demoBook()))
  b.total = 25
  near(summary(validateBook(b)).total, 73.89655046448)
  assert.throws(() => validateBook({ ...b, version: 'old' }))
  b.items[0].values.factor = 'constructor'
  assert.throws(() => validateBook(b))
})
test('CSV ภาษาไทย ป้องกันสูตรในชื่อเอกสาร และรวมเลขที่มา', () => {
  const b = demoBook()
  b.items[0].doc = '=1+1'
  const text = csv(b)
  assert.ok(
    text.startsWith('\uFEFF') &&
      text.includes("'=1+1") &&
      text.includes('114–115') &&
      text.includes('ข้อมูลตัวอย่าง'),
  )
})
test('ตาราง Scope 1 รวมคอลัมน์ได้เท่ายอดเดิมและเว้นก๊าซที่ไม่มีข้อมูล', () => {
  const s = summary(demoBook())
  const rows = directRows(s)
  for (const row of rows)
    near(
      row.values.reduce((a, x) => a + (x ?? 0), 0),
      row.total,
    )
  assert.equal(rows[0].values[3], null)
  near(
    rows.reduce((sum, row) => sum + row.total, 0),
    s.totals[0].tonnes,
  )
})
