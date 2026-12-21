import { test } from 'node:test'
import assert from 'node:assert/strict'
import { settings } from '../local/settings.mjs'

test('ค่าตั้งต้นให้เข้าใช้งานได้เฉพาะเครื่อง และเปิดโหมดคอนเทนเนอร์ได้เมื่อมีโดเมน', () => {
  assert.deepEqual(settings({CONTAINER_BIND:'1'}), {host:'127.0.0.1', port:8787, origin:'http://127.0.0.1:8787'})
  for (const PORT of ['0','65536','-1','abc','1.5']) assert.throws(()=>settings({PORT}))
})
test('โฮสต์ผ่านพร็อกซีใช้เฉพาะ HTTPS และต้องตั้งค่าการส่งเมล', () => {
  const mail = { RESEND_API_KEY:'sample', MAIL_FROM:'test@example.org' }
  const PUBLIC_ORIGIN='https://test.example.org'
  assert.throws(()=>settings({PUBLIC_ORIGIN}), /MAIL_FROM/)
  for (const u of ['http://test.example.org', PUBLIC_ORIGIN+'/a',PUBLIC_ORIGIN+'?x=1','https://a@b.example.org'])
    assert.throws(()=>settings({...mail,PUBLIC_ORIGIN:u}))
  assert.equal(settings({...mail,PUBLIC_ORIGIN}).host,'127.0.0.1')
  assert.deepEqual(settings({...mail,PUBLIC_ORIGIN,CONTAINER_BIND:'1'}), {host:'0.0.0.0', port:8787,origin:PUBLIC_ORIGIN})
})
