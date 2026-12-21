// ข้อมูลตัวอย่าง 7 กิจกรรมสำหรับทดลองเท่านั้น
import { VERSION } from '../config/factors.ts'
import type { Values } from '../config/methods.ts'
import { initialValues } from '../config/methods.ts'
import type { Profile, Book } from '../models/types.ts'
import { createEntry, blank } from './defaults.ts'

export function demoBook(): Book {
  const profile: Profile = {
    ...blank(),
    org: 'สยาม โลจิสติกส์',
    site: 'ศูนย์กระจายสินค้าบางนา',
    province: 'สมุทรปราการ',
    from: '2026-11-01',
    to: '2026-11-30',
    coverage: 'รวมการจ้างขนส่งตามน้ำหนักและระยะทาง น้ำประปา และกระดาษตามใบเบิก ยังไม่ได้ประเมินความมีนัยสำคัญของรายการอื่น',
  }
  const row = (k: string, title: string, doc: string, values: Values, date = '30') => ({
    ...createEntry(profile, k),
    title,
    doc,
    values: { ...initialValues(k), ...values },
    date: '2026-11-' + date,
  })
  return {
    profile,
    version: VERSION,
    demo: true,
    items: [
      row('road', 'น้ำมันดีเซล B7 · รถบรรทุก', 'FLEET-11', { quantity: '12400', count: '20' }),
      row('grid', 'ไฟฟ้า · ศูนย์กระจายสินค้า', 'PEA-11', { quantity: '47200' }),
      row(
        'freight',
        'จ้างขนส่งสินค้า · รถ 10 ล้อ',
        'LOG-11',
        { quantity: '1400', km: '120', factor: 'threeQuarter' },
        '28',
      ),
      row('generator', 'เครื่องกำเนิดไฟฟ้าสำรอง', 'GEN-11', { quantity: '1800' }, '26'),
      row('refrigerant', 'สารทำความเย็น R-32', 'AC-11', { quantity: '3.4' }, '24'),
      row('water', 'น้ำประปา · สำนักงาน', 'MWA-11', { quantity: '480' }, '22'),
      row('paper', 'กระดาษ A4 · 80 แกรม', 'OFF-11', { quantity: '200' }, '20'),
    ],
  }
}
