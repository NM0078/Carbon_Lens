// แปลงข้อมูลกิจกรรมหนึ่งรายการเป็นผล tCO₂e ตามวิธีที่เลือก
import { links, factors } from '../config/factors.ts'
import type { Factor } from '../config/factors.ts'
import { methods, enabledFields } from '../config/methods.ts'
import { statusNames } from '../models/types.ts'
import type { Entry, Result } from '../models/types.ts'
import { num } from '../utils/format.ts'
import { isSub } from './status.ts'
import { check, validText, amount } from '../validation/input.ts'
import { upstream, stationary, electricity, thermal, businessTravel } from './greenCalculus.ts'

export function calculate(e: Entry): Result | null {
  const { method: k, values: v } = e
  check(
    typeof k === 'string' &&
      typeof e.status === 'string' &&
      Object.hasOwn(methods, k) &&
      Object.hasOwn(statusNames, e.status),
    'ตรวจสอบประเภทกิจกรรมและสถานะที่เลือกอีกครั้ง',
  )
  if (e.status !== 'ready') return null
  const n: Record<string, number> = {}
  for (const f of enabledFields(k, v)) {
    const val = f.key==='gridRef' && v.gridRef===undefined ? 'grid':v[f.key]
    check(validText(val) && val.trim(), (f.choices ? 'กรุณาเลือก' : 'กรุณากรอก') + f.title)
    if (f.choices) {
      check(Object.hasOwn(f.choices, val), 'กรุณาเลือก' + f.title + 'จากรายการ')
    } else if (!f.text) {
      n[f.key] = amount(val, f.title, f.max)
      if (f.integer) check(Number.isInteger(n[f.key]), f.title + ' ต้องเป็นจำนวนเต็ม')
      if (['count', 'gsm', 'sheets', 'strength', 'people'].includes(f.key))
        check(n[f.key] > 0, f.title + ' ต้องมากกว่า 0')
    }
  }
  if (isSub(e)) return null
  const q = n.quantity
  const base = { bio: 0, gases: {} as Record<string, number> }
  if (k === 'travel') {
    const unit = v.mode === 'hotel' ? 'ห้อง-คืน' : 'คน-กม.'
    const trip = businessTravel(q, n.people, n.ef)
    return {
      ...base,
      engine: k,
      tonnes: trip.tonnes,
      quantity: num(trip.activity) + ' ' + unit,
      factor: num(n.ef) + ' kgCO₂e/' + unit,
      source: 'EF ที่ระบุ · ' + v.ref + ' · วิธีคำนวณธุรกิจและที่พัก',
      url: upstream(k),
      math: num(q) + ' × ' + num(n.people) + ' × ' + num(n.ef) + ' ÷ 1,000',
    }
  }
  if (k === 'grid' || k === 'steam') {
    const kwh = v.energyUnit === 'mwh' ? q * 1000 : q
    const grid=v.gridRef==='gridLegacy'?factors.gridLegacy:factors.grid
    const loc = k === 'grid' ? grid.value : n.ef
    const partial = v.market === 'partial'
    if (partial) check(n.coverage > 0 && n.coverage < 100, 'หากสัญญาครอบคลุมไฟฟ้าบางส่วน ให้กรอกสัดส่วนที่มากกว่า 0% และน้อยกว่า 100%')
    const contract =
      v.market === 'none'
        ? null
        : { factor: n.marketEf, share: partial ? n.coverage : 100, residual: partial ? n.residual : 0 }
    const result =
      k === 'grid' ? electricity(kwh, loc, contract) : thermal(kwh, loc, contract?.factor ?? null)
    const formula = partial
      ? '(' +
        num(n.coverage) +
        '% × ' +
        num(n.marketEf) +
        ' + ' +
        num(100 - n.coverage) +
        '% × ' +
        num(n.residual) +
        ')'
      : contract
        ? num(n.marketEf)
        : ''
    return {
      ...base,
      engine: k,
      tonnes: result.locT,
      quantity: num(kwh) + ' kWh',
      factor: (k === 'grid' ? grid.label : 'ความร้อนที่ซื้อ') + ' · ' + num(loc) + ' kgCO₂e/kWh',
      source: k === 'grid' ? grid.source : 'EF ที่ระบุ · ' + v.ref + ' · วิธีคำนวณพลังงานความร้อน',
      url: k === 'grid' ? grid.url : upstream(k),
      math: num(kwh) + ' × ' + num(loc) + ' ÷ 1,000',
      market:
        result.mktT === null
          ? undefined
          : { tonnes: result.mktT, math: num(kwh) + ' × ' + formula + ' ÷ 1,000', ref: v.contract },
    }
  }
  // วิธีคำนวณเฉพาะกระบวนการ นำมารวมเมื่อผู้ใช้เลือกกระบวนการที่เกิดจริงเท่านั้น
  if (k === 'pfc') {
    const gases = { 'PFCs · CF₄': (n.cf * 6630) / 1000, 'PFCs · C₂F₆': (n.c2 * 11100) / 1000 }
    return {
      ...base,
      gases,
      tonnes: Object.values(gases).reduce((s, x) => s + x, 0),
      math: '(' + num(n.cf) + ' × 6,630 + ' + num(n.c2) + ' × 11,100) ÷ 1,000',
      quantity: num(n.cf + n.c2) + ' กก. PFC',
      factor: 'GWP100 AR5 · CF₄ 6,630 · C₂F₆ 11,100',
      source: 'GHG Protocol · GWP100 / IPCC AR5',
      url: links.gwp,
    }
  }
  if (k === 'clinker') {
    const tonnes = q * 0.525 + n.dust
    return {
      ...base,
      gases: { 'CO₂': tonnes },
      tonnes,
      math: num(q) + ' × 0.525 + ' + num(n.dust),
      quantity: num(q) + ' ตันปูนเม็ด',
      factor: '0.525 tCO₂/ตันปูนเม็ด + CO₂ จากฝุ่น',
      source: 'Cement CO₂ Protocol · B1',
      url: links.cement,
    }
  }
  if (k === 'acid') {
    const tonnes = (((q * n.strength) / 100) * n.ef * (1 - ((n.eff / 100) * n.uptime) / 100) * 265) / 1000
    return {
      ...base,
      gases: { 'N₂O': tonnes },
      tonnes,
      math:
        num(q) +
        ' × ' +
        num(n.strength) +
        '% × ' +
        num(n.ef) +
        ' × (1 − ' +
        num(n.eff) +
        '% × ' +
        num(n.uptime) +
        '%) × 265 ÷ 1,000',
      quantity: num(q) + ' ตันสารละลาย',
      factor: num(n.ef) + ' kgN₂O/ตันกรด 100% · GWP 265',
      source: 'IPCC 2006 เล่ม 3 บท 3 · EF จาก ' + v.ref,
      url: links.acid,
    }
  }
  if (k === 'balance') {
    const a = n.input * (v.basis === 'material' ? n.cin / 100 : 1),
      b = n.output * (v.basis === 'material' ? n.cout / 100 : 1)
    check(a >= b, 'คาร์บอนขาออกมากกว่าขาเข้า กรุณาตรวจยอดคงคลังและขอบเขตที่ใช้คำนวณสมดุลคาร์บอน')
    const tonnes = ((a - b) * 44) / 12
    return {
      ...base,
      gases: { 'CO₂': tonnes },
      tonnes,
      math: '(' + num(a) + ' − ' + num(b) + ') × 44 ÷ 12',
      quantity: num(a - b) + ' tC สุทธิ',
      factor: '44/12 tCO₂/tC',
      source: 'IPCC 2019 เล่ม 3 บท 4 · สมดุลคาร์บอนอย่างง่าย',
      url: links.metal,
    }
  }
  const supplier = k === 'purchase' || (k === 'freight' && v.factor === 'supplier')
  const f: Factor = supplier
    ? {
        value: n.ef,
        label: 'EF จากผู้ขาย',
        unit: k === 'purchase' ? 'ตัน' : 'ตัน-กม.',
        source: 'ผู้ใช้ระบุ · ' + v.ref,
        url: k === 'purchase' ? links.goods : links.freight,
      }
    : factors[v.factor]
  let qty = q,
    math = num(q),
    quantity = num(q) + ' ' + f.unit
  // คูณจำนวนคันเมื่อกรอกยอดต่อคันเท่านั้น
  if ((k === 'road' || k === 'generator') && v.basis === 'each') {
    qty *= n.count
    math += ' × ' + num(n.count)
    quantity = num(qty) + ' ลิตร'
  }
  if (k === 'paper') {
    qty = (q * 0.21 * 0.297 * n.sheets * n.gsm) / 1000
    math += ' × 0.210 × 0.297 × ' + num(n.sheets) + ' × ' + num(n.gsm) + ' ÷ 1,000'
    quantity = num(q) + ' รีม · ' + num(qty) + ' กก.'
  }
  if (k === 'freight') {
    qty = q * n.km
    math += ' × ' + num(n.km)
    quantity = num(qty) + ' ตัน-กม.'
  }
  // ค่า EF รวมหน่วย kgCO₂e อยู่แล้ว ห้ามคูณ GWP อีกครั้ง
  const gases = Object.fromEntries(
    Object.entries(f.gases ?? {}).map(([gas, val]) => [gas, (qty * val) / 1000]),
  )
  return {
    engine: k === 'generator' ? k : undefined,
    tonnes: k === 'generator' ? stationary(qty, f.value) : (qty * f.value) / 1000,
    bio: (qty * (f.bio ?? 0)) / 1000,
    gases,
    math: math + ' × ' + num(f.value) + ' ÷ 1,000',
    quantity,
    factor: f.label + ' · ' + num(f.value) + ' kgCO₂e/' + f.unit,
    source: f.source,
    url: f.url,
  }
}
