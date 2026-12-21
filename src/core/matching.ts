// Public contact candidates and reviewed offers are intentionally separate.
export type Round = {
  seq: number
  start: string
  end: string
  approved: string
  requested: number
  certified: number | null
  proof: string | null
}
export type Area = { code: string; name: string; level: string; rai: number | null; source: string }
export type Quote = {
  lot: string
  seq: number
  seller: string
  vintage: number
  units: number
  satang: number
  verified_at: string
  confirmed_at: string
  expires_at: string
}
export type Project = {
  id: string
  reg: string
  title: string
  type: string
  standard: string
  provinces: string[]
  checked: string
  registered: string
  state: string
  url: string
  developer: string
  method: string | null
  rounds: Round[]
  areas: Area[]
  offers: Quote[]
}
export type Options = { target: string; type: string; province: string; vintage: string; budget: string }
export type Supply = {
  id: string
  title: string
  price: number
  available: number
  lot: string
  vintage: number
}
export function targetText(n: number) {
  const rounded = Number(n.toFixed(6))
  const precision = Math.ceil(rounded) === Math.ceil(n) ? 6 : 12
  return n.toFixed(precision).replace(/\.?0+$/, '')
}
export const complete = (r: Round) => !!r.proof && r.certified != null && r.certified > 0
export const eligible = (p: Project) => p.state === 'ดำเนินการ' && p.rounds.some(complete)
export const latestProof = (p: Project) =>
  p.rounds.filter(complete).sort((a, b) => b.approved.localeCompare(a.approved))[0]
export const options = (x: Partial<Options>) => ({
  target: x.target ?? '',
  type: x.type ?? '',
  province: x.province ?? '',
  vintage: x.vintage ?? '',
  budget: x.budget ?? '',
})
export function planNumbers(o: Options) {
  if (!Object.values(o).every((x) => typeof x === 'string' && x.length <= 100))
    throw Error('กรุณาตรวจสอบข้อมูลที่ใช้จับคู่อีกครั้ง')
  const t = o.target.trim()
  if (
    !/^(?:\d{1,13}|\d{1,3}(?:,\d{3}){1,4})(?:\.\d{1,12})?$/.test(t) ||
    !(+t.replaceAll(',', '') > 0) ||
    +t.replaceAll(',', '') > 1e12
  )
    throw Error('กรอกปริมาณที่ต้องการชดเชยให้มากกว่า 0 และไม่เกิน 1,000,000,000,000 tCO₂e ใช้ทศนิยมได้ไม่เกิน 12 ตำแหน่ง')
  const [whole, decimal = ''] = t.replaceAll(',', '').split('.')
  const need = Number(whole) + Number(/[1-9]/.test(decimal))
  if (need > 1e12) throw Error('ปริมาณที่ต้องการชดเชยต้องไม่เกิน 1,000,000,000,000 tCO₂e')
  if (o.budget && !/^(?:\d{1,11}|\d{1,3}(?:,\d{3}){1,3})(?:\.\d{1,2})?$/.test(o.budget.trim()))
    throw Error('กรอกงบประมาณเป็นบาท ใช้ทศนิยมได้ไม่เกิน 2 ตำแหน่ง เช่น 12,500.50')
  const cap = o.budget ? Math.round(+o.budget.replaceAll(',', '') * 100) : null
  if (o.vintage && !/^20\d\d$/.test(o.vintage)) throw Error('กรอกปีเครดิตเป็น ค.ศ. 4 หลัก เช่น 2025')
  return { need, cap, target: Number(t.replaceAll(',', '')) }
}
// Fixed unit prices, divisible into single credits. Cheapest first under a hard total cap.
export function allocate(offers: Supply[], need: number, cap: number | null) {
  let left = need,
    cost = 0
  const lines: (Supply & { take: number })[] = []
  const seen = new Set<string>()
  for (const x of [...offers].sort(
    (a, b) => a.price - b.price || b.available - a.available || a.lot.localeCompare(b.lot),
  )) {
    if (!left) break
    if (seen.has(x.lot)) continue
    seen.add(x.lot)
    const take = Math.min(left, x.available, cap === null ? left : Math.floor((cap - cost) / x.price))
    if (take > 0) {
      if (!Number.isSafeInteger(cost + take * x.price)) throw Error('ค่าใช้จ่ายรวมสูงเกินกว่าที่ระบบจะคำนวณได้อย่างแม่นยำ กรุณาแบ่งเป็นหลายแผน')
      lines.push({ ...x, take })
      left -= take
      cost += take * x.price
    }
  }
  return { lines, cost, left, allocated: need - left }
}
export function matchProjects(catalogue: Project[], params: Partial<Options>, facility: string) {
  const o = options(params)
  const { need, cap, target } = planNumbers(o)
  const supply: Supply[] = []
  const candidates = catalogue
    .filter(
      (p) =>
        eligible(p) && (!o.type || o.type === p.type) && (!o.province || p.provinces.includes(o.province)),
    )
    .map((p) => {
      const offers = p.offers
        .filter((x) => !o.vintage || x.vintage === Number(o.vintage))
        .map((x) => ({
          id: p.id,
          title: p.title,
          price: x.satang,
          available: x.units,
          lot: x.lot,
          vintage: x.vintage,
        }))
      supply.push(...offers)
      const single = allocate(offers, need, cap)
      return {
        id: p.id,
        local: !!facility && p.provinces.includes(facility),
        approved: latestProof(p).approved,
        quoted: offers.length > 0,
        available: offers.reduce((n, x) => n + x.available, 0),
        single,
      }
    })
    .sort(
      (a, b) =>
        a.single.left - b.single.left ||
        a.single.cost - b.single.cost ||
        Number(b.quoted) - Number(a.quoted) ||
        Number(b.local) - Number(a.local) ||
        b.approved.localeCompare(a.approved) ||
        a.id.localeCompare(b.id),
    )
  return {
    need,
    target,
    cap,
    candidates: candidates.map((x) => (x.quoted ? x : { ...x, available: null, single: null })),
    combined: supply.length ? allocate(supply, need, cap) : null,
    hasOffer: supply.length > 0,
  }
}
export type Match = ReturnType<typeof matchProjects>
