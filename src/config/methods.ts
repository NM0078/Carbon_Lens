// กำหนดประเภทกิจกรรม Scope ช่องกรอก เงื่อนไข และค่าเริ่มต้น
import { factors } from './factors.ts'

export const industries = ['การขนส่ง', 'อะลูมิเนียม', 'ปูนซีเมนต์', 'ปุ๋ยเคมี', 'เหล็ก']
export const scopeLabels = ['', 'การปล่อยโดยตรง', 'พลังงานที่ซื้อ', 'การปล่อยทางอ้อมอื่น ๆ']
export type Scope = 1 | 2 | 3
export const scopes: Scope[] = [1, 2, 3]
export type Values = Record<string, string>
export type Field = {
  key: string
  title: string
  unit?: string
  choices?: Values
  max?: number
  initial?: string
  integer?: boolean
  when?: (data: Values) => boolean
  text?: boolean
}
export type Method = { name: string; scope: Scope; help: string; fields: Field[]; sector?: string }
const num = (key: string, title: string, unit: string, max?: number, initial?: string): Field => ({
  key,
  title,
  unit,
  max,
  initial,
})
const select = (key: string, title: string, choices: Values): Field => ({ key, title, choices })
const option = (title: string, keys: string[]) =>
  select('factor', title, Object.fromEntries(keys.map((k) => [k, factors[k].label])))
const reason: Field = { key: 'ref', title: 'ที่มาและปีหรือเวอร์ชันของค่า EF', text: true }
const countFields: Field[] = [
  select('basis', 'วิธีระบุปริมาณน้ำมัน', { total: 'ยอดรวมทุกคันหรือทุกเครื่อง', each: 'ยอดต่อคันหรือต่อเครื่อง' }),
  { ...num('count', 'จำนวนรถหรือเครื่องจักร', 'หน่วย', 1000000, '1'), integer: true },
  num('quantity', 'ปริมาณน้ำมัน', 'ลิตร'),
]

const energyUnit = select('energyUnit', 'หน่วยบนบิล', { kwh: 'kWh', mwh: 'MWh (1,000 kWh)' })
const commonMarket: Field[] = [
  {
    ...num('marketEf', 'ค่า EF ตามสัญญา', 'kgCO₂e/kWh'),
    when: (v) => v.meter !== 'included' && ['supplier', 'partial'].includes(v.market),
  },
  {
    ...num('coverage', 'สัดส่วนไฟฟ้าที่สัญญาครอบคลุม', '%', 100),
    when: (v) => v.meter !== 'included' && v.market === 'partial',
  },
  {
    ...num('residual', 'ค่า EF ของไฟฟ้าส่วนที่เหลือ (Residual mix)', 'kgCO₂e/kWh'),
    when: (v) => v.meter !== 'included' && v.market === 'partial',
  },
  {
    key: 'contract',
    title: 'ที่มาและช่วงเวลาที่ใช้ค่า EF แต่ละส่วน',
    text: true,
    when: (v) => v.meter !== 'included' && ['supplier', 'partial'].includes(v.market),
  },
]
export const methods: Record<string, Method> = {
  road: {
    name: 'รถที่องค์กรควบคุม',
    scope: 1,
    help: 'ดูยอดน้ำมันเป็นลิตรจากใบเบิกหรือบัตรน้ำมันของรถที่วิ่งบนถนน ถ้ากรอกยอดรวม ไม่ต้องคูณจำนวนรถอีก',
    fields: [
      select('vehicle', 'ประเภทรถ', {
        truck: 'รถบรรทุก',
        van: 'รถตู้ / รถกระบะ',
        car: 'รถยนต์',
        bus: 'รถโดยสาร',
        fleet: 'รถหลายประเภทรวมกัน',
      }),
      option('ชนิดน้ำมัน', ['b7', 'b20', 'e10', 'e20', 'diesel']),
      ...countFields,
    ],
  },
  generator: {
    name: 'เครื่องกำเนิดไฟฟ้าและเครื่องจักรที่อยู่กับที่',
    scope: 1,
    help: 'ดูจำนวนลิตรจากสมุดเดินเครื่องและใบเบิกน้ำมัน แยกน้ำมันที่ใช้กับเครื่องจักรออกจากน้ำมันรถ แม้เบิกจากถังเดียวกัน',
    fields: [option('ชนิดน้ำมัน', ['genB7', 'genB20', 'genDiesel']), ...countFields],
  },
  refrigerant: {
    name: 'สารทำความเย็น',
    scope: 1,
    help: 'ดูชนิดและน้ำหนักสารจากใบงานช่าง แต่ละครั้งให้เลือกยอดที่รั่วจริงหรือยอดที่เติมชดเชยอย่างใดอย่างหนึ่ง ไม่นับการเติมครั้งแรก',
    fields: [
      option('ชนิดสาร', ['r32', 'r410', 'r134']),
      select('basis', 'วิธีประเมิน', { measured: 'ปริมาณที่รั่วตามผลตรวจวัด', service: 'ปริมาณที่เติมชดเชยระหว่างซ่อม' }),
      num('quantity', 'น้ำหนักสาร', 'กก.'),
    ],
  },
  grid: {
    name: 'ไฟฟ้าที่ซื้อจากโครงข่าย',
    scope: 2,
    help: 'กรอกปริมาณไฟฟ้าที่ใช้ในไทยตามบิลหรือมิเตอร์ เลือกหน่วย kWh หรือ MWh ให้ตรงกับเอกสาร ใส่รหัสมิเตอร์ในชื่อรายการและตรวจว่าบิลนี้รวมไฟที่ใช้ชาร์จรถแล้วหรือยัง',
    fields: [
      select('provider', 'ผู้จำหน่าย', {
        pea: 'การไฟฟ้าส่วนภูมิภาค',
        mea: 'การไฟฟ้านครหลวง',
        other: 'ผู้จำหน่ายไฟฟ้าโครงข่ายไทยรายอื่น',
      }),
      select('meter', 'ประเภทมิเตอร์หรือบิล', {
        main: 'มิเตอร์หลักหรือมิเตอร์ที่แยกบิล',
        ev: 'บิลแยกสำหรับชาร์จรถไฟฟ้า',
        included: 'มิเตอร์ย่อยที่รวมในบิลหลักแล้ว',
      }),
      select('gridRef','ค่า EF ของไฟฟ้า (ตรวจปีฐานก่อนเลือก)',{
        grid:'โครงข่าย 2022–2024 · 0.475 kgCO₂e/kWh',
        gridLegacy:'โครงข่าย 2016–2018 (ใช้เทียบย้อนหลัง) · 0.4999 kgCO₂e/kWh',
      }),
      energyUnit,
      num('quantity', 'ปริมาณไฟฟ้าที่ใช้ตามหน่วยที่เลือก', ''),
      {
        ...select('market', 'วิธีคำนวณการปล่อยจากไฟฟ้า', {
          none: 'ใช้ค่า EF ของโครงข่ายไทยเท่านั้น',
          supplier: 'เทียบกับค่า EF ของผู้ขายทั้งบิล',
          partial: 'เทียบโดยใช้ค่า EF ตามสัญญาบางส่วนและค่า EF ส่วนที่เหลือ',
        }),
        when: (v) => v.meter !== 'included',
      },
      ...commonMarket,
    ],
  },
  steam: {
    name: 'ไอน้ำและน้ำร้อนที่ซื้อ',
    scope: 2,
    help: 'ใช้ปริมาณความร้อนจากใบแจ้งหนี้และค่า EF ต่อ kWh จากผู้ขาย หากบิลระบุไอน้ำเป็นตัน ให้แปลงเป็น kWh หรือ MWh ตามข้อมูลที่ผู้ขายให้ไว้ก่อน ไม่นับไอน้ำที่ผลิตเอง',
    fields: [
      select('kind', 'พลังงานที่ซื้อ', { steam: 'ไอน้ำ', hot: 'น้ำร้อน' }),
      energyUnit,
      num('quantity', 'พลังงานความร้อนตามหน่วยที่เลือก', ''),
      num('ef', 'ค่า EF ของพลังงานความร้อนแบบอิงพื้นที่', 'kgCO₂e/kWh'),
      reason,
      select('market', 'วิธีคำนวณการปล่อยจากพลังงานความร้อน', { none: 'ใช้ค่า EF แบบอิงพื้นที่เท่านั้น', supplier: 'เทียบกับค่า EF ตามสัญญาทั้งบิล' }),
      ...commonMarket,
    ],
  },
  travel: {
    name: 'การเดินทางเพื่อธุรกิจและที่พัก',
    scope: 3,
    help: 'ใช้ตั๋วเดินทางหรือใบจองที่พัก พร้อมเอกสารอ้างอิงค่า EF แยกรายการตามเส้นทางและชั้นโดยสาร กรอกระยะทางไปกลับต่อคน ระบบจะคูณจำนวนผู้โดยสารให้ ไม่นับรถที่องค์กรควบคุมหรือการเดินทางไปทำงานประจำ',
    fields: [
      select('mode', 'ประเภทการเดินทางหรือที่พัก', { rail: 'รถไฟ', bus: 'รถโดยสาร', flight: 'เครื่องบิน', hotel: 'ห้องพัก' }),
      { ...num('quantity', 'ระยะทางไปกลับต่อคน', 'กม.'), when: (v) => v.mode !== 'hotel' },
      { ...num('quantity', 'จำนวนคืนต่อห้อง', 'คืน'), integer: true, when: (v) => v.mode === 'hotel' },
      {
        ...num('people', 'จำนวนผู้โดยสาร', 'คน', 1000000, '1'),
        integer: true,
        when: (v) => v.mode !== 'hotel',
      },
      { ...num('people', 'จำนวนห้อง', 'ห้อง', 1000000, '1'), integer: true, when: (v) => v.mode === 'hotel' },
      { ...num('ef', 'ค่า EF ของการเดินทาง', 'kgCO₂e/คน-กม.'), when: (v) => v.mode !== 'hotel' },
      { ...num('ef', 'ค่า EF ของที่พัก', 'kgCO₂e/ห้อง-คืน'), when: (v) => v.mode === 'hotel' },
      reason,
    ],
  },
  water: {
    name: 'น้ำประปา',
    scope: 3,
    help: 'เลือกผู้ให้บริการ แล้วกรอกจำนวนลูกบาศก์เมตรตามบิลค่าน้ำ',
    fields: [option('ผู้ให้บริการ', ['mwa', 'pwa', 'estate']), num('quantity', 'ปริมาณน้ำประปา', 'ม³')],
  },
  paper: {
    name: 'กระดาษ A4',
    scope: 3,
    help: 'ดูจำนวนรีมจากใบเบิก และดูน้ำหนักกระดาษกับจำนวนแผ่นต่อรีมจากฉลากบนห่อ ระบบคำนวณน้ำหนักจากขนาด A4 (210 × 297 มม.)',
    fields: [
      option('ชนิดกระดาษ', ['plain', 'coated']),
      num('quantity', 'จำนวนที่เบิกใช้', 'รีม'),
      num('gsm', 'น้ำหนักกระดาษต่อตารางเมตร', 'แกรม/ม²', 1000, '80'),
      { ...num('sheets', 'จำนวนแผ่นต่อรีม', 'แผ่น', 10000, '500'), integer: true },
    ],
  },
  freight: {
    name: 'จ้างขนส่งสินค้า',
    scope: 3,
    help: 'ดูน้ำหนักจากใบชั่งและระยะทางแต่ละช่วงจากใบส่งของหรือ GPS ค่า EF ในรายการใช้กับรถกระบะบรรทุกดีเซล 10 ล้อ พิกัด 16 ตัน ที่วิ่งตามปกติ กรณีอื่นให้ใช้ค่า EF จากผู้ขนส่ง',
    fields: [
      select('factor', 'สัดส่วนการบรรทุกหรือที่มาของค่า EF', {
        half: 'รถ 10 ล้อ · 50%',
        threeQuarter: 'รถ 10 ล้อ · 75%',
        full: 'รถ 10 ล้อ · 100%',
        supplier: 'ใช้ค่า EF จากผู้ขนส่ง',
      }),
      num('quantity', 'น้ำหนักสินค้ารวมในเส้นทางนี้', 'ตัน'),
      num('km', 'ระยะทางต่อเที่ยว', 'กม.'),
      { ...num('ef', 'ค่า EF ของผู้ขนส่ง', 'kgCO₂e/ตัน-กม.'), when: (v) => v.factor === 'supplier' },
      { ...reason, when: (v) => v.factor === 'supplier' },
    ],
  },
  purchase: {
    name: 'วัตถุดิบที่ซื้อ',
    scope: 3,
    help: 'แยกวัตถุดิบตามใบเบิก ขอค่า EF ที่ครอบคลุมตั้งแต่จัดหาวัตถุดิบจนถึงหน้าโรงงานของผู้ขาย แล้วตรวจว่าหน่วยตรงกับที่กรอก',
    fields: [num('quantity', 'ปริมาณวัตถุดิบที่ใช้', 'ตัน'), num('ef', 'ค่า EF ของวัตถุดิบ', 'kgCO₂e/ตัน'), reason],
  },
  pfc: {
    name: 'ก๊าซ PFC จากการถลุงอะลูมิเนียม',
    sector: 'อะลูมิเนียม',
    scope: 1,
    help: 'ใช้ผลตรวจวัดก๊าซ PFC จากการถลุงอะลูมิเนียมปฐมภูมิในรอบประเมินนี้ คำนวณ CO₂ จากขั้วแอโนดแยกต่างหาก',
    fields: [num('cf', 'มวล CF₄', 'กก.'), num('c2', 'มวล C₂F₆', 'กก.')],
  },
  clinker: {
    name: 'การสลายตัวของคาร์บอเนตในการผลิตปูนเม็ด',
    sector: 'ปูนซีเมนต์',
    scope: 1,
    help: 'กรอกปริมาณปูนเม็ดที่ผลิตเองและ CO₂ ส่วนเพิ่มจากฝุ่น CKD และฝุ่นบายพาสตามวิธี B1 กรอก 0 เมื่อยืนยันได้ว่าไม่มีส่วนเพิ่ม สูตรนี้ใช้ค่า EF เริ่มต้นสำหรับโรงงานที่ไม่มีค่าเฉพาะ',
    fields: [num('quantity', 'ปูนเม็ดที่ผลิตเอง', 'ตัน'), num('dust', 'CO₂ ส่วนเพิ่มจากฝุ่น', 'tCO₂')],
  },
  acid: {
    name: 'ก๊าซ N₂O จากการผลิตกรดไนตริก',
    sector: 'ปุ๋ยเคมี',
    scope: 1,
    help: 'ใช้รายงานการผลิต ผลตรวจความเข้มข้น และบันทึกการเดินระบบบำบัด เลือกค่า EF ก่อนบำบัดตามเทคโนโลยีที่ใช้ โดยอ้างอิงกรดบริสุทธิ์ 100% ระบบจะหักผลการบำบัดให้',
    fields: [
      num('quantity', 'สารละลายกรดที่ผลิต', 'ตัน'),
      num('strength', 'ความเข้มข้นโดยมวล', '%', 100),
      num('ef', 'ค่า EF ก่อนบำบัด', 'kgN₂O/ตันกรดบริสุทธิ์'),
      reason,
      num('eff', 'ประสิทธิภาพการกำจัด N₂O', '%', 100),
      num('uptime', 'สัดส่วนเวลาที่ระบบบำบัดทำงาน', '%', 100),
    ],
  },
  balance: {
    name: 'สมดุลคาร์บอนในการถลุงเหล็ก',
    sector: 'เหล็ก',
    scope: 1,
    help: 'ใช้บัญชีวัสดุหลังปรับยอดคงคลังในขอบเขตเดียวกัน กรอกมวลคาร์บอนขาเข้าและขาออกที่หักได้ ถ้ามีวัสดุเข้าและออกอย่างละหนึ่งรายการ ใช้มวลวัสดุและผลวิเคราะห์คาร์บอนได้ ระวังนับเชื้อเพลิงซ้ำ',
    fields: [
      select('basis', 'ชนิดข้อมูลที่ใช้คำนวณ', { carbon: 'มวลคาร์บอนรวม (tC)', material: 'มวลวัสดุและสัดส่วนคาร์บอน' }),
      num('input', 'มวลขาเข้า', 'ตัน'),
      { ...num('cin', 'สัดส่วนคาร์บอนในวัสดุขาเข้า', '%', 100), when: (v) => v.basis === 'material' },
      num('output', 'มวลขาออก', 'ตัน'),
      { ...num('cout', 'สัดส่วนคาร์บอนในวัสดุขาออก', '%', 100), when: (v) => v.basis === 'material' },
    ],
  },
}
export function enabledFields(key: string, v: Values) {
  return methods[key].fields.filter((f) => !f.when || f.when(v))
}
export function initialValues(key: string): Values {
  return Object.fromEntries(
    methods[key].fields.map((f) => [f.key, f.initial ?? Object.keys(f.choices ?? {})[0] ?? '']),
  )
}
