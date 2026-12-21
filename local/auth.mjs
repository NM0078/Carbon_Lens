import {
  randomBytes,
  randomUUID,
  createHash,
  scrypt,
  verify,
  createPublicKey,
  timingSafeEqual,
} from 'node:crypto'
import { promisify } from 'node:util'
import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { input, guard } from '../server/api.mjs'
const random = () => randomBytes(32).toString('base64url')
const sha = (s) => createHash('sha256').update(s).digest('hex')
const derive = (p, s) => promisify(scrypt)(p, s, 64, { N: 131072, r: 8, p: 1, maxmem: 172 * 1024 * 1024 })
const json = (data, status = 200, cookie) =>
  Response.json(data, {
    status,
    headers: { 'Cache-Control': 'no-store', ...(cookie ? { 'Set-Cookie': cookie } : {}) },
  })
const fail = (msg = 'อีเมลหรือข้อมูลยืนยันตัวตนไม่ถูกต้อง', status = 400) => json({ error: msg }, status)
const cookie = (token, age, secure) =>
  'cl_session=' +
  token +
  '; HttpOnly; SameSite=Strict; Path=/' +
  (age !== null ? '; Max-Age=' + age : '') +
  (secure ? '; Secure' : '')
const token = (req) => sha(req.headers.get('cookie')?.match(/(?:^|;\s*)cl_session=([\w-]+)/)?.[1] || '')
const validPass = (x) => typeof x === 'string' && x.length >= 12 && x.length <= 128
const uid = () => randomUUID()
// ตรวจลายเซ็นผู้ให้บริการและ nonce ผูกกับคำขอปัจจุบัน
export async function googleIdentity(jwt, clientId, nonce, request = fetch) {
  const parts = jwt.split('.')
  if (parts.length !== 3) throw Error()
  const [header, payload, signature] = parts
  const parse = (s) => JSON.parse(Buffer.from(s, 'base64url').toString())
  const meta = parse(header),
    claims = parse(payload)
  if (
    meta.alg !== 'RS256' ||
    typeof meta.kid !== 'string' ||
    !nonce ||
    claims.nonce !== nonce ||
    !clientId ||
    claims.aud !== clientId ||
    !['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss) ||
    !Number.isFinite(claims.exp) ||
    claims.exp <= Date.now() / 1000 ||
    claims.email_verified !== true ||
    typeof claims.sub !== 'string' ||
    !claims.sub ||
    typeof claims.email !== 'string' ||
    !claims.email
  )
    throw Error()
  const keys = await (
    await request('https://www.googleapis.com/oauth2/v3/certs', { signal: AbortSignal.timeout(8000) })
  ).json()
  const key = keys.keys.find((x) => x.kid === meta.kid && x.kty === 'RSA')
  if (
    !key ||
    !verify(
      'RSA-SHA256',
      Buffer.from(header + '.' + payload),
      createPublicKey({ key, format: 'jwk' }),
      Buffer.from(signature, 'base64url'),
    )
  )
    throw Error()
  return { email: claims.email.toLowerCase(), sub: claims.sub }
}
export function auth(sql, dir, config) {
  sql.exec(`CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT UNIQUE NOT NULL,salt TEXT,pass TEXT,google TEXT UNIQUE);
 CREATE TABLE IF NOT EXISTS sessions(key TEXT PRIMARY KEY,owner TEXT NOT NULL,expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS links(key TEXT PRIMARY KEY,email TEXT NOT NULL,kind TEXT NOT NULL,expires INTEGER NOT NULL,salt TEXT,pass TEXT);
 CREATE TABLE IF NOT EXISTS attempts(scope TEXT NOT NULL,created INTEGER NOT NULL);`)
  const session = (req) =>
    sql
      .prepare(
        'SELECT users.id,email AS name FROM sessions JOIN users ON users.id=sessions.owner WHERE key=? AND expires>?',
      )
      .get(token(req), Date.now())
  function sign(req, id, remember = false) {
    const key = random(),
      ttl = remember ? 604800 : 28800
    sql.prepare('DELETE FROM sessions WHERE key=? OR expires<=?').run(token(req), Date.now())
    sql.prepare('INSERT INTO sessions VALUES(?,?,?)').run(sha(key), id, Date.now() + ttl * 1000)
    return json({ ok: true }, 200, cookie(key, remember ? ttl : null, config.secure))
  }
  async function send(email, kind, key) {
    const link = config.origin + '/#/' + kind + '?token=' + key
    const text =
      (kind === 'verify' ? 'ยืนยันบัญชี' : 'ตั้งรหัสผ่านใหม่') + ' CarbonLens ภายใน 20 นาที\n' + link
    if (!config.MAIL_READY) {
      // ส่งไปที่กล่องจดหมายทดสอบในเครื่อง ห้ามเปิดโหมดนี้บนเครือข่าย
      mkdirSync(join(dir, 'outbox'), { recursive: true, mode: 0o700 })
      writeFileSync(join(dir, 'outbox', Date.now() + '-' + uid() + '.txt'), text, { mode: 0o600 })
    } else {
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + config.RESEND_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: config.MAIL_FROM,
          to: [email],
          subject: 'CarbonLens · ' + (kind === 'verify' ? 'ยืนยันบัญชี' : 'ตั้งรหัสผ่านใหม่'),
          text,
        }),
        signal: AbortSignal.timeout(10000),
      })
      if (!r.ok) throw Error()
    }
  }
  let active = 0
  async function handle(req) {
    if (req.method !== 'POST' || !guard(req)) return fail('คำขอไม่ถูกต้อง', 403)
    const op = new URL(req.url).pathname.split('/').pop()
    if (op === 'logout') {
      sql.prepare('DELETE FROM sessions WHERE key=?').run(token(req))
      return json({ ok: true }, 200, cookie('', 0, config.secure))
    }
    if (active >= 2) return fail('ระบบกำลังประมวลผล โปรดลองใหม่', 429)
    active++
    try {
      const d = await input(req, 12000)
      const email = String(d.email || '')
        .trim()
        .toLowerCase()
      const scope = sha(email || op)
      sql.prepare('DELETE FROM attempts WHERE created<?').run(Date.now() - 600000)
      sql.prepare('DELETE FROM links WHERE expires<=?').run(Date.now())
      if (
        sql.prepare('SELECT count(*) AS n FROM attempts WHERE scope=?').get(scope).n >= 12 ||
        sql.prepare('SELECT count(*) AS n FROM attempts').get().n >= 90
      )
        return fail('ลองอีกครั้งใน 10 นาที', 429)
      sql.prepare('INSERT INTO attempts VALUES(?,?)').run(scope, Date.now())
      const byEmail = (x) => sql.prepare('SELECT * FROM users WHERE email=?').get(x)
      if (op === 'nonce' && config.GOOGLE_CLIENT_ID) {
        const nonce = random(),
          browser = random()
        sql
          .prepare('INSERT INTO links VALUES(?,?,?,?,NULL,NULL)')
          .run(sha(nonce), sha(browser + token(req)), 'nonce', Date.now() + 300000)
        return json(
          { nonce },
          200,
          'cl_nonce=' +
            browser +
            '; HttpOnly; SameSite=Strict; Max-Age=300; Path=/api/auth' +
            (config.secure ? '; Secure' : ''),
        )
      }
      if (op === 'google' && config.GOOGLE_CLIENT_ID) {
        const browser = req.headers.get('cookie')?.match(/(?:^|;\s*)cl_nonce=([\w-]+)/)?.[1]
        if (!browser || typeof d.nonce !== 'string') return fail()
        const valid = sql
          .prepare('DELETE FROM links WHERE key=? AND email=? AND kind=? AND expires>?')
          .run(sha(d.nonce), sha(browser + token(req)), 'nonce', Date.now())
        if (!valid.changes) return fail('โปรดโหลดหน้าใหม่แล้วลองอีกครั้ง')
        const g = await googleIdentity(d.jwt, config.GOOGLE_CLIENT_ID, d.nonce)
        const current = session(req)
        const found = sql.prepare('SELECT id FROM users WHERE google=?').get(g.sub)
        if (found) return d.link ? fail('บัญชีนี้เชื่อมไว้แล้ว') : sign(req, found.id)
        if (byEmail(g.email)) {
          if (!d.link || current?.name !== g.email)
            return fail('โปรดเข้าสู่ระบบด้วยบัญชีเดิม แล้วเชื่อม Google จากหน้าบัญชี')
          if (
            !sql.prepare('UPDATE users SET google=? WHERE id=? AND google IS NULL').run(g.sub, current.id)
              .changes
          )
            return fail('บัญชีนี้เชื่อม Google แล้ว')
          return sign(req, current.id)
        }
        if (d.link) return fail('ใช้อีเมลเดียวกับบัญชีเดิม')
        const id = uid()
        sql.prepare('INSERT INTO users(id,email,google) VALUES(?,?,?)').run(id, g.email, g.sub)
        return sign(req, id)
      }
      if (['verify', 'reset'].includes(op)) {
        if (op === 'reset' && !validPass(d.password)) return fail('รหัสผ่านต้องยาว 12–128 ตัวอักษร')
        const row = sql
          .prepare('SELECT * FROM links WHERE key=? AND kind=? AND expires>?')
          .get(sha(d.token), op, Date.now())
        if (!row) return fail('ลิงก์ไม่ถูกต้อง หมดอายุ หรือเคยใช้แล้ว')
        const salt = op === 'reset' ? random() : row.salt
        const pass = op === 'reset' ? (await derive(d.password, salt)).toString('hex') : row.pass
        sql.exec('BEGIN IMMEDIATE')
        try {
          const used = sql.prepare('DELETE FROM links WHERE key=? AND expires>?').run(row.key, Date.now())
          if (!used.changes) throw Error()
          if (op === 'verify')
            sql
              .prepare('INSERT INTO users(id,email,salt,pass) VALUES(?,?,?,?)')
              .run(uid(), row.email, salt, pass)
          else {
            const u = byEmail(row.email)
            sql.prepare('UPDATE users SET pass=?,salt=? WHERE id=?').run(pass, salt, u.id)
            sql.prepare('DELETE FROM sessions WHERE owner=?').run(u.id)
          }
          sql.prepare('DELETE FROM links WHERE email=?').run(row.email)
          sql.exec('COMMIT')
        } catch {
          sql.exec('ROLLBACK')
          return fail()
        }
        return json({ ok: true })
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 250) return fail('กรุณาตรวจอีเมล')
      const u = byEmail(email)
      if (op === 'login') {
        const proof = await derive(String(d.password || '').slice(0, 129), u?.salt || random())
        if (!u?.pass || !timingSafeEqual(Buffer.from(u.pass, 'hex'), proof)) return fail()
        return sign(req, u.id, d.remember === true)
      }
      if (!['register', 'forgot'].includes(op)) return fail()
      if (op === 'register' && !validPass(d.password)) return fail('รหัสผ่านต้องยาว 12–128 ตัวอักษร')
      const kind = op === 'register' ? 'verify' : 'reset',
        key = random(),
        salt = random()
      const pass = kind === 'verify' ? (await derive(d.password, salt)).toString('hex') : null
      if (kind === 'verify' ? !u : !!u?.pass) {
        sql
          .prepare('INSERT INTO links VALUES(?,?,?,?,?,?)')
          .run(sha(key), email, kind, Date.now() + 1200000, salt, pass)
        try {
          await send(email, kind, key)
        } catch {
          sql.prepare('DELETE FROM links WHERE key=?').run(sha(key))
          return fail('ส่งอีเมลไม่ได้ ตรวจผู้ให้บริการอีเมล', 503)
        }
      }
      return json({ ok: true })
    } catch {
      return fail()
    } finally {
      active--
    }
  }
  return { session, handle }
}
