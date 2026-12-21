import { methods, initialValues } from '../config/methods.ts'
import type { Process } from '../config/processes.ts'
import { choices } from '../config/processes.ts'
import type { Book, Entry } from '../models/types.ts'
import { createEntry } from '../data/defaults.ts'
import { check, validDate, validText } from '../validation/input.ts'
import { calculate } from '../core/calculate.ts'

export const maxBytes = 450000
// One activity per file. The header binds the method and units, not the order of choices.
export function columns(method: string) {
  const m = methods[method]
  return ['วันที่', 'ชื่อรายการ (' + m.name + ')', 'เลขที่เอกสาร', ...m.fields.map(f =>
    f.title + (f.unit ? ' (' + f.unit + ')' : '')), 'หมายเหตุ']
}
export function exampleValues(method: string, process: Process) {
  const v = initialValues(method)
  if (process.id === 'bus' && method === 'road') v.vehicle = 'bus'
  if (process.id === 'ev' && method === 'grid') v.meter = 'ev'
  return v
}
export function csvLine(items: string[]) {
  return items.map(s => '"' + s.replaceAll('"', '""') + '"').join(',')
}
export function template(method: string, process: Process) {
  const v = exampleValues(method, process)
  const defaults = methods[method].fields.map(f =>
    f.when && !f.when(v) ? '' : f.choices?.[v[f.key]] ?? v[f.key])
  return '\uFEFF' + csvLine(columns(method)) + '\r\n' + csvLine(['','','',...defaults,'']) + '\r\n'
}

// A quoted field may contain commas, doubled quotes, or a newline.
function records(text: string) {
  check(!/[\u0000\uFFFD]/.test(text), 'บันทึกเป็น CSV UTF-8 แล้วเลือกไฟล์อีกครั้ง')
  const delimiter = text.split(/[\r\n]/,1)[0].match(/^"?วันที่"?(,|;|\t)/)?.[1] || ','
  const rows: string[][] = []
  let row: string[] = [], field = '', quoted = false, closed = false
  const invalid = () => 'ตรวจเครื่องหมายคำพูดในแถวที่ ' + (rows.length+1)
  for (let i=0;i<=text.length;i++) {
    const c = i === text.length ? '\n' : text[i]
    if (quoted) {
      if (c !== '"') field += c
      else if (text[i+1] === '"') { field += '"'; i++ }
      else { quoted = false; closed = true }
    } else if (c === delimiter || c === '\n' || c === '\r') {
      row.push(field.trim())
      check(row.length<40, 'ไฟล์มีคอลัมน์เกินแบบฟอร์ม กรุณาตรวจสอบหัวตาราง')
      field = ''
      closed = false
      if (c !== delimiter) {
        if (c === '\r' && text[i+1] === '\n') i++
        rows.push(row)
        row = []
      }
    } else if (c === '"') {
      check(!field && !closed,invalid())
      quoted = true
    } else {
      check(!closed,invalid())
      field += c
    }
    check(field.length<=500,'แถวที่ ' + (rows.length+1) + ' มีข้อความเกิน 500 ตัวอักษรในช่องเดียว')
    check(rows.length<=2000,'ไฟล์มีแถวว่างมากเกินไป ลบแถวที่ไม่ได้ใช้แล้วลองอีกครั้ง')
  }
  check(!quoted,invalid())
  return rows
}
export function readDate(raw: string) {
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(raw)
  const local = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(raw) || /^(\d{1,2})-(\d{1,2})-(\d{4})$/.exec(raw)
  check(iso || local,'ระบุวัน เดือน และปีสี่หลัก เช่น 31/01/2569 หรือ 2026-01-31')
  const year = Number(iso ? iso[1] : local![3])
  const date = [String(year >= 2400 ? year - 543 : year), (iso || local)![2].padStart(2,'0'), (iso ? iso[3] : local![1]).padStart(2,'0')].join('-')
  check(validDate(date),'ตรวจสอบวันที่ในไฟล์อีกครั้ง')
  return date
}
function readValues(cells:string[], e:Entry) {
  const fields=methods[e.method].fields
  for (const [i,f] of fields.entries()) {
    const raw=cells[i+3]
    if (f.when && !f.when(e.values)) {
      check(!raw, 'เว้นช่อง “' + f.title + '” ไว้ เนื่องจากไม่เกี่ยวกับตัวเลือกในแถวนี้')
      continue
    }
    if (f.choices) {
      const choice = Object.entries(f.choices).find(([k,v]) => k === raw || v === raw)
      check(choice, 'ตรวจสอบช่อง “' + f.title + '” ตามรายการตัวเลือกของแบบฟอร์ม')
      e.values[f.key]=choice[0]
    } else {
      check(validText(raw) && raw.length>0, 'กรอกช่อง “' + f.title + '” ถ้าค่าที่วัดได้เป็นศูนย์ให้ใส่ 0')
      e.values[f.key]=raw
    }
  }
  calculate(e)
}
export function importRows(text:string, method:string, proc: Process, book: Book, keep:Entry[]) {
  check(!book.demo,'กรุณาเริ่มรอบใหม่เพื่อกรอกข้อมูลขององค์กร')
  check(choices(proc).includes(method),'เลือกกิจกรรมให้ตรงกับกระบวนการ')
  check(validDate(book.profile.from) && validDate(book.profile.to) && book.profile.from<=book.profile.to,'ตรวจวันเริ่มต้นและสิ้นสุดรอบก่อนเลือกไฟล์')
  check(new TextEncoder().encode(text).length<=maxBytes,'ใช้ไฟล์ CSV ขนาดไม่เกิน 450 KB')
  const [head,...rows]=records(text.replace(/^\uFEFF/,''))
  const expected=columns(method)
  check(head.length===expected.length && expected.every((s,i)=>head[i]===s), 'หัวตารางไม่ตรงกับกิจกรรมนี้ เลือกประเภทกิจกรรมให้ตรงกับไฟล์ หรือดาวน์โหลดแบบฟอร์มใหม่')
  const clean=(s:string)=>s.toLowerCase().replace(/\s/g,'')
  function key(e:Entry) {
    return JSON.stringify([e.method, clean(e.title), clean(e.doc), e.method==='refrigerant' && e.doc ? '' : e.date,
      e.doc ? '' : methods[e.method].fields.filter(f=>!f.when || f.when(e.values)).map(f=>{
        const cell=e.values[f.key] ?? ''
        if (f.text || f.choices || !cell.trim()) return cell.trim()
        return Number(cell.replaceAll(',',''))
      })])
  }
  const seen=new Set(keep.filter(e=>e.status==='ready').map(key))
  const fresh:Entry[]=[]
  for (const [i,cells] of rows.entries()) {
    if (!cells.some(Boolean)) continue
    try {
      check(cells.length===expected.length,'จำนวนช่องไม่ตรงกับหัวตาราง ถ้ามีเครื่องหมายจุลภาคในตัวเลข ให้บันทึกไฟล์จาก Excel เป็น CSV UTF-8')
      check(keep.length+fresh.length<180,'ในหนึ่งรอบเพิ่มได้ไม่เกิน 180 รายการ')
      const e=createEntry(book.profile,method)
      e.date=readDate(cells[0])
      check(e.date>=book.profile.from && e.date<=book.profile.to,'วันที่อยู่นอกรอบประเมินที่เลือก')
      e.title=cells[1]
      check(e.title.length>0,'กรอกชื่อรายการ เช่น ค่าไฟโรงงานเดือนมกราคม')
      e.doc=cells[2]
      e.note=cells[cells.length-1]
      readValues(cells,e)
      check(!seen.has(key(e)),'พบรายการซ้ำ ตรวจสอบวันที่ ชื่อรายการ และเลขที่เอกสาร')
      seen.add(key(e))
      fresh.push(e)
    } catch(err) {
      throw Error('แถวที่ ' + (i+2) + ' · ' + (err instanceof Error ? err.message : 'ตรวจสอบข้อมูลอีกครั้ง'))
    }
  }
  check(fresh.length,'ไฟล์นี้ยังไม่มีรายการ กรอกข้อมูลใต้หัวตารางแล้วเลือกไฟล์อีกครั้ง')
  return fresh
}
