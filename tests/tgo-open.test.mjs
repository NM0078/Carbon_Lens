import test from 'node:test'
import assert from 'node:assert/strict'
import { readOpen, datasets, fromTable, fromCkan, boundedText } from '../server/tgo-open.mjs'
import { parseTgo } from '../src/integrations/tgo.ts'
import { factors } from '../src/config/factors.ts'
import { api } from '../server/api.mjs'
const success=(...records)=>({success:true,result:{records}})
const company={FY:2569,'Industry Type (TH)':'ขนส่ง','Number of Certified Companies':0}
const price={'FY':2026,'T-VER Project Type':'Test','Minimum Price (Baht)':10,'Maximum Price (Baht)':'2,000','Weigh Average Price per ton(Baht)':'20.2','Volume FY2026 (baht)':1}
const cfo={name:'ไฟฟ้า',units:'kWh',type:'1',volumn_total:'0.475'}
const cfp={name:'น้ำประปา',units:'m3',volumn:'0.7836'}
const html=(cols)=>'<tr>'+cols.map(x=>'<td>'+x+'</td>').join('')+'</tr>'
const grid=html([140,'ไฟฟ้าแบบ grid mix ปี 2022-2024 (CFO Scope2)','kWh','','','','','0.48','อบก.'])
const water=html(['กลุ่มน้ำ','44.','น้ำประปา-การประปานครหลวง','ไทย','m<sup>3</sup>','0.7836'])
test('Partner endpoint rejects both kinds of mismatched labels, including ambiguous rows',()=>{
  for(const [label,item] of [['CFP',cfo],['CFO',cfp],['CFO',{...cfo,...cfp}]])assert.throws(()=>parseTgo({resCode:'00',resData:[item]},label))
})
test('Public endpoint allows only known datasets and does not expose authenticated reports or partner credentials',async()=>{
  const call=(path,method='GET')=>api(new Request('https://example.org/api/'+path,{method,headers:{'x-carbonlens':'1'}}),{TGO_EF_TOKEN:'do-not-send'},null)
  for(const name of ['constructor','__proto__','http://example.org',''])assert.equal((await call('tgo/open?dataset='+name)).status,400)
  for(const path of ['reports','factors','tgo/open?dataset=prices','tgo'])assert.equal((await call(path,'POST')).status,401)
})
test('CKAN prices use only known money fields and validate the interval',async()=>{
  const r=await readOpen('prices',async(url,options)=>{
    assert.equal(new URL(url).hostname,'opendata.tgo.or.th')
    assert.equal(new URL(url).searchParams.get('resource_id'),datasets.prices.id)
    assert.deepEqual(Object.keys(options.headers),['Accept'])
    assert.equal(options.redirect,'manual')
    return Response.json(success(price,{...price,'Maximum Price (Baht)':2}))
  })
  assert.equal(r.mode,'api')
  assert.deepEqual(r.rows,[{name:'Test',period:'ปีงบประมาณ 2026',min:10,max:2000,value:20.2}])
  assert.equal(r.omitted,1)
})
test('CKAN counts distinguish zero and missing values',()=>{
  const r=fromCkan('companies',success(company,{...company,'Number of Certified Companies':''}))
  assert.equal(r.omitted,1)
  assert.equal(r.rows[0].value,0)
})
test('Refuse mismatched resources, incomplete pages and empty responses',()=>{
  for(const result of [{resource_id:'other',records:[price]},{total:3,records:[price]},{records:[]}])
    assert.throws(()=>fromCkan('prices',{success:true,result}))
})
test('CFO grid match requires the same year, name, row and unit, leaving calculations untouched',()=>{
  assert.equal(fromTable('cfo',grid).rows[0].value,0.48)
  assert.equal(factors.grid.value,0.475)
  for(const row of [grid+grid,grid.replace('kWh','MWh'),grid.replace('2022','2021'),grid.replace('140','115'),grid.replace('0.48','')])assert.throws(()=>fromTable('cfo',row))
})
test('CFP water accepts superscripts, category cells and blank merged cells',()=>{
  for(const row of [water,water.replace('<td>กลุ่มน้ำ</td>','')])assert.equal(fromTable('cfp',row).rows[0].id,'mwa')
  assert.throws(()=>fromTable('cfp',grid))
})
test('Unreachable data is never presented as current fiscal figures',async()=>{
  for(const request of [async()=>{throw new Error('offline')},async()=>new Response('unavailable',{status:503}),async()=>Response.redirect('https://example.org'),async()=>Response.json({success:false})]){
    const result=await readOpen('prices',request)
    assert.equal(result.mode,'snapshot')
    assert.equal(result.checked,undefined)
    assert.equal(result.rows.length,10)
    assert.equal(result.rows.reduce((s,x)=>s+x.volume,0),226790)
    assert.equal((await readOpen('companies',request)).mode,'unavailable')
    assert.equal((await readOpen('cfo',request)).rows.length,0)
  }
})
test('Limit response bytes before parsing or caching',async()=>{
  await assert.rejects(boundedText(new Response('abc'),2))
  assert.equal(await boundedText(new Response('abc'),3),'abc')
})
test('Government Data Catalog fallback uses the same ID and distinguishes an API response from a saved file',async()=>{
  const result=await readOpen('companies',async url=>{
    assert.equal(new URL(url).searchParams.get('resource_id'),datasets.companies.id)
    if(new URL(url).hostname!=='gdcatalog.go.th')return new Response(null,{status:526})
    return Response.json(success(company))
  })
  assert.equal(result.mode,'catalog')
  assert.equal(result.rows[0].name,'ขนส่ง')
})
test('Monthly observations require matching activity and total volumes',async()=>{
  const make=async n=>await readOpen('prices',async url=>url.includes('carbonmarket.tgo.or.th')?
    new Response('<b>รายเดือน พฤศจิกายน ปี 2569</b><table><tr><th>ราคาเฉลี่ยถ่วงน้ำหนัก ราคาต่ำสุด</th></tr>'+
      html(['น้ำ','50.00','n/a','20','70','1,200','60,000'])+
      html(['รวมทั้งหมด','50.00','n/a','20','70',n,'60,000'])+'</table>'):new Response(null,{status:526}))
  const data=await make(1200)
  assert.equal(data.mode,'monthly')
  assert.equal(data.rows[0].period,'พฤศจิกายน 2569')
  assert.equal((await make(1210)).mode,'snapshot')
})
test('Company directory fallback reports two overlapping totals, without implying a fiscal-year count',async()=>{
  const load=async active=>readOpen('companies',async url=>url.includes('thaicarbonlabel.tgo.or.th')?
    new Response('คาร์บอนฟุตพริ้นท์ขององค์กร <h2>รายชื่อบริษัทและองค์กรที่ขอการรับรอง</h2><strong>1,200</strong> บริษัท (ทั้งหมด) <b>'+active+'</b> บริษัท (อยู่ในอายุสัญญา)'):new Response(null,{status:526}))
  const data=await load(700)
  assert.equal(data.mode,'directory')
  assert.deepEqual(data.rows.map(r=>r.value),[1200,700])
  assert.equal(data.rows[0].period,undefined)
  assert.equal((await load(1300)).mode,'unavailable')
})
