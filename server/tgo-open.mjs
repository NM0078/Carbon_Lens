import { factors, links } from '../src/config/factors.ts'

// Only these public resources may be fetched. Never forward session headers, input or the EF token.
const ckan = 'https://opendata.tgo.or.th/'
const market = 'https://carbonmarket.tgo.or.th/'
function resource(code, id) {
  return { id, source: ckan+'dataset/'+code+'/resource/'+id,
    upstream: ckan+'api/3/action/datastore_search?resource_id='+id+'&limit=5000' }
}
export const datasets = {
  prices: resource('cc_02_02','1d9ad8ca-70c9-4f6e-bbd5-60eacb09d70e'),
  companies: resource('cfo_02_03','ad09a5b1-d021-4728-9073-7c47079d03b2'),
  cfo: { source: links.cfo }, cfp: { source: links.cfp }
}
// Published monthly trading figures, deliberately separate from fiscal-year CKAN records.
const november = [
  ['ไฟฟ้าจากก๊าซชีวภาพ',100,100,100,454],
  ['ชีวมวล',34.35,20,250,105164],
  ['พลังงานร่วม',30,30,30,1064],
  ['ปุ๋ยหมักจากขยะอินทรีย์',108.13,80,150,707],
  ['พืชเกษตรยืนต้น',500,500,500,3],
  ['ไฟฟ้าพลังน้ำ',41.08,37,65,112979],
  ['ลดการทำลายและความเสื่อมโทรมของป่า',863.89,833,2000,4684],
  ['ไฟฟ้าพลังแสงอาทิตย์บนพื้นดิน',70.7,45,250,1685],
  ['ลดมีเทนจากมูลสุกร',229.17,200,250,36],
  ['บำบัดน้ำเสีย',82.14,50,100,14],
].map(([name,value,min,max,volume])=>({period:'พ.ย. 2569',name,value,min,max,volume}))
function decimal(v) {
  const s=typeof v==='number'||typeof v==='string'? String(v).trim():''
  if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(s)) return null
  const n=Number(s.replaceAll(',',''))
  return Number.isFinite(n)&&n<=1e12?n:null
}
const norm=s=>s.trim().replace(/\s+/g,' ').toLowerCase()
export function fromCkan(kind, payload) {
  const result=payload?.result
  if(payload?.success!==true||!Array.isArray(result?.records) ||
    (result.resource_id && result.resource_id!==datasets[kind].id) || result.records.length>5000 ||
    result.total>result.records.length) throw Error('schema')
  const rows=[]
  for(const item of result.records){
    if(!item || typeof item!=='object')continue
    const r=Object.fromEntries(Object.entries(item).map(([k,v])=>[norm(k),v]))
    const name=r[kind==='prices'?'t-ver project type':'industry type (th)']
    const year=String(r.fy??'').trim().replace(/^FY\s*/i,'')
    if(!/^(?:20|25)\d\d$/.test(year)||typeof name!=='string'||!name.trim()||name.length>300)continue
    const row={period:'ปีงบประมาณ '+year,name:name.trim()}
    if(kind==='companies'){
      const value=decimal(r['number of certified companies'])
      if(Number.isInteger(value)) rows.push({...row,value})
    }else{
      const value=decimal(r['weigh average price per ton(baht)']??r['weighted average price per ton(baht)'])
      const min=decimal(r['minimum price (baht)']),max=decimal(r['maximum price (baht)'])
      if(value!==null&&min!==null&&max!==null&&value>=min&&value<=max)rows.push({...row,value,min,max})
    }
  }
  if(!rows.length)throw Error('schema')
  return {rows:rows.sort((a,b)=>b.period.localeCompare(a.period)), omitted:result.records.length-rows.length}
}
// Require row number, activity and unit. Never infer a factor from a similar value.
const names={
  b7:/diesel b7.*scope 1/i,b20:/diesel b20.*scope 1/i,e10:/gasohol e10.*scope 1/i,e20:/gasohol e20.*scope 1/i,
  genB7:/diesel b7.*scope 1/i,genB20:/diesel b20.*scope 1/i,diesel:/^diesel$/i,genDiesel:/^diesel$/i,
  r32:/^r-32$/i,r134:/^r-134a$/i,r410:/^r-410a$/i,grid:/grid mix.*2022[-–]2024.*scope\s*2/i,gridLegacy:/grid mix.*2016[-–]2018.*scope\s*2/i,
  mwa:/การประปานครหลวง/,pwa:/การประปาส่วนภูมิภาค/,estate:/การนิคมอุตสาหกรรม/,
  plain:/กระดาษพิมพ์เขียนแบบไม่เคลือบผิว/,coated:/กระดาษพิมพ์เขียนแบบเคลือบผิว/,
  half:/รถกระบะบรรทุก 10 ล้อ วิ่งปกติ 50%/,threeQuarter:/รถกระบะบรรทุก 10 ล้อ วิ่งปกติ 75%/,full:/รถกระบะบรรทุก 10 ล้อ วิ่งปกติ 100%/
}
function strip(s){
  return s.replace(/<[^>]*>/g,'').replace(/&nbsp;|&#160;/gi,' ').replace(/\s+/g,' ').trim()
}
export function fromTable(kind, html){
  const index=new Map()
  for(const [id,f] of Object.entries(factors))if(f.url===datasets[kind].source)
    index.set(f.source.match(/ลำดับ (\d+)/)[1],{id,f})
  const results=new Map(), duplicate=new Set()
  for(const tr of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr\s*>/gi)){
    const cells=Array.from(tr[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td\s*>/gi),m=>strip(m[1]))
    const pos=cells.findIndex(c=>/^\d+\.?$/.test(c))
    if(pos<0||pos>1)continue
    const ref=index.get(cells[pos].replace('.',''))
    if(!ref)continue
    const {id,f}=ref
    const unit=norm(cells[pos+(kind==='cfo'?2:3)]||'').normalize('NFKC')
    const value=decimal(cells[pos+(kind==='cfo'?7:4)])
    if(!names[id].test(cells[pos+1]) || value===null ||
      ({liter:'ลิตร',kg:'กก.',kwh:'kWh',m3:'ม³',tkm:'ตัน-กม.'})[unit]!==f.unit)continue
    if(results.has(id))duplicate.add(id)
    results.set(id,{id,name:f.label,unit:f.unit,value,base:f.value})
  }
  for(const id of duplicate)results.delete(id)
  if(!results.size) throw Error('schema')
  return {rows:[...results.values()],omitted:index.size-results.size}
}
export async function boundedText(response, limit=6000000){
  if(!response.ok||!response.body||Number(response.headers.get('content-length'))>limit)throw Error('upstream')
  const reader=response.body.getReader(),decoder=new TextDecoder()
  let size=0,content=''
  while(true){
    const {done,value}=await reader.read()
    if(done)break
    size+=value.byteLength
    if(size>limit){await reader.cancel();throw Error('size')}
    content+=decoder.decode(value,{stream:true})
  }
  return content+decoder.decode()
}
// Workers supports manual redirects. Reject 3xx without forwarding any data.
export async function fetchText(url,options,ms,limit,request){
  const controller=new AbortController()
  const timer=setTimeout(()=>controller.abort(),ms)
  try {
    const init={...options,redirect:'manual',signal:controller.signal}
    const response=await (request?request(url,init):fetch(url,init))
    if(!response.ok)throw Error('http-'+response.status)
    return await boundedText(response,limit)
  } finally { clearTimeout(timer) }
}
// The market page publishes monthly prices. Do not mix these rows with annual DataStore data.
export function monthly(html) {
  const period=strip(html).match(/รายเดือน\s*(มกราคม|กุมภาพันธ์|มีนาคม|เมษายน|พฤษภาคม|มิถุนายน|กรกฎาคม|สิงหาคม|กันยายน|ตุลาคม|พฤศจิกายน|ธันวาคม)\s*ปี\s*(25\d\d)/)
  if(!period)throw Error('schema')
  for(const table of html.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table\s*>/gi)){
    if(!/ราคาเฉลี่ยถ่วงน้ำหนัก/.test(strip(table[1]))||!/ราคาต่ำสุด/.test(strip(table[1])))continue
    const rows=[]
    let total=null
    for(const tr of table[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr\s*>/gi)){
      const cells=Array.from(tr[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]\s*>/gi),m=>strip(m[1]))
      if(cells.length!==7||!cells[0]||cells[0].length>300)continue
      const [name,avg,,low,high,qty]=cells
      const value=decimal(avg),min=decimal(low),max=decimal(high),volume=decimal(qty)
      if(name.replace(/\s+/g,'')==='รวมทั้งหมด'){total=volume;continue}
      if([value,min,max,volume].includes(null)||min>value||max<value||!Number.isInteger(volume))continue
      rows.push({period:period[1]+' '+period[2],name,value,min,max,volume})
    }
    if(rows.length&&total>0&&rows.reduce((s,r)=>s+r.volume,0)===total)return {rows,omitted:0}
  }
  throw Error('schema')
}

const directory='https://thaicarbonlabel.tgo.or.th/index.php?lang=TH&mod=YjNKbllXNXBlbUYwYVc5dVgyRndjSEp2ZG1Gcw'
export function companySummary(html){
  const text=strip(html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,' ').replace(/<[^>]*>/g,' '))
  const total=decimal(text.match(/([\d,]+)\s*บริษัท\s*\(\s*ทั้งหมด\s*\)/)?.[1])
  const active=decimal(text.match(/([\d,]+)\s*บริษัท\s*\(\s*อยู่ในอายุสัญญา\s*\)/)?.[1])
  if(!text.includes('รายชื่อบริษัทและองค์กรที่ขอการรับรอง')||!text.includes('คาร์บอนฟุตพริ้นท์ขององค์กร')||
     !Number.isSafeInteger(total)||!Number.isSafeInteger(active)||total<=0||active>total) throw Error('schema')
  return {rows:[{name:'บริษัททั้งหมดในรายชื่อ',value:total},{name:'บริษัทที่ยังอยู่ในอายุสัญญา',value:active}],omitted:0}
}

function failed(kind, host, e) {
  const reason=/^(http-\d{3}|size|schema|upstream)$/.test(e?.message)?e.message:e instanceof SyntaxError?'format':'network'
  console.warn('TGO public data',kind,host,reason)
}
const cache=new Map()
export async function readOpen(kind, request){
  if(!Object.hasOwn(datasets,kind))throw Error('dataset')
  const d=datasets[kind], cached=cache.get(kind)
  if(!request && cached?.until>Date.now())return cached.value
  const sources=d.id?[
    {url:d.upstream,mode:'api',source:d.source},
    {url:d.upstream.replace('opendata.tgo.or.th','ckan.tgo.or.th'),mode:'api',source:d.source.replace('opendata.tgo.or.th','ckan.tgo.or.th')},
    {url:d.upstream.replace('opendata.tgo.or.th','gdcatalog.go.th'),mode:'catalog',source:d.source},
    kind==='prices'?{url:market,mode:'monthly',source:market}:{url:directory,mode:'directory',source:directory}
  ]:[{url:d.source,mode:'table',source:d.source}]
  async function load(){
    const deadline=Date.now()+19000
    for(const {url,mode,source} of sources){
      const json=mode==='api'||mode==='catalog'
      const timeLeft=deadline-Date.now()
      if(timeLeft<200)break
      try{
        const value=await fetchText(url,{headers:{Accept:json?'application/json':'text/html'}},
          Math.min(timeLeft,json?3200:12000),6000000,request)
        const parsed=json?fromCkan(kind,JSON.parse(value)):mode==='monthly'?monthly(value):mode==='directory'?companySummary(value):fromTable(kind,value)
        return {...parsed,kind,source,mode,checked:new Date().toISOString(),
          ...(mode==='monthly'||mode==='directory'?{apiSource:d.source}:mode==='catalog'?{apiSource:url}:{})}
      }catch(e){ failed(kind,new URL(url).hostname,e) }
    }
    return kind==='prices'?{kind,mode:'snapshot',source:market,apiSource:d.source,rows:november}:
      {kind,mode:'unavailable',source:d.source,rows:[]}
  }
  const value=await load()
  if(!request)cache.set(kind,{value,until:Date.now()+(value.checked?900000:30000)})
  return value
}
