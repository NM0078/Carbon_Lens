import type {Saved,Plan,Proof} from '../http.ts'
import type {Book} from '../models/types.ts'
import {validateBook} from '../validation/book.ts'
import {processes, choices} from '../config/processes.ts'
import {planNumbers,options} from './matching.ts'

type FileRecord = Proof & {data:string, mime:string, rev:number}
type Part = {book:Book,process:string,original:string,total:number|null}
type Pack={format:'CL-1',created:string,history:Part[],files:FileRecord[],plan:Plan|null}
type Read=(rev:number)=>Promise<Saved>
const encoder=new TextEncoder()
const limit=32*1024*1024
async function hash(data:Uint8Array<ArrayBuffer>){
 const buf=await crypto.subtle.digest('SHA-256',data)
 return Array.from(new Uint8Array(buf),v=>v.toString(16).padStart(2,'0')).join('')
}
function requireOk(v:unknown):asserts v{if(!v)throw Error('ตรวจสอบไฟล์สำรองไม่ได้ กรุณาเลือกไฟล์ต้นฉบับรุ่น CL-1 ที่ดาวน์โหลดจาก CarbonLens')}
function encode(bytes:Uint8Array){
 let s=''
 for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384))
 return btoa(s)
}
export async function packReport(latest:Saved,read:Read,load:(f:Proof)=>Promise<{mime:string,bytes:Uint8Array<ArrayBuffer>}>){
 requireOk(latest.rev===latest.latest)
 const pack:Pack={format:'CL-1',created:new Date().toISOString(),history:[],files:[],plan:latest.plan||null}
 let size=0
 for(let rev=1;rev<=latest.rev;rev++){
   const part=rev===latest.rev?latest:await read(rev)
   requireOk(part.rev===rev && part.latest===latest.rev && part.id===latest.id)
   pack.history.push({book:part.b,process:part.process,original:part.created,total:part.s.active.length?part.s.total:null})
 }
 for(const f of latest.files){
   const rev=1+pack.history.findLastIndex(h=>h.book.items.some(e=>e.id===f.entry))
   requireOk(rev>0)
   const {mime,bytes}=await load(f)
   requireOk(await hash(bytes)===f.hash)
   size+=bytes.length
   if(size>limit)throw Error('ไฟล์แนบรวมกันเกิน 32 MiB กรุณาดาวน์โหลดไฟล์แนบแยกไว้ด้วย')
   pack.files.push({...f,rev,mime,data:encode(bytes)})
 }
 const check=await read(latest.rev)
 requireOk(check.latest===latest.rev&&JSON.stringify(check.plan)===JSON.stringify(latest.plan)&&JSON.stringify(check.files)===JSON.stringify(latest.files))
 const payload=JSON.stringify(pack)
 if(encoder.encode(payload).length>48*1024*1024)throw Error('ข้อมูลที่ต้องการสำรองมีขนาดเกิน 48 MiB')
 return JSON.stringify({pack,sha256:await hash(encoder.encode(payload))})
}
export async function checkPack(raw:string){
 const {pack,sha256}=JSON.parse(raw) as {pack:Pack,sha256:string}
 requireOk(pack?.format==='CL-1'&&await hash(encoder.encode(JSON.stringify(pack)))===sha256)
 requireOk(Array.isArray(pack.history)&&pack.history.length>0&&Array.isArray(pack.files))
 for(const h of pack.history){
   const b=validateBook(h.book)
   const p=processes(b.profile.industry).find(x=>x.id===h.process)
   requireOk(p&&b.items.length>0&&b.items.length<=180&&b.items.every(x=>choices(p).includes(x.method)))
   h.book=b
 }
 if(pack.plan){
   requireOk(Array.isArray(pack.plan.picks)&&typeof pack.plan.purpose==='string')
   planNumbers(options(pack.plan))
 }
 for(const f of pack.files){
   requireOk(Number.isInteger(f.rev)&&pack.history[f.rev-1]?.book.items.some(e=>e.id===f.entry))
   const bytes=Uint8Array.from(atob(f.data),c=>c.charCodeAt(0))
   requireOk(bytes.length<=10485760 && await hash(bytes)===f.hash&&typeof f.file==='string'&&['application/pdf','image/jpeg','image/png'].includes(f.mime))
 }
 return pack
}
export async function restore(pack:Pack,write:(path:string,method:string,data:unknown)=>Promise<any>,progress:(id:string)=>void){
 let id='',rev=0
 for(const h of pack.history){
   const out=await write(id?'reports/'+id:'reports',id?'PUT':'POST',{book:h.book,process:h.process,rev})
   id=out.id;rev=out.rev;progress(id)
   for(const f of pack.files.filter(x=>x.rev===rev)){
     const file=new File([Uint8Array.from(atob(f.data),c=>c.charCodeAt(0))],f.file,{type:f.mime})
     await write('reports/'+id+'/files?entry='+encodeURIComponent(f.entry)+'&name='+encodeURIComponent(f.file),'POST',file)
   }
   if(pack.plan&&(pack.plan.rev??pack.history.length)===rev)await write('reports/'+id+'/plan','PUT',{...pack.plan,rev})
 }
 return id
}
