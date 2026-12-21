import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync,rmSync } from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {storage} from '../local/storage.mjs'
import {api,compute} from '../server/api.mjs'
import {packReport,checkPack,restore} from '../src/core/backup.ts'
import {pilotBook} from '../src/data/pilot.ts'
import {factors} from '../src/config/factors.ts'
import {demoBook} from '../src/data/demo.ts'

function world(t){
 const dir=mkdtempSync(join(tmpdir(),'cl-test-'))
 const env=storage(dir)
 t.after(()=>{env.sql.close();rmSync(dir,{recursive:true,force:true})})
 function login(id,seat=''){
  const request=(path,method='GET',data)=>api(new Request('https://cl.example/api/'+path,{method,headers:{'X-CarbonLens':'1','X-CL-Team':seat,'Content-Type':data instanceof File?data.type:'application/json'},body:data instanceof File?data:JSON.stringify(data)}),env,{id,email:id+'@example.org',name:id},'sites')
  const read=async(path,method='GET',data)=>{
    const r=await request(path,method,data)
    if(path.startsWith('files/')&&r.ok)return new Uint8Array(await r.arrayBuffer())
    const v=await r.json()
    assert.ok(r.ok,path+' '+r.status+' '+JSON.stringify(v.error))
    return v
  }
  return {request,read,register:()=>read('team/register','POST',{name:id})}
 }
 return {env,login,owner:login('a')}
}
const trial={book:pilotBook(),process:'logistics'}
test('D1 schema plus lazy seed, with no inventory or double inserts',async t=>{
 const {env,owner}=world(t)
 env.sql.exec('DELETE FROM credit_rounds;DELETE FROM credit_areas;DELETE FROM credit_projects')
 const p=await owner.read('projects')
 assert.equal(p.length,15)
 assert.equal(p.filter(q=>q.rounds.some(r=>r.proof&&r.certified)).length,5)
 assert.equal(p.flatMap(q=>q.offers).length,0)
 assert.deepEqual(await owner.read('projects'),p)
})
test('BEM 2025 · real annual Scope 2, independent math + difference + persisted snapshot + matching',async t=>{
 const {owner}=world(t)
 const a=await owner.read('reports','POST',trial)
 const b=await owner.read('reports/'+a.id)
 assert.ok(Math.abs(b.s.total-106701.397)<1e-7)
 assert.equal((b.s.total-105182.66).toFixed(3),'1518.737')
 assert.equal(b.snapshots[0].parameters.value,0.475)
 const m=await owner.read('reports/'+a.id+'/matches','POST',{target:'106701.397',rev:1})
 assert.equal(m.need,106702)
 assert.equal(m.hasOffer,false)
 assert.equal(b.b.demo,true)
})
test('BEM 2022 · historical series yields 104683.954021 without changing the default',()=>{
 const x=compute(pilotBook(1,'gridLegacy'),'logistics')
 assert.ok(Math.abs(x.s.total-104683.954021)<1e-7)
 assert.equal(Math.round(x.s.total),104684)
 assert.equal(x.snapshots[0].parameters.value,.4999)
 const old=demoBook();delete old.items[1].values.gridRef
 assert.equal(compute(old,'logistics').snapshots[1].parameters.value,.475)
})
test('Published factors · CFO 15/20/23/107/114/117/120/123/137/140/144/147/153 and CFP 44–46/123–125/498–499',()=>{
 const catalogue={genDiesel:2.70757206,genB7:2.518436988,genB20:2.16718614,diesel:2.740339134,b7:2.5503727392,b20:2.197578006,e10:2.0102831172,e20:1.7881022224,gridLegacy:.4999,grid:.475,r32:677,r134:1300,r410:1923.5,mwa:.7836,pwa:.5167,estate:.2512,half:.0971,threeQuarter:.069,full:.0532,plain:2.102,coated:2.1639}
 assert.deepEqual(Object.fromEntries(Object.entries(factors).map(([k,v])=>[k,v.value])),catalogue)
})
for(const role of ['editor','viewer'])test('Team · '+role+' · private, invite, wrong user, replay, read/write, revoke',async t=>{
 const {login,owner}=world(t)
 const guest=login('b'),other=login('c')
 await Promise.all([owner.register(),guest.register(),other.register()])
 const a=await owner.read('reports','POST',trial)
 const path='reports/'+a.id
 const {token,id}=await owner.read('team/invite','POST',{email:'b@example.org',role})
 const member=login('b',id)
 assert.equal((await member.request(path)).status,403)
 assert.equal((await other.request('team/join','POST',{code:token})).status,403)
 await guest.read('team/join','POST',{code:token})
 assert.equal((await guest.request('team/join','POST',{code:token})).status,403)
 assert.equal((await guest.request(path)).status,404)
 assert.equal((await member.read(path)).id,a.id)
 assert.equal((await login('c',id).request(path)).status,403)
 assert.equal((await member.request(path,'PUT',{...trial,rev:1})).status,role==='editor'?200:403)
 assert.equal((await member.request('reports','POST',trial)).status,role==='editor'?201:403)
 assert.equal((await member.request(path,'DELETE')).status,403)
 await owner.read('team/'+id,'DELETE',{})
 assert.equal((await member.request(path)).status,403)
})
test('Email · no transport, mock delivery only to session email, cooldown, expiry, single use',async t=>{
 const {env,owner}=world(t)
 await owner.register()
 assert.equal((await owner.request('team/send','POST',{})).status,503)
 env.RESEND_API_KEY='test';env.CARBONLENS_FROM='test@example.org'
 let code
 t.mock.method(globalThis,'fetch',async(url,params)=>{
  const data=JSON.parse(params.body)
  assert.deepEqual(data.to,['a@example.org'])
  code=data.text.split('\n')[1]
  return Response.json({id:'mock'})
 })
 await owner.read('team/send','POST',{email:'other@example.org'})
 assert.equal((await owner.request('team/send','POST',{})).status,429)
 env.sql.exec('UPDATE cl_accounts SET sent=0')
 assert.equal((await owner.request('team/confirm','POST',{code})).status,403)
 await owner.read('team/send','POST',{})
 await owner.read('team/confirm','POST',{code})
 assert.equal((await owner.request('team/confirm','POST',{code})).status,403)
 assert.ok((await owner.read('team')).profile.verified)
})
test('Disaster recovery · 2 versions, PDF, plan, tamper detection, new clean database and bucket',async t=>{
 const {owner}=world(t)
 const b=demoBook()
 const out=await owner.read('reports','POST',{book:b,process:'logistics'})
 const path='reports/'+out.id
 const pdf=new File(['%PDF-1.4 example'], 'evidence.pdf',{type:'application/pdf'})
 await owner.read(path+'/files?entry='+b.items[0].id+'&name=evidence.pdf','POST',pdf)
 await owner.read(path,'PUT',{...trial,rev:1})
 await owner.read(path+'/plan','PUT',{rev:2,purpose:'test',picks:[],target:'10'})
 const last=await owner.read(path)
 const raw=await packReport(last,rev=>owner.read(path+'?rev='+rev),async f=>({mime:f.mime,bytes:await owner.read('files/'+f.id)}))
 await assert.rejects(()=>checkPack(raw.replace('evidence.pdf','other.pdf')))
 const next=world(t).owner
 const id=await restore(await checkPack(raw),next.read,()=>{})
 assert.notEqual(id,out.id)
 const result=await next.read('reports/'+id)
 assert.equal(result.rev,2);assert.equal(result.s.total,last.s.total)
 assert.equal(result.plan.target,'10')
 assert.equal(result.files[0].hash,last.files[0].hash)
 assert.deepEqual(await next.read('files/'+result.files[0].id),new Uint8Array(await pdf.arrayBuffer()))
 assert.equal((await next.read('reports/'+id+'?rev=1')).s.total,out.s.total)
})
test('Invitation expiry and account isolation including private evidence',async t=>{
 const {env,owner,login}=world(t),guest=login('guest')
 await owner.register();await guest.register()
 const {token,id}=await owner.read('team/invite','POST',{email:'guest@example.org',role:'editor'})
 env.sql.prepare('UPDATE cl_members SET expires=0 WHERE id=?').run(id)
 assert.equal((await guest.request('team/join','POST',{code:token})).status,403)
 const a=await owner.read('reports','POST',trial)
 const doc=new File(['%PDF-document'], 'test.pdf',{type:'application/pdf'})
 const file=await owner.read('reports/'+a.id+'/files?entry='+trial.book.items[0].id+'&name=test.pdf','POST',doc)
 assert.equal((await guest.request('files/'+file.id)).status,404)
 assert.equal((await guest.request('files/'+file.id+'?team='+id)).status,403)
 assert.equal((await guest.request('files/'+file.id,'DELETE')).status,404)
 assert.equal((await owner.request('files/'+file.id)).status,200)
})
