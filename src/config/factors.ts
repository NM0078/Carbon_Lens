// ค่า EF หน่วย แหล่งอ้างอิง และเวอร์ชันที่ใช้คำนวณ

// ชุดค่าที่ใช้กับรอบประเมินนี้ เก็บรุ่นไว้เพื่อให้ตรวจรายงานเดิมได้
export const VERSION = 'TH-CFO-2026.2'
export const links = {
  cfo: 'https://thaicarbonlabel.tgo.or.th/index.php?lang=TH&mod=YjNKbllXNXBlbUYwYVc5dVgyVnRhWE56YVc5dQ',
  cfp: 'https://thaicarbonlabel.tgo.or.th/index.php?lang=TH&mod=Y0hKdlpIVmpkSE5mWlcxcGMzTnBiMjQ9',
  manual: 'https://thaicarbonlabel.tgo.or.th/index.php?lang=TH&mod=YjNKbllXNXBlbUYwYVc5dVgyUnZkMjVzYjJGaw',
  cement: 'https://www.cement-co2-protocol.org/v3/Content/Internet_Manual/tasks/calcination-B1.htm',
  metal: 'https://www.ipcc-nggip.iges.or.jp/public/2019rf/pdf/3_Volume3/19R_V3_Ch04_Metal_Industry.pdf',
  acid: 'https://www.ipcc-nggip.iges.or.jp/public/2006gl/pdf/3_Volume3/V3_3_Ch3_Chemical_Industry.pdf#page=21',
  gwp: 'https://ghgprotocol.org/sites/default/files/standards_supporting/Global%20Warming%20Potential%20Values%20%28Feb%202016%29.pdf',
  freight: 'https://ghgprotocol.org/sites/default/files/standards_supporting/Chapter4.pdf',
  goods: 'https://ghgprotocol.org/product-standard',
  registry: 'https://tver.tgo.or.th/database/?lang=th',
  market: 'https://kathizero.com/',
}
export type Factor = {
  label: string
  unit: string
  value: number
  source: string
  url: string
  gases?: Record<string, number>
  bio?: number
}
function cfo(label: string, unit: string, value: number, id: string): Factor {
  return { label, unit, value, source: 'อบก. CFO (AR5) ม.ค. 2569 · ลำดับ ' + id, url: links.cfo }
}
function cfp(label: string, unit: string, value: number, id: number): Factor {
  return {
    label,
    unit,
    value,
    source: 'อบก. CFP · Thai LCI เม.ย. 2569 · ลำดับ ' + id + ' (ประเมินต้นน้ำ)',
    url: links.cfp,
  }
}
// ค่าแยกรายก๊าซเก็บเป็น kgCO₂e ต่อหน่วย โดย CO₂ ชีวภาพรายงานต่างหาก
function fuel(label: string, id: string, co2: number, ch4: number, n2o: number, bio = 0): Factor {
  const gases = { 'CO₂': co2, 'CH₄': ch4 * 28, 'N₂O': n2o * 265 }
  const value = Number((co2 + ch4 * 28 + n2o * 265).toFixed(12))
  return { ...cfo(label, 'ลิตร', value, id), gases, bio }
}
function refrigerant(label: string, value: number, id: string): Factor {
  return { ...cfo(label, 'กก.', value, id), gases: { ['HFCs · ' + label]: value } }
}
export const factors: Record<string, Factor> = {
  b7: fuel('ดีเซล B7', '114–115', 2.50981146, 0.0001384344, 0.0001384344, 0.11507832),
  b20: fuel('ดีเซล B20', '117–118', 2.1589776, 0.000131742, 0.000131742, 0.3287952),
  e10: fuel('แก๊สโซฮอล์ E10 (91 / 95)', '120–121', 1.9634076, 0.0001457154, 0.0001614924, 0.14967828),
  e20: fuel('แก๊สโซฮอล์ E20', '123–124', 1.7452512, 0.0001718068, 0.0001435488, 0.29935656),
  diesel: fuel('ดีเซลฟอสซิล', '107', 2.698722, 0.000142038, 0.000142038),
  genB7: fuel('ดีเซล B7', '20–21', 2.50981146, 0.000106488, 0.0000212976, 0.11507832),
  genB20: fuel('ดีเซล B20', '23–24', 2.1589776, 0.00010134, 0.000020268, 0.3287952),
  genDiesel: fuel('ดีเซลฟอสซิล', '15', 2.698722, 0.00010926, 0.000021852),
  r32: refrigerant('R-32', 677, '144'),
  r134: refrigerant('R-134a', 1300, '147'),
  r410: refrigerant('R-410A', 1923.5, '153'),
  gridLegacy: cfo('ไฟฟ้าโครงข่ายไทย ปี 2016–2018 (เปรียบเทียบย้อนหลัง)', 'kWh', 0.4999, '137'),
  grid: cfo('ไฟฟ้าโครงข่ายไทย ปี 2022–2024', 'kWh', 0.475, '140'),
  mwa: cfp('การประปานครหลวง', 'ม³', 0.7836, 44),
  pwa: cfp('การประปาส่วนภูมิภาค', 'ม³', 0.5167, 45),
  estate: cfp('การนิคมอุตสาหกรรม', 'ม³', 0.2512, 46),
  plain: cfp('กระดาษพิมพ์เขียนไม่เคลือบผิว', 'กก.', 2.102, 498),
  coated: cfp('กระดาษพิมพ์เขียนเคลือบผิว', 'กก.', 2.1639, 499),
  half: cfp('บรรทุก 50%', 'ตัน-กม.', 0.0971, 123),
  threeQuarter: cfp('บรรทุก 75%', 'ตัน-กม.', 0.069, 124),
  full: cfp('บรรทุก 100%', 'ตัน-กม.', 0.0532, 125),
}
