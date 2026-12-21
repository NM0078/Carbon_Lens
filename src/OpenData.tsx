import { useEffect, useState } from 'react'
import { ExternalLink, RefreshCw } from 'lucide-react'
import { api, errorText } from './http.ts'
import { factors } from './config/factors.ts'

type Kind='prices'|'companies'|'cfo'|'cfp'
type RecordRow={period?:string;name:string;value:number;min?:number;max?:number;volume?:number;id?:string;unit?:string;base?:number}
type Result={kind:Kind;mode:'api'|'directory'|'catalog'|'monthly'|'table'|'snapshot'|'unavailable';checked?:string;source:string;apiSource?:string;rows:RecordRow[];omitted?:number}
const names={prices:'ราคาซื้อขาย T-VER',companies:'สถิติองค์กร (CFO)',cfo:'องค์กร (CFO)',cfp:'ผลิตภัณฑ์ (CFP)'}
const number=(n:number, digits=12)=>n.toLocaleString('th-TH',{maximumFractionDigits:digits,minimumFractionDigits:digits===2?2:0})
const useLabels:Record<string,string>={genDiesel:'เครื่องจักร',genB7:'เครื่องจักร',genB20:'เครื่องจักร',b7:'รถยนต์',b20:'รถยนต์',diesel:'รถยนต์',half:'รถบรรทุก 10 ล้อ',threeQuarter:'รถบรรทุก 10 ล้อ',full:'รถบรรทุก 10 ล้อ'}
export function activity(id:string){
  return (useLabels[id]?useLabels[id]+' · ':'')+factors[id].label
}
function ResultTable({data}:{data:Result}){
  const {mode,kind,checked,rows}=data
  const [period,select]=useState(rows[0]?.period)
  const [q,search]=useState('')
  const prices=kind==='prices', ef=kind==='cfo'||kind==='cfp'
  const filtered=rows.filter(x=>x.period===period && (x.id?activity(x.id):x.name).toLowerCase().includes(q.trim().toLowerCase()))
  const periods=[...new Set(rows.map(x=>x.period))]
  return <>
    <div className="cl-source" role="status">
      {mode==='snapshot' ? <><b>ยังอ่านข้อมูลจาก API ไม่ได้ · แสดงราคาที่บันทึกไว้เดือน พ.ย. 2569</b>
        <p>ตัวเลขนี้มาจากสรุปการซื้อขายรายเดือนของ อบก. ณ 30 พ.ย. 2569 ส่วนข้อมูลจาก API จะแยกตามปีงบประมาณ</p></>:
       mode==='unavailable' ? <b>ยังอ่านข้อมูลจาก อบก. ไม่ได้ {ef?'ดูค่าที่ใช้คำนวณได้ในตารางด้านล่าง':'ลองอีกครั้งหรือเปิดข้อมูลต้นฉบับ'}</b>:
        <><b>{mode==='api'?'ข้อมูลจาก API ของ อบก.':mode==='directory'?'ภาพรวมจากรายชื่อผู้ขอการรับรอง CFO':mode==='catalog'?'ข้อมูล อบก. จาก API บัญชีข้อมูลภาครัฐ':mode==='monthly'?'ราคาจากตารางซื้อขายรายเดือนของ อบก.':'เทียบกับตารางที่ อบก. เผยแพร่'}</b>
        {mode==='monthly'&&<p>ยังอ่านข้อมูลรายปีไม่ได้ จึงแสดงราคาจากเว็บไซต์ตลาดคาร์บอน</p>}
        {mode==='directory'&&<p>ยังอ่านสถิติรายปีแยกตามอุตสาหกรรมไม่ได้ ตัวเลขนี้มาจากรายชื่อผู้ขอการรับรองของ อบก. บริษัทที่ยังอยู่ในอายุสัญญานับรวมในยอดทั้งหมดแล้ว</p>}
        <p>อ่านข้อมูลเมื่อ {new Date(checked!).toLocaleString('th-TH',{timeZone:'Asia/Bangkok',dateStyle:'medium',timeStyle:'short'})} น. ตามเวลาไทย</p></>}
      {!!data.omitted&&<p>{ef?'จับคู่ไม่ได้':'ข้ามรายการที่ข้อมูลไม่ครบหรือรูปแบบไม่ตรง'} {data.omitted} รายการ</p>}
      <a target="_blank" rel="noreferrer" href={data.source}>ดูข้อมูลต้นฉบับ <ExternalLink/></a>
      {data.apiSource&&<> · <a target="_blank" rel="noreferrer" href={data.apiSource}>{mode==='catalog'?'ดูข้อมูลจาก API':'ดูชุดข้อมูลรายปี'}</a></>}
    </div>
    {rows.length>0&&<>
      {!ef&&mode!=='directory'&&<div className="cl-select">
        <label>ช่วงเวลา<select value={period} onChange={e=>select(e.target.value)}>{periods.map(p=><option key={p}>{p}</option>)}</select></label>
        <label>{prices?'ค้นหาประเภทโครงการ':'ค้นหาอุตสาหกรรม'}<input type="search" value={q} onChange={e=>search(e.target.value)}/></label>
      </div>}
      {filtered.length?<div className="cl-scroll" role="region" aria-label={names[kind]} tabIndex={0}><table>
        <caption>{ef?'ค่า EF ในหน่วย kgCO₂e ต่อหน่วยกิจกรรม':prices?'ราคาซื้อขายเป็นบาทต่อ tCO₂e':mode==='directory'?'รายชื่อบริษัทและองค์กรที่ขอการรับรอง CFO':'จำนวนบริษัทหรือสถานประกอบการที่ได้รับการรับรอง'}</caption>
        <thead><tr>{(ef?['กิจกรรม','หน่วย','CarbonLens','อบก.','ผลเทียบ']:prices?['ประเภทโครงการ','เฉลี่ยถ่วงน้ำหนัก','ต่ำสุด','สูงสุด',...(mode==='snapshot'||mode==='monthly'?['ปริมาณ (tCO₂e)']:[])]:[mode==='directory'?'สถานะ':'อุตสาหกรรม','จำนวน (แห่ง)']).map(h=><th key={h}>{h}</th>)}</tr></thead>
        <tbody>{filtered.map((r,i)=><tr key={i}>
          <td>{r.id?activity(r.id):r.name}</td>
          {ef?<><td>{r.unit}</td><td>{number(r.base!)}</td><td>{number(r.value)}</td><td>{Math.abs(r.base!-r.value)<1e-12?'ตรงกัน':<strong>ต่างกัน</strong>}</td></>:
           prices?<><td>{number(r.value,2)}</td><td>{number(r.min!,2)}</td><td>{number(r.max!,2)}</td>{r.volume!==undefined&&<td>{number(r.volume)}</td>}</>:<td>{number(r.value)}</td>}
        </tr>)}</tbody>
      </table></div>:<p>ไม่พบรายการที่ค้นหา ลองใช้คำสั้นลงหรือเลือกปีอื่น</p>}
    </>}
  </>
}
export function OpenData({ef=false}:{ef?:boolean}){
  const [kind,choose]=useState<Kind>(ef?'cfo':'prices')
  const [count,refresh]=useState(0)
  const [data,set]=useState<Result>()
  const [error,err]=useState('')
  useEffect(()=>{
    let active=true
    api<Result>('tgo/open?dataset='+kind).then(d=>{if(active)set(d)}).catch(e=>{if(active)err(errorText(e))})
    return ()=>{active=false}
  },[kind,count])
  const change=(k:Kind)=>{set(undefined);err('');choose(k);refresh(v=>v+1)}
  const options:Kind[]=ef?['cfo','cfp']:['prices','companies']
  return <section className="box cl-open">
    {ef?<><h2>เทียบค่า EF กับตารางของ อบก.</h2>
      <p>เลือกดูค่าขององค์กรหรือผลิตภัณฑ์ การเทียบค่าจะไม่เปลี่ยนผลคำนวณ เชื้อเพลิงผสมจะแสดงเฉพาะส่วนที่นับใน Scope 1</p></>:
      <p>{kind==='prices'?'ใช้ราคาซื้อขายย้อนหลังเพื่อวางงบประมาณ ก่อนซื้อให้ตรวจสอบราคาและจำนวนเครดิตที่ยังขายได้กับเจ้าของโครงการ':'ดูข้อมูลการขอรับรองคาร์บอนฟุตพริ้นท์ขององค์กร (CFO) จาก อบก.'}</p>}
    <div className="actions">
      {options.map(k=><button key={k} aria-pressed={kind===k} className={kind===k?'primary':''} onClick={()=>change(k)}>{names[k]}</button>)}
      <button disabled={!data&&!error} onClick={()=>change(kind)}><RefreshCw/> ตรวจอีกครั้ง</button>
    </div>
    {error?<p role="alert">{error}</p>:data?<ResultTable data={data} key={kind}/>:<p role="status">กำลังอ่านข้อมูลจาก อบก.…</p>}
    <small>เว็บจะใช้ข้อมูลที่เพิ่งอ่านได้นานถึง 15 นาที {data&&<> · <a target="_blank" rel="noreferrer" href={'/api/tgo/open?dataset='+kind}>เปิดผลจาก API ของ CarbonLens (JSON)</a></>}</small>
  </section>
}
export function Market(){
  return <div className="shell workspace">
    <h1>ข้อมูลเปิดจาก อบก.</h1>
    <OpenData/>
    <a href="#/factors">ดูค่า EF ที่ใช้คำนวณการปล่อยก๊าซเรือนกระจก →</a>
  </div>
}
