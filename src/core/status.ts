// แยกสถานะรายการ ค่าประมาณ และมิเตอร์ย่อยที่ไม่นับซ้ำ
import { methods } from '../config/methods.ts'
import { statusNames, qualityNames } from '../models/types.ts'
import type { Entry } from '../models/types.ts'

export const isSub = (e: Entry) =>
  e.method === 'grid' && e.values.meter === 'included' && e.status === 'ready'
export const counted = (e: Entry) => e.status === 'ready' && !isSub(e)
export const estimated = (e: Entry) =>
  e.quality === 'estimate' || (e.method === 'refrigerant' && e.values.basis === 'service')
export const qualityOf = (e: Entry) => (estimated(e) ? qualityNames.estimate : qualityNames.record)
export const labelOf = (e: Entry) =>
  isSub(e) ? 'รวมในบิลหลักแล้ว' : counted(e) ? qualityOf(e) : statusNames[e.status]
export const industryMethods = (industry: string) =>
  Object.keys(methods).filter((k) => !methods[k].sector || methods[k].sector === industry)
