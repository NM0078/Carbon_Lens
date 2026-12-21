// ฟังก์ชันคำนวณพลังงาน การเดินทาง และการรวมผลที่ดัดแปลงจาก GreenCalculus

/**
 * Adapted from GreenCalculus, copyright (c) 2026 GreenCalculus, MIT.
 * Source revision efa19c200e026a36c9170462c80d07d48c0718e8. See public/THIRD-PARTY-NOTICES.txt.
 * ใช้เฉพาะส่วนคำนวณ ตรวจข้อมูลใน core/calculate.ts และ validation/ และคงงวดจริง ไม่ขยายยอดเป็นทั้งปี
 */
export const greenSource =
  'https://github.com/greencalculus/greencalculus-calculator-demo/blob/efa19c200e026a36c9170462c80d07d48c0718e8/'
export const modules = {
  generator: 'stationary-combustion.html',
  grid: 'scope-2-electricity.html',
  steam: 'scope-2-steam-hot-water.html',
  travel: 'scope-3-business-travel.html',
  inventory: 'ghg-inventory-aggregator.html',
} as const
export type Key = keyof typeof modules
export const upstream = (key: Key) => greenSource + modules[key]
export function stationary(qty: number, factor: number) {
  const kg = qty * factor
  return kg / 1000
}
export type Market = { factor: number; share: number; residual: number }
export function electricity(kwh: number, grid: number, contract: Market | null) {
  const locT = (kwh * grid) / 1000
  if (contract === null) return { locT, mktT: null }
  // ใช้ค่าตามเอกสารแม้มีสัญญา ไม่สมมติว่าพลังงานตามสัญญามี EF เป็นศูนย์
  const coverage = contract.share / 100
  const mktFactor = coverage * contract.factor + (1 - coverage) * contract.residual
  const mktT = (kwh * mktFactor) / 1000
  return { locT, mktT }
}
export function thermal(e: number, lf: number, mf: number | null) {
  const lockg = e * lf
  return { locT: lockg / 1000, mktT: mf === null ? null : (e * mf) / 1000 }
}
export function businessTravel(qty: number, pax: number, factor: number) {
  const activity = qty * pax
  const kg = activity * factor
  return { activity, tonnes: kg / 1000 }
}
export function inventory(s1: number, s2loc: number, s2mkt: number | null, s3: number) {
  const totalLoc = s1 + s2loc + s3
  // ไม่มีผลอิงสัญญาเมื่อข้อมูลพลังงานที่ซื้อยังไม่ครบ
  const totalMkt = s2mkt === null ? null : s1 + s2mkt + s3
  return { totalLoc, totalMkt }
}
