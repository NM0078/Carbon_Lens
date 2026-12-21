import {useState} from 'react'
import {packReport,checkPack,restore} from './core/backup.ts'
import {api,evidencePath,errorText,go} from './http.ts'
import type {Saved} from './http.ts'
import {download} from './reports/exports.ts'
export function Backup({report}:{report?:Saved}){
 const [busy,wait]=useState(false),[message,note]=useState(''),[partial,created]=useState('')
 async function run(file?:File){
   wait(true);note('');created('')
   try{
    if(report){
     const raw=await packReport(report,rev=>api<Saved>('reports/'+report.id+'?rev='+rev),async f=>{
       const res=await fetch(evidencePath(f.id),{cache:'no-store'})
       if(!res.ok)throw Error('ดาวน์โหลดไฟล์หลักฐานไม่ได้ กรุณาลองอีกครั้ง')
       return {mime:res.headers.get('content-type')||'',bytes:new Uint8Array(await res.arrayBuffer())}
     })
     await checkPack(raw)
     download(raw,'application/json','CarbonLens-'+report.id.slice(0,8)+'-v'+report.rev+'.clback.json')
     note('สำรองข้อมูลแล้ว เปิดไฟล์ได้ในโฟลเดอร์ดาวน์โหลด')
    }else if(file){
     if(file.size>50*1024*1024)throw Error('ไฟล์ใหญ่เกินไป กรุณาเลือกไฟล์สำรองขนาดไม่เกิน 50 MiB')
     const p=await checkPack(await file.text())
     if(!confirm('กู้คืนรายงานของ '+p.history.at(-1)!.book.profile.org+' เป็นรอบใหม่หรือไม่? ระบบจะนำเข้ารายงาน '+p.history.length+' รุ่น พร้อมไฟล์แนบ '+p.files.length+' ไฟล์ แล้วคำนวณผลใหม่'))return
     go('report/'+await restore(p,api,created))
    }
   }catch(e){note(errorText(e))}
   finally{wait(false)}
 }
 return <details className="cl-back noPrint">
  <summary>{report?'สำรองข้อมูลรอบนี้พร้อมหลักฐาน':'กู้คืนจากไฟล์สำรอง'}</summary>
  <p>ไฟล์สำรองรวมรายงานทุกฉบับในรอบนี้ แผนล่าสุด และไฟล์หลักฐานขนาดรวมไม่เกิน 32 MiB ไฟล์นี้ไม่ได้เข้ารหัสและอาจมีข้อมูลส่วนบุคคล ควรเก็บไว้ในโฟลเดอร์ที่จำกัดสิทธิ์เข้าถึง</p>
  {report?<button disabled={busy} onClick={()=>run()}>ดาวน์โหลดไฟล์สำรอง</button>:<>
    <p>เลือกไฟล์ .clback.json จากเครื่อง เราจะตรวจไฟล์ก่อนสร้างรอบใหม่และคำนวณอีกครั้ง วันที่บันทึกและประวัติการทำรายการจะเริ่มนับจากวันที่กู้คืน</p>
    <label>ไฟล์สำรอง CarbonLens<input type="file" disabled={busy} accept=".json" onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)run(file)}}/></label>
  </>}
  <p role="status">{busy?'กำลังตรวจสอบข้อมูล…':message}</p>
  {!busy&&partial&&message&&<a href={'#/report/'+partial}>กู้คืนได้บางส่วน เปิดรอบใหม่เพื่อตรวจสอบข้อมูล</a>}
 </details>
}
