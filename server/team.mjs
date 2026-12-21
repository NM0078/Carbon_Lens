// Login is provided by the hosting platform. A team seat is scoped to a single owner's workspace.
const valid = email => typeof email==='string' && email.length<=254 && /^[a-z\d._+%-]+@[a-z\d.-]+\.[a-z]{2,}$/i.test(email)
export const mailReady = env => !!(env.RESEND_API_KEY && env.CARBONLENS_FROM)
const issue = () => crypto.randomUUID().replaceAll('-','')
export async function membership({key,method,req,user,env,stmt,list,requireValue:must,input,hash,json,now}) {
  const me=user.id, email=String(user.email||'').trim().toLowerCase()
  const profile=()=>stmt('SELECT name,email,verified FROM cl_accounts WHERE id=? AND email=?',me,email).first()
  const manage=key==='team'||key.startsWith('team/')
  if(manage) {
    must(valid(email),'กรุณาใช้บัญชี ChatGPT ที่มีอีเมล',403)
    if(key==='team' && method==='GET')return json({
      profile:await profile(),email,mail:mailReady(env),
      members:await list('SELECT id,email,role,joined,expires FROM cl_members WHERE owner=? ORDER BY expires DESC',me),
      joined:await list('SELECT m.id,m.role,p.name FROM cl_members m JOIN cl_accounts p ON m.owner=p.id WHERE m.actor=? AND m.email=? AND m.joined IS NOT NULL',me,email)
    })
    if(key==='team/register' && method==='POST'){
      const {name}=await input(req,1024)
      must(typeof name==='string' && name.trim().length>0 && name.length<=90,'กรุณากรอกชื่อที่ใช้ในทีม ไม่เกิน 90 ตัวอักษร')
      await stmt('INSERT INTO cl_accounts(id,email,name,created) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,email=excluded.email,verified=CASE WHEN email=excluded.email THEN verified ELSE NULL END, challenge=NULL',me,email,name.trim(),now()).run()
      return json({ok:true})
    }
    const person=await profile()
    must(person,'กรุณาลงทะเบียนชื่อที่ใช้ในทีมก่อน',403)
    if(key==='team/send' && method==='POST'){
      must(mailReady(env),'ยังไม่ได้เปิดบริการส่งอีเมล',503)
      must(!person.verified,'ยืนยันอีเมลนี้แล้ว')
      const code=issue(), digest=await hash(code), ts=Date.now()
      const out=await stmt('UPDATE cl_accounts SET challenge=?,sent=? WHERE id=? AND email=? AND (sent IS NULL OR sent<?)',digest,ts,me,email,ts-60000).run()
      must((out.meta?.changes??out.changes)===1,'กรุณารอ 1 นาทีก่อนขอรหัสอีกครั้ง',429)
      let sent=false
      try{
        const res=await fetch('https://api.resend.com/emails',{method:'POST',redirect:'error',signal:AbortSignal.timeout(9000),
          headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json'},
          body:JSON.stringify({from:env.CARBONLENS_FROM,to:[email],subject:'ยืนยันอีเมลสำหรับ CarbonLens',
            text:'กรอกรหัสด้านล่างในหน้าบัญชีผู้ใช้ของ CarbonLens ภายใน 15 นาที\n'+code+'\nหากคุณไม่ได้ขอรหัสนี้ ไม่ต้องดำเนินการใด ๆ'})})
        sent=res.ok
      }catch{}
      if(!sent)await stmt('UPDATE cl_accounts SET challenge=NULL WHERE id=? AND challenge=?',me,digest).run()
      must(sent,'ส่งรหัสไม่ได้ ลองแจ้งผู้ดูแลให้ตรวจการตั้งค่าอีเมล',502)
      return json({ok:true})
    }
    if(['team/confirm','team/join'].includes(key)&&method==='POST'){
      const {code}=await input(req,512)
      must(typeof code==='string'&&/^[a-f0-9]{32}$/.test(code.trim()),'กรุณากรอกรหัสให้ครบ 32 ตัวอักษรตามที่ได้รับ')
      const digest=await hash(code.trim()),at=now()
      const out=key==='team/join'
        ?await stmt('UPDATE cl_members SET actor=?,joined=?,digest=NULL WHERE email=? AND digest=? AND actor IS NULL AND expires>? AND owner<>?',me,at,email,digest,Date.now(),me).run()
        :await stmt('UPDATE cl_accounts SET verified=?,challenge=NULL WHERE id=? AND email=? AND challenge=? AND sent>?',at,me,email,digest,Date.now()-900000).run()
      must((out.meta?.changes??out.changes)===1,'รหัสอาจไม่ถูกต้องหรือหมดอายุแล้ว ตรวจสอบรหัสและอีเมลที่ใช้เข้าสู่ระบบอีกครั้ง',403)
      return json({ok:true})
    }
    if(key==='team/invite'&&method==='POST'){
      const data=await input(req,1024), recipient=String(data.email||'').toLowerCase().trim()
      must(valid(recipient)&&recipient!==email&&['editor','viewer'].includes(data.role),'ตรวจอีเมลและสิทธิ์ของผู้รับอีกครั้ง คุณเชิญตัวเองไม่ได้')
      const token=issue(), id=crypto.randomUUID()
      const out=await stmt('INSERT OR IGNORE INTO cl_members(id,owner,email,role,digest,expires) VALUES (?,?,?,?,?,?)',id,me,recipient,data.role,await hash(token),Date.now()+86400000).run()
      must((out.meta?.changes??out.changes)===1,'มีอีเมลนี้อยู่ในรายชื่อแล้ว หากต้องการเชิญอีกครั้ง ให้ถอนสิทธิ์เดิมก่อน',409)
      return json({token,email:recipient,id},201)
    }
    if(/^team\/[a-f0-9-]{36}$/.test(key)&&method==='DELETE'){
      await stmt('DELETE FROM cl_members WHERE owner=? AND id=?',me,key.slice(5)).run()
      return json({ok:true})
    }
    must(false,'ไม่พบรายการ',404)
  }
  if(key==='privacy')return {owner:me,role:'owner'}
  const team=req.headers.get('x-cl-team')||(key.startsWith('files/')?new URL(req.url).searchParams.get('team'):null)
  if(!team)return {owner:me,role:'owner'}
  const seat=await stmt('SELECT owner,role FROM cl_members WHERE id=? AND actor=? AND email=? AND joined IS NOT NULL',team,me,email).first()
  must(seat && ['viewer','editor'].includes(seat.role),'คุณไม่มีสิทธิ์เข้าทีมนี้แล้ว ไปที่หน้าบัญชีผู้ใช้แล้วเลือก “พื้นที่ของฉัน”',403)
  const read=method==='GET'||(method==='POST'&&/^reports\/[\w-]+\/matches$/.test(key))
  const write=seat.role==='editor'&&((method==='POST'&&(key==='reports'||/^reports\/[\w-]+\/files$/.test(key)))||(method==='PUT'&&/^reports\/[\w-]+(\/plan)?$/.test(key)))
  must(read||write,'คุณไม่มีสิทธิ์ทำรายการนี้ในพื้นที่ของทีม',403)
  return seat
}
