// เลือกรายการจากไฟล์ อบก. เพื่อเทียบกับค่าในระบบ
import { links, factors } from '../config/factors.ts'
import { fmt, num } from '../utils/format.ts'
import { amount } from '../validation/input.ts'
import { spec, parseTgo } from '../integrations/tgo.ts'
import { useRef, useState } from 'react'
import { Database, FileUp } from 'lucide-react'

export function Compare() {
  const input = useRef<HTMLInputElement>(null)
  const [data, setData] = useState<ReturnType<typeof parseTgo> | null>(null)
  const [code, choose] = useState('grid'),
    [raw, setRaw] = useState(''),
    [selected, pick] = useState(''),
    [query, search] = useState(''),
    [problem, err] = useState('')
  const f = factors[code]
  const options = Object.keys(factors).filter(
    (k) => factors[k].url === (data?.refs[0].label === 'CFP' ? links.cfp : links.cfo),
  )
  const match =
    data?.refs.filter(
      (r) => r.unit === f.unit && (r.code + ' ' + r.name).toLowerCase().includes(query.trim().toLowerCase()),
    ) ?? []
  const ef = selected === '' ? undefined : match[Number(selected)]
  let q: number | null = null
  try {
    q = amount(raw, 'ปริมาณ')
  } catch {
    q = null
  }
  const reset = () => {
    setData(null)
    choose('grid')
    setRaw('')
    pick('')
    search('')
    err('')
  }
  return (
    <section className="card doc compare">
      <div className="split">
        <h2>
          <Database />
          เปรียบเทียบค่า EF กับไฟล์ของ อบก.
        </h2>
        <a href={spec} target="_blank" rel="noreferrer">
          คู่มือ API ของ อบก.
        </a>
      </div>
      <p>
        ถ้าคุณมีสิทธิ์ใช้ TGO Emission Factors API ให้เลือกไฟล์ผลลัพธ์ JSON จาก อบก.
        เว็บจะอ่านไฟล์ในเครื่องของคุณเพื่อเทียบค่า รายงานเดิมจะไม่เปลี่ยน
      </p>
      <input
        hidden
        type="file"
        accept=".json,application/json"
        ref={input}
        onChange={async (ev) => {
          const file = ev.target.files?.[0]
          ev.target.value = ''
          if (!file) return
          reset()
          try {
            if (file.size > 8000000) throw Error('ขนาดไฟล์ต้องไม่เกิน 8 MB')
            const ref = parseTgo(JSON.parse(await file.text()))
            choose(ref.refs[0].label === 'CFO' ? 'grid' : 'mwa')
            setData(ref)
          } catch (ex) {
            err(ex instanceof SyntaxError ? 'อ่านไฟล์ไม่ได้ กรุณาตรวจสอบว่าเป็นไฟล์ JSON ของ อบก.' : (ex as Error).message)
          }
        }}
      />
      <div className="actions">
        <button onClick={() => input.current?.click()}>
          <FileUp />
          นำเข้าไฟล์ค่า EF
        </button>
        {data && <button onClick={reset}>นำไฟล์ออก</button>}
      </div>
      {problem && <p role="alert">{problem}</p>}
      {data && (
        <>
          <p>
            ชุด {data.refs[0].label} มีค่า EF ที่อ่านได้ {data.refs.length} รายการ ข้ามหัวตารางและแถวที่ใช้หน่วยอื่น {data.ignored} แถว
          </p>
          <div className="fields">
            <label>
              ค่าใน CarbonLens
              <select
                value={code}
                onChange={(ev) => {
                  choose(ev.target.value)
                  pick('')
                  search('')
                  setRaw('')
                }}
              >
                {options.map((k) => (
                  <option key={k} value={k}>
                    {k.startsWith('gen')
                      ? 'เครื่องจักร · '
                      : ['b7', 'b20', 'diesel', 'e10', 'e20'].includes(k)
                        ? 'รถ · '
                        : ''}
                    {factors[k].label} ({factors[k].unit})
                  </option>
                ))}
              </select>
            </label>
            <label>
              ค้นหาชื่อหรือรหัสในไฟล์
              <input
                type="search"
                value={query}
                onChange={(ev) => {
                  search(ev.target.value)
                  pick('')
                }}
              />
            </label>
            <label>
              รายการในไฟล์ ({f.unit})
              <select value={selected} onChange={(ev) => pick(ev.target.value)}>
                <option value="">{match.length ? 'เลือกชนิดและขอบเขตที่ตรงกัน' : 'ไม่พบรายการที่ใช้หน่วยเดียวกัน'}</option>
                {match.map((x, i) => (
                  <option key={i} value={i}>
                    {x.code} · {x.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              ปริมาณที่ใช้ ({f.unit})
              <input inputMode="decimal" value={raw} onChange={(ev) => setRaw(ev.target.value)} />
            </label>
          </div>
          {raw && q === null && <p role="alert">กรอกปริมาณเป็นตัวเลขตั้งแต่ 0 ขึ้นไป เช่น 1,250.50</p>}
          {ef && (
            <>
              <p>
                {ef.name} · {ef.description} {ef.source} {ef.updated}
              </p>
              <p>ตรวจสอบว่าทั้งสองแหล่งใช้หน่วย kgCO₂e/{f.unit} ขอบเขต และปีเดียวกัน ข้อมูลในไฟล์ยังไม่ผ่านการยืนยัน</p>
              <div className="matrix">
                <span>ที่มา</span>
                <strong>EF</strong>
                <strong>ผล (tCO₂e)</strong>
                <span>CarbonLens</span>
                <b>{num(f.value)}</b>
                <b>{q === null ? '—' : fmt((q * f.value) / 1000, 6)}</b>
                <span>ไฟล์ที่นำเข้า</span>
                <b>{num(ef.value)}</b>
                <b>{q === null ? '—' : fmt((q * ef.value) / 1000, 6)}</b>
              </div>
            </>
          )}
        </>
      )}
    </section>
  )
}
