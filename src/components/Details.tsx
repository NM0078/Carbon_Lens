// หน้ารายละเอียดที่เปิดเมื่อกดรายการในตาราง
import { methods } from '../config/methods.ts'
import type { Entry } from '../models/types.ts'
import { shortDate } from '../utils/format.ts'
import { labelOf } from '../core/status.ts'
import { calculate } from '../core/calculate.ts'
import { details } from '../reports/exports.ts'
import { Tag } from './Tag.tsx'
import { Formula } from './Formula.tsx'
import { Pencil, Trash2 } from 'lucide-react'

export function Details({ e, edit, remove }: { e: Entry; edit: () => void; remove: () => void }) {
  const r = calculate(e)
  return (
    <>
      <div className="body">
        <div className="split">
          <h3>{e.title}</h3>
          <Tag s={methods[e.method].scope} />
        </div>
        <p>
          {methods[e.method].name} · {shortDate(e.date)}
        </p>
        <dl>
          {[
            ...(e.status === 'ready' ? details(e) : []),
            ['ที่มาของข้อมูล', labelOf(e)],
            ['เอกสาร', e.doc || 'ยังไม่ระบุ'],
            ['หมายเหตุ', e.note || '—'],
          ].map(([k, x]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{x}</dd>
            </div>
          ))}
        </dl>
        {r && <Formula r={r} />}
      </div>
      <div className="foot">
        <button className="danger" onClick={remove}>
          <Trash2 />
          ลบรายการ
        </button>
        <button className="primary" onClick={edit}>
          <Pencil />
          แก้ไข
        </button>
      </div>
    </>
  )
}
