import {useEffect,useState} from 'react'
import {api,teamKey,errorText} from './http.ts'
type Member={id:string,role:'editor'|'viewer',email:string,expires:number,joined:string|null,name?:string}
type Access={profile:null|{name:string,verified:string|null},email:string,mail:boolean,members:Member[],joined:Member[]}
export const roles={owner:'เจ้าของ',editor:'ผู้แก้ไข',viewer:'ผู้ดู'}
export function selectSpace(id=''){
  if(id)sessionStorage.setItem('cl-seat',id)
  else sessionStorage.removeItem('cl-seat')
  location.hash='/history'
  location.reload()
}
export function Team(){
  const [store,set]=useState<Access>(),[msg,note]=useState(''),[busy,wait]=useState(false),
    [letter,issue]=useState<{email:string,token:string,id:string}>()
  const load=async()=>set(await api<Access>('team'))
  useEffect(()=>{load().catch(e=>note(errorText(e)))},[])
  async function act(key:string,value:Record<string,unknown>,ok:string,method='POST'){
    wait(true);note('')
    try{
      const out=await api<{email:string,token:string,id:string}>('team/'+key,method,value)
      if(key==='invite')issue(out)
      if(method==='DELETE' && key===letter?.id)issue(undefined)
      await load();note(ok)
    }catch(e){note(errorText(e))}finally{wait(false)}
  }
  if(!store)return <p role="status">{msg||'กำลังตรวจสอบสิทธิ์…'}</p>
  const {profile,email,mail,members,joined}=store
  const draft=letter&&encodeURIComponent('คุณได้รับเชิญให้เข้าร่วมทีมใน CarbonLens\n\nเปิด '+location.origin+'/#/account แล้วเข้าสู่ระบบด้วยบัญชี ChatGPT ที่ใช้อีเมลนี้\nลงทะเบียนชื่อที่ใช้ในทีม แล้วกรอกรหัสด้านล่างภายใน 24 ชั่วโมงนับจากที่ออกคำเชิญ\n\n'+letter.token+'\n\nรหัสนี้ใช้ได้ครั้งเดียว โปรดอย่าส่งต่อให้ผู้อื่น')
  return <section className="cl-team">
    <h2>บัญชีและสมาชิกในทีม</h2>
    <p>อีเมลที่ใช้กับ ChatGPT · {email}</p>
    <form className="actions" onSubmit={e=>{e.preventDefault();act('register',{name:new FormData(e.currentTarget).get('display')},'บันทึกชื่อแล้ว')}}>
      <label>ชื่อที่ใช้ในทีม<input key={profile?.name} required name="display" maxLength={90} defaultValue={profile?.name||''} placeholder="ชื่อหรือชื่อทีม"/></label>
      <button className="primary" disabled={busy}>{profile?'บันทึกชื่อ':'ลงทะเบียน CarbonLens'}</button>
    </form>
    {!profile&&<p>ระบุชื่อของคุณก่อนเชิญคนอื่นหรือเข้าร่วมทีม รายงานเดิมจะยังอยู่ในพื้นที่ของคุณ</p>}
    {msg&&<p className="hint" role="status">{msg}</p>}
    {profile&&<>
      <h3>ยืนยันอีเมล</h3>
      {profile.verified?<p>ยืนยันแล้วเมื่อ {new Date(profile.verified).toLocaleString('th-TH')}</p>:mail?
        <form className="actions" onSubmit={e=>{e.preventDefault();act('confirm',{code:new FormData(e.currentTarget).get('code')},'ยืนยันอีเมลแล้ว')}}>
          <button type="button" disabled={busy} onClick={()=>act('send',{},'ส่งรหัสทางอีเมลแล้ว กรุณากรอกรหัสภายใน 15 นาที')}>ขอรหัสทางอีเมล</button>
          <label>รหัสยืนยัน<input required name="code" autoComplete="one-time-code"/></label>
          <button disabled={busy}>ยืนยัน</button>
        </form>:<p>ยังไม่ได้เปิดบริการส่งรหัสยืนยันทางอีเมล คุณยังเข้าร่วมทีมด้วยรหัสเชิญได้ แต่อีเมลจะยังไม่ผ่านการยืนยัน</p>}
      <h3>พื้นที่ทำงาน</h3>
      <div className="actions">
        <button disabled={!teamKey()} onClick={()=>selectSpace()}>พื้นที่ของฉัน</button>
        {joined.map(x=><button key={x.id} disabled={teamKey()===x.id} onClick={()=>selectSpace(x.id)}>{x.name} · {roles[x.role]}</button>)}
      </div>
      <form className="actions" onSubmit={e=>{e.preventDefault();const f=e.currentTarget;act('join',{code:new FormData(f).get('code')},'เข้าร่วมทีมแล้ว เลือกชื่อทีมในส่วน “พื้นที่ทำงาน” เพื่อดูรายงาน');f.reset()}}>
        <label>รหัสเชิญเข้าทีม<input required name="code" autoComplete="one-time-code" placeholder="วางรหัสที่ได้รับ"/></label>
        <button disabled={busy}>เข้าร่วมทีม</button>
      </form>
      {!teamKey()&&<details>
        <summary>จัดการสมาชิกในพื้นที่ของฉัน ({members.length})</summary>
        <p>สมาชิกทุกคนจะดูรายงานและดาวน์โหลดไฟล์ทั้งหมดในพื้นที่นี้ได้ ผู้แก้ไขเพิ่มข้อมูล บันทึกการแก้ไข และแนบไฟล์ได้ด้วย เฉพาะเจ้าของเท่านั้นที่ลบข้อมูลหรือจัดการสมาชิกได้</p>
        <p>ตรวจสอบว่าผู้รับเข้าเว็บไซต์ได้ จากนั้นสร้างรหัสเชิญแล้วส่งอีเมลด้วยตัวเอง รหัสนี้ใช้ได้ครั้งเดียวภายใน 24 ชั่วโมง และใช้ได้เฉพาะกับอีเมลที่ระบุ</p>
        <form className="actions" onSubmit={e=>{e.preventDefault();const fd=new FormData(e.currentTarget);act('invite',{email:fd.get('email'),role:fd.get('role')},'สร้างรหัสแล้ว ส่งรหัสนี้ให้เพื่อนร่วมทีมทางอีเมล')}}>
          <label>อีเมลของผู้รับ<input type="email" name="email" required/></label>
          <label>สิทธิ์<select name="role"><option value="viewer">ผู้ดู</option><option value="editor">ผู้แก้ไข</option></select></label>
          <button disabled={busy}>สร้างรหัสเชิญ</button>
        </form>
        {letter&&<div className="hint"><a className="btn" href={'mailto:'+encodeURIComponent(letter.email)+'?subject=CarbonLens&body='+draft}>เขียนอีเมลถึง {letter.email}</a>
        <p>ถ้าเปิดแอปอีเมลไม่ได้ ให้คัดลอกรหัสด้านล่างไปส่งให้ผู้รับ</p><code>{letter.token}</code></div>}
        {members.map(m=><div key={m.id} className="row"><div>{m.email}<small>{roles[m.role]} · {m.joined?'เข้าร่วมแล้ว':m.expires>Date.now()?'รอตอบรับ':'หมดอายุ'}</small></div>
          <button disabled={busy} onClick={()=>{if(confirm('ต้องการถอนสิทธิ์ของ '+m.email+' หรือไม่?'))act(m.id,{},'ถอนสิทธิ์แล้ว','DELETE')}}>ถอนสิทธิ์</button></div>)}
      </details>}
    </>}
    {teamKey()&&<button onClick={()=>selectSpace()}>กลับไปที่พื้นที่ของฉัน</button>}
  </section>
}
