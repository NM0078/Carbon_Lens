import './globals.css'
export const metadata = {
  title: 'CarbonLens · คำนวณการปล่อยก๊าซเรือนกระจกขององค์กร',
  description: 'กรอกข้อมูลจากบิลหรือเอกสารขององค์กร ดูผลแยกตามกิจกรรม และค้นหาโครงการคาร์บอนเครดิต',
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th">
      <body>{children}</body>
    </html>
  )
}
