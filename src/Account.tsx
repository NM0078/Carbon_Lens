import { useState, useEffect, useRef } from 'react'
import { Eye, EyeOff, LockKeyhole, Mail, LogOut, UserRound, CheckCircle2 } from 'lucide-react'
import { api, errorText, go } from './http.ts'
import type { Session } from './http.ts'
import { NOTICE_VERSION } from './config/privacy.ts'
import { Brand } from './Portal.tsx'

function Google({ client, after, link = false }: { client: string; after: () => void | Promise<void>; link?: boolean }) {
  const node = useRef<HTMLDivElement>(null)
  const [msg, err] = useState('')
  const callback = useRef(after)
  callback.current = after
  useEffect(() => {
    let alive = true
    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.onerror = () => err('เข้าสู่ระบบด้วย Google ไม่สำเร็จ ลองอีกครั้ง')
    script.onload = async () => {
      try {
        const { nonce } = await api<{ nonce: string }>('auth/nonce', 'POST', {})
        if (!alive || !node.current) return
        const google = (window as any).google.accounts.id
        google.initialize({
          client_id: client,
          nonce,
          callback: async (r: { credential: string }) => {
            try {
              await api('auth/google', 'POST', { jwt: r.credential, nonce, link })
              if (alive) await callback.current()
            } catch (e) {
              err(errorText(e))
            }
          },
        })
        google.renderButton(node.current, {
          theme: 'outline',
          size: 'large',
          text: 'continue_with',
          locale: 'th',
        })
      } catch (e) {
        err(errorText(e))
      }
    }
    document.head.appendChild(script)
    return () => {
      alive = false
      script.remove()
    }
  }, [client])
  return (
    <>
      <div className="gbutton" ref={node} />
      {msg && <p role="alert">{msg}</p>}
    </>
  )
}
const titles: Record<string, string> = {
  login: 'เข้าสู่ระบบ',
  register: 'สมัครใช้งาน',
  forgot: 'ลืมรหัสผ่าน',
  verify: 'ยืนยันอีเมล',
  reset: 'ตั้งรหัสผ่านใหม่',
}
async function recordNotice(marketing: boolean) {
  return api('privacy/notice', 'POST', {
    version: NOTICE_VERSION,
    acknowledged: true,
    ...(marketing ? { marketing: true } : {}),
  })
}
function PrivacyChoices({ accepted, choose, marketing, optIn, allowMarketing = true }: {
  accepted: boolean; choose: (v: boolean) => void; marketing: boolean; optIn: (v: boolean) => void; allowMarketing?: boolean
}) {
  return <div className="login-privacy">
    <h2><LockKeyhole /> ความเป็นส่วนตัว (PDPA)</h2>
    <p>ใช้ข้อมูลบัญชีเพื่อยืนยันตัวตน แยกพื้นที่ทำงาน และบันทึกรายงานของคุณ</p>
    <label className="privacy-check">
      <input type="checkbox" checked={accepted} onChange={e => choose(e.target.checked)} />
      <span>ฉันได้อ่านและรับทราบ <a href="/#/privacy" target="_blank" rel="noopener noreferrer">ประกาศความเป็นส่วนตัว</a> <small>(จำเป็นก่อนใช้งาน)</small></span>
    </label>
    {allowMarketing && <><label className="privacy-check">
      <input type="checkbox" checked={marketing} onChange={e => optIn(e.target.checked)} />
      <span>ยินยอมรับข่าวสารและอีเมลการตลาดเมื่อเริ่มให้บริการ <small>(ไม่บังคับ)</small></span>
    </label>
    <small>หากไม่เลือกจะไม่เพิ่มความยินยอมใหม่ คุณเปลี่ยนหรือถอนความยินยอมได้ที่หน้าบัญชีผู้ใช้</small></>}
  </div>
}
export function PrivacyGate({ s, reload }: { s: Session; reload: () => Promise<unknown> }) {
  const [accepted, choose] = useState(false), [marketing, optIn] = useState(false)
  const [saving, busy] = useState(false), [error, err] = useState('')
  return <section className="shell narrow box privacy-gate prose">
    <h1>ก่อนเริ่มใช้งาน CarbonLens</h1>
    <p>กรุณารับทราบประกาศความเป็นส่วนตัวฉบับปัจจุบัน</p>
    <PrivacyChoices accepted={accepted} choose={choose} marketing={marketing} optIn={optIn} />
    {error && <p role="alert">{error}</p>}
    <button className="primary" disabled={!accepted || saving} onClick={async () => {
      busy(true); err('')
      try { await recordNotice(marketing); await reload() }
      catch(e) { err(errorText(e)) } finally { busy(false) }
    }}>{saving ? 'กำลังบันทึก…' : 'บันทึกและเข้าใช้งาน'}</button>
    {s.mode === 'sites' ? <a href="/signout-with-chatgpt?return_to=%2F" target="_top">ออกจากระบบ</a> :
      <button disabled={saving} onClick={async () => {
        try { await api('auth/logout', 'POST', {}); await reload(); go('login') }
        catch(e) { err(errorText(e)) }
      }}>ออกจากระบบ</button>}
  </section>
}
export function Login({
  s,
  mode,
  token,
  next = 'history',
  after,
}: {
  s: Session
  mode: string
  token: string
  next?: 'new' | 'history' | 'factors' | 'new/demo'
  after: () => void | Promise<void>
}) {
  const [show, toggle] = useState(false),
    [error, err] = useState(''),
    [busy, setBusy] = useState(false),
    [done, finish] = useState(false)
  const [accepted, choose] = useState(false), [marketing, optIn] = useState(false)
  const needsNotice = ['login', 'register'].includes(mode)
  const local = s.mode === 'local'
  const destination = ['new', 'new/demo', 'factors', 'history'].includes(next) ? next : 'history'
  const returnTo = '/#/' + destination
  const action = { new: 'เริ่มรอบใหม่', 'new/demo': 'ลองข้อมูลตัวอย่าง', factors: 'ดูค่า EF', history: 'ดูรายงาน' }[destination]
  async function signInComplete() {
    if (needsNotice) await recordNotice(marketing)
    await after()
  }
  return (
    <section className="signin">
      <div className="identity">
        <Brand />
        <b className="eyebrow">PIM SANDBOX 2026</b>
        <h1>
          ประเมินการปล่อยก๊าซ
          <br />
          <em>เรือนกระจกขององค์กร</em>
        </h1>
        <p>
          บันทึกข้อมูลการใช้พลังงานและการผลิต
          <br />
          ดูผลย้อนหลัง แล้วเลือกโครงการคาร์บอนเครดิต
        </p>
      </div>
      <div className="box login">
        <h1>{local ? titles[mode] : s.signedIn ? 'บัญชีของคุณ' : 'เข้าสู่ระบบ'}</h1>
        {!local ? (
          <>
            <p>{s.signedIn ? 'คุณเข้าสู่ระบบด้วยบัญชี ChatGPT แล้ว' : 'ใช้บัญชี ChatGPT เพื่อกรอกข้อมูล บันทึก และดูรายงานย้อนหลัง'}</p>
            {!s.signedIn && <PrivacyChoices accepted={accepted} choose={choose} marketing={false} optIn={() => {}} allowMarketing={false} />}
            {!s.signedIn && !accepted ? <button className="primary" disabled>เข้าสู่ระบบด้วย ChatGPT</button> : <a
              className="btn primary"
              href={s.signedIn ? returnTo : '/signin-with-chatgpt?return_to=' + encodeURIComponent(returnTo)}
              target="_top"
            >
              {s.signedIn ? action : 'เข้าสู่ระบบด้วย ChatGPT'}
            </a>}
          </>
        ) : done ? (
          <div className="hint">
            <CheckCircle2 />
            {['forgot', 'register'].includes(mode)
              ? (mode === 'forgot' ? 'หากอีเมลนี้ลงทะเบียนด้วยรหัสผ่านไว้แล้ว' : 'หากอีเมลนี้ยังไม่เคยใช้สมัครบัญชี') +
                (s.mail ? ' ให้เปิดลิงก์ในอีเมล' : ' ให้เปิดลิงก์ในไฟล์ล่าสุดที่โฟลเดอร์ runtime/outbox บนเครื่องนี้') +
                ' ภายใน 20 นาที'
              : mode === 'verify' ? 'ยืนยันอีเมลแล้ว เข้าสู่ระบบได้เลย' : 'ตั้งรหัสผ่านใหม่แล้ว เข้าสู่ระบบด้วยรหัสผ่านใหม่ได้เลย'}
          </div>
        ) : (
          <>
            <form
              onSubmit={async (e) => {
                e.preventDefault()
                if (needsNotice && !accepted) { err('กรุณารับทราบประกาศความเป็นส่วนตัวก่อน'); return }
                const data = new FormData(e.currentTarget)
                setBusy(true)
                err('')
                try {
                  await api('auth/' + mode, 'POST', {
                    email: data.get('email'),
                    password: data.get('password'),
                    remember: data.has('remember'),
                    token,
                  })
                  if (mode === 'login') await signInComplete()
                  else finish(true)
                } catch (e) {
                  err(errorText(e))
                } finally {
                  setBusy(false)
                }
              }}
            >
              {['login', 'register', 'forgot'].includes(mode) && (
                <label>
                  อีเมล
                  <div className="inputicon">
                    <Mail />
                    <input
                      required
                      type="email"
                      name="email"
                      autoComplete="email"
                      placeholder="name@example.com"
                    />
                  </div>
                </label>
              )}
              {['register', 'login', 'reset'].includes(mode) && (
                <label>
                  {mode === 'reset' ? 'รหัสผ่านใหม่' : 'รหัสผ่าน'}
                  <div className="inputicon">
                    <LockKeyhole />
                    <input
                      name="password"
                      minLength={12}
                      maxLength={128}
                      type={show ? 'text' : 'password'}
                      autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                      placeholder="12–128 ตัวอักษร"
                      required
                    />
                    <button
                      type="button"
                      aria-label={show ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                      onClick={() => toggle(!show)}
                    >
                      {show ? <EyeOff /> : <Eye />}
                    </button>
                  </div>
                </label>
              )}
              {mode === 'login' && (
                <div className="split">
                  <label className="check">
                    <input type="checkbox" name="remember" />
                    จำฉันไว้ในอุปกรณ์นี้
                  </label>
                  <a href="#/forgot">ลืมรหัสผ่าน?</a>
                </div>
              )}
              {needsNotice && <PrivacyChoices accepted={accepted} choose={choose}
                marketing={marketing} optIn={optIn} allowMarketing={mode === 'login'} />}
              {['forgot', 'register'].includes(mode) && !s.mail && (
                <small>เครื่องนี้ยังไม่ได้ตั้งค่าการส่งอีเมล เปิดลิงก์ได้จากไฟล์ในโฟลเดอร์ runtime/outbox</small>
              )}
              {error && <div role="alert">{error}</div>}
              <button className="primary" disabled={busy || (needsNotice && !accepted)}>
                {busy ? 'รอสักครู่…' : mode === 'forgot' ? 'ขอลิงก์ตั้งรหัสผ่านใหม่' : titles[mode]}
              </button>
            </form>
            {['register', 'login'].includes(mode) &&
              (s.google ? (
                accepted ? <Google client={s.google} after={signInComplete} /> :
                  <button disabled>ดำเนินการต่อด้วย Google</button>
              ) : (
                <button disabled>ยังไม่ได้ตั้งค่าการเข้าสู่ระบบด้วย Google</button>
              ))}
          </>
        )}
        <div>
          {mode === 'login' ? (
            local && (
              <>
                ยังไม่มีบัญชี? <a href="#/register">สมัครใช้งาน</a>
              </>
            )
          ) : (
            <a href="#/login">กลับไปเข้าสู่ระบบ</a>
          )}
        </div>
        <small>
          <a href="/">หน้าแรก</a> · <a href="#/privacy">ประกาศความเป็นส่วนตัว</a>
        </small>
      </div>
    </section>
  )
}
export function Privacy({ s }: { s: Session | null }) {
  return (
    <section className="box shell narrow prose">
      <h1>ประกาศความเป็นส่วนตัว</h1>
      <p>CarbonLens รุ่นนำร่อง · {NOTICE_VERSION}</p>
      <p>ใช้เฉพาะข้อมูลที่องค์กรอนุญาต ก่อนแนบไฟล์ให้ปิดชื่อ เบอร์โทร และข้อมูลส่วนตัวอื่น ๆ ในเอกสาร</p>
      <h2>เราเก็บข้อมูลอะไรบ้าง</h2>
      <p>
        CarbonLens ใช้รหัสบัญชีเพื่อแยกพื้นที่ทำงานของแต่ละคน
        ระบบเก็บข้อมูลองค์กร รายการกิจกรรม ผลคำนวณ หลักฐาน และประวัติการแก้ไข เพื่อให้คุณเปิดดูรายงานย้อนหลังได้
        เราเก็บประวัติการรับทราบประกาศตามรุ่นและเวลา รวมถึงคำขอและการตั้งค่าความเป็นส่วนตัวของคุณด้วย
      </p>
      <p>
        {s?.mode === 'local'
          ? 'เมื่อใช้งานแบบติดตั้งเอง ข้อมูลจะอยู่บนเครื่องหรือเซิร์ฟเวอร์ที่ติดตั้ง CarbonLens รวมถึงอีเมล รหัสผ่านที่ผ่านการแฮชแล้ว ข้อมูลการเข้าสู่ระบบ และไฟล์แนบ หากเปิดใช้บริการเสริม ระบบจะใช้ Google เพื่อยืนยันตัวตน หรือใช้ Resend เพื่อส่งอีเมล'
          : 'เมื่อใช้งานผ่านเว็บไซต์ คุณเข้าสู่ระบบด้วยบัญชี ChatGPT ระบบเก็บข้อมูลในฐานข้อมูล D1 และเก็บไฟล์แนบใน R2 เมื่อลงทะเบียนกับทีม ระบบจะบันทึกชื่อและอีเมลของคุณ สมาชิกที่เข้าร่วมทีมจะเห็นรายงานและหลักฐานทั้งหมดในพื้นที่นั้น หากเปิดใช้บริการส่งอีเมล ระบบจะส่งรหัสยืนยันผ่าน Resend'}
      </p>
      <p>เมื่อคุณเปิดหน้าข้อมูล อบก. หรือเทียบค่า EF เว็บจะขอเฉพาะตารางสาธารณะจาก อบก. โดยไม่ส่งรายงาน บิล หรือข้อมูลบัญชีของคุณไปด้วย</p>
      <h2>การเก็บและลบข้อมูล</h2>
      <p>
        ระบบเก็บรายงานและหลักฐานไว้จนกว่าเจ้าของพื้นที่จะลบจากหน้าผลการประเมิน
        เมื่อลบรอบแล้ว ระบบยังเก็บชื่อองค์กร ชื่อสถานประกอบการ ข้อมูลบัญชี และประวัติการทำรายการไว้แยกต่างหาก
      </p>
      <h2>คำขอเกี่ยวกับข้อมูลส่วนบุคคล</h2>
      <p>
        ขณะนี้ระบบบันทึกคำขอในหน้าบัญชีไว้เพื่อทดสอบเท่านั้น ยังไม่มีเจ้าหน้าที่รับเรื่อง
        และยังไม่ส่งอีเมลการตลาด คุณเลือกให้หรือถอนความยินยอมได้โดยไม่มีผลต่อสิทธิ์ใช้งาน
      </p>
      <p>
        ก่อนเปิดรับข้อมูลส่วนบุคคลในรายงาน ทีมโครงการยังต้องระบุผู้ควบคุมข้อมูล ช่องทางติดต่อ
        ฐานกฎหมาย ระยะเวลาเก็บข้อมูล การส่งข้อมูลไปต่างประเทศ และขั้นตอนการใช้สิทธิ
      </p>
      <a className="btn" href={s?.signedIn ? '#/account' : '#/login'}>
        {s?.signedIn ? 'จัดการบัญชี' : 'เข้าสู่ระบบ'}
      </a>
    </section>
  )
}
type Change = { purpose: string; choice: number; created: string; version: string }
const labels: Record<string, string> = {
  notice: 'รับทราบประกาศความเป็นส่วนตัว',
  access: 'ขอเข้าถึงข้อมูล',
  correction: 'ขอแก้ไขข้อมูล',
  erasure: 'ขอลบข้อมูล',
  marketing: 'การตลาด',
}
import {Team} from './Team.tsx'
export function Account({ s, reload }: { s: Session; reload: () => Promise<unknown> }) {
  const [log, set] = useState<Change[]>([]),
    [error, err] = useState(''),
    [msg, notice] = useState('')
  const read = () =>
    api<Change[]>('privacy')
      .then(set)
      .catch((e) => err(errorText(e)))
  useEffect(() => {
    read()
  }, [])
  async function request(purpose: string, choice = true) {
    try {
      await api('privacy', 'POST', { purpose, choice })
      await read()
      notice('บันทึกแล้ว ระบบจะไม่ส่งอีเมลหรือดำเนินการตามคำขอโดยอัตโนมัติ')
    } catch (e) {
      err(errorText(e))
    }
  }
  return (
    <section className="box shell narrow prose">
      <h1>
        <UserRound /> บัญชีผู้ใช้
      </h1>
      <p>{s.name}</p>
      <div className="actions">
        <a href="#/history" className="btn primary">
          รายงานของฉัน
        </a>
        <a className="btn" href="#/new">
          เริ่มรอบใหม่
        </a>
      </div>
      {s.mode==='sites'&&<Team/>}
      <a href="#/pilot">ดูตัวอย่างการคำนวณจากข้อมูลที่ BEM เผยแพร่</a>
      <h2>สถานะการเชื่อมต่อ</h2>
      <dl>
        {[
          ['วิธีเข้าสู่ระบบ', s.mode === 'sites' ? 'ChatGPT' : 'บัญชีบนเครื่อง'],
          ['ฐานข้อมูล', s.storage ? (s.mode === 'sites' ? 'D1' : 'SQLite') : 'ยังไม่ได้เชื่อมต่อ'],
          ['ที่เก็บไฟล์แนบ', s.evidence ? (s.mode === 'sites' ? 'R2' : 'บนเครื่อง') : 'ยังไม่ได้เชื่อมต่อ'],
          ['Partner API สำหรับค่า EF', s.tgo ? 'ใส่รหัสแล้ว ลองดึงข้อมูลที่หน้า “ค่า EF”' : 'ยังไม่มีรหัส ใช้ตารางสาธารณะของ อบก. ได้'],
          ['รายการโครงการ', 'อ้างอิงจากทะเบียนโครงการ ยังไม่ทราบจำนวนเครดิตที่มีขาย'],
        ].map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {s.google && (
        <>
          <h3>เชื่อมต่อบัญชี Google ที่ใช้อีเมลเดียวกัน</h3>
          <Google client={s.google} link after={() => notice('เชื่อมบัญชีแล้ว')} />
        </>
      )}
      <h2>ความเป็นส่วนตัว</h2>
      <a href="#/privacy">อ่านประกาศความเป็นส่วนตัว</a>
      <label className="check">
        <input
          type="checkbox"
          checked={!!log.find((x) => x.purpose === 'marketing')?.choice}
          onChange={(e) => request('marketing', e.target.checked)}
        />{' '}
        ยินยอมรับอีเมลการตลาดเมื่อเริ่มให้บริการ (ไม่บังคับ)
      </label>
      <div className="actions">
        {['access', 'correction', 'erasure'].map((p) => (
          <button key={p} onClick={() => request(p)}>
            {labels[p]}
          </button>
        ))}
      </div>
      <small>ตอนนี้ปุ่มเหล่านี้บันทึกคำขอไว้ทดสอบเท่านั้น ยังไม่มีเจ้าหน้าที่รับเรื่องหรือแก้ข้อมูลให้</small>
      {msg && <p role="status">{msg}</p>}
      {error && <p role="alert">{error}</p>}
      <details>
        <summary>ประวัติคำขอและความยินยอม</summary>
        {log.map((l, i) => (
          <p key={i}>
            {new Date(l.created).toLocaleString('th-TH')} · {labels[l.purpose]}{' '}
            {l.purpose === 'marketing' ? (l.choice ? 'ยินยอม' : 'ถอนความยินยอม') : l.purpose === 'notice' ? ' · ' + l.version : ''}
          </p>
        ))}
      </details>
      {s.mode === 'sites' ? (
        <a className="btn" target="_top" href="/signout-with-chatgpt?return_to=%2F">
          ออกจากระบบ
        </a>
      ) : (
        <button
          onClick={async () => {
            try {
              await api('auth/logout', 'POST', {})
              await reload()
              go('login')
            } catch (e) {
              err(errorText(e))
            }
          }}
        >
          <LogOut />
          ออกจากระบบ
        </button>
      )}
    </section>
  )
}
