import {useState,useEffect} from 'react'
import {eligible} from './core/matching.ts'
import type {Project} from './core/matching.ts'
import {observations,pilotBook,source} from './data/pilot.ts'
import {summary} from './core/summary.ts'
import {links,factors} from './config/factors.ts'
import {api,go,errorText} from './http.ts'
import {fmt} from './utils/format.ts'
const sources=[
  ['ขนส่ง','ปริมาณน้ำมัน (ลิตร) × ค่า EF ของน้ำมันชนิดนั้น ÷ 1,000','ดีเซล B7 สำหรับรถที่วิ่งบนถนนใช้ค่า EF เท่ากับ 2.5503727392 kgCO₂e/ลิตร และแสดง CO₂ ชีวภาพแยกต่างหาก เครื่องกำเนิดไฟฟ้าใช้ค่า EF อีกชุดหนึ่ง',links.cfo],
  ['อะลูมิเนียม','(CF₄ × 6,630 + C₂F₆ × 11,100) ÷ 1,000','กรอกปริมาณก๊าซแต่ละชนิดที่วัดได้เป็นกิโลกรัม สูตรนี้ใช้ค่า GWP ในระยะ 100 ปีตามรายงาน AR5 และยังไม่รวม CO₂ จากขั้วแอโนด',links.gwp],
  ['ปูนซีเมนต์','ปริมาณปูนเม็ด (ตัน) × 0.525 + CO₂ ส่วนเพิ่มจากฝุ่น (ตัน)','วิธี B1 ใช้ปริมาณปูนเม็ดที่โรงงานผลิตเองและ CO₂ ส่วนเพิ่มจากฝุ่น ไม่นำยอดขายปูนซีเมนต์มาคำนวณ',links.cement],
  ['ปุ๋ยเคมี','ปริมาณกรดบริสุทธิ์ (ตัน) × EF × (1 − ประสิทธิภาพการบำบัด × สัดส่วนเวลาที่ระบบทำงาน) × 265 ÷ 1,000','ใช้เฉพาะการผลิตกรดไนตริก ค่า EF ก่อนบำบัดมีหน่วยเป็นกิโลกรัม N₂O ต่อตันกรดบริสุทธิ์ (100%) ในสูตรนี้ให้ใช้สัดส่วน เช่น 80% เท่ากับ 0.8',links.acid],
  ['เหล็ก','(คาร์บอนเข้า − คาร์บอนออก) × 44 ÷ 12','คำนวณแยกตามกระบวนการ ใช้ปริมาณคาร์บอนเป็นตันหลังปรับยอดคงคลังแล้ว ตรวจว่ารวมคาร์บอนขาออกครบและไม่นับเชื้อเพลิงซ้ำ',links.metal],
]
export function Pilot({readOnly,signedIn}:{readOnly:boolean,signedIn:boolean}){
 const [stock,catalogue]=useState<Project[]>(),[issue,notify]=useState('')
 useEffect(()=>{if(signedIn)api<Project[]>('projects').then(catalogue).catch(e=>notify(errorText(e)))},[signedIn])
 const [i,set]=useState(0),[g,ref]=useState('grid'),[busy,wait]=useState(false),[error,err]=useState('')
 const b=pilotBook(i,g),x=observations[i],t=summary(b).total,d=t-x.reported
 async function save(){
  wait(true);err('')
  try{const out=await api<{id:string}>('reports','POST',{book:b,process:'logistics'});go('report/'+out.id)}
  catch(e){err(errorText(e))}finally{wait(false)}
 }
 return <section className="shell workspace cl-pilot">
  <div className="cl-tools"><a href="#/history">รายงานของฉัน</a><a href="#/factors">ตารางค่า EF</a></div>
  <h1>ลองคำนวณการปล่อยก๊าซจากไฟฟ้า Scope 2 จากข้อมูล BEM</h1>
  <p>เลือกปีและค่าการปล่อยก๊าซ (EF) แล้วเทียบผลแบบอิงพื้นที่กับตัวเลขที่บริษัท ทางด่วนและรถไฟฟ้ากรุงเทพ จำกัด (มหาชน) เผยแพร่</p>
  <section className="box">
    <div className="fields">
      <label>ปีที่รายงาน<select value={i} onChange={e=>set(Number(e.target.value))}>{observations.map((o,n)=><option key={n} value={n}>{o.year+543} ({o.year})</option>)}</select></label>
      <label>ค่า EF ของ อบก. (kgCO₂e/kWh)<select value={g} onChange={e=>ref(e.target.value)}><option value="grid">2022–2024 · 0.475</option><option value="gridLegacy">2016–2018 · 0.4999</option></select></label>
    </div>
    <div className="metrics">
     <div><small>ไฟฟ้าที่ซื้อ</small><strong>{fmt(x.mwh,2)}</strong>MWh</div>
     <div><small>ผลคำนวณของ CarbonLens</small><strong>{fmt(t,3)}</strong>tCO₂e</div>
     <div><small>ตัวเลขที่ BEM รายงาน</small><strong>{fmt(x.reported,2)}</strong>tCO₂e</div>
     <div><small>ส่วนต่างจากที่ BEM รายงาน</small><strong>{d>=0?'+':''}{fmt(d,3)}</strong>tCO₂e</div>
    </div>
    <p>{fmt(x.mwh,2)} MWh × 1,000 × {factors[g].value} kgCO₂e/kWh ÷ 1,000 = {fmt(t,6)} tCO₂e</p>
    <p className={Math.abs(d)>.5?'warn':'hint'}>{Math.abs(d)>.5?'ผลต่างจากรายงานของ BEM ลองเช็กว่าทั้งสองฝั่งใช้ค่า EF เดียวกันและนับมิเตอร์ชุดเดียวกันไหม':'ตัวเลขตรงกันเมื่อปัดเป็นจำนวนเต็มตัน แต่ยังสรุปไม่ได้ว่า BEM ใช้ค่า EF เดียวกัน'}</p>
    <p>ตัวอย่างนี้ใช้ปริมาณไฟฟ้าที่ซื้อทั้งปีจากตาราง 302-1 โดยไม่รวมไฟฟ้าจากแสงอาทิตย์ที่ผลิตเอง แล้วนำผลคำนวณไปเทียบกับปริมาณการปล่อยในตาราง 305-2 {i===0?'ปี 2568 บริษัทระบุว่าข้อมูลครอบคลุม 99% ของ Scope 2':'ปี 2565 ตารางนี้ไม่ได้ระบุว่าข้อมูลครอบคลุม Scope 2 กี่เปอร์เซ็นต์'} ใช้ตัวเลขนี้เพื่อทดลองคำนวณเท่านั้น</p>
    <div className="actions">
      <a href={source} target="_blank" rel="noreferrer">ตาราง ESG ของ BEM</a>
      <a href={links.cfo} target="_blank" rel="noreferrer">ดูค่า EF ไฟฟ้ารายการที่ 137 และ 140</a>
      {!readOnly&&<button disabled={busy} className="primary" onClick={save}>{busy?'กำลังบันทึก…':'บันทึกเป็นรอบตัวอย่าง'}</button>}
    </div>
    {error&&<p role="alert">{error}</p>}
  </section>
  {signedIn&&<section className="box"><h2>โครงการคาร์บอนเครดิตที่นำมาจับคู่ได้</h2>
   <p>{issue||(!stock?'กำลังโหลดรายชื่อโครงการ…':`จากทั้งหมด ${stock.length} โครงการ มี ${stock.filter(eligible).length} โครงการที่ยังดำเนินการและมีใบรับรองระบุจำนวนเครดิต ${stock.some(x=>x.offers.length)?'มีข้อเสนอขายที่ยังมีผล '+stock.flatMap(x=>x.offers).length+' รายการ':'ขณะนี้ยังไม่มีข้อเสนอขายที่ยืนยันแล้ว'}`)}</p>
   <p>{!readOnly&&'เมื่อบันทึกรอบตัวอย่างแล้ว ให้เลือกจับคู่โครงการจากหน้าผลประเมินเพื่อดูพื้นที่และใบรับรอง '}จำนวนเครดิตในใบรับรองเป็นยอดที่เคยออกให้โครงการ ควรสอบถามผู้ขายว่ายังเหลือขายเท่าไร</p>
  </section>}
  <h2>สูตรคำนวณสำหรับ 5 อุตสาหกรรม</h2>
  <p>เลือกอุตสาหกรรมเพื่อดูสูตรและแหล่งข้อมูล ยอดรวมแสดงเป็น tCO₂e และนับเฉพาะกิจกรรมที่กรอก หากใช้ผลตรวจวัดหรือค่า EF ของโรงงาน ให้ตรวจสอบกับเอกสารของโรงงานด้วย</p>
  <section className="box">{sources.map(([title,formula,desc,url])=><details key={title}><summary>{title}</summary><p><b>{formula}</b></p><p>{desc}</p><a href={url} target="_blank" rel="noreferrer">เปิดเอกสารอ้างอิง</a></details>)}</section>
 </section>
}
