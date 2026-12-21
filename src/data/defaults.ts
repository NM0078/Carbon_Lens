// สร้างแบบฟอร์มกิจกรรมและข้อมูลบริษัทเปล่า
import { industries, initialValues } from '../config/methods.ts'
import { boundaries } from '../models/types.ts'
import type { Profile, Entry } from '../models/types.ts'

export function createEntry(p: Profile, k = 'road'): Entry {
  return {
    id: globalThis.crypto?.randomUUID?.() ?? Date.now() + '-' + Math.random(),
    method: k,
    title: '',
    date: p.to,
    quality: 'record',
    doc: '',
    note: '',
    status: 'ready',
    values: initialValues(k),
  }
}
export function blank(): Profile {
  const today = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10)
  return {
    org: '',
    site: '',
    province: '',
    industry: industries[0],
    from: today.slice(0, 8) + '01',
    to: today,
    boundary: boundaries[0],
    owner: '',
    coverage: '',
  }
}
