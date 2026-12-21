// อ่านและกรองไฟล์ผลลัพธ์ API ของ อบก. สำหรับเปรียบเทียบค่า EF

// รูปแบบตามเอกสาร TGO Emission Factors API Specification v1.0 ข้อ 2–3
export const spec =
  'https://thaicarbonlabel.tgo.or.th/tools/files.php?files=TlE9PQ&mod=Y0d4aGRHWnZjbTFmWkc5M2JteHZZV1E9&type=WDBaSlRFVlQ'
export type Reference = {
  name: string
  code: string
  label: 'CFO' | 'CFP'
  unit: string
  value: number
  description: string
  source: string
  updated: string
}
const text = (v: unknown) =>
  typeof v === 'string' || typeof v === 'number' ? String(v).trim().slice(0, 500) : ''
const record = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v)
const supported: Record<string, string> = {
  kwh: 'kWh',
  liter: 'ลิตร',
  litre: 'ลิตร',
  liters: 'ลิตร',
  l: 'ลิตร',
  ลิตร: 'ลิตร',
  kg: 'กก.',
  'กก.': 'กก.',
  กิโลกรัม: 'กก.',
  m3: 'ม³',
  ม3: 'ม³',
  tkm: 'ตัน-กม.',
  'ตัน-กม.': 'ตัน-กม.',
}
export function parseTgo(data: unknown, expected?: 'CFO' | 'CFP') {
  if (!record(data) || Object.hasOwn(data, 'reqToken')) throw Error('ใช้เฉพาะไฟล์ผลลัพธ์ที่ไม่มี Token')
  if (data.resCode !== '00')
    throw Error(data.resCode === '01' ? 'Token ไม่ถูกต้องหรือไม่มีสิทธิ์' : 'อบก. ไม่ได้ส่งค่า EF กลับมา')
  if (!Array.isArray(data.resData) || data.resData.length > 10000) throw Error('ไม่พบชุดข้อมูลที่รองรับ')
  const refs: Reference[] = []
  for (const row of data.resData) {
    if (!record(row)) continue
    const cfo = Object.hasOwn(row, 'volumn_total')
    const cfp = Object.hasOwn(row, 'volumn')
    if (!cfo && !cfp) continue
    if (cfo && cfp) throw Error('ชุดข้อมูลไม่ตรงกับคำขอ มีทั้งค่า CFO และ CFP ในแถวเดียวกัน')
    const label = cfo ? 'CFO' : 'CFP'
    if (expected && label !== expected) throw Error('ชุดข้อมูลไม่ตรงกับคำขอ')
    if (label === 'CFO' && text(row.type) !== '1') continue
    const name = text(row.name),
      unitName = text(row.units).normalize('NFKC').toLowerCase()
    const val = text(label === 'CFO' ? row.volumn_total : row.volumn)
    // ไม่เดาหน่วยและไม่แปลงช่องว่างเป็น 0
    if (
      !name ||
      !Object.hasOwn(supported, unitName) ||
      !/^\d+(?:\.\d+)?$/.test(val) ||
      !Number.isFinite(Number(val)) ||
      Number(val) > 1e12
    )
      continue
    refs.push({
      name,
      code: text(row.code) || text(row.item),
      label,
      unit: supported[unitName],
      value: Number(val),
      description: text(row.description),
      source: text(row.source),
      updated: text(row.update),
    })
  }
  if (!refs.length) throw Error('ไม่พบค่า EF ที่ใช้หน่วยเดียวกับที่ CarbonLens รองรับ')
  if (refs.some((x) => x.label !== refs[0].label)) throw Error('โปรดแยกไฟล์ CFO และ CFP')
  return { refs, ignored: data.resData.length - refs.length }
}
