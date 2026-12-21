import assert from 'node:assert/strict'
import { test } from 'node:test'
import { VERSION } from '../src/config/factors.ts'
import { methods, industries } from '../src/config/methods.ts'
import { processes } from '../src/config/processes.ts'
import { calculate } from '../src/core/calculate.ts'
import { blank } from '../src/data/defaults.ts'
import { demoBook } from '../src/data/demo.ts'
import { csvLine, importRows, maxBytes, readDate, template } from '../src/integrations/activities.ts'
import { validateImport } from '../src/validation/book.ts'

function context(index = 0, processId = 'logistics') {
  const profile = {
    ...blank(), org: 'องค์กรทดสอบ', site: 'โรงงาน 1',
    from: '2026-01-01', to: '2026-01-31', industry: industries[index],
  }
  const book = { version: VERSION, profile, demo: false, items: [] }
  const proc = processes(profile.industry).find(x => x.id === processId)
  assert.ok(proc)
  return { book, proc }
}

// Fill the public two-line template as a spreadsheet would, keeping its Thai choice labels.
function sheet(method = 'grid', { book, proc } = context()) {
  const [header, defaults] = template(method, proc).split('\r\n')
  const base = Array.from(defaults.matchAll(/"((?:[^"]|"")*)"/g), m => m[1].replaceAll('""', '"'))
  assert.equal(base.length, methods[method].fields.length + 4)
  function line(values = {}, { date = '31/01/2569', title = 'โรงงาน 1', doc = '00012', note = '' } = {}) {
    const fields = methods[method].fields.map((f, i) => values[f.key] ?? base[3 + i])
    return csvLine([date, title, doc, ...fields, note])
  }
  const file = (...lines) => [header, ...lines, ''].join('\r\n')
  const read = (text, keep = []) => importRows(text, method, proc, book, keep)
  return { file, line, read, book, proc }
}

for (const [index, pid, method, input, expected] of [
  [0, 'truck', 'road', { quantity: '5,000', count: '20' }, 12.751863696],
  [1, 'primary', 'pfc', { cf: '1', c2: '1' }, 17.73],
  [2, 'kiln', 'clinker', { quantity: '100', dust: '2' }, 54.5],
  [3, 'nitric', 'acid', { quantity: '100', strength: '60', ef: '2', ref: 'ผลตรวจ', eff: '80', uptime: '50' }, 19.08],
  [4, 'bof', 'balance', { input: '4', output: '1' }, 11],
]) {
  test('CSV จากแบบฟอร์มและบิลค่าไฟสำหรับ' + industries[index], () => {
    const ctx = context(index, pid)
    const activity = sheet(method, ctx)
    const rows = activity.read(activity.file(activity.line(input)))
    assert.equal(rows.length, 1)
    assert.ok(Math.abs(calculate(rows[0]).tonnes - expected) < 1e-9)
    const bills = sheet('grid', ctx)
    const [bill] = bills.read(bills.file(bills.line({ quantity: '1,250.50' })), rows)
    assert.equal(calculate(bill).tonnes, 1250.5 * 0.475 / 1000)
    assert.equal(bill.date, '2026-01-31')
    assert.equal(bill.doc, '00012')
    assert.equal(bill.values.energyUnit, 'kwh')
    assert.notEqual(rows[0].id, bill.id)
    assert.deepEqual(ctx.book.items, [])
    const verified = validateImport({ ...ctx.book, items: [...rows, bill] })
    assert.equal(verified.items.length, 2)
    assert.equal(verified.demo, false)
  })
}

test('แบบฟอร์มระบุชนิดรถกับมิเตอร์ตามกระบวนการ และไม่รับวิธีข้ามอุตสาหกรรม', () => {
  const bus = sheet('road', context(0, 'bus'))
  assert.equal(bus.read(bus.file(bus.line({ quantity: '2' })))[0].values.vehicle, 'bus')
  const ev = sheet('grid', context(0, 'ev'))
  assert.equal(ev.read(ev.file(ev.line({ quantity: '3' })))[0].values.meter, 'ev')
  const invalid = sheet('clinker')
  assert.throws(() => invalid.read(invalid.file(invalid.line({ quantity: '1', dust: '0' }))), /กิจกรรม/)
})

test('วันที่ไทยและ ISO รวมวันแรกและวันสุดท้าย แต่ไม่รับวันที่ไม่มีจริงหรือนอกรอบ', () => {
  assert.equal(readDate('1/1/2569'), '2026-01-01')
  assert.equal(readDate('31-01-2026'), '2026-01-31')
  assert.equal(readDate('2026-01-31'), '2026-01-31')
  assert.equal(readDate('29/02/2567'), '2024-02-29')
  for (const bad of ['29/02/2569', '2026-02-31', '31/01/69', '15/01-2569', '12-01/2569', '']) assert.throws(() => readDate(bad))
  const { read, file, line } = sheet()
  const bill = date => line({ quantity: '1' }, { date })
  assert.equal(read(file(bill('1/1/2569'), bill('2026-01-31'))).length, 2)
  for (const outside of ['31/12/2568', '2026-02-01']) {
    assert.throws(() => read(file(bill('1/1/2569'), bill(outside))), /แถวที่ 3.*นอกรอบ/)
  }
})

test('รักษาเครื่องหมายคำพูด จุลภาค ศูนย์นำหน้าเลขบิล และบรรทัดใหม่ในช่องหมายเหตุ', () => {
  const { file, line, read } = sheet()
  const text = { title: 'มิเตอร์ "ก", อาคารสอง', doc: '000,123', note: 'ใบแรก\nใบที่สอง "ยืนยัน"' }
  const actual = read(file('', line({ quantity: '0' }, text), ''))[0]
  for (const [key, value] of Object.entries(text)) assert.equal(actual[key], value)
  assert.equal(calculate(actual).tonnes, 0)
  for (const quantity of ['', '1,23', '-1', '1e10', 'NaN', '1 kWh']) {
    assert.throws(() => read(file(line({ quantity }))), /แถวที่ 2/)
  }
})

test('รับไฟล์คั่นด้วยแท็บหรืออัฒภาค และเปลี่ยน MWh เป็น kWh เพียงครั้งเดียว', () => {
  const { file, line, read } = sheet()
  const src = file(line({ quantity: '1.25', energyUnit: 'mwh' })).replace(/^\uFEFF/, '')
  for (const delimiter of [',', ';', '\t']) {
    const [bill] = read(src.replaceAll('","', '"' + delimiter + '"'))
    assert.equal(calculate(bill).tonnes, 1250 * 0.475 / 1000)
  }
})

test('ปฏิเสธหน่วยผิด หัวตารางผิด ช่องเกิน ตัวเลือกผิด และข้อมูลในช่องที่ไม่เกี่ยวข้อง', () => {
  const { file, line, read } = sheet()
  const bill = line({ quantity: '10' })
  assert.throws(() => read(file(bill).replace('kgCO₂e/kWh', 'kgCO₂e/MWh')), /หัวตาราง/)
  assert.throws(() => read(file(bill + ',extra')), /แถวที่ 2/)
  for (const overrides of [{ energyUnit: 'kW' }, { provider: '???' }, { coverage: '50' }]) {
    assert.throws(() => read(file(line({ quantity: '7', ...overrides }))), /แถวที่ 2/)
  }
  assert.throws(() => read(file('"ช่องไม่ปิด')))
  assert.throws(() => read(file(bill + '\uFFFD')))
  assert.throws(() => read(file('', '')))
})

test('ตรวจแถวซ้ำทั้งในไฟล์และรายการเดิมก่อนเพิ่ม โดยไม่แก้ข้อมูลที่มีอยู่', () => {
  const { file, line, read, book } = sheet()
  const row = line({ quantity: '100' })
  const dupe = line({ quantity: '101' }, { title: 'โรงงาน1', date: '2026-01-31' })
  assert.throws(() => read(file(row, dupe)), /แถวที่ 3.*ซ้ำ/)
  const keep = read(file(row))
  const snapshot = structuredClone(keep)
  assert.throws(() => read(file(line({ quantity: '5' }, { doc: 'NEW' }), dupe), keep), /ซ้ำ/)
  assert.deepEqual(keep, snapshot)
  assert.deepEqual(book.items, [])
  const noDoc = quantity => line({ quantity }, { doc: '' })
  assert.throws(() => read(file(noDoc('1,250'), noDoc('1250'))), /ซ้ำ/)
  assert.throws(() => read(file(noDoc('1,250.00'), noDoc('1250'))), /ซ้ำ/)
  assert.equal(read(file(noDoc('1,250.01'), noDoc('1250'))).length, 2)
})

test('จำกัดจำนวนรวม 180 รายการและขนาดไฟล์ตามจำนวนไบต์ UTF-8', () => {
  const { file, line, read } = sheet()
  const list = Array.from({ length: 180 }, (_, i) => line({ quantity: '1' }, { doc: 'R' + i }))
  const existing = read(file(...list))
  assert.equal(existing.length, 180)
  assert.throws(() => read(file(line({ quantity: '2' })), existing), /180/)
  assert.throws(() => read(file(...list, line({ quantity: '2' }))), /180/)
  assert.throws(() => read('ก'.repeat(Math.ceil(maxBytes / 3) + 1)), /450/)
})

test('รอบตัวอย่างไม่รับบิลจริง และการนำเข้า JSON ยังคงสถานะตัวอย่าง', () => {
  const { file, line, proc } = sheet()
  const example = demoBook()
  const snapshot = structuredClone(example)
  assert.throws(() => importRows(file(line({ quantity: '50' })), 'grid', proc, example, []))
  assert.equal(validateImport(example).demo, true)
  assert.deepEqual(example, snapshot)
})

test('JSON รับปริมาณที่เป็นตัวเลข รวมศูนย์และทศนิยม โดยไม่แปลงรหัสหรือข้อมูลอ้างอิง', () => {
  const { file, line, read, book } = sheet()
  const [entry] = read(file(line({ quantity: '0' })))
  function fromJSON(values, metadata = {}) {
    const row = { ...entry, ...metadata, values: { ...entry.values, ...values } }
    return validateImport({ ...book, items: [row] }).items[0]
  }
  for (const [value, expected] of [[0, '0'], [1275.25, '1275.25'], [1e-10, '0.0000000001'], ['1,200.00', '1,200.00']]) {
    const row = fromJSON({ quantity: value })
    assert.equal(row.values.quantity, expected)
    assert.equal(row.doc, '00012')
  }
  for (const value of [-1, 1e-13, NaN, Infinity, true, null, '1,00']) {
    assert.throws(() => fromJSON({ quantity: value }))
  }
  assert.throws(() => fromJSON({ energyUnit: 1 }))
  assert.throws(() => fromJSON({ contract: 2 }))
  assert.throws(() => fromJSON({}, { doc: 12 }))
  assert.throws(() => validateImport({ ...book, items: Array(181).fill(entry) }), /180/)
})
