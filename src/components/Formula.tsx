// แสดงสมการ ค่า EF แหล่งอ้างอิง และผลลัพธ์รายกิจกรรม
import type { Result } from '../models/types.ts'
import { fmt, num } from '../utils/format.ts'
import { upstream } from '../core/greenCalculus.ts'
import { BookOpen, Calculator } from 'lucide-react'

export function Formula({ r }: { r: Result }) {
  const gases = Object.entries(r.gases)
  return (
    <div className="formula">
      <div className="split">
        <strong>
          <Calculator size={18} /> {r.engine === 'grid' || r.engine === 'steam' ? 'ผลการคำนวณตามพื้นที่' : 'ผลการคำนวณ'}
        </strong>
        <b>{fmt(r.tonnes, 6)} tCO₂e</b>
      </div>
      <div>{r.factor}</div>
      <div className="math">
        {r.math} = {num(r.tonnes)} tCO₂e
      </div>
      {r.market && (
        <div className="contract">
          <strong>ผลการคำนวณตามสัญญา {fmt(r.market.tonnes, 6)} tCO₂e</strong>
          <div>
            {r.market.math} = {num(r.market.tonnes)} tCO₂e
          </div>
          <div>อ้างอิง {r.market.ref}</div>
          <small>ใช้เทียบกับยอดหลักได้ แต่อย่าบวกสองยอดนี้รวมกัน</small>
        </div>
      )}
      {gases.length > 0 ? (
        <div className="gas">
          {gases.map(([k, v]) => (
            <span key={k}>
              {k} <b>{fmt(v, 6)}</b>
            </span>
          ))}{' '}
          tCO₂e
        </div>
      ) : (
        <small>ค่า EF นี้ไม่มีข้อมูลแยกตามชนิดก๊าซ</small>
      )}
      {r.bio > 0 && <div>CO₂ จากแหล่งชีวภาพ {fmt(r.bio, 6)} tCO₂ (แยกจากยอดรวม)</div>}
      {r.engine && (
        <a href={upstream(r.engine)} target="_blank" rel="noreferrer">
          <Calculator size={16} />
          ดัดแปลงจาก GreenCalculus · MIT
        </a>
      )}
      {r.engine && r.url === upstream(r.engine) ? (
        <div>{r.source}</div>
      ) : (
        <a href={r.url} target="_blank" rel="noreferrer">
          <BookOpen size={16} />
          {r.source}
        </a>
      )}
    </div>
  )
}
