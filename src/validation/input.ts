// ตรวจตัวเลข ข้อความ วันที่ และข้อมูลบริษัท
import { industries } from '../config/methods.ts'
import { boundaries } from '../models/types.ts'
import type { Profile } from '../models/types.ts'
import { num } from '../utils/format.ts'

export function check(ok: unknown, why: string): asserts ok {
  if (!ok) throw new Error(why)
}
export function validDate(s: string) {
  return (
    /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().startsWith(s) &&
    s >= '1900-01-01'
  )
}
export const validText = (s: unknown) => typeof s === 'string' && s.length <= 500
export function validateProfile(p: Profile) {
  check(
    p &&
      ['org', 'site', 'province', 'industry', 'from', 'to', 'boundary', 'owner', 'coverage'].every((k) =>
        validText(p[k as keyof Profile]),
      ),
    'ตรวจสอบข้อมูลทั่วไปให้ครบ แต่ละช่องกรอกได้ไม่เกิน 500 ตัวอักษร',
  )
  check(p.org.trim() && p.site.trim(), 'กรอกชื่อองค์กรและชื่อสถานประกอบการให้ครบ')
  check(industries.includes(p.industry) && boundaries.includes(p.boundary), 'เลือกอุตสาหกรรมและเกณฑ์กำหนดขอบเขตองค์กร')
  check(validDate(p.from) && validDate(p.to) && p.to >= p.from, 'ตรวจสอบวันที่เริ่มต้นและวันที่สิ้นสุดรอบประเมิน')
}
export function amount(s: string, name: string, max = 1e12) {
  check(
    typeof s === 'string' && /^(?:\d{1,13}|\d{1,3}(?:,\d{3}){1,4})(?:\.\d{1,12})?$/.test(s.trim()),
    'กรอก' + name + ' เป็นตัวเลขตั้งแต่ 0 ขึ้นไป เช่น 1,250.50',
  )
  const n = Number(s.replaceAll(',', ''))
  check(n <= max, name + ' ต้องไม่เกิน ' + num(max))
  return n
}
