import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { localApp } from '../local/start.mjs'
import { api, compute } from '../server/api.mjs'
import { demoBook } from '../src/data/demo.ts'
import { createEntry } from '../src/data/defaults.ts'
import { industries } from '../src/config/methods.ts'
import { googleIdentity } from '../local/auth.mjs'
const origin = 'http://127.0.0.1:8787'
function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'carbonlens-'))
  let app = localApp(dir, origin)
  t.after(() => {
    app.close()
    rmSync(dir, { recursive: true, force: true })
  })
  const send = (url, method = 'GET', obj, cookie = '', mime = 'application/json', headers = {}) =>
    app.serve(
      new Request(origin + '/api/' + url, {
        method,
        headers: { 'content-type': mime, 'x-carbonlens': '1', cookie, origin, ...headers },
        body: obj === undefined ? undefined : mime === 'application/json' ? JSON.stringify(obj) : obj,
      }),
    )
  const token = () => {
    const path = join(dir, 'outbox')
    return readFileSync(join(path, readdirSync(path).sort().at(-1)), 'utf8').split('token=')[1]
  }
  async function account(n = 1) {
    const credentials = { email: 'test' + n + '@example.org', password: crypto.randomUUID() }
    assert.equal((await send('auth/register', 'POST', credentials)).status, 200)
    const key = token()
    assert.equal((await send('auth/verify', 'POST', { token: key })).status, 200)
    const resp = await send('auth/login', 'POST', credentials)
    assert.equal(resp.status, 200)
    assert.match(resp.headers.get('set-cookie'), /HttpOnly/)
    return { credentials, key, cookie: resp.headers.get('set-cookie').split(';')[0] }
  }
  return {
    send,
    account,
    token,
    restart: () => {
      app.close()
      app = localApp(dir, origin)
    },
    app: () => app,
  }
}
test('สมัคร ยืนยันครั้งเดียว รีเซ็ต และยกเลิกเซสชัน', async (t) => {
  const { send, account, token } = fixture(t)
  const { credentials, key, cookie } = await account()
  assert.equal((await send('auth/verify', 'POST', { token: key })).status, 400)
  assert.equal((await send('auth/login', 'POST', { ...credentials, password: 'invalid' })).status, 400)
  assert.equal((await send('reports', 'GET', undefined, cookie)).status, 200)
  assert.equal((await send('auth/forgot', 'POST', credentials)).status, 200)
  const reset = { token: token(), password: crypto.randomUUID() }
  assert.equal((await send('auth/reset', 'POST', reset)).status, 200)
  assert.equal((await send('auth/reset', 'POST', reset)).status, 400)
  assert.equal((await send('reports', 'GET', undefined, cookie)).status, 401)
  assert.equal((await send('auth/login', 'POST', credentials)).status, 400)
  const updated = await send('auth/login', 'POST', {
    ...credentials,
    password: reset.password,
    remember: true,
  })
  const fresh = updated.headers.get('set-cookie').split(';')[0]
  assert.equal((await send('auth/logout', 'POST', {}, fresh)).status, 200)
  assert.equal((await send('reports', 'GET', undefined, fresh)).status, 401)
})
test('ปิดคำขอที่ไม่มีสิทธิ์และคำขอข้ามเว็บไซต์', async (t) => {
  const { send } = fixture(t)
  assert.equal((await send('reports')).status, 401)
  assert.equal(
    (
      await send('auth/register', 'POST', {}, '', 'application/json', {
        origin: 'https://unrelated.example',
      })
    ).status,
    403,
  )
  assert.equal(
    (await send('reports', 'POST', {}, '', 'application/json', { 'x-carbonlens': '' })).status,
    403,
  )
  assert.equal(
    (
      await send('reports', 'GET', undefined, '', 'application/json', {
        'oai-authenticated-user-id': 'irrelevant',
      })
    ).status,
    401,
  )
})
test('บันทึกรุ่น ดึงกลับหลังเปิดฐานข้อมูลใหม่ ป้องกันข้ามบัญชี ไฟล์ แผน การลบ', async (t) => {
  const { account, send, restart } = fixture(t)
  const { cookie: a } = await account(),
    { cookie: b } = await account(2)
  const call = (path, method = 'GET', body, user = a, mime) => send(path, method, body, user, mime)
  const data = { book: demoBook(), process: 'logistics', total: 123456 }
  const created = await call('reports', 'POST', data)
  assert.equal(created.status, 201)
  const saved = await created.json()
  assert.ok(Math.abs(saved.s.total - 73.89655046448) < 1e-10)
  const path = 'reports/' + saved.id
  restart()
  assert.equal((await (await call('reports')).json()).length, 1)
  assert.equal((await (await call('organizations')).json()).length, 1)
  assert.equal((await (await call('reports', 'GET', undefined, b)).json()).length, 0)
  assert.equal((await call(path, 'GET', undefined, b)).status, 404)
  assert.equal((await call(path, 'PUT', data, b)).status, 404)
  assert.equal((await call(path, 'DELETE', undefined, b)).status, 404)
  data.rev = 1
  data.book.items[0].values.quantity = '0'
  assert.equal((await call(path, 'PUT', data)).status, 200)
  assert.equal((await call(path, 'PUT', data)).status, 409)
  assert.equal((await (await call(path + '?rev=1')).json()).s.total, saved.s.total)
  assert.equal((await (await call(path)).json()).rev, 2)
  const up = path + '/files?name=test.pdf&entry=' + saved.b.items[0].id
  assert.equal((await call(up, 'POST', 'bad', a, 'application/pdf')).status, 415)
  assert.equal((await call(up, 'POST', new Uint8Array(10485761), a, 'application/pdf')).status, 413)
  const doc = '%PDF-1.4\nunit test fixture\n%%EOF'
  const uploaded = await call(up, 'POST', doc, a, 'application/pdf')
  assert.equal(uploaded.status, 201)
  const file = 'files/' + (await uploaded.json()).id
  assert.equal((await call(file, 'GET', undefined, b)).status, 404)
  assert.equal((await call(file, 'DELETE', undefined, b)).status, 404)
  assert.equal(await (await call(file)).text(), doc)
  const plan = { target: '20', picks: ['500'], purpose: 'ทดสอบ' }
  assert.equal((await call(path + '/plan', 'PUT', plan, b)).status, 404)
  assert.equal((await call(path + '/plan', 'PUT', plan)).status, 200)
  const after = await (await call(path)).json()
  assert.equal(after.plan.target, '20')
  assert.equal(after.files.length, 1)
  assert.equal(after.snapshots[0].parameters.value, 2.5503727392)
  assert.equal(after.s.total, compute(data.book, 'logistics').s.total)
  assert.equal((await call(path, 'DELETE')).status, 400)
  assert.equal((await call(file, 'DELETE')).status, 200)
  assert.equal((await call(path, 'DELETE')).status, 200)
  assert.equal((await call(path)).status, 404)
  assert.equal((await call('tgo', 'POST', { label: 'CFO' })).status, 503)
  assert.equal((await (await call('projects')).json()).length, 15)
  assert.equal((await call('privacy', 'POST', { purpose: 'marketing', choice: false })).status, 200)
  assert.equal((await (await call('privacy')).json())[0].choice, 0)
})
test('Google ปฏิเสธ token ไม่ถูกต้องก่อนติดต่อผู้ให้บริการ', async () => {
  await assert.rejects(() => googleIdentity('abc', 'client', 'xyz'))
})
test('ตรวจสิทธิ์ Sites และคำนวณเฉพาะรายการที่ครบ', async (t) => {
  const { app } = fixture(t),
    db = app().db
  const req = new Request('https://carbonlens.example/api/reports')
  assert.equal((await api(req, db, null)).status, 401)
  assert.equal((await api(req, db, { id: 'test' })).status, 200)
  const b = demoBook()
  b.items[0].status = 'missing'
  b.items = b.items.slice(0, 1)
  const { s } = compute(b, 'truck')
  assert.equal(s.active.length, 0)
  assert.equal(s.issues.length, 1)
  assert.equal(s.totals[2].count, 0)
})
test('ป้องกันการลงเชื้อเพลิงและจ้างขนส่งใบงานเดียวกัน', () => {
  const b = demoBook()
  b.items[2].doc = b.items[0].doc
  assert.throws(() => compute(b, 'logistics'), /ใบงานขนส่งซ้ำ/)
})
const cases = [
  ['truck', 'road', { quantity: '5000' }, 12.751863696],
  ['primary', 'pfc', { cf: '1', c2: '1' }, 17.73],
  ['kiln', 'clinker', { quantity: '100', dust: '1' }, 53.5],
  [
    'nitric',
    'acid',
    { quantity: '100', strength: '60', ef: '2', ref: 'test', eff: '50', uptime: '100' },
    15.9,
  ],
  ['bof', 'balance', { input: '10', output: '7' }, 11],
]
for (const [idx, [process, k, v, expected]] of cases.entries())
  test('ยอดตรวจอิสระ ' + industries[idx], () => {
    const book = demoBook()
    book.profile.industry = industries[idx]
    const e = createEntry(book.profile, k)
    e.title = 'ทดสอบ'
    Object.assign(e.values, v)
    book.items = [e]
    assert.ok(Math.abs(compute(book, process).s.total - expected) < 1e-10)
    if (idx > 0) assert.throws(() => compute(book, ['', 'remelt', 'grind', 'blend', 'roll'][idx]))
  })

test('ตรวจอินพุตแล้วเก็บเฉพาะข้อมูลในแบบกรอกและผลที่คำนวณใหม่', () => {
  const raw = demoBook()
  raw.total = 9999
  raw.profile.privateField = 'x'
  raw.items[0].values.invalid = 'extra'
  const { b, s } = compute(raw, 'logistics')
  assert.equal(b.total, undefined)
  assert.equal(b.profile.privateField, undefined)
  assert.equal(b.items[0].values.invalid, undefined)
  assert.ok(Math.abs(s.total - 73.89655046448) < 1e-9)
})
test('อ่านจากฐานข้อมูลแล้วแยกศูนย์จริงกับรายการที่รอข้อมูล', async (t) => {
  const db = fixture(t).app().db
  const book = demoBook()
  book.items = book.items.slice(0, 1)
  const user = { id: 'test' }
  const save = () =>
    api(
      new Request('https://example.org/api/reports', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-carbonlens': '1' },
        body: JSON.stringify({ book, process: 'truck' }),
      }),
      db,
      user,
    )
  book.items[0].status = 'missing'
  assert.equal((await save()).status, 201)
  book.items[0].status = 'ready'
  book.items[0].values.quantity = '0'
  assert.equal((await save()).status, 201)
  const items = await (await api(new Request('https://example.org/api/reports'), db, user)).json()
  assert.deepEqual(new Set(items.map((x) => x.total)), new Set([null, 0]))
})
test('ตรวจลายเซ็นและผู้รับ ID token ด้วยกุญแจที่สร้างชั่วคราว ไม่มีการเรียก Google', async () => {
  const { generateKeyPairSync, sign } = await import('node:crypto')
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
  const request = async () =>
    Response.json({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'testkey' }] })
  const part = (v) => Buffer.from(JSON.stringify(v)).toString('base64url')
  const make = (verified = true) => {
    const content =
      part({ kid: 'testkey', alg: 'RS256' }) +
      '.' +
      part({
        sub: 'test-id',
        iss: 'https://accounts.google.com',
        aud: 'example',
        email: 'testing@example.org',
        email_verified: verified,
        nonce: 'random',
        exp: Date.now() / 1000 + 60,
      })
    return content + '.' + sign('RSA-SHA256', Buffer.from(content), privateKey).toString('base64url')
  }
  const jwt = make()
  assert.equal((await googleIdentity(jwt, 'example', 'random', request)).sub, 'test-id')
  await assert.rejects(() => googleIdentity(jwt, 'other', 'random', request))
  await assert.rejects(() => googleIdentity(make('false'), 'example', 'random', request))
  await assert.rejects(() => googleIdentity(jwt, 'example', 'other', request))
})
test('จับคู่ตามรุ่นรายงาน ตรวจสิทธิ์ เก็บแผนแยกจากผลและไม่เชื่อข้อเสนอจากผู้ใช้', async (t) => {
  const { send, account, restart } = fixture(t)
  const { cookie: a } = await account(),
    { cookie: b } = await account(2)
  const data = { book: demoBook(), process: 'logistics' }
  const report = await (await send('reports', 'POST', data, a)).json()
  const path = 'reports/' + report.id
  const input = {
    rev: 1,
    target: '73.89655',
    province: 'เลย',
    type: 'สวนยางพารา',
    total: 5000,
    offers: [{ units: 300 }],
    picks: ['530'],
    purpose: 'ทดสอบ',
  }
  const post = (body, user = a) => send(path + '/matches', 'POST', body, user)
  assert.equal((await post(input, b)).status, 404)
  assert.equal((await post(input, '')).status, 401)
  assert.equal((await post({ ...input, target: '74' })).status, 400)
  const result = await (await post(input)).json()
  assert.equal(result.need, 74)
  assert.equal(result.total, report.s.total)
  assert.equal(result.hasOffer, false)
  assert.deepEqual(
    result.candidates.map((x) => x.id),
    ['530'],
  )
  assert.equal((await send(path + '/plan', 'PUT', input, a)).status, 200)
  restart()
  const saved = await (await send(path, 'GET', undefined, a)).json()
  assert.equal(saved.plan.snapshot.need, 74)
  assert.equal(saved.s.total, report.s.total)
  assert.equal(saved.plan.offers, undefined)
  assert.equal((await send(path, 'PUT', { ...data, rev: 1 }, a)).status, 200)
  assert.equal((await post(input)).status, 409)
  assert.equal((await send(path + '/plan', 'PUT', input, a)).status, 409)
})

test('PDPA notice · version, account ownership, optional consent, restart and withdrawal', async t => {
  const { send, account, restart } = fixture(t)
  const { NOTICE_VERSION: version } = await import('../src/config/privacy.ts')
  const accepted = { version, acknowledged: true }
  const a = (await account(17)).cookie, b = (await account(18)).cookie
  assert.equal((await (await send('session', 'GET', undefined, a)).json()).noticeAcknowledged, false)
  assert.equal((await send('privacy/notice', 'POST', accepted)).status, 401)
  assert.equal((await send('privacy/notice', 'POST', {...accepted, version:'obsolete'}, a)).status, 400)
  assert.equal((await send('privacy/notice', 'POST', {...accepted, acknowledged:false}, a)).status, 400)
  assert.equal((await send('privacy/notice', 'POST', accepted, a)).status, 200)
  assert.equal((await send('privacy/notice', 'POST', accepted, a)).status, 200)
  const list = async cookie => (await send('privacy', 'GET', undefined, cookie)).json()
  assert.equal((await list(a)).filter(row=>row.purpose==='notice' && row.choice===1 && row.version===version).length, 1)
  assert.equal((await list(a)).some(row=>row.purpose==='marketing'), false)
  assert.equal((await (await send('session','GET',undefined,b)).json()).noticeAcknowledged, false)
  assert.equal((await list(b)).length, 0)
  assert.equal((await send('privacy/notice','POST',{...accepted,marketing:true},a)).status,200)
  assert.equal((await list(a)).find(row=>row.purpose==='marketing').choice,1)
  assert.equal((await send('privacy','POST',{purpose:'marketing',choice:false},a)).status,200)
  restart()
  assert.equal((await (await send('session','GET',undefined,a)).json()).noticeAcknowledged,true)
  assert.equal((await list(a)).find(row=>row.purpose==='marketing').choice,0)
  assert.equal((await send('privacy/notice','POST',accepted,a)).status,200)
  assert.equal((await list(a)).find(row=>row.purpose==='marketing').choice,0)
  assert.equal((await (await send('session','GET',undefined,b)).json()).noticeAcknowledged,false)
})
