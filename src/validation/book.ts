// ตรวจทั้งรอบก่อนบันทึกหรือนำเข้า รวมถึงการแปลงร่างรุ่นเดิม
import { VERSION } from '../config/factors.ts'
import { methods } from '../config/methods.ts'
import { statusNames, qualityNames } from '../models/types.ts'
import type { Book } from '../models/types.ts'
import { industryMethods } from '../core/status.ts'
import { check, validDate, validText, validateProfile } from './input.ts'
import { calculate } from '../core/calculate.ts'

// A spreadsheet may export quantities as JSON numbers. Only quantity fields can be converted.
// IDs, choices, references and other text retain their original types and are validated below.
export function validateImport(report: Book) {
  check(Array.isArray(report?.items), 'กรุณาเลือกไฟล์รายงาน JSON ที่ส่งออกจาก CarbonLens')
  check(report.items.length <= 180, 'แต่ละรอบบันทึกได้ไม่เกิน 180 กิจกรรม')
  const numeric = new Intl.NumberFormat('en-US', { useGrouping: false, maximumFractionDigits: 12 })
  const items = report.items.map((e, index) => {
    if (!e?.values || Array.isArray(e.values) || typeof e.values !== 'object' ||
        typeof e.method !== 'string' || !Object.hasOwn(methods, e.method)) return e
    const values = { ...e.values }
    for (const field of methods[e.method].fields) {
      const value: unknown = values[field.key]
      if (field.text || field.choices || typeof value !== 'number') continue
      const decimal = numeric.format(value)
      check(Number.isFinite(value) && value >= 0 && Number(decimal) === value,
        'กิจกรรมที่ ' + (index + 1) + ' กรุณากรอก' + field.title + ' ตั้งแต่ 0 ขึ้นไป ทศนิยมไม่เกิน 12 ตำแหน่ง')
      values[field.key] = decimal
    }
    return { ...e, values }
  })
  return validateBook({ ...report, items })
}

export function validateBook(b: Book) {
  // แปลงร่างรุ่นเดิมเฉพาะบิลไฟฟ้า ซึ่งเดิมรับ kWh และยังไม่มีข้อมูลสัญญา
  if (b?.version === 'TH-CFO-2026.1' && Array.isArray(b.items) && b.items.length <= 2500) {
    b = {
      ...b,
      version: VERSION,
      items: b.items.map((e) =>
        e?.method !== 'grid'
          ? e
          : {
              ...e,
              values: {
                ...e.values,
                energyUnit: 'kwh',
                market: 'none',
                marketEf: '',
                coverage: '',
                residual: '',
                contract: '',
              },
            },
      ),
    }
  }
  check(
    b?.version === VERSION && typeof b.demo === 'boolean' && Array.isArray(b.items) && b.items.length <= 2500,
    'ตรวจสอบว่าเป็นไฟล์รายงานของ CarbonLens รุ่นที่รองรับ และมีไม่เกิน 2,500 รายการ',
  )
  // Older records did not store a grid series. Keep the original default for those rows.
  b={...b,items:b.items.map(e=>e?.method==='grid' && e.values && !Array.isArray(e.values) && typeof e.values==='object' && !Object.hasOwn(e.values,'gridRef') ? {...e,values:{...e.values,gridRef:'grid'}}:e)}
  validateProfile(b.profile)
  const ids = new Set<string>(),
    docs = new Set<string>()
  const clean = (s: string) => s.toLowerCase().replace(/\s/g, '')
  for (const [index, e] of b.items.entries()) {
    const row = 'กิจกรรมที่ ' + (index + 1) + ' '
    check(e && industryMethods(b.profile.industry).includes(e.method), row + 'ไม่ตรงกับอุตสาหกรรมที่เลือก')
    check(
      [e.id, e.title, e.date, e.doc, e.note].every(validText) &&
        e.title.trim() &&
        e.id &&
        typeof e.quality === 'string' &&
        Object.hasOwn(qualityNames, e.quality),
      row + 'ตรวจสอบชื่อรายการและข้อมูลอ้างอิงของกิจกรรม',
    )
    check(typeof e.status === 'string' && Object.hasOwn(statusNames, e.status), row + 'เลือกสถานะของกิจกรรมอีกครั้ง')
    check(
      e.values &&
        typeof e.values === 'object' &&
        !Array.isArray(e.values) &&
        Object.values(e.values).every(validText),
      row + 'ข้อมูลกิจกรรมไม่ถูกต้อง',
    )
    check(!ids.has(e.id), row + 'พบรหัสกิจกรรมซ้ำกันในรอบนี้')
    ids.add(e.id)
    check(
      validDate(e.date) && e.date >= b.profile.from && e.date <= b.profile.to,
      row + 'วันที่ของรายการ “' + e.title + '” ต้องอยู่ในรอบประเมิน',
    )
    if (e.status === 'excluded' || e.status === 'none') check(e.note.trim(), row + 'ระบุเหตุผลที่ไม่รวมกิจกรรมนี้ในผลคำนวณ')
    for (const f of methods[e.method].fields) {
      const v = e.values[f.key]
      check(validText(v) && (!f.choices || Object.hasOwn(f.choices, v)), row + 'ตรวจสอบข้อมูลกิจกรรมในไฟล์')
    }
    let result
    try {
      result = calculate(e)
    } catch (error) {
      if (error instanceof TypeError || !(error instanceof Error)) throw error
      throw Error(row + error.message)
    }
    if (result && e.doc.trim()) {
      const key = JSON.stringify([
        e.method,
        clean(e.doc),
        clean(e.title),
        e.method === 'refrigerant' ? '' : e.date,
      ])
      check(
        !docs.has(key),
        row + 'พบรายการซ้ำจากเอกสารเดียวกัน หากเป็นคนละกิจกรรม ให้ระบุชื่อเครื่องหรือเลขบรรทัดในชื่อรายการ',
      )
      docs.add(key)
    }
  }
  // เก็บเฉพาะข้อมูลที่แบบฟอร์มรองรับ ป้องกันการแนบผลคำนวณหรือเจ้าของที่ปลอมมาในไฟล์
  const { org, site, province, industry, from, to, boundary, owner, coverage } = b.profile
  return {
    version: b.version,
    demo: b.demo,
    profile: { org, site, province, industry, from, to, boundary, owner, coverage },
    items: b.items.map(({ id, method, title, date, doc, quality, status, note, values }) => ({
      id,
      method,
      title,
      date,
      doc,
      quality,
      status,
      note,
      values: Object.fromEntries(methods[method].fields.map((f) => [f.key, values[f.key]])),
    })),
  }
}
