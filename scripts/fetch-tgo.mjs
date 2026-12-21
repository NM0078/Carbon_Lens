import { parseTgo } from '../src/integrations/tgo.ts'

import { writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
// ใช้บนเครื่องผู้ดูแลเท่านั้น ห้ามใส่ Token ใน VITE_ หรือส่งให้หน้าเว็บ
export async function fetchEF(label, token, request = fetch) {
  if (!['CFO', 'CFP'].includes(label)) throw Error('เลือก CFO หรือ CFP')
  if (!token?.trim() || token.trim().length > 50) throw Error('ต้องกำหนด TGO_EF_TOKEN ของพาร์ตเนอร์ อบก. ก่อนใช้')
  const response = await request('https://thaicarbonlabel.tgo.or.th/gateway/', {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(20000),
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ reqToken: token.trim(), reqMod: 'EF', reqLabel: label }),
  })
  if (!response.ok) throw Error('ติดต่อ อบก. ไม่สำเร็จ HTTP ' + response.status)
  const data = await response.json()
  parseTgo(data, label)
  // ส่งออกเฉพาะฟิลด์ที่จำเป็น ป้องกันการเก็บข้อมูลลับที่อาจสะท้อนกลับมา
  const names = [
    'item',
    'type',
    'code',
    'name',
    'description',
    'units',
    'source',
    'update',
    label === 'CFO' ? 'volumn_total' : 'volumn',
  ]
  const resData = data.resData
    .filter((r) => r && typeof r === 'object')
    .map((row) =>
      Object.fromEntries(
        names.filter((n) => ['string', 'number'].includes(typeof row[n])).map((n) => [n, row[n]]),
      ),
    )
  const output = { resCode: '00', resData }
  if (JSON.stringify(output).includes(token.trim())) throw Error('หยุดส่งออกเพราะพบข้อมูลลับ')
  parseTgo(output, label)
  return output
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const label = process.argv[2]
    const data = await fetchEF(label, process.env.TGO_EF_TOKEN)
    const path = 'TGO-EF-' + label + '-' + Date.now() + '.json'
    const json = JSON.stringify(data)
    if (Buffer.byteLength(json) > 8000000) throw Error('ไฟล์เกินขนาดที่รองรับ')
    await writeFile(path, json, { flag: 'wx', mode: 0o600 })
    console.log('เปิดไฟล์นี้ในเมนูค่า EF เพื่อเปรียบเทียบ · ' + path)
  } catch (error) {
    const message = error.message ?? ''
    console.error(/^[ก-๛]/.test(message) ? message : 'เชื่อมต่อไม่สำเร็จ ตรวจเครือข่ายและรูปแบบผลลัพธ์')
    process.exitCode = 1
  }
}
