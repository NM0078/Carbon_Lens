'use client'
import { useState, useEffect } from 'react'
import {
  Database,
  Calculator,
  ShieldCheck,
  ChevronDown,
  ChevronsDown,
  Globe,
  Menu,
  X,
  Play,
  ClipboardPenLine,
  Cloud,
  Coins,
  BookOpen,
  MessagesSquare,
  UserRound,
  FileSpreadsheet,
  History,
  ArrowRight,
} from 'lucide-react'
import { api, go, errorText } from './http.ts'
import type { Session } from './http.ts'
import { Login, Account, Privacy, PrivacyGate } from './Account.tsx'
import {teamKey} from './http.ts'
import type {Role} from './http.ts'
import {roles,selectSpace} from './Team.tsx'
import {Pilot} from './Pilot.tsx'
import { PrepareCSV } from './ActivityImport.tsx'
import { Market } from './OpenData.tsx'
import { Workspace, Catalog } from './Workspace.tsx'

export function Brand() {
  return (
    <a className="brand" href="/">
      <span className="leaf" aria-hidden />
      CarbonLens
    </a>
  )
}
function Header({ page, s }: { page: string; s: Session | null }) {
  const [open, toggle] = useState(false)
  const privateNav = ['new', 'edit', 'history', 'report', 'credits', 'account', 'factors'].includes(page)
  return (
    <header className="top">
      <div className="navwrap">
        <Brand />
        <button aria-label="เมนู" className="hamb" onClick={() => toggle(!open)}>
          {open ? <X /> : <Menu />}
        </button>
        <nav
          className={open ? 'show' : ''}
          onClick={(e) => {
            if ((e.target as HTMLElement).closest('a')) toggle(false)
          }}
        >
          <a className={!page ? 'on' : ''} href="/">
            หน้าแรก
          </a>
          {!privateNav && (
            <details>
              <summary>
                เครื่องมือ <ChevronDown />
              </summary>
              <div className="drop">
                <a href="#/new">เริ่มประเมิน</a>
                <a href="#/factors">ค่าการปล่อยก๊าซ (EF)</a>
                <a href="#/market">ข้อมูลเปิดจาก อบก.</a>
                <a href="/classic.html" target="_blank" rel="noreferrer">
                  เครื่องคำนวณรุ่นเดิม
                </a>
              </div>
            </details>
          )}
          <a className={page === 'guide' ? 'on' : ''} href="#/guide">
            วิธีใช้งาน
          </a>
          {privateNav ? (
            <>
              <a href="#/new" className={['new', 'edit', 'report', 'credits'].includes(page) ? 'on' : ''}>
                คำนวณ
              </a>
              <a className={page === 'history' ? 'on' : ''} href="#/history">
                รายงานของฉัน
              </a>
              <a className={page === 'factors' ? 'on' : ''} href="#/factors">
                ค่า EF
              </a>
            </>
          ) : (
            <>
              <a className={page === 'pricing' ? 'on' : ''} href="#/pricing">
                ราคา
              </a>
              <a className={page === 'about' ? 'on' : ''} href="#/about">
                เกี่ยวกับโครงการ
              </a>
            </>
          )}
        </nav>
        <div className="navright">
          <details className="language">
            <summary>
              <Globe />
              ไทย <ChevronDown />
            </summary>
            <div className="drop">ตอนนี้มีเฉพาะภาษาไทย</div>
          </details>
          <a className="outline" href={s?.signedIn ? '#/account' : '#/login'}>
            {s?.signedIn && <UserRound />}
            {s?.signedIn ? 'บัญชีผู้ใช้' : 'เข้าสู่ระบบ'}
          </a>
        </div>
      </div>
    </header>
  )
}
const steps = [
  {
    icon: ClipboardPenLine,
    title: 'กรอกข้อมูลจากบิล',
    desc: 'เลือกช่วงเวลา แล้วกรอกยอดใช้ไฟฟ้า เชื้อเพลิง หรือวัตถุดิบตามบิล',
  },
  { icon: Cloud, title: 'ดูผลคำนวณ', desc: 'ดูว่าแต่ละกิจกรรมปล่อยก๊าซเท่าไร แล้วตรวจสูตรและตัวเลขที่ใช้ได้ทีละรายการ' },
  { icon: Coins, title: 'เลือกโครงการ', desc: 'ระบุว่าจะชดเชยกี่เปอร์เซ็นต์ ดูใบรับรอง แล้วสอบถามราคาจากเจ้าของโครงการ' },
]
function Landing({ guide }: { guide: boolean }) {
  const start = '#/new'
  return (
    <>
      <section className={'hero ' + (guide ? 'guide' : '')}>
        <div className="heroart" aria-hidden />
        <div className="herotext">
          <b className="eyebrow">{guide ? 'วิธีใช้งาน CarbonLens' : 'PIM SANDBOX 2026'}</b>
          <h1>
            {guide ? (
              <>
                เริ่มประเมิน
                <br className="mob" />ใน <em>3 ขั้นตอน</em>
              </>
            ) : (
              <>
                องค์กรของคุณปล่อย
                <br />
                <em>ก๊าซเรือนกระจกเท่าไร</em>
              </>
            )}
          </h1>
          <p>
            {guide
              ? 'เตรียมบิลค่าไฟ ใบเบิกน้ำมัน หรือรายงานการผลิต'
              : 'กรอกยอดจากบิลหรือรายงานการผลิต'}
            <br />
            {guide ? 'ให้ตรงกับช่วงเวลาที่ต้องการประเมิน' : 'ดูผลแยกตามกิจกรรมและหาโครงการชดเชย'}
          </p>
          <div className="actions">
            <a className="btn primary" href={start}>
              เริ่มประเมิน
            </a>
            {guide ? (
              <a className="btn" href="#/pilot">ดูตัวอย่างจาก BEM</a>
            ) : (
              <a className="btn outline" href="#/guide">
                <Play /> ดูวิธีใช้งาน
              </a>
            )}
          </div>
        </div>
      </section>
      {guide ? (
        <section className="guidearea">
          <h2 className="orn">จากข้อมูลในบิลสู่รายงานขององค์กร</h2>
          <div className="three">
            {steps.map(({ icon: Icon, title, desc }, i) => (
              <article className="box step" key={i}>
                <i>
                  <Icon />
                </i>
                <div>
                  <h3>
                    <span className="num">{i + 1}</span> {title}
                  </h3>
                  <p>{desc}</p>
                </div>
              </article>
            ))}
          </div>
          <PrepareCSV />
          <div className="three resources">
            <a className="box step" href="#/new/demo">
              <i><FileSpreadsheet /></i>
              <div>
                <h3>ลองกรอกข้อมูลตัวอย่าง</h3>
                <p>แยกจากข้อมูลขององค์กร</p>
              </div>
            </a>
            <a className="box step" href="#/manual">
              <i>
                <BookOpen />
              </i>
              <div>
                <h3>คู่มือการใช้งาน</h3>
                <p>อ่านหรือพิมพ์เป็น PDF</p>
              </div>
            </a>
            <a className="box step" href="#/faq">
              <i>
                <MessagesSquare />
              </i>
              <div>
                <h3>คำถามที่พบบ่อย</h3>
                <p>ดูคำถามทั้งหมด</p>
              </div>
            </a>
          </div>
        </section>
      ) : (
        <>
          <div className="benefits">
            <div>
              <Database />
              เก็บบิลไว้กับรายงาน
            </div>
            <div>
              <Calculator />
              ดูผลแยกตามกิจกรรม
            </div>
            <div>
              <ShieldCheck />
              ย้อนดูที่มาของตัวเลข
            </div>
          </div>
          <button
            className="cue"
            aria-label="เลื่อนไปยังผู้สนับสนุน"
            onClick={() => document.getElementById('support')?.scrollIntoView({ behavior: 'smooth' })}
          >
            <ChevronsDown />
          </button>
          <section className="support" id="support">
            <h2 className="orn">พันธมิตรและหน่วยงานสนับสนุน</h2>
            <div className="three">
              {['สถาบันการจัดการปัญญาภิวัฒน์', 'PIM SANDBOX 2026', 'ET Engineering'].map((name, i) => (
                <div className="supporter" key={i}>
                  <div className={'supportlogo logo' + i} aria-hidden />
                  {name}
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </>
  )
}
function Info({ page }: { page: string }) {
  const items: Record<string, string[][]> = {
    about: [
      ['เกี่ยวกับ CarbonLens', 'เราพัฒนา CarbonLens ในโครงการ PIM SANDBOX 2026 เพื่อช่วยให้ผู้ประกอบการขนส่ง อะลูมิเนียม ปูนซีเมนต์ ปุ๋ยเคมี และเหล็ก ดูยอดปล่อยก๊าซของแต่ละกิจกรรมและย้อนดูบิลที่ใช้คำนวณได้'],
      ['ผลประเมินครอบคลุมอะไรบ้าง', 'เรานับเฉพาะกิจกรรมที่กรอกครบและมีสูตรคำนวณ ผลยังไม่ผ่านการทวนสอบหรือรับรองจาก อบก. จึงใช้แทนคาร์บอนเครดิตหรือรายงานสำหรับยื่น CBAM ไม่ได้'],
    ],
    pricing: [
      ['ค่าใช้งาน CarbonLens', 'ตอนนี้ใช้ CarbonLens ได้ฟรี ยังไม่มีแพ็กเกจให้ซื้อผ่านเว็บ'],
      ['ราคาคาร์บอนเครดิต', 'ราคาที่เห็นเป็นราคาซื้อขายย้อนหลัง ถ้าสนใจโครงการไหน ให้ถามผู้ขายโดยตรงเรื่องราคาปัจจุบัน จำนวนเครดิตที่เหลือ ปีที่เกิดเครดิต และเงื่อนไขการซื้อ'],
    ],
    manual: [
      ['วิธีประเมินการปล่อยก๊าซเรือนกระจก', 'เตรียมบิลค่าไฟ ใบเบิกน้ำมัน ใบส่งของ หรือรายงานการผลิตของสถานประกอบการเดียวกันในช่วงเวลาที่ต้องการประเมิน'],
      ['1. เริ่มรอบประเมิน', 'เข้าสู่ระบบแล้วเลือก “เริ่มประเมิน” กรอกชื่อองค์กรและสถานประกอบการ เลือกอุตสาหกรรม กระบวนการ และช่วงวันที่ หากทำงานร่วมกับทีม ให้ตรวจชื่อพื้นที่ก่อนกรอกข้อมูล'],
      ['2. กรอกทีละรายการหรือนำเข้าจากตาราง', 'ดูหน่วยจากเอกสารแล้วกรอกปริมาณที่ใช้ ถ้ามีหลายรายการ ให้เลือก “นำเข้าจากไฟล์ CSV” ในส่วนข้อมูลกิจกรรม แล้วดาวน์โหลดแบบฟอร์มไปกรอกใน Excel บันทึกเป็น CSV UTF-8 และตรวจรายการก่อนเพิ่มลงในรายงาน'],
      ['3. ตรวจยอดก่อนบันทึก', 'ถ้าบิลรวมค่าน้ำมันของรถทุกคันแล้ว ให้กรอกยอดรวมครั้งเดียว อย่านับระยะทางของเที่ยวเดิมซ้ำ ถ้ายังไม่รู้ยอดให้เลือก “รอข้อมูล” จากนั้นกด “คำนวณและบันทึก”'],
      ['4. เปิดดูรายงาน', 'เลือก “รายงานของฉัน” เพื่อดูผล สูตร และเอกสารประกอบ หลังบันทึกการแก้ไข คุณยังเปิดดูฉบับเดิมได้ คุณดาวน์โหลดตาราง CSV หรือพิมพ์เป็น PDF ได้'],
      ['5. จับคู่โครงการคาร์บอนเครดิต', 'เปิดรายงานฉบับล่าสุด เลือกสัดส่วนที่ต้องการชดเชย แล้วกรองตามประเภทโครงการหรือจังหวัด ตรวจใบรับรองและสอบถามยอดคงเหลือจากผู้ขายก่อนตัดสินใจ การบันทึกแผนจะไม่เปลี่ยนยอดปล่อยในรายงาน'],
      ['6. เก็บสำเนาพร้อมหลักฐาน', 'เจ้าของพื้นที่ดาวน์โหลดไฟล์ .clback.json ได้จากรายงานฉบับล่าสุด เก็บไฟล์ไว้ในที่ปลอดภัย เมื่อต้องการนำกลับมาใช้ ให้เปิด “รายงานของฉัน” แล้วเลือกกู้คืนจากไฟล์ ระบบจะเพิ่มเป็นรอบใหม่โดยเก็บรายงานเดิมไว้'],
      ['7. ให้ทีมช่วยตรวจรายงาน', 'ให้คุณและเพื่อนร่วมทีมเข้าสู่ระบบ แล้วลงทะเบียนที่หน้า “บัญชี” เจ้าของพื้นที่สร้างคำเชิญแล้วส่งรหัสให้ผู้รับ ใช้อีเมลเดียวกับที่ได้รับเชิญเพื่อเข้าร่วม สมาชิกจะเห็นรายงานและเอกสารทั้งหมดในพื้นที่นั้น'],
    ],
    faq: [
      ['คำถามที่พบบ่อย', ''],
      ['ยังไม่มีบิล ควรใส่ 0 ไหม', 'เลือก “รอข้อมูล” ไว้ก่อน กรอก 0 เมื่อมีบิลหรือผลตรวจวัดยืนยันว่ายอดเป็นศูนย์เท่านั้น'],
      ['Scope 1, 2 และ 3 ต่างกันอย่างไร', 'Scope 1 มาจากแหล่งที่องค์กรควบคุม เช่น รถของบริษัท Scope 2 มาจากพลังงานที่ซื้อ เช่น ไฟฟ้า ส่วน Scope 3 มาจากกิจกรรมทางอ้อมอื่น ๆ เช่น การจ้างขนส่ง'],
      ['ตัวเลขจาก อบก. เปลี่ยนรายงานเดิมไหม', 'รายงานเดิมยังใช้ค่าที่บันทึกไว้ คุณเปิดเมนู “เครื่องมือ” เพื่อเทียบค่า EF หรือดูสถิติการซื้อขายย้อนหลังได้'],
      ['ค่า EF ใช้ทำอะไร', 'ค่า EF บอกว่ากิจกรรมหนึ่งหน่วยปล่อยก๊าซเท่าไร เช่น การใช้ไฟฟ้า 1 kWh ก่อนเลือกค่า ให้ตรวจหน่วยและปีที่ใช้อ้างอิง'],
      ['ข้อมูลตัวอย่างจะปนกับรายงานจริงไหม', 'รายงานตัวอย่างจะมีป้าย “ตัวอย่าง” เสมอ เมื่อต้องการกรอกข้อมูลจริง ให้เริ่มรอบประเมินใหม่'],
      ['บันทึกแผนแล้วถือว่าซื้อเครดิตแล้วหรือยัง', 'ยังไม่ได้ซื้อ คุณนำแผนไปคุยกับผู้ขายได้ เว็บนี้ยังไม่รับจอง ซื้อขาย หรือชดเชยเครดิต'],
    ],
  }
  return (
    <section className="shell narrow box prose">
      {items[page].map(([title, body], i) => (
        <div key={i}>
          {i ? <h2>{title}</h2> : <h1>{title}</h1>}
          <p>{body}</p>
        </div>
      ))}
      <div className="actions noPrint">
        <a href="#/market">ดูราคาซื้อขายคาร์บอนเครดิตย้อนหลัง</a>
        <a href="#/guide">วิธีใช้งาน</a>
        {page === 'manual' && <button onClick={() => window.print()}>พิมพ์ / PDF</button>}
        <a className="btn primary" href="#/new">
          เริ่มประเมิน
        </a>
      </div>
    </section>
  )
}
export default function Portal() {
  const [role,setRole]=useState<Role|null>('owner'),[denied,setDenied]=useState(false)
  const [url, setUrl] = useState(''),
    [s, set] = useState<Session | null>(null),
    [error, err] = useState('')
  const [page, id, rev] = url.split('?')[0].split('/')
  const refresh = () =>
    api<Session>('session')
      .then((v) => {
        set(v)
        err('')
        return v
      })
      .catch((e) => {
        err(errorText(e))
        return null
      })
  useEffect(() => {
    const change = () => {
      setUrl(location.hash.slice(2) || (location.pathname === '/how-it-works' ? 'guide' : ''))
      window.scrollTo(0, 0)
    }
    change()
    if(teamKey()){
      setRole(null)
      api<{role:Role}>('workspace').then(x=>setRole(x.role)).catch(()=>setDenied(true))
    }
    refresh()
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  const next = page === 'new' ? (id === 'demo' ? 'new/demo' : 'new') : page === 'factors' ? 'factors' : 'history'
  const after = async () => {
    if (await refresh()) go(next)
  }
  const open = ['', 'guide', 'faq', 'manual', 'pricing', 'about', 'privacy'].includes(page)
  const auth = ['login', 'register', 'forgot', 'verify', 'reset'].includes(page)
  const content = () => {
    if (page === '' || page === 'guide') return <Landing guide={page === 'guide'} />
    if (page === 'market') return <Market />
    if (page === 'factors') return <Catalog s={s?.signedIn && !s.noticeAcknowledged ? {...s, signedIn: false} : s} />
    if (page === 'privacy') return <Privacy s={s} />
    if (page === 'pilot') return <Pilot signedIn={!!s?.signedIn && !!s.noticeAcknowledged} readOnly={!s?.noticeAcknowledged||!s?.signedIn||denied||role==='viewer'||!role}/>
    if (open) return <Info page={page} />
    if (!s) return <div className="shell">{error ? '' : 'กำลังเชื่อมต่อ…'}</div>
    if (s.signedIn && !s.noticeAcknowledged && !['forgot','verify','reset'].includes(page))
      return <PrivacyGate s={s} reload={async () => {
        const value = await refresh()
        if (!value?.signedIn || auth) go(value?.signedIn ? next : 'login')
      }} />
    if (auth || !s.signedIn)
      return (
        <Login
          s={s}
          mode={auth ? page : 'login'}
          token={new URLSearchParams(url.split('?')[1]).get('token') || ''}
          after={after}
          next={next}
        />
      )
    if (page === 'account') return <Account s={s} reload={refresh} />
    if(!role) return <div className="shell box">{denied?'คุณยังเข้าใช้พื้นที่ของทีมนี้ไม่ได้':'กำลังตรวจสอบสิทธิ์…'} <button onClick={()=>selectSpace()}>กลับไปที่พื้นที่ส่วนตัว</button></div>
    return <Workspace role={role} page={page} id={id} rev={rev} s={s} />
  }
  return (
    <>
      {!auth && <Header key={'header-' + url} page={page} s={s} />}
      {error && (
        <div role="alert">
          {error} <button onClick={refresh}>ลองใหม่</button>
        </div>
      )}
      {s?.signedIn&&teamKey()&&role&&<div className="cl-seat noPrint">พื้นที่ทีม · {roles[role]} <a href="#/account">สลับพื้นที่</a></div>}
      <main key={url}>{content()}</main>
      {!auth && (
        <footer>
          <Brand />
          <a href="#/privacy">ความเป็นส่วนตัว</a>
          <a href="#/market">ข้อมูล อบก.</a>
          <a href="#/manual">คู่มือ</a>
          <a href="#/pilot">ตัวอย่างจาก BEM</a>
          <a href="#/history">
            <History /> รายงานของฉัน
          </a>
          <a href="/classic.html" target="_blank" rel="noreferrer">
            เวอร์ชันเดิม
          </a>
        </footer>
      )}
    </>
  )
}
