import { Miniflare } from 'miniflare'
import { readFileSync } from 'node:fs'
import { api } from '../server/api.mjs'
import { demoBook } from '../src/data/demo.ts'
import assert from 'node:assert/strict'
const mf = new Miniflare({
  modules: true,
  script: 'export default {fetch() {return new Response(null)}}',
  d1Databases: ['DB'],
  r2Buckets: ['BUCKET'],
  compatibilityDate: '2026-04-01',
})
try {
  const env = { DB: await mf.getD1Database('DB'), BUCKET: await mf.getR2Bucket('BUCKET') }
  for (const statement of readFileSync('drizzle/0000_lumpy_squadron_sinister.sql', 'utf8').split(
    '--> statement-breakpoint',
  ))
    await env.DB.prepare(statement.trim()).run()
  async function call(path, method = 'GET', data, mime = 'application/json', owner = 'qa') {
    const res = await api(
      new Request('https://example.test/api/' + path, {
        method,
        headers: { 'x-carbonlens': '1', 'content-type': mime },
        body: !data ? undefined : mime === 'application/json' ? JSON.stringify(data) : data,
      }),
      env,
      { id: owner },
    )
    const x = mime === 'file' ? await res.text() : await res.json()
    console.log(method, path, res.status, x.error || '')
    if (owner === 'qa') assert.ok(res.ok)
    else assert.equal(res.status, 404)
    return x
  }
  const book = demoBook()
  const first = await call('reports', 'POST', { book, process: 'logistics' })
  assert.equal((await call('reports'))[0].total, first.s.total)
  const p = 'reports/' + first.id
  await call(p, 'PUT', { book, process: 'logistics', rev: 1 })
  assert.equal((await call(p + '?rev=1')).latest, 2)
  await call(p, 'GET', undefined, 'application/json', 'other')
  await call(p + '/plan', 'PUT', { target: '10', purpose: 'qa', picks: ['500'] })
  const id = book.items[0].id
  const f = await call(
    p + '/files?entry=' + id + '&name=test.pdf',
    'POST',
    '%PDF-1.4\n%%EOF',
    'application/pdf',
  )
  assert.equal(await call('files/' + f.id, 'GET', undefined, 'file'), '%PDF-1.4\n%%EOF')
  await call('files/' + f.id, 'DELETE')
  await call(p, 'DELETE')
  console.log('D1/R2 local OK')
} finally {
  await mf.dispose()
}
