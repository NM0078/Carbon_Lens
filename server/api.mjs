import { readOpen, datasets, fetchText } from './tgo-open.mjs'
import { membership } from './team.mjs'
import { initCatalogue } from './seed.mjs'
import { validateBook } from '../src/validation/book.ts'
import { summary } from '../src/core/summary.ts'
import { factors, VERSION } from '../src/config/factors.ts'
import { catalogue, fromReport } from './catalogue.mjs'
import { choices, processes } from '../src/config/processes.ts'
import { NOTICE_VERSION } from '../src/config/privacy.ts'
import { parseTgo } from '../src/integrations/tgo.ts'

const json = (obj, status = 200) =>
  Response.json(obj, {
    status,
    headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
  })
const now = () => new Date().toISOString()
const uid = () => crypto.randomUUID()
const enc = new TextEncoder()
async function hash(data) {
  const digest = await crypto.subtle.digest('SHA-256', typeof data === 'string' ? enc.encode(data) : data)
  return Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, '0')).join('')
}
class ClientError extends Error {
  constructor(message, status = 400) {
    super(message)
    this.status = status
  }
}
function requireValue(ok, why, status) {
  if (!ok) throw new ClientError(why, status)
}
async function bytes(req, limit) {
  requireValue(Number(req.headers.get('content-length') || 0) <= limit, 'ไฟล์หรือคำขอมีขนาดใหญ่เกินกำหนด', 413)
  const reader = req.body?.getReader()
  requireValue(reader, 'ไม่มีข้อมูล')
  const chunks = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > limit) {
      await reader.cancel()
      throw new ClientError('ข้อมูลเกินขนาดที่รองรับ', 413)
    }
    chunks.push(value)
  }
  const data = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    data.set(chunk, offset)
    offset += chunk.length
  }
  return data
}
export async function input(req, limit = 450000) {
  requireValue(req.headers.get('content-type')?.split(';')[0] === 'application/json', 'รับเฉพาะ JSON', 415)
  const data = await bytes(req, limit)
  try {
    const obj = JSON.parse(new TextDecoder().decode(data))
    if (obj && typeof obj === 'object' && !Array.isArray(obj)) return obj
  } catch {}
  throw new ClientError('กรุณาตรวจสอบรูปแบบข้อมูล')
}
// ป้องกันการส่งข้อมูลข้ามเว็บไซต์ และไม่รับรหัสเจ้าของจากหน้าบ้าน
export function guard(req) {
  if (req.method === 'GET' || req.method === 'HEAD') return true
  const origin = req.headers.get('origin')
  return (
    req.headers.get('x-carbonlens') === '1' &&
    (!origin || origin === new URL(req.url).origin) &&
    !['cross-site', 'same-site'].includes(req.headers.get('sec-fetch-site'))
  )
}
export function compute(raw, process) {
  let b, s
  try {
    b = validateBook(raw)
    requireValue(b.items.length > 0 && b.items.length <= 180, 'หนึ่งรอบต้องมี 1–180 กิจกรรม')
    const p = processes(b.profile.industry).find((x) => x.id === process)
    requireValue(p, 'เลือกกระบวนการให้ตรงกับอุตสาหกรรม')
    const allowed = choices(p)
    const refs = new Map()
    for (const e of b.items) {
      requireValue(
        /^[\w-]{1,80}$/.test(e.id) && allowed.includes(e.method),
        'ตรวจสอบกิจกรรมให้ตรงกับกระบวนการ',
      )
      if (e.status !== 'ready') continue
      // รหัสใบงานเดียวกันที่ลงทั้งรถในกิจการและรถรับจ้างเสี่ยงนับซ้ำ
      if (['road', 'freight'].includes(e.method) && e.doc.trim()) {
        const key = e.doc.replace(/\s/g, '').toLowerCase()
        requireValue(
          !refs.has(key) || refs.get(key) === e.method,
          'ใบงานขนส่งซ้ำระหว่างรถของกิจการกับการจ้างขนส่ง ให้ระบุเลขเที่ยวแยกกัน',
        )
        refs.set(key, e.method)
      }
    }
    s = summary(b)
    s.missing = s.missing.filter((k) => allowed.includes(k))
    const snapshots = s.rows.map(({ e, r }) => {
      if (!r) return null
      const ref = e.method === 'grid' ? (e.values.gridRef||'grid') : e.values.factor
      return {
        id: ref && Object.hasOwn(factors, ref) ? ref : e.method,
        version: VERSION,
        source: r.source,
        url: r.url,
        method: e.method,
        formula: r.math,
        factor: r.factor,
        parameters: ref && Object.hasOwn(factors, ref) ? factors[ref] : null,
      }
    })
    return {
      b,
      s,
      snapshots,
      process,
      processInfo: p,
      methodStatus: p.blocked ? 'not_yet_supported' : 'partial',
    }
  } catch (e) {
    throw new ClientError(e instanceof TypeError ? 'ข้อมูลไม่ตรงกับแบบฟอร์ม กรุณาตรวจสอบรายการอีกครั้ง' : e.message)
  }
}

export async function api(req, env, user, mode = 'sites') {
  try {
    const url = new URL(req.url),
      key = url.pathname.slice(5),
      method = req.method
    const db = env.DB,
      bucket = env.BUCKET
    requireValue(guard(req), 'คำขอต้องมาจาก CarbonLens', 403)
    if (key === 'session' && method === 'GET') {
      const notice = user?.id && db ? await db.prepare(
        "SELECT id FROM privacy_log WHERE owner=? AND purpose='notice' AND version=? AND choice=1 LIMIT 1"
      ).bind(user.id, NOTICE_VERSION).first() : null
      return json({
        mode,
        signedIn: !!user,
        name: user?.name ?? '',
        storage: !!db,
        evidence: !!bucket,
        tgo: !!env.TGO_EF_TOKEN,
        mail: !!env.MAIL_READY,
        google: env.GOOGLE_CLIENT_ID || null,
        noticeAcknowledged: !!notice,
      })
    }
    if (key === 'tgo/open' && method === 'GET') {
      const dataset = url.searchParams.get('dataset')
      requireValue(Object.hasOwn(datasets, dataset), 'เลือกชุดข้อมูลของ อบก. ที่ต้องการตรวจสอบ')
      return json(await readOpen(dataset))
    }
    requireValue(user?.id, 'กรุณาเข้าสู่ระบบอีกครั้ง', 401)
    requireValue(db, 'ขณะนี้ยังบันทึกข้อมูลไม่ได้ กรุณาลองอีกครั้งภายหลัง', 503)
    const stmt = (sql, ...args) => db.prepare(sql).bind(...args)
    const list = async (...args) => (await stmt(...args).all()).results
    if (key === 'privacy/notice' && method === 'POST') {
      const d = await input(req, 2048)
      requireValue(d.version === NOTICE_VERSION && d.acknowledged === true &&
        (d.marketing === undefined || d.marketing === true), 'โปรดรับทราบประกาศความเป็นส่วนตัวฉบับปัจจุบัน')
      // A deterministic per-account, per-version id makes repeated submissions idempotent.
      const id = 'notice-' + await hash(JSON.stringify([user.id, NOTICE_VERSION]))
      const statements = [stmt(
        'INSERT OR IGNORE INTO privacy_log (id,owner,version,purpose,choice,created) VALUES (?,?,?,?,?,?)',
        id, user.id, NOTICE_VERSION, 'notice', 1, now()
      )]
      if (d.marketing === true) statements.push(stmt(
        'INSERT INTO privacy_log (id,owner,version,purpose,choice,created) VALUES (?,?,?,?,?,?)',
        uid(), user.id, NOTICE_VERSION, 'marketing', 1, now()
      ))
      await db.batch(statements)
      return json({ ok: true })
    }
    if (key === 'privacy' && method === 'GET')
      return json(await list(
        'SELECT purpose,choice,version,created FROM privacy_log WHERE owner=? ORDER BY created DESC, rowid DESC LIMIT 30',
        user.id,
      ))
    if (key === 'privacy' && method === 'POST') {
      const { purpose, choice } = await input(req, 2048)
      requireValue(
        ['marketing', 'access', 'correction', 'erasure'].includes(purpose) && typeof choice === 'boolean',
        'ตรวจสอบประเภทคำขอ',
      )
      await stmt(
        'INSERT INTO privacy_log (id,owner,version,purpose,choice,created) VALUES (?,?,?,?,?,?)',
        uid(), user.id, NOTICE_VERSION, purpose, +choice, now(),
      ).run()
      return json({ ok: true })
    }
    const seat = mode==='sites' ? await membership({key,method,req,user,env,stmt,list,requireValue,input,hash,json,now}) : {owner:user.id,role:'owner'}
    if(seat instanceof Response) return seat
    const {owner,role}=seat
    if(key==='workspace'&&method==='GET')return json({role})
    if(mode==='sites' && (key==='projects'||key.endsWith('/matches')||key.endsWith('/plan')))await initCatalogue(db)
    const event = (id, action) =>
      stmt(
        'INSERT INTO events (id,owner,report,event,created) VALUES (?,?,?,?,?)',
        uid(),
        owner,
        id,
        role==='owner'?action:action+' · ผู้แก้ไข '+user.id.slice(-8),
        now(),
      )
    const columns = 'id,rev,site,created,process,profile,demo,version,total,count'
    const head = async (id) => {
      const r = await stmt(
        'SELECT ' + columns + ' FROM reports WHERE owner=? AND id=? ORDER BY rev DESC LIMIT 1',
        owner,
        id,
      ).first()
      requireValue(r, 'ไม่พบรอบการประเมิน', 404)
      return r
    }
    if (key === 'reports' && method === 'GET') {
      const rows = await list(
        'SELECT ' +
          columns +
          ' FROM reports r WHERE owner=? AND rev=(SELECT MAX(rev) FROM reports WHERE id=r.id AND owner=r.owner) ORDER BY created DESC',
        owner,
      )
      return json(rows.map((r) => ({ ...r, profile: JSON.parse(r.profile) })))
    }
    if (key === 'organizations' && method === 'GET') {
      return json(
        await list(
          'SELECT o.name as org, f.name as site,f.id AS siteId,o.id AS orgId FROM organizations o JOIN facilities f ON f.org=o.id WHERE o.owner=?' +
            (url.searchParams.get('kind')==='org' ? ' AND EXISTS (SELECT 1 FROM reports r WHERE r.site=f.id AND r.owner=o.owner AND r.demo=0)' : '') +
            ' ORDER BY o.name,f.name',
          owner,
        ),
      )
    }
    if (key === 'factors' && method === 'GET') return json({ version: VERSION, factors })
    if (key === 'projects' && method === 'GET') return json(await catalogue(list))
    if (key === 'tgo' && method === 'POST') {
      const token = env.TGO_EF_TOKEN
      requireValue(token, 'ยังไม่ได้ตั้งค่า TGO_EF_TOKEN', 503)
      const { label } = await input(req, 512)
      requireValue(['CFO', 'CFP'].includes(label), 'เลือก CFO หรือ CFP')
      try {
        const raw = await fetchText('https://thaicarbonlabel.tgo.or.th/gateway/', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reqToken: token, reqMod: 'EF', reqLabel: label }),
        },15000,8000000)
        const parsed = parseTgo(JSON.parse(raw), label)
        if (JSON.stringify(parsed).includes(token)) throw Error()
        return json(parsed)
      } catch {
        throw new ClientError('อ่านค่า EF ไม่ได้ ตรวจสิทธิ์ของรหัสและรูปแบบข้อมูลที่ อบก. ส่งกลับมา', 502)
      }
    }
    const m = key.match(/^reports(?:\/([\w-]+)(?:\/(plan|files|matches))?)?$/)
    if ((key === 'reports' && method === 'POST') || (m?.[1] && !m[2] && method === 'PUT')) {
      const data = await input(req)
      const result = compute(data.book, data.process)
      const { b, s } = result,
        p = b.profile
      const old = m[1] ? await head(m[1]) : null
      const id = old?.id || uid(),
        rev = (old?.rev || 0) + 1
      requireValue(!old || old.rev === data.rev, 'มีผู้แก้ไขรายงานนี้แล้ว กรุณาเปิดฉบับล่าสุดก่อนบันทึกอีกครั้ง', 409)
      requireValue(!old || Boolean(old.demo) === b.demo, 'ใช้รายงานจริงและรายงานตัวอย่างในรอบเดียวกันไม่ได้ ให้เริ่มรอบใหม่')
      const org = await hash(JSON.stringify([owner, p.org.trim()])),
        site = await hash(JSON.stringify([org, p.site.trim(), p.province.trim()]))
      const snapshot = JSON.stringify(result),
        created = now()
      requireValue(enc.encode(snapshot).length < 1650000, 'รอบนี้มีข้อมูลมากเกินไป กรุณาแยกรอบ', 413)
      // บันทึกผลฝั่งเซิร์ฟเวอร์กับค่า EF ในธุรกรรมเดียว ล็อกการเขียนทับด้วยคีย์ id + rev
      try {
        await db.batch([
          stmt(
            'INSERT OR IGNORE INTO organizations(id,owner,name) VALUES(?,?,?)',
            org,
            owner,
            p.org.trim(),
          ),
          stmt('INSERT OR IGNORE INTO facilities(id,org,name) VALUES(?,?,?)', site, org, p.site.trim()),
          stmt(
            'INSERT INTO reports(id,rev,owner,site,created,process,profile,demo,version,total,count,snapshot) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',
            id,
            rev,
            owner,
            site,
            created,
            data.process,
            JSON.stringify(p),
            +b.demo,
            VERSION,
            s.active.length ? s.total : null,
            s.rows.length,
            snapshot,
          ),
          event(id, 'บันทึกผล รุ่น ' + rev),
        ])
      } catch (e) {
        if (/UNIQUE/.test(e.message)) throw new ClientError('รอบนี้มีการแก้ไข กรุณาโหลดใหม่', 409)
        throw e
      }
      return json({ id, rev, created, ...result }, old ? 200 : 201)
    }
    if (m?.[1]) {
      const id = m[1],
        latest = await head(id)
      if (!m[2] && method === 'GET') {
        const rev = Number(url.searchParams.get('rev') || latest.rev)
        requireValue(Number.isSafeInteger(rev) && rev > 0, 'รุ่นไม่ถูกต้อง')
        const row = await stmt(
          'SELECT snapshot,created FROM reports WHERE id=? AND owner=? AND rev=?',
          id,
          owner,
          rev,
        ).first()
        requireValue(row, 'ไม่พบรายงานฉบับนี้', 404)
        const files = await list(
          'SELECT id,entry,file,bytes,mime,hash,created FROM evidence WHERE owner=? AND report=? ORDER BY created',
          owner,
          id,
        )
        const plan = await stmt('SELECT data FROM plans WHERE owner=? AND report=?', owner, id).first()
        const events = await list(
          'SELECT event,created FROM events WHERE owner=? AND report=? ORDER BY created DESC LIMIT 100',
          owner,
          id,
        )
        return json({
          id,
          rev,
          created: row.created,
          latest: latest.rev,
          ...JSON.parse(row.snapshot),
          files,
          plan: plan ? JSON.parse(plan.data) : null,
          events,
        })
      }
      if ((m[2] === 'plan' && method === 'PUT') || (m[2] === 'matches' && method === 'POST')) {
        const data = await input(req, 8192)
        const { target, purpose, picks } = data
        const projects = await catalogue(list)
        let recommendation
        if (m[2] === 'matches' || data.rev !== undefined)
          requireValue(data.rev === latest.rev, 'มีการแก้ไขรายงาน กรุณาเปิดฉบับล่าสุด', 409)
        try {
          recommendation = fromReport(projects, data, latest)
        } catch (e) {
          throw new ClientError(e.message)
        }
        if (m[2] === 'matches') return json(recommendation)
        requireValue(
          typeof purpose === 'string' &&
            purpose.trim() &&
            purpose.length <= 160 &&
            Array.isArray(picks) &&
            picks.length <= projects.length &&
            picks.every((i) => projects.some((p) => p.id === i)),
          'ระบุวัตถุประสงค์และตรวจสอบโครงการที่เลือก',
        )
        const plan = { target, purpose, picks: [...new Set(picks)], rev: latest.rev }
        if (recommendation) {
          const { params, combined, hasOffer, need, candidates } = recommendation
          Object.assign(plan, params, {
            snapshot: { asOf: now(), need, hasOffer, combined, candidates: candidates.map((x) => x.id) },
          })
        }
        await db.batch([
          stmt(
            'INSERT INTO plans(report,owner,data,updated) VALUES(?,?,?,?) ON CONFLICT(report) DO UPDATE SET data=excluded.data, updated=excluded.updated WHERE plans.owner=excluded.owner',
            id,
            owner,
            JSON.stringify(plan),
            now(),
          ),
          event(id, 'บันทึกแผนชดเชย'),
        ])
        return json(plan)
      }
      if (m[2] === 'files' && method === 'POST') {
        requireValue(bucket, 'ขณะนี้แนบไฟล์ไม่ได้ กรุณาลองอีกครั้งภายหลัง', 503)
        const entry = url.searchParams.get('entry')
        const row = await stmt(
          'SELECT snapshot FROM reports WHERE owner=? AND id=? AND rev=?',
          owner,
          id,
          latest.rev,
        ).first()
        requireValue(
          JSON.parse(row.snapshot).b.items.some((x) => x.id === entry),
          'เลือกกิจกรรมในรอบล่าสุด',
        )
        const name = url.searchParams.get('name') ?? ''
        const mime = req.headers.get('content-type'),
          data = await bytes(req, 10485760)
        const hex = Array.from(data.slice(0, 8), (v) => v.toString(16).padStart(2, '0')).join('')
        const ok =
          (mime === 'image/png' && /\.png$/i.test(name) && hex === '89504e470d0a1a0a') ||
          (mime === 'image/jpeg' && /\.jpe?g$/i.test(name) && hex.startsWith('ffd8ff')) ||
          (mime === 'application/pdf' && /\.pdf$/i.test(name) && hex.startsWith('255044462d'))
        requireValue(
          ok && name.length < 180 && !/[\\/\x00-\x1f]/.test(name),
          'รองรับ PDF, JPG, PNG ที่ชนิดและนามสกุลตรงกันเท่านั้น',
          415,
        )
        const fid = uid(),
          digest = await hash(data),
          created = now()
        await bucket.put('proof/' + fid, data)
        try {
          await db.batch([
            stmt(
              'INSERT INTO evidence(id,owner,report,entry,file,bytes,mime,hash,created) VALUES(?,?,?,?,?,?,?,?,?)',
              fid,
              owner,
              id,
              entry,
              name,
              data.length,
              mime,
              digest,
              created,
            ),
            event(id, 'แนบหลักฐาน'),
          ])
        } catch (e) {
          await bucket.delete('proof/' + fid)
          throw e
        }
        return json({ id: fid, entry, file: name, bytes: data.length, hash: digest, mime, created }, 201)
      }
      if (!m[2] && method === 'DELETE') {
        const files = await list('SELECT id FROM evidence WHERE owner=? AND report=?', owner, id)
        requireValue(!files.length, 'กรุณาลบเอกสารที่แนบไว้ทั้งหมดก่อนลบรอบนี้')
        await db.batch([
          stmt('DELETE FROM plans WHERE owner=? AND report=?', owner, id),
          stmt('DELETE FROM reports WHERE owner=? AND id=?', owner, id),
          event(id, 'ลบรอบประเมิน'),
        ])
        return json({ ok: true })
      }
    }
    const f = key.match(/^files\/([\w-]+)$/)
    if (f && ['GET', 'DELETE'].includes(method)) {
      const row = await stmt('SELECT * FROM evidence WHERE id=? AND owner=?', f[1], owner).first()
      requireValue(row, 'ไม่พบไฟล์', 404)
      const path = 'proof/' + row.id
      if (method === 'DELETE') {
        await bucket.delete(path)
        await db.batch([
          stmt('DELETE FROM evidence WHERE owner=? AND id=?', owner, row.id),
          event(row.report, 'ลบหลักฐาน'),
        ])
        return json({ ok: true })
      }
      const file = await bucket.get(path)
      requireValue(file, 'ไม่พบไฟล์ในพื้นที่เก็บข้อมูล', 404)
      return new Response(file.body, {
        headers: {
          'Content-Type': row.mime,
          'Cache-Control': 'private,no-store',
          'X-Content-Type-Options': 'nosniff',
          'Content-Disposition': "attachment; filename*=UTF-8''" + encodeURIComponent(row.file),
        },
      })
    }
    return json({ error: 'ไม่พบข้อมูลหรือบริการที่ขอ' }, 404)
  } catch (e) {
    return json(
      {
        error: e instanceof ClientError ? e.message : 'ทำรายการไม่สำเร็จ ลองอีกครั้ง ถ้ายังไม่ได้ให้ติดต่อผู้ดูแลเว็บ',
      },
      e.status || 500,
    )
  }
}
