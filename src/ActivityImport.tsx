import { useRef, useState } from 'react'
import { FileDown, Upload } from 'lucide-react'
import { methods, industries } from './config/methods.ts'
import { choices, processes } from './config/processes.ts'
import type { Process } from './config/processes.ts'
import type { Entry, Book } from './models/types.ts'
import { importRows, template, maxBytes } from './integrations/activities.ts'
import { download } from './reports/exports.ts'
import { calculate } from './core/calculate.ts'
import { shortDate, fmt } from './utils/format.ts'

type Props = { book:Book; process:Process; untouched:string[]; onApply:(items:Entry[])=>void }
export function ActivityImport(props:Props) {
  return <ImportPanel key={props.process.id} {...props} />
}
function ImportPanel({book, process, untouched, onApply}:Props) {
  const [method,setMethod]=useState(process.first)
  const [message,notify]=useState(''), [error,warn]=useState('')
  const [preview,show]=useState<{book:Book;rows:Entry[];file:string;keep:Entry[]}|null>(null)
  const input=useRef<HTMLInputElement>(null)
  const [busy,reading]=useState(false)
  function clear(){ show(null); warn(''); notify('') }
  const m=methods[method]
  async function read(file:File) {
    clear()
    reading(true)
    try {
      if (!/\.csv$/i.test(file.name) || file.size>maxBytes) throw Error('ใช้ไฟล์ CSV UTF-8 ขนาดไม่เกิน 450 KB')
      const keep=book.items.filter(e=>!untouched.includes(e.id))
      const rows=importRows(await file.text(),method,process,book,keep)
      show({book,rows,file:file.name,keep})
    } catch(e) { warn(e instanceof Error && !(e instanceof DOMException) ? e.message : 'เปิดไฟล์ไม่ได้ ลองเลือกไฟล์อีกครั้ง') }
    finally { reading(false) }
  }
  const values=preview?.rows.map(e=>calculate(e)?.tonnes ?? null) ?? []
  return <details className="cl-import noPrint">
    <summary>นำเข้าจากไฟล์ CSV</summary>
    <p>แยกไฟล์ตามประเภทกิจกรรม กรอกได้รวมไม่เกิน 180 รายการต่อรอบ</p>
    <div className="fields">
      <label>ประเภทกิจกรรมในไฟล์
        <select value={method} disabled={busy} onChange={e=>{clear(); setMethod(e.target.value)}}>
          {choices(process).map(k=><option value={k} key={k}>{methods[k].name}</option>)}
        </select>
      </label>
      <button type="button" onClick={()=>download(template(method,process),'text/csv;charset=utf-8','CarbonLens-'+method+'.csv')}>
        <FileDown/> ดาวน์โหลดแบบฟอร์ม
      </button>
    </div>
    <p>เปิดใน Excel กรอกวันที่ เช่น 31/01/2569 หรือ 2026-01-31 และชื่อรายการ ตรวจตัวเลือกที่ใส่ไว้ให้ตรงกับบิลก่อนกรอกตัวเลข เว้นช่องที่ไม่เกี่ยวข้อง แล้วบันทึกเป็น CSV UTF-8</p>
    <small>{m.help}</small>
    {m.fields.some(f=>f.choices) && <details>
      <summary>ดูคำที่ใช้กรอกในแต่ละช่อง</summary>
      {m.fields.filter(f=>f.choices).map(f=><p key={f.key}><b>{f.title}</b><br/>{Object.values(f.choices!).join(' / ')}</p>)}
    </details>}
    <div className="actions">
      <input ref={input} type="file" accept=".csv,text/csv" hidden style={{display:'none'}} onChange={e=>{
        const f=e.target.files?.[0];e.target.value=''; if(f)read(f)
      }}/>
      <button type="button" disabled={busy} onClick={()=>input.current?.click()}><Upload/>{busy?'กำลังตรวจไฟล์…':'เลือกไฟล์ CSV'}</button>
      <small>ไม่เกิน 450 KB</small>
    </div>
    {error && <p role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    {preview && (preview.book!==book || preview.keep.some(e=>untouched.includes(e.id)) ||
      book.items.some(e=>!preview.keep.includes(e) && !untouched.includes(e.id)) ?
      <p className="warn">คุณแก้ไขแบบฟอร์มแล้ว เลือกไฟล์อีกครั้งเพื่อตรวจรายการใหม่</p> :
      <section>
        <h3>ตรวจ {preview.rows.length} รายการจาก {preview.file}</h3>
        <div className="cl-preview">{preview.rows.map((e,i)=><div key={e.id}>
          <div><b>{e.title}</b><small>{shortDate(e.date)} {e.doc}</small></div>
          <strong>{values[i]===null?'รวมในบิลหลักแล้ว':fmt(values[i]!,6)+' tCO₂e'}</strong>
        </div>)}</div>
        <p>เมื่อเพิ่มแล้ว คุณยังแก้ไขตัวเลขและแนบหลักฐานได้ รายงานจะบันทึกเมื่อกด “คำนวณและบันทึก”</p>
        <div className="actions">
          <button type="button" className="primary" onClick={()=>{
            onApply([...preview.keep,...preview.rows]);show(null)
            notify('เพิ่มแล้ว ' + preview.rows.length + ' รายการ ตรวจยอดด้านล่างก่อนบันทึก')
          }}>เพิ่ม {preview.rows.length} รายการ</button>
          <button type="button" onClick={clear}>ยกเลิก</button>
        </div>
      </section>)}
  </details>
}

// The same form is available before sign-in so an organization can prepare its data first.
export function PrepareCSV() {
  const [sector,chooseSector]=useState(industries[0])
  const [pid,chooseProcess]=useState(processes(sector)[0].id)
  const [method,chooseMethod]=useState('grid')
  const process=processes(sector).find(p=>p.id===pid)!
  function change(s:string,p:Process) {
    chooseSector(s)
    chooseProcess(p.id)
    if (!choices(p).includes(method)) chooseMethod(p.first)
  }
  return <section className="box cl-import cl-prepare">
    <h2>เตรียมข้อมูลใน Excel</h2>
    <p>เลือกกิจกรรมแล้วดาวน์โหลดแบบฟอร์ม CSV แยกไฟล์ตามประเภทกิจกรรม เช่น แยกค่าไฟออกจากค่าน้ำมัน</p>
    <div className="fields">
      <label>อุตสาหกรรม
        <select value={sector} onChange={e=>change(e.target.value,processes(e.target.value)[0])}>
          {industries.map(s=><option key={s}>{s}</option>)}
        </select>
      </label>
      <label>กระบวนการผลิตหรือรูปแบบธุรกิจ
        <select value={pid} onChange={e=>change(sector,processes(sector).find(p=>p.id===e.target.value)!)}>
          {processes(sector).map(p=><option value={p.id} key={p.id}>{p.label}</option>)}
        </select>
      </label>
      <label>กิจกรรม
        <select value={method} onChange={e=>chooseMethod(e.target.value)}>
          {choices(process).map(k=><option value={k} key={k}>{methods[k].name}</option>)}
        </select>
      </label>
      <button type="button" className="primary" onClick={()=>download(template(method,process),'text/csv;charset=utf-8','CarbonLens-'+method+'.csv')}>
        <FileDown/> ดาวน์โหลดแบบฟอร์ม CSV
      </button>
    </div>
    <p>{methods[method].help}</p>
    <small>เก็บหัวตารางไว้ เริ่มกรอกที่แถว 2 ตรวจหน่วยและตัวเลือกให้ตรงกับบิล แล้วบันทึกเป็น CSV UTF-8</small>
    <p>เมื่อกรอกเสร็จแล้ว ให้กด <a href="#/new">เริ่มประเมิน</a> เลือกกระบวนการเดิม แล้วเลือก “นำเข้าจากไฟล์ CSV” ในส่วนข้อมูลกิจกรรม</p>
  </section>
}
