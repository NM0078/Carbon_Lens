// รวมผลตาม Scope และแยกยอดอิงสัญญาออกจากยอดอิงพื้นที่
import { scopes, methods } from '../config/methods.ts'
import type { Book } from '../models/types.ts'
import { isSub, estimated, industryMethods } from './status.ts'
import { calculate } from './calculate.ts'
import { inventory } from './greenCalculus.ts'

export function summary(b: Book) {
  const rows = b.items.map((e) => ({ e, r: calculate(e), scope: methods[e.method].scope }))
  const totals = scopes.map((s) => {
    const list = rows.filter((x) => x.scope === s && x.r !== null)
    return { scope: s, tonnes: list.reduce((sum, x) => sum + (x.r?.tonnes ?? 0), 0), count: list.length }
  })
  const energy = rows.filter((x) => x.scope === 2 && (x.r !== null || x.e.status === 'missing'))
  const pending = energy.filter((x) => !x.r?.market)
  const market =
    energy.length && pending.length === 0 ? energy.reduce((sum, x) => sum + x.r!.market!.tonnes, 0) : null
  const { totalLoc: total, totalMkt } = inventory(
    totals[0].tonnes,
    totals[1].tonnes,
    market,
    totals[2].tonnes,
  )
  const active = rows.filter((x) => x.r)
  const bio = active.reduce((sum, x) => sum + (x.r?.bio ?? 0), 0)
  const issues = rows.filter(({ e, r }) => e.status === 'missing' || (r && (!e.doc.trim() || estimated(e))))
  const missing = industryMethods(b.profile.industry).filter(
    (k) => !b.items.some((e) => k === e.method && !isSub(e)),
  )
  return { rows, totals, total, active, bio, issues, missing, market, totalMkt, energy, pending }
}
export type Summary = ReturnType<typeof summary>
