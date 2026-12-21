// ตารางเทียบผลอิงพื้นที่กับอิงสัญญา
import type { Entry } from '../models/types.ts'
import { fmt } from '../utils/format.ts'
import type { Summary } from '../core/summary.ts'
import { upstream } from '../core/greenCalculus.ts'
import { PencilLine, ChartPie } from 'lucide-react'

export function Basis({ s, edit }: { s: Summary; edit?: (e: Entry) => void }) {
  const ready = s.market !== null
  return (
    <section className="dual">
      <div className="split">
        <h2>
          <ChartPie />
          เปรียบเทียบผลการคำนวณทั้งสองวิธี
        </h2>
        <a href={upstream('inventory')} target="_blank" rel="noreferrer">
          ดูสูตรรวมใน GreenCalculus
        </a>
      </div>
      <p>
        ยอดหลักใช้ค่า EF ของพื้นที่ที่ใช้พลังงาน ส่วนยอดตามสัญญาใช้ข้อมูลจากผู้ขายพลังงาน
        อย่าบวกสองยอดนี้เข้าด้วยกัน เพราะทั้งคู่รวม Scope 1 และ 3 ชุดเดียวกันไว้แล้ว
      </p>
      <div className="matrix">
        <span>หน่วย tCO₂e</span>
        <strong>อิงพื้นที่</strong>
        <strong>อิงสัญญา</strong>
        <span>พลังงานที่ซื้อ · Scope 2</span>
        <b>{s.totals[1].count ? fmt(s.totals[1].tonnes, 6) : '—'}</b>
        <b>{ready ? fmt(s.market!, 6) : '—'}</b>
        <span>รวมทั้ง 3 Scope</span>
        <b>{s.active.length ? fmt(s.total, 6) : '—'}</b>
        <b>{s.totalMkt !== null ? fmt(s.totalMkt, 6) : '—'}</b>
      </div>
      {!ready && (
        <p>
          {s.pending.length
            ? 'ยังเปรียบเทียบไม่ได้ เพราะขาดปริมาณหรือค่า EF ตามสัญญาอีก ' + s.pending.length + ' รายการ'
            : 'เพิ่มข้อมูลจากบิลค่าพลังงานเพื่อเปรียบเทียบผล'}
        </p>
      )}
      {edit &&
        s.energy.map(({ e, r }) => (
          <div className="line" key={e.id}>
            <b>{e.title}</b>
            <span>{r?.market ? 'มีข้อมูลทั้งสองวิธี' : 'ยังคำนวณตามสัญญาไม่ได้'}</span>
            <button onClick={() => edit(e)}>
              <PencilLine />
              แก้ไขบิล
            </button>
          </div>
        ))}
    </section>
  )
}
