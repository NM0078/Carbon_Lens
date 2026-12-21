import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {storage} from '../local/storage.mjs'
import {api} from '../server/api.mjs'
import {demoBook} from '../src/data/demo.ts'
import {blank} from '../src/data/defaults.ts'
import {VERSION} from '../src/config/factors.ts'
import {processes} from '../src/config/processes.ts'
import {columns,csvLine,importRows} from '../src/integrations/activities.ts'

test('นำเข้าบิลในรอบองค์กร แยกตัวอย่าง บันทึกแผนและเปิดซ้ำหลังเชื่อมฐานข้อมูลใหม่',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'cl-bill-'))
  let env=storage(dir)
  t.after(()=>{env.sql.close();rmSync(dir,{recursive:true,force:true})})
  const request=async(path,method='GET',obj,status=200,uid='one')=>{
    const req=new Request('https://example.org/api/'+path,{method,headers:{'X-CarbonLens':'1','Content-Type':'application/json'},body:JSON.stringify(obj)})
    const res=await api(req,env,{id:uid,name:uid,email:uid+'@example.org'},'sites')
    const data=await res.json()
    assert.equal(res.status,status,path+' '+(data.error??''))
    return data
  }
  const demo=await request('reports','POST',{process:'logistics',book:demoBook()},201)
  assert.deepEqual(await request('organizations?kind=org'),[])
  const book={version:VERSION,demo:false,profile:{...blank(),org:'ทดสอบการนำเข้า',site:'อาคารทดสอบ',province:'เลย',from:'2026-02-01',to:'2026-02-28'},items:[]}
  const proc=processes(book.profile.industry)[0]
  const sheet=[columns('grid'),['28/02/2569','ไฟฟ้าหลัก','TEST-01','pea','main','grid','kwh','10,000','none','','','','','']].map(csvLine).join('\n')
  book.items=importRows(sheet,'grid',proc,book,[])
  const saved=await request('reports','POST',{process:proc.id,book},201)
  assert.equal(saved.b.demo,false)
  assert.equal(saved.s.total,4.75)
  assert.deepEqual((await request('organizations?kind=org')).map(x=>x.org),[book.profile.org])
  const prefix='reports/'+saved.id
  const options={rev:1,province:'เลย',type:'สวนยางพารา',target:'4.75'}
  const matched=await request(prefix+'/matches','POST',options)
  assert.equal(matched.need,5)
  assert.equal(matched.hasOffer,false)
  assert.equal(matched.candidates.length,1)
  const pick=matched.candidates[0].id
  assert.equal((await request('projects')).find(p=>p.id===pick).reg,'456')
  await request(prefix+'/plan','PUT',{...options,picks:[pick],purpose:'ขอข้อมูล'})
  await request(prefix,'PUT',{rev:1,book:demoBook(),process:'logistics'},400)
  await request('reports/'+demo.id,'PUT',{rev:1,process:proc.id,book},400)
  await request(prefix,'GET',undefined,404,'two')
  env.sql.close()
  env=storage(dir)
  const latest=await request(prefix)
  assert.equal(latest.s.total,4.75)
  assert.equal(latest.b.items[0].date,'2026-02-28')
  assert.equal(latest.b.items[0].values.quantity,'10,000')
  assert.deepEqual(latest.plan.picks,[pick])
  const edited=structuredClone(book)
  edited.items[0].values.quantity='0'
  await request(prefix,'PUT',{rev:1,process:proc.id,book:edited})
  assert.equal((await request(prefix)).s.total,0)
  assert.equal((await request(prefix+'?rev=1')).s.total,4.75)
})
