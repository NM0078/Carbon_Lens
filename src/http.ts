import type { Book } from './models/types.ts'
import type { Summary } from './core/summary.ts'
import type { Process } from './config/processes.ts'
export type Session = {
  mode: 'local' | 'sites'
  signedIn: boolean
  name: string
  storage: boolean
  evidence: boolean
  tgo: boolean
  google: string | null
  mail: boolean
  noticeAcknowledged: boolean
}
export type Plan = {
  target: string
  picks: string[]
  purpose: string
  rev?: number
  type?: string
  province?: string
  budget?: string
  vintage?: string
  snapshot?: { asOf: string; need: number }
}
export type Proof = { id: string; file: string; entry: string; hash: string }
export type Saved = {
  b: Book
  s: Summary
  process: string
  processInfo: Process
  id: string
  rev: number
  latest: number
  created: string
  files: Proof[]
  plan?: Plan
  events: { event: string; created: string }[]
}
export type Row = {
  id: string
  rev: number
  profile: Book['profile']
  count: number
  total: number | null
  created: string
  demo: number
  process: string
}
export const go = (path: string) => {
  location.hash = '/' + path
}
export const errorText = (e: unknown) => (e instanceof TypeError && /failed to fetch|networkerror|load failed/i.test(e.message)
  ? 'เชื่อมต่อไม่ได้ ลองตรวจอินเทอร์เน็ตแล้วเปิดหน้านี้อีกครั้ง'
  : e instanceof SyntaxError ? 'อ่านข้อมูลไม่ได้ กรุณาตรวจสอบรูปแบบไฟล์'
  : e instanceof Error ? e.message : 'ทำรายการไม่สำเร็จ กรุณาลองอีกครั้ง')
export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const headers: Record<string, string> = { 'X-CarbonLens': '1' }
  if(teamKey()) headers['X-CL-Team']=teamKey()
  if (body !== undefined) headers['Content-Type'] = body instanceof File ? body.type : 'application/json'
  const res = await fetch('/api/' + path, {
    method,
    credentials: 'same-origin',
    cache: 'no-store',
    headers,
    body: body instanceof File ? body : JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({ error: 'อ่านข้อมูลไม่ได้ ลองโหลดหน้านี้อีกครั้ง' }))
  const message = (data as { error?: string })?.error
  if (!res.ok || message) throw Error(message || 'ติดต่อระบบไม่ได้ กรุณาลองอีกครั้ง')
  return data as T
}

export type Role='owner'|'viewer'|'editor'
export const teamKey=()=>{try{return typeof window==='undefined'?'':sessionStorage.getItem('cl-seat')||''}catch{return ''}}
export const evidencePath=(id:string)=>'/api/files/'+encodeURIComponent(id)+(teamKey()?'?team='+encodeURIComponent(teamKey()):'')
