import {blank,createEntry} from './defaults.ts'
import {VERSION} from '../config/factors.ts'
import type {Book} from '../models/types.ts'

export const source='https://sustainability.bemplc.co.th/en/reporting-and-disclosure/esg-performance-data'
export const observations = [
  {year:2025,mwh:224634.52,reported:105182.66},
  {year:2022,mwh:209409.79,reported:104684}
]
export function pilotBook(index=0,gridRef='grid'):Book{
  const {year,mwh}=observations[index]
  const profile={...blank(),org:'BEM · ตัวอย่างจากรายงานที่บริษัทเผยแพร่',site:'ไฟฟ้าที่ซื้อตามตาราง ESG',from:year+'-01-01',to:year+'-12-31',coverage:'ตัวอย่างนี้ไม่รวม Scope 3 คำนวณเฉพาะไฟฟ้าที่ซื้อทั้งปีใน Scope 2 โดยใช้สูตรไฟฟ้าในกลุ่มขนส่ง ไม่รวมไฟฟ้าที่ผลิตเอง ข้อมูลที่เผยแพร่ยังไม่พอที่จะยืนยันว่าตัวอย่างนี้ใช้ขอบเขตและค่า EF ตรงกับของบริษัท'}
  const e=createEntry(profile,'grid')
  e.title='ไฟฟ้าที่ซื้อจากภายนอก '+year
  e.doc='BEM ESG 302-1 / 305-2 · '+year
  e.note=source
  e.values={...e.values,provider:'other',quantity:String(mwh),energyUnit:'mwh',gridRef}
  return {profile,items:[e],version:VERSION,demo:true}
}
