// จัดข้อมูลรายงาน สร้าง CSV และดาวน์โหลดไฟล์
import { scopeLabels, methods, enabledFields } from '../config/methods.ts'
import type { Entry, Book } from '../models/types.ts'
import { labelOf } from '../core/status.ts'
import { summary } from '../core/summary.ts'
import { gasNames, directRows } from '../core/gases.ts'
import { upstream } from '../core/greenCalculus.ts'

export const notice =
  'ผลนี้คำนวณจากกิจกรรมที่กรอกเท่านั้น ยังไม่ผ่านการทวนสอบหรือรับรองจาก อบก. จึงใช้แทนคาร์บอนเครดิตหรือรายงานสำหรับยื่น CBAM ไม่ได้'
export function details(e: Entry) {
  return enabledFields(e.method, e.values).map((f) => {
    const val = e.values[f.key] || ''
    return [
      f.title,
      f.choices
        ? Object.hasOwn(f.choices, val)
          ? f.choices[val]
          : '—'
        : val
          ? val + (f.unit ? ' ' + f.unit : '')
          : '—',
    ]
  })
}
export function download(content: string, type: string, name: string) {
  const link = document.createElement('a')
  const url = URL.createObjectURL(new Blob([content], { type }))
  link.href = url
  link.download = name
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}
// ป้องกันไม่ให้ชื่อหรือเลขอ้างอิงกลายเป็นคำสั่งเมื่อเปิดด้วยตารางคำนวณ
function cell(raw: unknown) {
  const value = String(raw ?? '')
  return '"' + (/^[\s\uFEFF]*[=+@\-]/.test(value) ? "'" : '') + value.replaceAll('"', '""') + '"'
}
export function csv(b: Book, stored?: ReturnType<typeof summary>, process?: string) {
  const p = b.profile,
    s = stored ?? summary(b)
  const table = [
    ['CarbonLens', b.demo ? 'ข้อมูลตัวอย่าง' : 'ผลประเมินเบื้องต้น', notice],
    ['องค์กร', p.org, 'สถานประกอบการ', p.site, p.province, p.industry, 'ผู้จัดทำ', p.owner],
    ['รอบประเมิน', p.from, p.to, 'ขอบเขต', p.boundary, 'เกณฑ์การเลือกกิจกรรมใน Scope 3', p.coverage, 'เวอร์ชันสูตร', b.version, 'กระบวนการ', process ?? ''],
    ['Scope', 'ประเภท', 'จำนวนรายการที่รวม', 'tCO₂e'],
    ...s.totals.map((t) => [t.scope, scopeLabels[t.scope], t.count, t.count ? t.tonnes : '']),
    ['รวมเฉพาะรายการที่คำนวณได้', '', s.active.length, s.active.length ? s.total : ''],
    ['CO₂ ชีวภาพจากเชื้อเพลิง (tCO₂) แยกจากยอดรวม', s.active.length ? s.bio : ''],
    ['Scope 2 แบบอิงสัญญา (tCO₂e) แยกจากยอดหลัก', s.market ?? 'ข้อมูลไม่พอสำหรับเปรียบเทียบ', 'รายการพลังงานที่ข้อมูลไม่ครบ', s.pending.length],
    ['ยอดรวมแบบอิงสัญญา (tCO₂e) แยกจากยอดหลัก', s.totalMkt ?? '', 'สูตรรวม GreenCalculus', upstream('inventory')],
    ['กิจกรรมที่ยังไม่ได้ระบุสถานะ', ...s.missing.map((k) => methods[k].name)],
    [
      'วันที่',
      'Scope',
      'กิจกรรม',
      'รายการ',
      'สถานะหรือที่มาของปริมาณ',
      'เลขอ้างอิง',
      'ข้อมูลที่กรอก',
      'ปริมาณ',
      'ค่าสัมประสิทธิ์การปล่อย (EF)',
      'สูตร',
      'tCO₂e',
      'แยกตามชนิดก๊าซ (tCO₂e)',
      'CO₂ ชีวภาพ (tCO₂)',
      'ที่มา',
      'URL',
      'หมายเหตุ',
      'ผลแบบอิงสัญญา (tCO₂e) แยกจากยอดหลัก',
      'สูตรแบบอิงสัญญา',
      'ที่มาของค่า EF ตามสัญญา',
      'ดัดแปลงจาก GreenCalculus (MIT)',
    ],
    ...s.rows.map(({ e, r, scope }) => [
      e.date,
      scope,
      methods[e.method].name,
      e.title,
      labelOf(e),
      e.doc,
      e.status === 'ready'
        ? details(e)
            .map((a) => a.join(' = '))
            .join(' | ')
        : '',
      r?.quantity,
      r?.factor,
      r?.math,
      r?.tonnes,
      r &&
        Object.entries(r.gases)
          .map((a) => a.join(' = '))
          .join(' | '),
      r?.bio,
      r?.source,
      r?.url,
      e.note,
      r?.market?.tonnes,
      r?.market?.math,
      r?.market?.ref,
      r?.engine ? upstream(r.engine) : '',
    ]),
  ]
  const direct = directRows(s)
  if (direct.length)
    table.push(
      [],
      ['Scope 1 แยกตามชนิดก๊าซ (tCO₂e) รวมอยู่ในยอดข้างต้นแล้ว', ...gasNames, 'รวม'],
      ...direct.map((row) => [row.title, ...row.values.map((x) => x ?? ''), row.total]),
    )
  return '\uFEFF' + table.map((row) => row.map(cell).join(',')).join('\r\n')
}
