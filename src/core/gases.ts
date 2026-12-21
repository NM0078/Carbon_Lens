// สร้างตารางก๊าซรายชนิดจากผลที่รวมไว้แล้ว
import type { Summary } from './summary.ts'

// รวมเฉพาะก๊าซที่วิธีนั้นคำนวณได้ ช่องที่ไม่มีค่าแยกให้เว้นว่าง
export const gasNames = ['CO₂', 'CH₄', 'N₂O', 'SF₆', 'NF₃', 'HFCs', 'PFCs']
export function directRows(s: Summary) {
  return s.active
    .filter((x) => x.scope === 1)
    .map(({ e, r }) => {
      const gases = Object.entries(r!.gases)
      const values = gasNames.map((name) => {
        const parts = gases.filter(([label]) => label.split(' · ')[0] === name)
        return parts.length ? parts.reduce((sum, [, v]) => sum + v, 0) : null
      })
      return { id: e.id, title: e.title, values, total: r!.tonnes }
    })
}
