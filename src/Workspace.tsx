import {Backup} from "./Backup.tsx"
import { useState, useEffect } from 'react'
import {
  FileDown,
  History,
  Plus,
  Printer,
  ExternalLink,
  Paperclip,
  Trash2,
  CloudDownload,
  Layers,
} from 'lucide-react'
import { fmt, num, shortDate } from './utils/format.ts'
import { processes } from './config/processes.ts'
import { industries } from './config/methods.ts'
import { OpenData, activity } from './OpenData.tsx'
import { links, factors, VERSION } from './config/factors.ts'
import { parseTgo } from './integrations/tgo.ts'
import type { Reference } from './integrations/tgo.ts'
import { Credit } from './Credit.tsx'
import { download, csv } from './reports/exports.ts'
import { Report } from './reports/Report.tsx'
import { Editor, upload } from './Editor.tsx'
import { api, go, errorText } from './http.ts'
import type { Session, Row, Saved } from './http.ts'

import type {Role} from './http.ts'
import {evidencePath} from './http.ts'
function HistoryPage({role}:{role:Role}) {
  const [rows, set] = useState<Row[] | null>(null),
    [filter, search] = useState(''),
    [sector, select] = useState(''),
    [kind, setKind] = useState('all'),
    [error, err] = useState('')
  useEffect(() => {
    api<Row[]>('reports')
      .then(set)
      .catch((e) => err(errorText(e)))
  }, [])
  const records = rows?.filter(
    (x) =>
      (kind==='all' || (kind==='example') === Boolean(x.demo)) &&
      (!sector || x.profile.industry === sector) &&
      [x.profile.org, x.profile.site, x.profile.province, x.profile.from, x.profile.to,
        +x.profile.from.slice(0,4)+543, +x.profile.to.slice(0,4)+543]
        .join(' ')
        .toLowerCase()
        .includes(filter.trim().toLowerCase()),
  )
  return (
    <div className="shell workspace">
      <div className="split">
        <h1>
          <History /> รายงานของฉัน
        </h1>
        {role!=='viewer'&&<div className="actions">
          <a className="btn" href="#/new/demo">
            ลองข้อมูลตัวอย่าง
          </a>
          <a className="btn primary" href="#/new">
            <Plus />
            เริ่มประเมิน
          </a>
        </div>}
      </div>
      <div className="cl-tools"><a href="#/pilot">ดูตัวอย่างจาก BEM</a><a href="#/account">บัญชีและสมาชิกในทีม</a></div>
      {role==="owner"&&<Backup/>}
      <section className="box">
        <div className="fields">
          <label>
            ค้นหาชื่อองค์กร สถานที่ หรือปี
            <input
              type="search"
              value={filter}
              onChange={(e) => search(e.target.value)}
              placeholder="เช่น ระยอง 2569 หรือ 2026"
            />
          </label>
          <label>
            อุตสาหกรรม
            <select value={sector} onChange={(e) => select(e.target.value)}>
              <option value="">ทุกอุตสาหกรรม</option>
              {industries.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
        </div>
        {rows?.some(x=>x.demo) && (
          <div className="cl-kinds" role="group" aria-label="แยกตามประเภทรายงาน">
            {([['all','ทั้งหมด',rows.length],['org','ข้อมูลองค์กร',rows.filter(x=>!x.demo).length],
              ['example','ข้อมูลตัวอย่าง',rows.filter(x=>x.demo).length]] as const).map(([value,title,count])=>
              <button key={value} type="button" aria-pressed={kind===value} onClick={()=>setKind(value)}>
                {title} ({count})
              </button>)}
          </div>
        )}
        {error ? (
          <p role="alert">{error}</p>
        ) : !records ? (
          <p>กำลังเปิดรายงาน…</p>
        ) : records.length ? (
          records.map((x) => (
            <a key={x.id} href={'#/report/' + x.id} className="row">
              <div>
                <b>
                  {x.demo ? <span className="cl-sample">ตัวอย่าง</span> : null}
                  {x.profile.org} · {x.profile.site}
                </b>
                <small>
                  {x.profile.industry} ·{' '}
                  {processes(x.profile.industry).find((p) => p.id === x.process)?.label}
                </small>
                <small>
                  {shortDate(x.profile.from)} – {shortDate(x.profile.to)}
                </small>
              </div>
              <div>
                <strong>{x.total === null ? 'ยังไม่มีข้อมูล' : fmt(x.total, 6) + ' tCO₂e'}</strong>
                <small>
                  {x.count} รายการ · ฉบับที่ {x.rev}
                </small>
              </div>
            </a>
          ))
        ) : (
          <div className="empty">
            <Layers />
            <h2>{rows?.length ? 'ไม่พบรายงาน ลองเปลี่ยนคำค้นหรือตัวกรอง' : 'ยังไม่มีรายงาน'}</h2>
            {role!=='viewer'&&<><p>เริ่มประเมินเพื่อกรอกข้อมูลจากบิล นำเข้าตาราง CSV หรือเปิดไฟล์ JSON จาก CarbonLens</p>
            <a className="btn primary" href="#/new">
              เริ่มกรอกข้อมูล
            </a></>}
          </div>
        )}
      </section>
    </div>
  )
}
export function Catalog({ s }: { s: Session | null }) {
  const f={version:VERSION,factors}
  const [q, search] = useState(''),
    [error, err] = useState(''),
    [data, load] = useState<Reference[]>([]),
    [busy, toggle] = useState(false)
  const [origin, source] = useState('')
  function display(r: { refs: Reference[]; ignored: number }, name: string) {
    load(r.refs)
    source(name + ' · ข้าม ' + r.ignored + ' รายการที่ไม่เข้าเกณฑ์')
  }
  async function importRefs(f: File) {
    toggle(true)
    err('')
    load([])
    try {
      if (f.size > 8000000) throw Error('ไฟล์เกิน 8 MB')
      display(parseTgo(JSON.parse(await f.text())), 'ไฟล์ที่เลือก')
    } catch (e) {
      err(e instanceof SyntaxError ? 'รูปแบบ JSON ไม่ถูกต้อง' : errorText(e))
    } finally {
      toggle(false)
    }
  }
  async function fetchRefs(label: string) {
    toggle(true)
    err('')
    load([])
    try {
      const r = await api<{ refs: Reference[]; ignored: number }>('tgo', 'POST', { label })
      display(r, 'API อบก.')
    } catch (e) {
      err(errorText(e))
    } finally {
      toggle(false)
    }
  }
  return (
    <div className="shell workspace">
      <h1>ค่าการปล่อยก๊าซเรือนกระจก (EF)</h1>
      <OpenData ef/>
      <section className="box">
        <div className="split">
          <h2>ค่าที่ใช้คำนวณ · {f.version}</h2>
          <a href={links.cfo} target="_blank" rel="noreferrer">
            ดูตาราง CFO ของ อบก. <ExternalLink />
          </a>
        </div>
        <p>ค่า EF บอกว่าการใช้ไฟฟ้า 1 kWh หรือน้ำมัน 1 ลิตร ปล่อยก๊าซเรือนกระจกกี่กิโลกรัมเทียบเท่าคาร์บอนไดออกไซด์ ตรวจหน่วยและปีให้ตรงกับข้อมูลของคุณ</p>
        <label>
          ค้นหาชื่อกิจกรรมหรือแหล่งอ้างอิง
          <input type="search" value={q} onChange={(e) => search(e.target.value)} />
        </label>
        {error && <div role="alert">{error}</div>}
        <div className="actions">
          {s?.signedIn && s.tgo && ['CFO', 'CFP'].map((l) => (
            <button key={l} onClick={() => fetchRefs(l)} disabled={busy}>
              <CloudDownload />
              ดึงค่า {l} ผ่าน Partner API
            </button>
          ))}
          <small>
            {!s?.tgo ? 'ยังไม่มีรหัสสำหรับ Partner API ของ อบก. คุณเทียบกับตารางด้านบนหรือเลือกไฟล์ JSON ได้' : s.signedIn ? 'ค่าจาก API ใช้ตรวจสอบเท่านั้น' : <a href="#/login">เข้าสู่ระบบเพื่อใช้ Partner API</a>}
          </small>
        </div>
        <details>
          <summary>เปรียบเทียบกับไฟล์ JSON ของ อบก.</summary>
          <label>
            เลือกไฟล์ CFO หรือ CFP ที่ไม่มีรหัสเข้าถึง (Token) ขนาดไม่เกิน 8 MB
            <input
              type="file"
              accept=".json"
              disabled={busy}
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) importRefs(file)
                e.target.value = ''
              }}
            />
          </label>
          <small>เว็บอ่านไฟล์นี้ในเครื่องของคุณ ค่าที่ใช้คำนวณจะยังเหมือนเดิม</small>
        </details>
        {data.length > 0 && (
          <details open>
            <summary>
              {origin} · อ่านได้ {data.length} ค่า
            </summary>
            <small>แสดงสูงสุด 100 รายการต่อการค้นหา</small>
            {data
              .filter((r) => (r.name + r.code + r.source).toLowerCase().includes(q.toLowerCase()))
              .slice(0, 100)
              .map((r, i) => (
                <p key={i}>
                  {r.label} · {r.code} {r.name} · {r.value} ต่อ {r.unit} · {r.source} {r.updated}
                </p>
              ))}
          </details>
        )}
        {!Object.entries(factors).some(([k,r])=>(k+activity(k)+r.source+r.unit).toLowerCase().includes(q.trim().toLowerCase())) && <p>ไม่พบกิจกรรมนี้ ลองค้นด้วยชื่อเชื้อเพลิงหรือหน่วยที่ใช้</p>}
        {Object.entries(f.factors)
          .filter(([k, r]) => (k + activity(k) + r.source + r.unit).toLowerCase().includes(q.trim().toLowerCase()))
          .map(([k, r]) => (
            <a className="row" key={k} href={r.url} target="_blank" rel="noreferrer">
              <div>
                <b>
                  {activity(k)}
                </b>
                <small>{r.source}</small>
              </div>
              <strong>
                {num(r.value)} / {r.unit}
              </strong>
            </a>
          ))}
      </section>
    </div>
  )
}
function Results({ r, reload,role }: { role:Role; r: Saved; reload: () => void }) {
  const [error, err] = useState(''),
    [busy, toggle] = useState(false)
  const latest = r.latest === r.rev
  async function perform(fn: () => Promise<unknown>) {
    toggle(true)
    err('')
    try {
      await fn()
    } catch (e) {
      err(errorText(e))
    } finally {
      toggle(false)
    }
  }
  const prefix = 'CarbonLens-' + r.id.slice(0, 8) + '-v' + r.rev
  return (
    <>
      <div className="split">
        <div>
          <h1>ผลการประเมิน{r.b.demo ? ' · ตัวอย่าง' : ''}</h1>
          <small>
            {r.b.profile.org} · {r.processInfo.label} · บันทึกเมื่อ{' '}
            {new Date(r.created).toLocaleString('th-TH')}
          </small>
        </div>
        <div className="actions noPrint">
          <select
            aria-label="เลือกรายงานฉบับที่ต้องการดู"
            value={r.rev}
            onChange={(e) => go('report/' + r.id + '/' + e.target.value)}
          >
            {Array.from({ length: r.latest }, (_, i) => (
              <option key={i} value={i + 1}>
                ฉบับที่ {i + 1}
              </option>
            ))}
          </select>
          {latest && role!=='viewer' && (
            <a className="btn" href={'#/edit/' + r.id}>
              แก้ไข
            </a>
          )}
          <button
            onClick={() =>
              download(csv(r.b, r.s, r.processInfo.label), 'text/csv;charset=utf-8', prefix + '.csv')
            }
          >
            <FileDown />
            CSV
          </button>
          <button
            onClick={() =>
              download(
                JSON.stringify({ ...r.b, process: r.process }, null, 2),
                'application/json',
                prefix + '.json',
              )
            }
          >
            JSON
          </button>
          <button onClick={() => window.print()}>
            <Printer />
            พิมพ์ / PDF
          </button>
        </div>
      </div>
      <div className="metrics">
        <div>
          <small>รวมรายการที่คำนวณได้</small>
          <strong>{r.s.active.length ? fmt(r.s.total, 6) : '—'}</strong>tCO₂e
        </div>
        {r.s.totals.map((x) => (
          <div key={x.scope}>
            <small>Scope {x.scope}</small>
            <strong>{x.count ? fmt(x.tonnes, 6) : 'ยังไม่มีข้อมูล'}</strong>
            <small>{x.count} รายการ</small>
            <progress value={x.tonnes} max={r.s.total || 1} />
          </div>
        ))}
      </div>
      <p className={r.processInfo.blocked ? 'warn' : 'hint'}>{r.processInfo.note}</p>
      <div className="split noPrint">
        <a href="#/history">รายงานของฉัน</a>
        {latest && (
          <a className="btn primary" href={'#/credits/' + r.id}>
            จับคู่โครงการคาร์บอนเครดิต
          </a>
        )}
      </div>
      <Report b={r.b} s={r.s} />
      {role==="owner"&&latest&&<Backup report={r}/>}
      <section className="box noPrint">
        <h2>
          <Paperclip /> หลักฐานของรอบนี้
        </h2>
        <small>รายงานทุกฉบับในรอบนี้ใช้ไฟล์ร่วมกัน เมื่อลบไฟล์แล้วจะเปิดจากฉบับเก่าไม่ได้</small>
        {r.files.map((f) => (
          <div className="row" key={f.id}>
            <div>
              <a href={evidencePath(f.id)} download>
                {f.file}
              </a>
              <small>
                {r.b.items.find((e) => e.id === f.entry)?.title || 'รายการจากรุ่นอื่น'} · SHA-256{' '}
                {f.hash.slice(0, 16)}…
              </small>
            </div>
            {role==='owner'&&<button
              className="red"
              disabled={busy}
              onClick={() => {
                if (confirm('ต้องการลบไฟล์นี้ออกจากรายงานทุกฉบับในรอบนี้หรือไม่'))
                  perform(async () => {
                    await api('files/' + f.id, 'DELETE')
                    reload()
                  })
              }}
            >
              <Trash2 />
              ลบ
            </button>}
          </div>
        ))}
        {latest && role!=='viewer' && (
          <form
            className="actions"
            onSubmit={(e) => {
              e.preventDefault()
              const d = new FormData(e.currentTarget)
              const form = e.currentTarget
              perform(async () => {
                await upload(r.id, String(d.get('entry')), d.get('proof') as File)
                form.reset()
                reload()
              })
            }}
          >
            <label>
              กิจกรรม
              <select name="entry">
                {r.b.items.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              ไฟล์ PDF, JPG, PNG ไม่เกิน 10 MB
              <input required type="file" name="proof" accept=".pdf,.png,.jpg,.jpeg" />
            </label>
            <button disabled={busy}>แนบไฟล์</button>
          </form>
        )}
        <details>
          <summary>ประวัติการทำรายการ</summary>
          {r.events.map((x, i) => (
            <p key={i}>
              {new Date(x.created).toLocaleString('th-TH')} · {x.event}
            </p>
          ))}
        </details>
        {error && <div role="alert">{error}</div>}
        {latest && role==='owner' && (
          <button
            disabled={busy}
            className="red"
            onClick={() => {
              if (confirm('ต้องการลบรายงานทุกฉบับและแผนชดเชยของรอบนี้หรือไม่ เมื่อลบแล้วจะกู้คืนจากระบบไม่ได้'))
                perform(async () => {
                  await api('reports/' + r.id, 'DELETE')
                  go('history')
                })
            }}
          >
            <Trash2 />
            ลบรอบนี้
          </button>
        )}
      </section>
    </>
  )
}
export function Workspace({ page, id, rev, s,role }: { role:Role; page: string; id?: string; rev?: string; s: Session }) {
  const [data, set] = useState<Saved>(),
    [error, err] = useState('')
  const read = () =>
    api<Saved>('reports/' + id + (rev ? '?rev=' + encodeURIComponent(rev) : ''))
      .then(set)
      .catch((e) => err(errorText(e)))
  useEffect(() => {
    if (id && page !== 'new') read()
  }, [page, id, rev])
  if (page === 'history') return <HistoryPage role={role}/>
  if(role==='viewer' && (page==='new'||page==='edit'))return <div className="shell box">คุณเปิดดูรายงานได้ แต่แก้ไขไม่ได้ <a href="#/history">เปิดประวัติ</a></div>
  if (page === 'factors') return <Catalog s={s} />
  if (error)
    return (
      <section className="shell box">
        <p role="alert">{error}</p>
        <a href="#/history">กลับไปที่ประวัติ</a>
      </section>
    )
  if (!data && page !== 'new')
    return <div className="shell">{id ? 'กำลังเปิดรายงาน…' : <a href="#/history">เลือกรอบประเมิน</a>}</div>
  return (
    <>
      <div className="steps noPrint">
        {['กรอกข้อมูล', 'ดูผลประเมิน', 'จับคู่เครดิต'].map((t, i) => (
          <button
            key={i}
            className={
              ['new', 'edit'].includes(page)
                ? i === 0
                  ? 'current'
                  : ''
                : i === (page === 'report' ? 1 : 2)
                  ? 'current'
                  : ''
            }
            disabled={(role==='viewer'&&i===0)||!data || data.rev !== data.latest}
            onClick={() => {
              if (data && page !== 'edit') go(['edit', 'report', 'credits'][i] + '/' + data.id)
              else if (data && i > 0 && confirm('ยังไม่ได้บันทึกการแก้ไข ออกจากหน้านี้เลยไหม'))
                go(['edit', 'report', 'credits'][i] + '/' + data.id)
            }}
          >
            <span>{i + 1}</span>
            {t}
          </button>
        ))}
      </div>
      {page === 'new' || page === 'edit' ? (
        <Editor saved={data} demo={id === 'demo'} />
      ) : (
        <div className="shell workspace">
          {page === 'report' ? (
            <Results role={role} r={data!} reload={read} />
          ) : (
            <Credit readOnly={role==='viewer'} key={data!.id + data!.rev} r={data!} />
          )}
        </div>
      )}
    </>
  )
}
