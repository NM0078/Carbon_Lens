// Reviewed file import for the local operator only. No HTTP endpoint and no automatic registry access.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { storage, root } from '../local/storage.mjs'
import { usable } from '../server/catalogue.mjs'

function check(value, field) {
  if (!value) throw Error('ตรวจสอบ ' + field)
}
export function applyFile(db, data, now = Date.now(), commit = false) {
  check(
    data?.mode === 'operator-reviewed' && Array.isArray(data.items) && data.items.length > 0,
    'รูปแบบไฟล์',
  )
  const seen = new Set()
  db.exec('BEGIN IMMEDIATE')
  try {
    for (const item of data.items) {
      for (const key of [
        'standard',
        'reg',
        'lot',
        'series',
        'seller',
        'status',
        'registry_ref',
        'evidence',
        'reviewed_by',
        'confirmed_at',
        'verified_at',
        'expires_at',
      ])
        check(
          typeof item[key] === 'string' &&
            item[key].trim() === item[key] &&
            item[key].length > 0 &&
            item[key].length <= 400,
          key,
        )
      for (const key of ['seq', 'first_no', 'last_no', 'vintage', 'balance', 'units', 'satang'])
        check(Number.isSafeInteger(item[key]), key)
      check(/^[A-Z0-9_.:-]+$/.test(item.series), 'series')
      check(!seen.has(item.lot), 'รายการซ้ำ')
      seen.add(item.lot)
      const proj = db
        .prepare(
          `SELECT p.id,p.state,r.certified,r.proof,r.approved FROM credit_projects p
        JOIN credit_rounds r ON p.id=r.project WHERE p.standard=? AND p.reg=? AND r.seq=?`,
        )
        .get(item.standard, item.reg, item.seq)
      check(proj && proj.certified, 'เลขทะเบียนและรอบที่มีใบรับรอง')
      check(typeof item.enabled === 'boolean', 'enabled')
      const enabled = Number(item.enabled)
      if (enabled) check(usable({ ...item, ...proj, enabled }, now), 'สถานะ ยอดสุทธิ และวันยืนยัน')
      for (const key of ['confirmed_at', 'verified_at', 'expires_at']) {
        const value = item[key]
        check(
          /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(value) &&
            Number.isFinite(Date.parse(value)) &&
            new Date(value).toISOString() === value.replace('Z', '.000Z'),
          key,
        )
      }
      const before = db
        .prepare(
          'SELECT l.*,o.confirmed_at FROM credit_lots l LEFT JOIN credit_offers o ON o.lot=l.id WHERE l.id=?',
        )
        .get(item.lot)
      if (before) {
        check(
          before.project === proj.id &&
            ['seq', 'series', 'first_no', 'last_no', 'vintage'].every((k) => before[k] === item[k]),
          'ข้อมูลประจำล็อตเดิม',
        )
        check(
          before.verified_at <= item.verified_at &&
            (!before.confirmed_at || before.confirmed_at <= item.confirmed_at),
          'ข้อมูลเก่ากว่าที่มีอยู่',
        )
        check(
          !['retired', 'cancelled'].includes(before.status) || before.status === item.status,
          'สถานะที่สิ้นสุดแล้ว',
        )
        db.prepare('UPDATE credit_lots SET balance=?,status=?,verified_at=?,registry_ref=? WHERE id=?').run(
          item.balance,
          item.status,
          item.verified_at,
          item.registry_ref,
          item.lot,
        )
      } else {
        db.prepare('INSERT INTO credit_lots VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(
          item.lot,
          proj.id,
          item.seq,
          item.series,
          item.first_no,
          item.last_no,
          item.vintage,
          item.balance,
          item.status,
          item.verified_at,
          item.registry_ref,
        )
      }
      db.prepare(
        `INSERT INTO credit_offers VALUES (?,?,?,?,?,?,?,?,?)
        ON CONFLICT(lot) DO UPDATE SET seller=excluded.seller, units=excluded.units,satang=excluded.satang,
        confirmed_at=excluded.confirmed_at,expires_at=excluded.expires_at,evidence=excluded.evidence,
        reviewed_by=excluded.reviewed_by,enabled=excluded.enabled`,
      ).run(
        item.lot,
        item.seller,
        item.units,
        item.satang,
        item.confirmed_at,
        item.expires_at,
        item.evidence,
        item.reviewed_by,
        enabled,
      )
    }
    db.exec(commit ? 'COMMIT' : 'ROLLBACK')
    return data.items.length
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}
if (fileURLToPath(import.meta.url) === process.argv[1]) {
  const [file, flag] = process.argv.slice(2)
  if (!file || !['--check', '--apply'].includes(flag))
    throw Error('node scripts/reviewed-offers.mjs path.json --check หรือ --apply')
  const data = JSON.parse(readFileSync(file, 'utf8'))
  const store = storage(join(root, 'runtime'))
  try {
    const n = applyFile(store.sql, data, Date.now(), flag === '--apply')
    console.log(flag === '--apply' ? 'บันทึกแล้ว' : 'ตรวจผ่าน ยังไม่ได้บันทึก', n, 'รายการ')
  } finally {
    store.sql.close()
  }
}
