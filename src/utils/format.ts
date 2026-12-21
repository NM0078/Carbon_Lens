// จัดรูปแบบจำนวนและวันที่เฉพาะตอนแสดงผล

export const fmt = (n: number, d = 3) =>
  n > 0 && n < 10 ** -d
    ? '<' + (10 ** -d).toFixed(d)
    : n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })
export const num = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 12 })
export const shortDate = (x: string) =>
  new Date(x + 'T12:00:00').toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' })
