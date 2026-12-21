// หน้ารายงานที่ใช้พิมพ์เป็น PDF
import { scopeLabels, methods } from '../config/methods.ts'
import type { Book } from '../models/types.ts'
import { fmt, shortDate } from '../utils/format.ts'
import { labelOf } from '../core/status.ts'
import type { Summary } from '../core/summary.ts'
import { gasNames, directRows } from '../core/gases.ts'
import { notice, details } from '../reports/exports.ts'
import { Tag } from '../components/Tag.tsx'
import { Formula } from '../components/Formula.tsx'
import { Basis } from '../components/Basis.tsx'
import { Info, FileText } from 'lucide-react'

export function Report({ b, s }: { b: Book; s: Summary }) {
  const p = b.profile
  const direct = directRows(s)
  return (
    <article className="card doc report">
      <div className="split">
        <h2>
          <FileText />
          CarbonLens · รายงานการปล่อยก๊าซเรือนกระจก
        </h2>
        <span className="badge">{b.demo ? 'ข้อมูลตัวอย่าง' : 'ผลประเมินเบื้องต้น'}</span>
      </div>
      <h3>
        {p.org} · {p.site} {p.province}
      </h3>
      <p>
        {p.industry} · {shortDate(p.from)} – {shortDate(p.to)} · ขอบเขตตาม{p.boundary}
      </p>
      <p>
        ผู้จัดทำ {p.owner || 'ยังไม่ระบุ'} · เวอร์ชันสูตร {b.version}
      </p>
      <dl>
        {s.totals.map((t) => (
          <div key={t.scope}>
            <dt>
              Scope {t.scope} · {scopeLabels[t.scope]} ({t.count} รายการ)
            </dt>
            <dd>{t.count ? fmt(t.tonnes, 6) + ' tCO₂e' : 'ไม่มีรายการที่คำนวณได้'}</dd>
          </div>
        ))}
        <div>
          <dt>
            <b>รวมเฉพาะรายการที่คำนวณได้</b>
          </dt>
          <dd>
            <b>{s.active.length ? fmt(s.total, 6) + ' tCO₂e' : '—'}</b>
          </dd>
        </div>
        <div>
          <dt>CO₂ ชีวภาพจากเชื้อเพลิง (แยกจากยอดรวม)</dt>
          <dd>{s.active.length ? fmt(s.bio, 6) + ' tCO₂' : '—'}</dd>
        </div>
      </dl>
      {s.energy.length > 0 && <Basis s={s} />}
      <p>เกณฑ์การเลือกกิจกรรมใน Scope 3 · {p.coverage || 'ยังไม่ได้ระบุ'}</p>
      <p>
        {s.missing.length
          ? 'กิจกรรมที่ยังไม่ได้ระบุสถานะ · ' + s.missing.map((k) => methods[k].name).join(' / ')
          : 'คุณระบุสถานะของกิจกรรมที่แนะนำครบแล้ว'}
      </p>
      <p>
        {s.issues.length
          ? 'รายการที่ยังรอข้อมูล ขาดเลขอ้างอิง หรือใช้ค่าประมาณ · ' + s.issues.map((x) => x.e.title).join(' / ')
          : 'ไม่มีรายการที่รอข้อมูล ขาดเลขอ้างอิง หรือใช้ค่าประมาณ'}
      </p>
      <div className="hint">
        <Info />
        {notice} รายงานนี้รวมยอดก่อนปัดเศษ ใช้วิธีอิงพื้นที่สำหรับ Scope 2 และนับเฉพาะกิจกรรม Scope 3 ที่คุณเลือก
      </div>
      {direct.length > 0 && (
        <>
          <h3>Scope 1 · การปล่อยโดยตรงแยกตามชนิดก๊าซ</h3>
          <p>
            ยอดในตารางมีหน่วยเป็น tCO₂e และนับรวมใน Scope 1 แล้ว ขีด (—) หมายถึงไม่มีข้อมูลแยกตามชนิดก๊าซ
          </p>
          <div className="gasTable">
            <table>
              <thead>
                <tr>
                  <th>กิจกรรม</th>
                  {gasNames.map((name) => (
                    <th key={name}>{name}</th>
                  ))}
                  <th>รวม</th>
                </tr>
              </thead>
              <tbody>
                {direct.map((row) => (
                  <tr key={row.id}>
                    <td>{row.title}</td>
                    {row.values.map((v, i) => (
                      <td key={i}>{v === null ? '—' : fmt(v, 6)}</td>
                    ))}
                    <td>
                      <b>{fmt(row.total, 6)}</b>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <h3>รายละเอียดกิจกรรม ({s.rows.length} รายการ)</h3>
      {s.rows.map(({ e, r, scope }) => (
        <section key={e.id} className="record">
          <div className="split">
            <b>{e.title}</b>
            <Tag s={scope} />
          </div>
          <p>
            {shortDate(e.date)} · {methods[e.method].name} · {labelOf(e)} · {e.doc ? 'อ้างอิง ' + e.doc : 'ยังไม่ได้ระบุเลขอ้างอิง'}
          </p>
          {e.status === 'ready' && (
            <p>
              {details(e)
                .map(([k, v]) => k + ' ' + v)
                .join(' · ')}
            </p>
          )}
          {e.note && <p>หมายเหตุ · {e.note}</p>}
          {r && <Formula r={r} />}
        </section>
      ))}
    </article>
  )
}
