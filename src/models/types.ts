// รูปร่างของข้อมูลบริษัท กิจกรรม แบบร่าง และผลคำนวณ
import type { Values } from '../config/methods.ts'
import type { Key } from '../core/greenCalculus.ts'

export const statusNames = { ready: 'มีข้อมูล', missing: 'รอข้อมูล', none: 'ไม่เกี่ยวข้อง', excluded: 'ไม่นำมารวม' }
export const qualityNames = { record: 'เอกสาร / ตรวจวัด', estimate: 'ค่าประมาณ' }
export const boundaries = ['การควบคุมการดำเนินงาน', 'การควบคุมทางการเงิน']
export type Profile = {
  org: string
  site: string
  province: string
  industry: string
  from: string
  to: string
  boundary: string
  owner: string
  coverage: string
}
export type Entry = {
  id: string
  method: string
  title: string
  date: string
  doc: string
  quality: keyof typeof qualityNames
  values: Values
  status: keyof typeof statusNames
  note: string
}
export type Book = { version: string; profile: Profile; items: Entry[]; demo: boolean }
export type Result = {
  engine?: Key
  market?: { tonnes: number; math: string; ref: string }
  tonnes: number
  bio: number
  gases: Record<string, number>
  math: string
  quantity: string
  factor: string
  source: string
  url: string
}
