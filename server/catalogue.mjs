import { matchProjects, options, targetText } from '../src/core/matching.ts'

// This 24-hour review window is a CarbonLens pilot rule, independent of programme rules.
const day = 86400000
const time = (s) =>
  typeof s === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(s) ? Date.parse(s) : NaN
export function usable(row, now) {
  const reg = time(row.verified_at),
    seller = time(row.confirmed_at),
    until = time(row.expires_at)
  return (
    row.state === 'ดำเนินการ' &&
    row.status === 'active' &&
    row.enabled === 1 &&
    row.units > 0 &&
    row.units <= row.balance &&
    row.satang > 0 &&
    row.certified >= row.balance &&
    !!row.proof &&
    Date.parse(row.approved) <= Math.min(reg, seller) &&
    Math.min(reg, seller) > now - day &&
    Math.max(reg, seller) <= now &&
    until > now
  )
}
export async function catalogue(list, now = Date.now()) {
  const projects = await list('SELECT * FROM credit_projects ORDER BY CAST(reg AS INTEGER)')
  const rounds = await list('SELECT * FROM credit_rounds ORDER BY approved DESC')
  const areas = await list('SELECT * FROM credit_areas ORDER BY project,code')
  const data = await list(`SELECT l.project,l.seq,l.vintage,l.verified_at,l.balance,l.status,
     o.lot,o.seller,o.units,o.satang,o.confirmed_at,o.expires_at,o.enabled,
     p.state,r.certified,r.proof,r.approved
     FROM credit_offers o JOIN credit_lots l ON o.lot=l.id
     JOIN credit_rounds r ON l.project=r.project AND l.seq=r.seq
     JOIN credit_projects p ON p.id=l.project`)
  const valid = data.filter((row) => usable(row, now))
  return projects.map((p) => ({
    ...p,
    provinces: JSON.parse(p.provinces),
    rounds: rounds.filter((x) => x.project === p.id),
    areas: areas.filter((x) => x.project === p.id),
    offers: valid
      .filter((x) => x.project === p.id)
      .map(({ lot, seq, seller, vintage, units, satang, verified_at, confirmed_at, expires_at }) => ({
        lot,
        seq,
        seller,
        vintage,
        units,
        satang,
        verified_at,
        confirmed_at,
        expires_at,
      })),
  }))
}
export function fromReport(projects, data, latest) {
  if (!(latest.total > 0)) throw Error('จับคู่ได้เมื่อยอดปล่อยในรายงานมากกว่าศูนย์')
  const params = options(data)
  if (
    (params.type && !projects.some((x) => x.type === params.type)) ||
    (params.province && !projects.some((x) => x.provinces.includes(params.province)))
  )
    throw Error('ตรวจสอบประเภทโครงการและจังหวัดที่เลือก')
  const result = matchProjects(projects, params, JSON.parse(latest.profile).province)
  if (result.target > Math.max(latest.total, Number(targetText(latest.total))))
    throw Error('ปริมาณที่ต้องการชดเชยเกินยอดปล่อยในรายงานนี้')
  return { rev: latest.rev, total: latest.total, params, ...result }
}
