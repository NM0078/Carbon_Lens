import { useState, useEffect, useRef } from 'react'
import {
  Truck,
  Layers,
  Factory,
  Sprout,
  Anvil,
  ClipboardCheck,
  CheckCircle2,
  Circle,
  Calculator,
  Paperclip,
  Trash2,
  Plus,
  UploadCloud,
  FileText,
  ClipboardList,
} from 'lucide-react'
import { VERSION } from './config/factors.ts'
import { scopeLabels, scopes, methods, industries, enabledFields } from './config/methods.ts'
import { processes, choices } from './config/processes.ts'
import type { Process } from './config/processes.ts'
import { boundaries, statusNames, qualityNames } from './models/types.ts'
import type { Book, Entry, Profile } from './models/types.ts'
import { validateBook, validateImport } from './validation/book.ts'
import { ActivityImport } from './ActivityImport.tsx'
import { calculate } from './core/calculate.ts'
import { blank, createEntry } from './data/defaults.ts'
import { demoBook } from './data/demo.ts'
import provinces from './data/provinces.json'
import { fmt } from './utils/format.ts'
import { api, go, errorText } from './http.ts'
import type { Saved } from './http.ts'
const icons = [Truck, Layers, Factory, Sprout, Anvil]
function row(p: Profile, proc: Process, k = proc.first) {
  const e = createEntry(p, k)
  if (proc.id === 'bus' && k === 'road') e.values.vehicle = 'bus'
  if (proc.id === 'ev' && k === 'grid') e.values.meter = 'ev'
  return e
}
function empty(): Book {
  const p = blank()
  p.from = p.to.slice(0, 4) + '-01-01'
  return { profile: p, version: VERSION, items: [], demo: false }
}
export async function upload(id: string, entry: string, f: File) {
  if (!['image/jpeg', 'image/png', 'application/pdf'].includes(f.type) || f.size > 10485760)
    throw Error('ใช้ไฟล์ PDF, JPG หรือ PNG ขนาดไม่เกิน 10 MB')
  return api(
    'reports/' + id + '/files?entry=' + encodeURIComponent(entry) + '&name=' + encodeURIComponent(f.name),
    'POST',
    f,
  )
}
export function Editor({ saved, demo = false }: { saved?: Saved; demo?: boolean }) {
  const [b, set] = useState<Book>(() => saved?.b ?? (demo ? demoBook() : empty()))
  const [pid, pick] = useState(saved?.process || (demo ? 'logistics' : ''))
  const [files, attach] = useState<Record<string, File>>({})
  const [imported, setImported] = useState<number | null>(null)
  const [busy, setBusy] = useState(false),
    [error, err] = useState(''),
    [dirty, change] = useState(false)
  const [orgs, load] = useState<{ org: string; site: string }[]>([])
  const uploadInput = useRef<HTMLInputElement>(null)
  // Only untouched blank rows follow the end date. Recorded dates must stay on their original day.
  const autoDates = useRef(new Set<string>())
  const p = b.profile,
    procs = processes(p.industry),
    proc = procs.find((x) => x.id === pid)
  useEffect(() => {
    api<typeof orgs>('organizations?kind=org')
      .then(load)
      .catch((e) => err(errorText(e)))
  }, [])
  useEffect(() => {
    const check = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    const clicked = (e: MouseEvent) => {
      if (
        dirty &&
        (e.target as Element)?.closest('a:not([target])') &&
        !confirm('คุณยังไม่ได้บันทึกการแก้ไข ต้องการออกจากหน้านี้หรือไม่')
      )
        e.preventDefault()
    }
    window.addEventListener('beforeunload', check)
    document.addEventListener('click', clicked, true)
    return () => {
      window.removeEventListener('beforeunload', check)
      document.removeEventListener('click', clicked, true)
    }
  }, [dirty])
  function update(data: Partial<Book>) {
    set({ ...b, ...data })
    change(true)
    err('')
  }
  function profile(key: keyof Profile, value: string) {
    const items = key === 'to'
      ? b.items.map((e) => (autoDates.current.has(e.id) ? { ...e, date: value } : e))
      : b.items
    update({ profile: { ...p, [key]: value }, items })
  }
  function replace(e: Entry, next: Partial<Entry>) {
    autoDates.current.delete(e.id)
    update({ items: b.items.map((i) => (i.id === e.id ? { ...e, ...next } : i)) })
  }
  function switchIndustry(industry: string) {
    if (p.industry === industry || saved) return
    if (b.items.length && !confirm('หากเปลี่ยนอุตสาหกรรม รายการที่กรอกและไฟล์ที่เพิ่งแนบจะถูกล้าง ต้องการเปลี่ยนหรือไม่')) return
    autoDates.current.clear()
    setImported(null)
    update({ profile: { ...p, industry }, items: [] })
    pick('')
    attach({})
  }
  function switchProcess(v: string) {
    const next = procs.find((t) => t.id === v)
    if (!next) return
    if (b.items.length && !confirm('หากเปลี่ยนกระบวนการ คุณต้องกรอกกิจกรรมและแนบไฟล์ใหม่ ต้องการเปลี่ยนหรือไม่')) return
    pick(v)
    attach({})
    setImported(null)
    const first = row(p, next)
    autoDates.current = new Set([first.id])
    update({ items: [first] })
  }
  async function importBook(f: File) {
    try {
      if (f.size > 450000) throw Error('ไฟล์ใหญ่เกินไป กรุณาเลือกไฟล์ขนาดไม่เกิน 450 KB')
      const data = JSON.parse((await f.text()).replace(/^\uFEFF/, ''))
      const book = validateImport(data?.b ?? data?.book ?? data)
      const invalidId = book.items.findIndex((e) => !/^[\w-]{1,80}$/.test(e.id))
      if (invalidId !== -1) throw Error('รหัสกิจกรรมที่ ' + (invalidId + 1) + ' ไม่ถูกต้อง กรุณาตรวจสอบไฟล์ต้นฉบับ')
      const options = processes(book.profile.industry).filter((x) => {
        const allowed = choices(x)
        return book.items.every((e) => allowed.includes(e.method))
      })
      if (!options.length || (data.process && !options.some((x) => x.id === data.process)))
        throw Error('กิจกรรมในไฟล์ไม่ตรงกับกระบวนการที่ระบุ กรุณาตรวจสอบไฟล์ต้นฉบับ')
      const process = options.find((x) => x.id === data.process) ?? (options.length === 1 ? options[0] : undefined)
      if (dirty && !confirm('ต้องการใช้ข้อมูลจากไฟล์แทนข้อมูลที่กรอกไว้หรือไม่')) return
      pick(process?.id || '')
      autoDates.current.clear()
      set(book)
      setImported(book.items.length)
      attach({})
      change(true)
      err('')
    } catch (e) {
      err(e instanceof SyntaxError
        ? 'อ่านไฟล์ไม่ได้ กรุณาเลือกไฟล์ JSON ที่ส่งออกจาก CarbonLens'
        : e instanceof TypeError || e instanceof DOMException
          ? 'อ่านข้อมูลไม่สำเร็จ กรุณาตรวจสอบไฟล์แล้วลองอีกครั้ง'
          : 'นำเข้าไฟล์ไม่ได้ ' + errorText(e))
    }
  }
  function add(k: string) {
    if (!proc) return
    if (b.items.length >= 180) {
      err('ครบ 180 กิจกรรมแล้ว กรุณาเริ่มรอบใหม่หากต้องการเพิ่มกิจกรรม')
      return
    }
    const added = row(p, proc, k)
    autoDates.current.add(added.id)
    update({ items: [...b.items, added] })
    requestAnimationFrame(() =>
      document.querySelector('.activity:last-of-type')?.scrollIntoView({ block: 'center' }),
    )
  }
  const states = b.items.map((e) => {
    try {
      return { r: calculate(e), message: '' }
    } catch (ex) {
      return { r: null, message: errorText(ex) }
    }
  })
  async function submit() {
    if (!proc || busy) return
    setBusy(true)
    err('')
    try {
      const book = validateBook({
        ...b,
        items: b.items.map((e) => ({ ...e, title: e.title.trim() || methods[e.method].name })),
      })
      const out = await api<Saved>(saved ? 'reports/' + saved.id : 'reports', saved ? 'PUT' : 'POST', {
        book,
        process: pid,
        rev: saved?.rev,
      })
      // ถ้าอัปโหลดไม่สำเร็จ ต้องแจ้งว่าผลถูกบันทึกแล้ว ไม่สร้างรอบซ้ำ
      const failed = []
      for (const e of book.items)
        if (files[e.id]) {
          try {
            await upload(out.id, e.id, files[e.id])
          } catch {
            failed.push(e.title)
          }
        }
      change(false)
      if (failed.length)
        alert('บันทึกผลแล้ว แต่ยังแนบไฟล์ไม่ได้สำหรับรายการ ' + failed.join(', ') + ' ลองแนบไฟล์อีกครั้งในหน้าผลการประเมิน')
      go('report/' + out.id)
    } catch (e) {
      err(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <div className="banner">
        <div className="shell">
          <h1>
            คำนวณการปล่อย<em>ก๊าซเรือนกระจก</em>
          </h1>
          <p>เลือกอุตสาหกรรมของคุณ แล้วกรอกยอดตามบิล ใบแจ้งหนี้ หรือบันทึกการใช้งาน</p>
        </div>
      </div>
      <div className="shell">
        <div className="sectors">
          {industries.map((k, i) => {
            const Icon = icons[i]
            return (
              <button
                key={k}
                disabled={!!saved && k !== p.industry}
                aria-pressed={p.industry === k}
                onClick={() => switchIndustry(k)}
              >
                <Icon />
                {k}
                {k === p.industry && <CheckCircle2 />}
              </button>
            )
          })}
        </div>
        {b.demo && (
          <p className="hint">
            คุณกำลังลองใช้ข้อมูลตัวอย่าง แก้ไขได้โดยที่รายงานยังมีป้าย “ตัวอย่าง”{' '}
            <a href="#/new" onClick={(ev) => {
              // A demo file imported into a new report may already be on this route.
              if (!ev.defaultPrevented && !saved && !demo) {
                autoDates.current.clear()
                setImported(null)
                set(empty())
                pick('')
                attach({})
                change(false)
                err('')
              }
            }}>กรอกข้อมูลขององค์กร</a>
          </p>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
          className="editor"
        >
          <fieldset className="box formbox" disabled={busy}>
            <div className="split">
              <h2>
                <span className="num">1</span> องค์กรและรอบประเมิน
              </h2>
              {!saved && (
                <div className="actions mini">
                  {!b.demo && <a href="#/new/demo">ลองข้อมูลตัวอย่าง</a>}
                  <button type="button" onClick={() => uploadInput.current?.click()}>
                    <FileText />
                    นำเข้ารายงาน JSON
                  </button>
                  <input
                    type="file"
                    hidden
                    ref={uploadInput}
                    accept=".json"
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      if (f) importBook(f)
                      e.target.value = ''
                    }}
                  />
                </div>
              )}
            </div>
            {imported !== null && (
              <p role="status" className="hint">
                นำเข้าจากไฟล์แล้ว {imported} กิจกรรม {pid ? '' : 'เลือกกระบวนการด้านล่างก่อนบันทึก '}
                ไฟล์ JSON ไม่มีเอกสารแนบ หากต้องการเก็บหลักฐาน กรุณาแนบไฟล์อีกครั้ง
              </p>
            )}
            <div className="fields">
              <label>
                กระบวนการผลิตหรือรูปแบบธุรกิจ *
                <select
                  required
                  value={pid}
                  disabled={!!saved}
                  onChange={(e) => {
                    if (!pid && b.items.length) {
                      pick(e.target.value)
                      change(true)
                    } else switchProcess(e.target.value)
                  }}
                >
                  <option value="" disabled>
                    เลือกกระบวนการ
                  </option>
                  {procs.map((t) => (
                    <option
                      key={t.id}
                      value={t.id}
                      disabled={!pid && b.items.some((entry) => !choices(t).includes(entry.method))}
                    >
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                เกณฑ์กำหนดขอบเขตองค์กร *
                <select value={p.boundary} onChange={(e) => profile('boundary', e.target.value)}>
                  {boundaries.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </label>
              <label>
                ชื่อองค์กร *
                <input
                  required
                  list="orgs"
                  maxLength={120}
                  value={p.org}
                  placeholder="ชื่อบริษัทหรือกิจการ"
                  onChange={(e) => profile('org', e.target.value)}
                />
                <datalist id="orgs">
                  {[...new Set(orgs.map((x) => x.org))].map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </datalist>
              </label>
              <label>
                สถานประกอบการ *
                <input
                  required
                  list="sites"
                  maxLength={120}
                  value={p.site}
                  placeholder="เช่น สำนักงานใหญ่ หรือโรงงานระยอง"
                  onChange={(e) => profile('site', e.target.value)}
                />
                <datalist id="sites">
                  {[...new Set(orgs.filter((x) => x.org === p.org).map((x) => x.site))].map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </datalist>
              </label>
              {(['from', 'to'] as const).map((k, i) => (
                <label key={k}>
                  {i ? 'วันสิ้นสุด' : 'วันเริ่มต้น'}รอบประเมิน *
                  <input type="date" required value={p[k]} onChange={(e) => profile(k, e.target.value)} />
                </label>
              ))}
            </div>
            <details>
              <summary>ข้อมูลเพิ่มเติมขององค์กร</summary>
              <div className="fields">
                <label>
                  จังหวัด
                  <select value={p.province} onChange={(e) => profile('province', e.target.value)}>
                    <option value="">ไม่ระบุ</option>
                    {provinces.map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </label>
                <label>
                  ผู้จัดทำ
                  <input maxLength={500} value={p.owner} onChange={(e) => profile('owner', e.target.value)} />
                </label>
                <label className="wide">
                  เกณฑ์ที่ใช้เลือกกิจกรรมใน Scope 3
                  <input maxLength={500} value={p.coverage} onChange={(e) => profile('coverage', e.target.value)} />
                </label>
              </div>
            </details>
            <h2 className="strip">
              <span className="num">2</span> ข้อมูลกิจกรรม ({p.industry})
            </h2>
            {!proc ? (
              <p className="hint">
                <ClipboardList />
                เลือกกระบวนการหรือรูปแบบธุรกิจด้านบน แล้วกรอกข้อมูลแต่ละกิจกรรมที่นี่
              </p>
            ) : (
              <>
                <p className={proc.blocked ? 'warn' : 'hint'}>{proc.note}</p>
                {!b.demo && (
                  <ActivityImport
                    book={b}
                    process={proc}
                    untouched={Array.from(autoDates.current).filter(id => !files[id])}
                    onApply={(items: Entry[]) => {
                      autoDates.current.clear()
                      update({ items })
                      setImported(null)
                    }}
                  />
                )}
                <p className="help">กรอกยอดตามหน่วยที่ระบุ เช่น 1,250.50 ถ้ายอดเป็นศูนย์ให้ใส่ 0 ถ้ายังไม่รู้ยอดให้เลือก “รอข้อมูล”</p>
                {b.items.map((e, i) => {
                  const m = methods[e.method],
                    v = e.values
                  const setFile = (f?: File) => {
                    if (f) {
                      if (
                        !['image/jpeg', 'image/png', 'application/pdf'].includes(f.type) ||
                        f.size > 10485760
                      ) {
                        err('ใช้ไฟล์ PDF, JPG หรือ PNG ขนาดไม่เกิน 10 MB')
                        return
                      }
                      err('')
                      autoDates.current.delete(e.id)
                      attach({ ...files, [e.id]: f })
                      change(true)
                    }
                  }
                  return (
                    <article className="activity" key={e.id}>
                      <div className="split">
                        <h3>
                          {i + 1}. {m.name} <small>Scope {m.scope}</small>
                        </h3>
                        <button
                          type="button"
                          className="red"
                          aria-label="ลบกิจกรรม"
                          onClick={() => {
                            if (!confirm('ลบกิจกรรมนี้ออกจากรอบประเมินไหม')) return
                            autoDates.current.delete(e.id)
                            const remaining = { ...files }
                            delete remaining[e.id]
                            attach(remaining)
                            update({ items: b.items.filter((t) => t.id !== e.id) })
                          }}
                        >
                          <Trash2 />
                        </button>
                      </div>
                      <div className="fields">
                        <label>
                          กิจกรรม
                          <select
                            value={e.method}
                            onChange={(ev) => {
                              const next = row(p, proc, ev.target.value)
                              replace(e, { method: next.method, values: next.values, title: '' })
                            }}
                          >
                            {choices(proc).map((k) => (
                              <option key={k} value={k}>
                                {methods[k].name}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label>
                          สถานะข้อมูล
                          <select
                            value={e.status}
                            onChange={(ev) => replace(e, { status: ev.target.value as Entry['status'] })}
                          >
                            {Object.entries(statusNames).map(([id, name]) => (
                              <option key={id} value={id}>
                                {name}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>
                      <p className="help">{m.help}</p>
                      <div className="fields">
                        {e.status === 'ready' &&
                          enabledFields(e.method, v).map((f) => (
                            <label key={f.key} className={f.text ? 'wide' : ''}>
                              {f.title}
                              {f.unit ? ' (' + f.unit + ')' : ''} *
                              {f.choices ? (
                                <select
                                  value={v[f.key]}
                                  onChange={(ev) => {
                                    const next = { ...v, [f.key]: ev.target.value }
                                    if (f.key === 'mode')
                                      Object.assign(next, { quantity: '', ef: '', ref: '', people: '1' })
                                    if (f.key === 'meter' && next.meter === 'included') next.market = 'none'
                                    if (f.key === 'meter' || f.key === 'market')
                                      Object.assign(next, {
                                        marketEf: '',
                                        coverage: '',
                                        residual: '',
                                        contract: '',
                                      })
                                    replace(e, { values: next })
                                  }}
                                >
                                  {Object.entries(f.choices).map(([k, n]) => (
                                    <option key={k} value={k}>
                                      {n}
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <input
                                  required
                                  inputMode={f.text ? 'text' : 'decimal'}
                                  placeholder={f.text ? 'ชื่อเอกสาร ฉบับ ปี และเลขหน้า' : f.integer ? 'จำนวนเต็ม' : 'กรอกตัวเลข'}
                                  maxLength={f.text ? 240 : 28}
                                  value={v[f.key]}
                                  onChange={(ev) =>
                                    replace(e, { values: { ...v, [f.key]: ev.target.value } })
                                  }
                                />
                              )}
                            </label>
                          ))}
                        <label>
                          วันที่เกิดกิจกรรม *
                          <input
                            type="date"
                            min={p.from}
                            max={p.to}
                            value={e.date}
                            required
                            onChange={(ev) => replace(e, { date: ev.target.value })}
                          />
                          {e.date && ((p.from && e.date < p.from) || (p.to && e.date > p.to)) && (
                            <small className="warn">วันที่ที่กรอกอยู่นอกรอบประเมิน ลองตรวจวันที่ในบิลหรือช่วงเวลาของรอบนี้</small>
                          )}
                        </label>
                        <label>
                          เลขที่เอกสารหรือเลขเที่ยวรถ
                          <input
                            maxLength={110}
                            value={e.doc}
                            placeholder="เลขบิลหรือใบงาน"
                            onChange={(ev) => replace(e, { doc: ev.target.value })}
                          />
                        </label>
                        <label>
                          ชื่อรายการ
                          <input
                            value={e.title}
                            maxLength={120}
                            placeholder={m.name}
                            onChange={(ev) => replace(e, { title: ev.target.value })}
                          />
                        </label>
                        <label>
                          ที่มาของข้อมูล
                          <select
                            value={e.quality}
                            onChange={(ev) => replace(e, { quality: ev.target.value as Entry['quality'] })}
                          >
                            {Object.entries(qualityNames).map(([k, n]) => (
                              <option value={k} key={k}>
                                {n}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="wide">
                          {['none', 'excluded'].includes(e.status)
                            ? 'เหตุผลที่ไม่รวมกิจกรรมนี้ *'
                            : 'หมายเหตุหรือข้อจำกัดของข้อมูล'}
                          <input
                            maxLength={350}
                            value={e.note}
                            required={['none', 'excluded'].includes(e.status)}
                            onChange={(ev) => replace(e, { note: ev.target.value })}
                          />
                        </label>
                      </div>
                      <label
                        className="attach"
                        onDragOver={(ev) => ev.preventDefault()}
                        onDrop={(ev) => {
                          ev.preventDefault()
                          setFile(ev.dataTransfer.files[0])
                        }}
                      >
                        <Paperclip /> แนบหลักฐาน{' '}
                        <span>
                          <UploadCloud />
                          {files[e.id]?.name || 'เลือกไฟล์หรือลากมาวาง'}
                          <small>PDF, JPG หรือ PNG ไม่เกิน 10 MB</small>
                        </span>
                        <input
                          aria-label="แนบหลักฐาน"
                          type="file"
                          accept=".jpg,.jpeg,.png,.pdf"
                          onChange={(ev) => setFile(ev.target.files?.[0])}
                        />
                      </label>
                      {files[e.id] && (
                        <button
                          type="button"
                          onClick={() => {
                            const f = { ...files }
                            delete f[e.id]
                            attach(f)
                          }}
                        >
                          นำไฟล์ออก
                        </button>
                      )}
                      {dirty && states[i].message && <small className="warn">{states[i].message}</small>}
                      {states[i].r && (
                        <small className="ok">ปริมาณที่คำนวณได้ {fmt(states[i].r!.tonnes, 6)} tCO₂e</small>
                      )}
                    </article>
                  )
                })}
                <div className="actions">
                  <button type="button" onClick={() => add(proc.first)}>
                    <Plus />
                    เพิ่มกิจกรรม
                  </button>
                  <button type="button" onClick={() => add('grid')}>
                    เพิ่มการใช้ไฟฟ้า
                  </button>
                  <button type="button" onClick={() => add('freight')}>
                    เพิ่มการจ้างขนส่ง
                  </button>
                </div>
              </>
            )}
          </fieldset>
          <aside className="box side">
            <h2>
              <ClipboardCheck /> ตรวจข้อมูลก่อนบันทึก
            </h2>
            {scopes.map((scope) => {
              const group = b.items
                .map((e, i) => ({ ...states[i], e }))
                .filter((x) => methods[x.e.method].scope === scope)
              const issues = group.filter(
                (x) =>
                  x.message ||
                  x.e.status === 'missing' ||
                  (['none', 'excluded'].includes(x.e.status) && !x.e.note.trim()),
              )
              const ready = group.filter((x) => x.r)
              return (
                <div className="scope" key={scope}>
                  {ready.length && !issues.length ? <CheckCircle2 className="ok" /> : <Circle />}
                  <div>
                    <b>Scope {scope}</b>
                    <small>{scopeLabels[scope]}</small>
                  </div>
                  <small className={issues.length ? 'warn' : ready.length ? 'ok' : ''}>
                    {issues.length
                      ? 'ข้อมูลยังไม่ครบ'
                      : ready.length
                        ? ready.length + ' รายการ'
                        : group.length
                          ? 'ไม่นำมารวม'
                          : 'ยังไม่ประเมิน'}
                  </small>
                </div>
              )
            })}
            <details>
              <summary>ที่มาของค่า EF และสูตรคำนวณ</summary>
              <p>ใช้ชุดข้อมูล {VERSION} ดูสูตรของแต่ละกิจกรรมได้หลังบันทึก</p>
              <a href="#/factors" target="_blank">
                ดูค่าการปล่อยก๊าซเรือนกระจก (EF)
              </a>
            </details>
            <small>ยอดรวมจะนับเฉพาะรายการที่กรอกครบ คุณกลับมาเติมรายการที่รอข้อมูลได้ภายหลัง</small>
            {error && <div role="alert">{error}</div>}
            <button className="primary" disabled={!proc || !b.items.length || busy}>
              <Calculator />
              {busy ? 'กำลังบันทึก…' : 'คำนวณและบันทึก'}
            </button>
            <a className="center" href="#/history">
              ดูรอบที่บันทึกไว้
            </a>
          </aside>
        </form>
      </div>
    </>
  )
}
