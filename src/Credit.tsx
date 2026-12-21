import { useState, useEffect } from 'react'
import {
  Trees,
  Sun,
  Leaf,
  Check,
  Bookmark,
  ExternalLink,
  SlidersHorizontal,
  Search,
  FileCheck2,
  Database,
} from 'lucide-react'
import { num, shortDate } from './utils/format.ts'
import { api, errorText } from './http.ts'
import type { Saved, Plan } from './http.ts'
import { options, allocate, eligible, latestProof, matchProjects, complete } from './core/matching.ts'
import type { Project, Match, Supply } from './core/matching.ts'
import './matching.css'

type ReportRef = Pick<Saved, 'rev' | 'id' | 'latest' | 'plan'> & {
  b: { demo: boolean; profile: { org: string; province: string } }
  s: { total: number; active: unknown[]; issues: unknown[] }
}
const baht = (sat: number) => num(sat / 100) + ' บาท'
const external = { target: '_blank', rel: 'noreferrer' }
const types = (xs: string[]) => [...new Set(xs)].sort((a, b) => a.localeCompare(b, 'th'))
import { targetText as stamp } from './core/matching.ts'
const usedShare = (need: number, round: number) => {
  const share = (100 * need) / round
  return share < 0.01 ? '<0.01%' : num(Number(share.toFixed(2))) + '%'
}
const sample: Supply[] = [
  { id: 'A', lot: 'A', title: 'โครงการสมมติ ก', available: 50, price: 12000, vintage: 2025 },
  { id: 'B', lot: 'B', title: 'โครงการสมมติ ข', available: 40, price: 15000, vintage: 2025 },
]
function Distribution({ result }: { result: NonNullable<Match['combined']> }) {
  return (
    <div className="cl-lines">
      {result.lines.map((x) => (
        <div key={x.lot}>
          <span>
            {x.title} · ปีเครดิต ค.ศ. {x.vintage}
          </span>
          <b>
            {num(x.take)} × {baht(x.price)} = {baht(x.take * x.price)}
          </b>
        </div>
      ))}
      <div>
        <b>
          รวม {num(result.allocated)} เครดิต ·{' '}
          {result.left ? 'ยังขาด ' + num(result.left) + ' เครดิต' : 'ครบเป้าหมาย'}
        </b>
        <b>{baht(result.cost)}</b>
      </div>
      <small>คำนวณจากราคาต่อเครดิตที่ต่ำที่สุดก่อน โดยสมมติว่าซื้อได้ทีละ 1 เครดิต ราคานี้ยังไม่รวมค่าธรรมเนียม</small>
    </div>
  )
}
function Simulation({ result }: { result: Match }) {
  const sim = allocate(sample, result.need, result.cap)
  return (
    <details className="cl-sim">
      <summary>ดูตัวอย่างการแบ่งซื้อจาก 2 โครงการ</summary>
      <p>
        ลองคำนวณตามเป้าหมายและงบของคุณ สมมติว่าโครงการ ก ขาย 50 เครดิตในราคาเครดิตละ 120 บาท
        ส่วนโครงการ ข ขาย 40 เครดิตในราคาเครดิตละ 150 บาท
      </p>
      <Distribution result={sim} />
      <small>ตัวเลขของทั้งสองโครงการใช้ทดลองเท่านั้น จะไม่รวมอยู่ในแผนของคุณ</small>
    </details>
  )
}
function Sources({ p }: { p: Project }) {
  return (
    <details className="cl-sources">
      <summary>พื้นที่และประวัติการรับรอง ({p.rounds.length} รอบ)</summary>
      <p>
        ผู้พัฒนาโครงการหลัก {p.developer} · {p.method || 'ดูระเบียบวิธีในเอกสารโครงการ'}
      </p>
      {p.areas.length > 0 && (
        <p>
          พื้นที่ตามเอกสารโครงการ{' '}
          {p.areas.map((a) => a.name + (a.rai ? ' (' + num(a.rai) + ' ไร่)' : '')).join(' • ')}{' '}
          {p.areas[0].rai && (
            <a {...external} href={p.areas[0].source}>
              ดูรายงานทวนสอบ ↗
            </a>
          )}
        </p>
      )}
      <small>ใบรับรองระบุยอดรวมทั้งโครงการ จึงใช้ขนาดพื้นที่คำนวณจำนวนเครดิตของแต่ละแปลงไม่ได้</small>
      {p.rounds.map((v) => (
        <div key={v.seq}>
          <p>
            รอบที่ {v.seq} · {shortDate(v.start)} – {shortDate(v.end)}
          </p>
          <small>
            รับรองเมื่อ {shortDate(v.approved)} ·{' '}
            {complete(v) ? num(v.certified!) + ' tCO₂e' : 'ยังต้องตรวจยอดในใบรับรอง'}
            {v.proof && (
              <>
                {' '}
                ·{' '}
                <a {...external} href={v.proof}>
                  ดูใบรับรอง (PDF) ↗
                </a>
              </>
            )}
          </small>
        </div>
      ))}
      {p.offers.map((x) => (
        <small key={x.lot}>
          ข้อเสนอจาก {x.seller} · รอบที่ {x.seq} · ปีเครดิต ค.ศ. {x.vintage} · {num(x.units)} เครดิต × {baht(x.satang)} ·
          ยืนยันเมื่อ {new Date(x.confirmed_at).toLocaleString('th-TH')} · หมดอายุ{' '}
          {new Date(x.expires_at).toLocaleString('th-TH')}
        </small>
      ))}
      <small>{p.standard} · ตรวจข้อมูลโครงการเมื่อ {shortDate(p.checked)}</small>
      <a href={p.url} {...external}>
        ดูข้อมูลโครงการบนเว็บไซต์ อบก. <ExternalLink />
      </a>
    </details>
  )
}
function RequestNote({ p, need, vintage }: { p: Project; need: number; vintage: string }) {
  return (
    <details className="cl-sources">
      <summary>ตัวอย่างข้อความสอบถามผู้ขาย</summary>
      <p className="cl-copy">
        สวัสดีครับ สนใจซื้อคาร์บอนเครดิตจากโครงการ {p.standard} เลขทะเบียน {p.reg}
        {vintage ? ' ปีเครดิต ค.ศ. ' + vintage : ''} จำนวน {num(need)} เครดิต
        รบกวนแจ้งราคาต่อเครดิต ค่าธรรมเนียม และวันหมดอายุของข้อเสนอ หากมีไม่ครบ ขอทราบจำนวนที่ขายได้ด้วยครับ
        ขอข้อมูลปีเครดิต ช่วงหมายเลขเครดิต สถานะในทะเบียน หลักฐานสิทธิในการขาย
        และขั้นตอนการยกเลิกเครดิตในนามผู้ใช้สิทธิด้วย ขอบคุณครับ
      </p>
      <small>คัดลอกข้อความไปส่งให้ผู้ขายได้เลย เว็บจะไม่ส่งข้อความแทนคุณ</small>
    </details>
  )
}

export function Credit({ r, offline,readOnly=false }: { readOnly?:boolean; r: ReportRef; offline?: Project[] }) {
  const total = r.s.total,
    org = r.b.profile
  const [data, set] = useState<Project[]>(offline || [])
  const [plan, change] = useState<Plan>(
    r.plan || {
      target: offline ? Number(total.toFixed(6)).toString() : stamp(total),
      purpose: 'วางแผนชดเชยโดยสมัครใจ',
      picks: [],
    },
  )
  const [result, put] = useState<Match | null>(null),
    [error, err] = useState(''),
    [message, note] = useState('')
  const [query, search] = useState(''),
    [tab, show] = useState('match'),
    [busy, working] = useState(false)
  const [sampleTotal, edit] = useState(Number(total.toFixed(6)).toString())
  const amount = offline ? Number(sampleTotal) : total
  const opts = options(plan)
  const canMatch = r.s.active.length > 0 && amount > 0 && Number.isFinite(amount)
  const current = r.rev === r.latest
  const update = (patch: Partial<Plan>) => {
    change((x) => ({ ...x, ...patch }))
    note('')
  }
  useEffect(() => {
    if (offline) return
    api<Project[]>('projects')
      .then(set)
      .catch((e) => err(errorText(e)))
  }, [offline])
  useEffect(() => {
    put(null)
    err('')
    if (!canMatch || !current || !data.length) return
    let ignore = false
    const run = async () => {
      try {
        let response: Match
        if (offline) {
          response = matchProjects(data, opts, org.province)
          if (response.target > Number(stamp(amount))) throw Error('กรอกปริมาณที่ต้องการชดเชยไม่เกินปริมาณที่ปล่อย')
        } else response = await api<Match>('reports/' + r.id + '/matches', 'POST', { ...opts, rev: r.rev })
        if (!ignore) put(response)
      } catch (e) {
        if (!ignore) err(errorText(e))
      }
    }
    const timer = setTimeout(run, offline ? 0 : 160)
    return () => {
      ignore = true
      clearTimeout(timer)
    }
  }, [
    opts.type,
    opts.province,
    opts.vintage,
    opts.budget,
    opts.target,
    amount,
    r.rev,
    r.id,
    current,
    canMatch,
    data,
    offline,
    org.province,
  ])
  function select(p: Project) {
    update({
      picks: plan.picks.includes(p.id) ? plan.picks.filter((i) => i !== p.id) : [...plan.picks, p.id],
    })
  }
  async function save() {
    if (!result) return
    working(true)
    note('')
    try {
      if (offline) {
        const lines = [
          'CarbonLens · แผนติดต่อโครงการ (ฉบับทดลอง)',
          'ปริมาณที่กรอก ' +
            num(amount) +
            ' tCO₂e · เป้าหมาย ' +
            opts.target +
            ' tCO₂e · ต้องใช้ ' +
            result.need +
            ' เครดิต',
          plan.purpose,
          'ประเภท ' +
            (opts.type || 'ทั้งหมด') +
            ' · จังหวัด ' +
            (opts.province || 'ทั้งหมด') +
            ' · งบ ' +
            (opts.budget || 'ไม่ระบุ') +
            ' · ปีเครดิต ' +
            (opts.vintage || 'ไม่ระบุ'),
          'กรุณาตรวจสอบราคาและยอดคงเหลือกับผู้ขาย แผนนี้ยังไม่มีผลเป็นการซื้อหรือยกเลิกเครดิต',
          plan.picks.length ? 'โครงการที่สนใจ' : 'โครงการแนะนำ',
          ...data
            .filter((p) =>
              plan.picks.length ? plan.picks.includes(p.id) : result.candidates.some((c) => c.id === p.id),
            )
            .map(
              (p) =>
                p.standard +
                ' ' +
                p.reg +
                ' ' +
                p.title +
                ' · ' +
                (eligible(p) ? 'มีใบรับรองและยังดำเนินการอยู่' : 'ยังไม่เข้าเกณฑ์แนะนำ') +
                '\n' +
                p.url,
            ),
        ]
        const link = document.createElement('a')
        link.href = URL.createObjectURL(
          new Blob(['\ufeff' + lines.join('\n')], { type: 'text/plain;charset=utf-8' }),
        )
        link.download = 'CarbonLens-contact-plan.txt'
        link.click()
        setTimeout(() => URL.revokeObjectURL(link.href), 1000)
      } else {
        const saved = await api<Plan>('reports/' + r.id + '/plan', 'PUT', {
          ...opts,
          picks: plan.picks,
          purpose: plan.purpose,
          rev: r.rev,
        })
        change(saved)
        note('บันทึกแผนสำหรับรายงานรุ่นที่ ' + saved.rev + ' แล้ว')
        set(await api<Project[]>('projects'))
      }
    } catch (e) {
      err(errorText(e))
    } finally {
      working(false)
    }
  }
  const rows = (
    tab === 'match'
      ? result?.candidates.map((c) => data.find((p) => p.id === c.id)!).filter(Boolean) || []
      : data.filter((p) => tab === 'all' || plan.picks.includes(p.id))
  ).filter((p) =>
    [p.reg, p.title, p.type, p.developer, ...p.provinces, ...p.areas.map((a) => a.name)]
      .join(' ')
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  )
  const verified = data.filter(eligible).length
  if (!current)
    return (
      <p className="warn">
        รายงานนี้มีฉบับใหม่แล้ว <a href={'#/credits/' + r.id}>เปิดฉบับล่าสุดเพื่อจับคู่</a>
      </p>
    )
  return (
    <div className="cl-match">
      <section className="cl-banner">
        <div>
          <small>
            {offline
              ? 'CarbonLens · ทดลองจับคู่'
              : (r.b.demo ? 'ข้อมูลตัวอย่าง · ' : '') + org.org + ' · รายงานรุ่นที่ ' + r.rev}
          </small>
          <h1>สำรวจโครงการคาร์บอนเครดิต</h1>
          <p>กำหนดเป้าหมาย ค้นหาโครงการ และเลือกไว้เปรียบเทียบก่อนติดต่อผู้ขาย</p>
        </div>
        <div className="cl-metric">
          <small>{offline ? 'ปริมาณที่กรอก' : 'ยอดปล่อยรวม'}</small>
          <strong>{canMatch ? num(Number(stamp(amount))) : '—'}</strong>
          <span>tCO₂e</span>
        </div>
        <div className="cl-metric">
          <small>เครดิตที่ต้องใช้ตามเป้าหมาย</small>
          <strong>{result ? num(result.need) : '—'}</strong>
          <span>เครดิต</span>
        </div>
      </section>
      <section className="box cl-lookup">
        <div>
          <h2>ค้นหาโครงการและตรวจสอบข้อมูล</h2>
          <p>ตรวจทะเบียนและยอดเครดิตที่พร้อมขายกับแหล่งข้อมูลต้นทางก่อนตัดสินใจ</p>
        </div>
        <div className="cl-source-actions">
          <a className="btn" {...external} href="https://tver.tgo.or.th/database/?lang=th">ฐานข้อมูล T-VER <ExternalLink /></a>
          <a className="btn" {...external} href="https://registry.tgo.or.th/">ทะเบียนเครดิต <ExternalLink /></a>
          <a className="btn" href="#/market">ราคาซื้อขายย้อนหลัง</a>
        </div>
      </section>
      <div className="cl-layout">
        <aside className="box cl-filters">
          <h2>
            <SlidersHorizontal /> เป้าหมายและตัวกรอง
          </h2>
          {offline && (
            <label>
              ปริมาณที่ปล่อย (tCO₂e)
              <input
                type="number"
                min="0"
                step="any"
                value={sampleTotal}
                onChange={(e) => {
                  edit(e.target.value)
                  update({ target: e.target.value })
                }}
              />
            </label>
          )}
          <label>
            ปริมาณที่ต้องการชดเชย (tCO₂e)
            <input
              inputMode="decimal"
              value={plan.target}
              onChange={(e) => update({ target: e.target.value })}
            />
          </label>
          <div className="cl-percent">
            {[25, 50, 100].map((n) => (
              <button
                key={n}
                disabled={!canMatch}
                aria-pressed={plan.target === stamp((amount * n) / 100)}
                onClick={() => update({ target: stamp((amount * n) / 100) })}
              >
                {n}%
              </button>
            ))}
          </div>
          <small>
            {result && result.need > result.target
              ? 'เมื่อปัดขึ้นเป็นเครดิตเต็มหน่วย จะเกินเป้าหมาย ' +
                num(Number((result.need - result.target).toFixed(12))) +
                ' tCO₂e'
              : '1 เครดิตเท่ากับ 1 tCO₂e แผนนี้ใช้เครดิตเต็มหน่วย'}
          </small>
          <label>
            ประเภทโครงการ
            <select
              value={opts.type}
              onChange={(e) => {
                update({ type: e.target.value })
                show('match')
                search('')
              }}
            >
              <option value="">ทุกประเภท</option>
              {types(data.map((p) => p.type)).map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <label>
            จังหวัดที่ตั้งโครงการ
            <select
              value={opts.province}
              onChange={(e) => {
                update({ province: e.target.value })
                show('match')
                search('')
              }}
            >
              <option value="">ทุกจังหวัด</option>
              {types(data.flatMap((p) => p.provinces)).map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <details className="cl-advanced" open={opts.budget || opts.vintage ? true : undefined}>
            <summary>ตัวกรองเพิ่มเติม (งบประมาณ / ปีเครดิต)</summary>
            <div className="cl-pair">
            <label>
              งบประมาณ (บาท)
              <input
                inputMode="decimal"
                placeholder="ไม่จำกัด"
                value={opts.budget}
                onChange={(e) => update({ budget: e.target.value })}
              />
            </label>
            <label>
              ปีเครดิต (ค.ศ.)
              <input
                placeholder="ทุกปี"
                inputMode="numeric"
                maxLength={4}
                value={opts.vintage}
                onChange={(e) => update({ vintage: e.target.value })}
              />
            </label>
          </div>
            <small>ใช้กรองเฉพาะข้อเสนอที่ผู้ขายยืนยันแล้ว</small>
          </details>
          <button
            onClick={() => {
              update({ type: '', province: '', budget: '', vintage: '', target: stamp(amount) })
              show('match')
              search('')
            }}
          >
            ล้างเงื่อนไข
          </button>
          {error && <div role="alert">{error}</div>}
          {!canMatch && <div className="warn">เริ่มวางแผนได้เมื่อรายงานมียอดปล่อยมากกว่า 0</div>}
          {r.s.issues.length > 0 && <small>ยังมีรายการที่ต้องตรวจสอบ ควรตรวจยอดในรายงานอีกครั้งก่อนใช้แผน</small>}
          <div className="cl-save">
            <h3>บันทึกโครงการที่สนใจ</h3>
            <label>
              วัตถุประสงค์ของแผน
              <input
                maxLength={160}
                value={plan.purpose}
                onChange={(e) => update({ purpose: e.target.value })}
              />
            </label>
            <div className="cl-picked-summary" aria-live="polite">
              <strong>{plan.picks.length} โครงการที่เลือก</strong>
              <button type="button" onClick={() => { show('saved'); search(''); document.getElementById('cl-project-list')?.scrollIntoView({block:'start',behavior:'smooth'}) }}>ดูรายการที่เลือก</button>
            </div>
            <small>การบันทึกแผนไม่ใช่การสั่งซื้อเครดิต</small>
            {plan.rev && plan.rev !== r.rev && <p className="warn">แผนนี้อ้างอิงรายงานฉบับก่อน กรุณาตรวจสอบเป้าหมายอีกครั้ง</p>}
            <button className="primary" disabled={readOnly || busy || !result || !plan.purpose.trim()} onClick={save}>
              {readOnly ? 'ดูแผนได้อย่างเดียว' : offline ? 'ดาวน์โหลดแผนติดต่อ' : 'บันทึกแผน'}
            </button>
            {message && <div role="status">{message}</div>}
            {!offline && <a href={'#/report/' + r.id}>กลับไปดูผลการประเมิน</a>}
          </div>
        </aside>
        <section className="cl-results">
          <div className="box cl-toolbar" id="cl-project-list">
            <div className="cl-tabs">
              {[
                ['match', 'ตรงเงื่อนไข', result?.candidates.length ?? '–'],
                ['all', 'ทั้งหมด', data.length],
                ['saved', 'ที่เลือก', plan.picks.length],
              ].map(([id, title, n]) => (
                <button
                  key={id}
                  aria-pressed={tab === id}
                  onClick={() => {
                    show(String(id))
                    search('')
                  }}
                >
                  {title} {n}
                </button>
              ))}
            </div>
            <label className="inputicon">
              <Search />
              <input
                aria-label="ค้นหาโครงการ"
                type="search"
                placeholder="ชื่อ จังหวัด หรือเลขทะเบียน"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </label>
          </div>
          <div className="box cl-panel" aria-live="polite">
            <div className="cl-title">
              <h2>ผลการจับคู่</h2>
              <small>ยอดตามใบรับรองอาจต่างจากยอดที่ยังขายได้</small>
            </div>
            {result ? (
              <>
                {result.combined ? (
                  <Distribution result={result.combined} />
                ) : (
                  <>
                    <h3>
                      {result.candidates.length
                        ? 'พบ ' + result.candidates.length + ' โครงการที่มีใบรับรองและตรงตามเงื่อนไข'
                        : 'ไม่พบโครงการที่ตรงตามเงื่อนไข'}
                    </h3>
                    <p>
                      {result.candidates.length
                        ? 'ยังไม่มีผู้ขายยืนยันข้อเสนอที่ตรงกับเงื่อนไขนี้ ลองสอบถามราคาและยอดคงเหลือจากผู้ขายโดยตรง'
                        : 'ลองเปลี่ยนประเภทโครงการหรือจังหวัด หรือดูโครงการอื่นในทะเบียนของ อบก.'}
                    </p>
                  </>
                )}
                <Simulation result={result} />
              </>
            ) : (
              <p>{error || (!canMatch ? 'เลือกแท็บ “ทั้งหมด” เพื่อสำรวจโครงการก่อนวางแผน' : 'กำลังค้นหาโครงการ…')}</p>
            )}
          </div>
          <small>
            {tab === 'match' && !result?.hasOffer
              ? 'แสดงโครงการในจังหวัดของคุณก่อน โดยเรียงจากวันที่รับรองล่าสุด'
              : tab === 'match'
                ? 'แสดงโครงการที่มีเครดิตรองรับเป้าหมายได้มากที่สุดก่อน จากนั้นดูค่าใช้จ่าย ที่ตั้ง และวันที่รับรอง'
                : tab === 'all'
                  ? 'รวมโครงการที่ยังรอตรวจหลักฐานและโครงการที่สิ้นสุดแล้ว'
                  : 'โครงการที่คุณกดสนใจไว้ อาจรวมโครงการที่ไม่ตรงกับเงื่อนไขปัจจุบัน'}
          </small>
          <div className="cl-list-caption" aria-live="polite">
            <h2>รายการโครงการ</h2><span>{rows.length} โครงการ{query.trim() ? ' ที่ตรงกับการค้นหา' : ''}</span>
          </div>
          {!rows.length && (
            <div className="cl-blank">
              {tab === 'saved' ? 'กด “เลือกโครงการ” ที่รายการเพื่อเก็บไว้เปรียบเทียบ' : 'ไม่พบโครงการในรายการนี้'}
            </div>
          )}
          {rows.map((p) => {
            const v = latestProof(p),
              choice = plan.picks.includes(p.id),
              rec = result?.candidates.find((c) => c.id === p.id)
            const Icon = p.type === 'พลังงานแสงอาทิตย์' ? Sun : p.type === 'ป่าไม้' ? Trees : Leaf
            return (
              <article key={p.id} className="box cl-card">
                <div className="cl-head">
                  <span className="cl-mark">
                    <Icon />
                  </span>
                  <div>
                    <small>
                      ทะเบียน {p.reg} · {p.type} · {p.provinces.join(' / ')}
                    </small>
                    <h3>
                      <a {...external} href={p.url}>
                        {p.title} <ExternalLink />
                      </a>
                    </h3>
                  </div>
                  <button className={choice ? 'cl-selected' : ''} aria-pressed={choice} onClick={() => select(p)}>
                    {choice ? <Check /> : <Bookmark />}
                    {choice ? 'เลือกแล้ว' : 'เลือกโครงการ'}
                  </button>
                </div>
                {v ? (
                  <>
                    <div className="cl-cert">
                      <span>
                        <FileCheck2 /> รับรองเมื่อ {shortDate(v.approved)}
                      </span>
                      <strong>{num(v.certified!)} tCO₂e ที่เคยรับรอง</strong>
                      <a {...external} href={v.proof!}>
                        ใบรับรอง <ExternalLink />
                      </a>
                    </div>
                    {rec && result && (
                      <small>
                        เป้าหมาย {num(result.need)} เครดิต คิดเป็น {usedShare(result.need, v.certified!)}{' '}
                        ของปริมาณที่รับรองรอบนี้
                      </small>
                    )}
                    <p>
                      {rec?.local ? 'อยู่จังหวัดเดียวกับสถานประกอบการ · ' : ''}
                      {rec?.quoted
                        ? 'เสนอขาย ' + num(rec.available!) + ' เครดิต'
                        : rec
                          ? 'สอบถามจำนวนที่เหลือและราคากับผู้ขาย'
                          : 'ดูรายละเอียดในประวัติการรับรอง'}
                    </p>
                    {rec?.single && <Distribution result={rec.single} />}
                  </>
                ) : (
                  <small>
                    {p.rounds.length
                      ? 'มีประวัติการรับรอง แต่ยังต้องตรวจยอดในใบรับรอง'
                      : 'ขึ้นทะเบียนแล้ว แต่ยังไม่พบประวัติการรับรองในระบบ'}{' '}
                    · {p.state}
                  </small>
                )}
                <Sources p={p} />
                {rec && result && <RequestNote p={p} need={result.need} vintage={opts.vintage} />}
              </article>
            )
          })}
          <div className="box cl-meta">
            <h3>
              <Database /> ที่มาของข้อมูล
            </h3>
            <p>
              ในระบบมี {data.length} โครงการ มีประวัติการรับรอง {data.filter((p) => p.rounds.length).length} โครงการ
              ในจำนวนนี้มี {verified} โครงการที่ยังดำเนินการอยู่และมีใบรับรองระบุปริมาณ
            </p>
            <p>
              ใบรับรองแสดงยอดที่เคยออกให้โครงการ ก่อนซื้อควรตรวจสอบยอดคงเหลือ สิทธิของผู้ขาย และเงื่อนไขการขาย
              เมื่อคุณบันทึกแผน ระบบจะไม่จอง ซื้อ หรือยกเลิกเครดิตให้
            </p>
            <div>
              <a href="#/market" target="_blank" rel="noreferrer">ดูราคาซื้อขายย้อนหลัง ↗</a>
              <a {...external} href="https://tver.tgo.or.th/database/?lang=th">
                โครงการ T-VER ↗
              </a>{' '}
              ·{' '}
              <a {...external} href="https://registry.tgo.or.th/">
                ทะเบียนคาร์บอนเครดิต ↗
              </a>{' '}
              ·{' '}
              <a {...external} href="https://showroom.tgo.or.th/showroom">
                ตลาดคาร์บอนเครดิต อบก. ↗
              </a>
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
