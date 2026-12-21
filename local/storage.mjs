// อะแดปเตอร์สำหรับเครื่องผู้ใช้ ไม่ต้องใช้ฐานข้อมูลภายนอก
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync, readFileSync, readdirSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
export const root = fileURLToPath(new URL('../', import.meta.url))
export function storage(dir) {
  mkdirSync(join(dir, 'proof'), { recursive: true, mode: 0o700 })
  const sql = new DatabaseSync(join(dir, 'carbonlens.sqlite'))
  sql.exec(
    'PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS migrations(name TEXT PRIMARY KEY)',
  )
  for (const f of readdirSync(join(root, 'drizzle'))
    .filter((x) => x.endsWith('.sql'))
    .sort()) {
    if (sql.prepare('SELECT name FROM migrations WHERE name=?').get(f)) continue
    sql.exec('BEGIN IMMEDIATE')
    try {
      sql.exec(readFileSync(join(root, 'drizzle', f), 'utf8'))
      sql.prepare('INSERT INTO migrations VALUES(?)').run(f)
      sql.exec('COMMIT')
    } catch (e) {
      sql.exec('ROLLBACK')
      throw e
    }
  }
  // Offline-only inventory guard triggers and example catalogue.
  for(const f of ['0001_credits.sql','0002_catalogue.sql']){
    if(sql.prepare('SELECT name FROM migrations WHERE name=?').get(f))continue
    const script=readFileSync(join(root,'local',f),'utf8')
    sql.exec('BEGIN IMMEDIATE')
    try{
      if(f.startsWith('0001')) sql.exec(script.slice(script.indexOf('CREATE TRIGGER'),script.indexOf('-- One reviewed')))
      else sql.exec(script)
      sql.prepare('INSERT INTO migrations VALUES(?)').run(f)
      sql.exec('COMMIT')
    }catch(e){sql.exec('ROLLBACK');throw e}
  }
  const DB = {
    prepare(query) {
      return {
        bind(...args) {
          const statement = sql.prepare(query)
          return {
            run: () => statement.run(...args),
            first: () => statement.get(...args),
            all: () => ({ results: statement.all(...args) }),
          }
        },
      }
    },
    batch(stmts) {
      sql.exec('BEGIN IMMEDIATE')
      try {
        const out = stmts.map((s) => s.run())
        sql.exec('COMMIT')
        return out
      } catch (e) {
        sql.exec('ROLLBACK')
        throw e
      }
    },
  }
  const BUCKET = {
    put: (k, v) => writeFileSync(join(dir, k), v, { flag: 'wx', mode: 0o600 }),
    get(k) {
      try {
        return { body: readFileSync(join(dir, k)) }
      } catch {
        return null
      }
    },
    delete: (k) => rmSync(join(dir, k), { force: true }),
  }
  return { DB, BUCKET, sql }
}
