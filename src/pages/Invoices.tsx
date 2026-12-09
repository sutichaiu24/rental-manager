import { useEffect, useMemo, useState } from 'react'
import { TriangleAlert } from 'lucide-react'
import { useStore, useToast } from '../lib/store'
import { useInvoiceCalcs } from '../lib/hooks'
import { useUi, useViewPeriod } from '../lib/ui'
import { buildItems, statusInfo, sumAmounts, type InvoiceCalc } from '../lib/billing'
import { addMonths, baht, num, periodLabel, periodOf, thDate, todayStr } from '../lib/format'
import { href, navigate } from '../lib/router'
import type { Invoice } from '../lib/types'
import { Badge, Button, Chips, LinkButton, Modal, PageHeader, SearchBox, SelectBox, inputCls } from '../components/ui'
import { Icon } from '../components/icons'
import { PaymentDialog } from '../components/PaymentDialog'
import { SendLineDialog } from '../components/SendLineDialog'

type Filter = 'all' | 'open' | 'overdue' | 'partial' | 'paid' | 'void'
const FILTERS: { id: Filter; label: string; test: (c: InvoiceCalc) => boolean }[] = [
  { id: 'all', label: 'ทั้งหมด', test: (c) => c.status !== 'void' },
  { id: 'open', label: 'ค้างชำระ', test: (c) => c.balance > 0 },
  { id: 'overdue', label: 'เกินกำหนด', test: (c) => c.balance > 0 && c.overdueDays > 0 },
  { id: 'partial', label: 'ชำระบางส่วน', test: (c) => c.status === 'partial' },
  { id: 'paid', label: 'ชำระแล้ว', test: (c) => c.status === 'paid' },
  { id: 'void', label: 'ยกเลิก', test: (c) => c.status === 'void' },
]
const CHIP_OPTIONS = FILTERS.map((f) => [f.id, f.label] as const)

export function Invoices({ generatePeriod, preset }: { generatePeriod?: string; preset?: 'unpaid' }) {
  const invoices = useStore((s) => s.invoices)
  const rooms = useStore((s) => s.rooms)
  const tenants = useStore((s) => s.tenants)
  const calcs = useInvoiceCalcs()
  const period = useViewPeriod('bills')
  const setPeriod = useUi((s) => s.setPeriod)
  // "unpaid" comes from the dashboard: every bill still owed, all rounds up to the chosen one
  const [scope, setScope] = useState<'current' | 'all'>(preset === 'unpaid' ? 'all' : 'current')
  const [filter, setFilter] = useState<Filter>(preset === 'unpaid' ? 'open' : 'all')
  const [q, setQ] = useState('')
  const [gen, setGen] = useState<string | null>(generatePeriod ?? null)
  const [lineOpen, setLineOpen] = useState(false)
  const [payFor, setPayFor] = useState<string | null>(null)
  useEffect(() => {
    if (generatePeriod) setGen(generatePeriod)
  }, [generatePeriod])

  const roomOf = (id: string) => rooms.find((r) => r.id === id)
  const tenantOf = (id: string) => tenants.find((t) => t.id === id)

  const list = useMemo(() => {
    const f = FILTERS.find((x) => x.id === filter)!
    const needle = q.trim().toLowerCase()
    const roomNo = (i: Invoice) => roomOf(i.roomId)?.number ?? ''
    return invoices
      .filter((i) => (scope === 'all' ? i.period <= period : i.period === period))
      .filter((i) => f.test(calcs.get(i.id)!))
      .filter((i) => !needle || [roomNo(i), tenantOf(i.tenantId)?.name, i.no].some((s) => s?.toLowerCase().includes(needle)))
      .sort((a, b) => {
        const ca = calcs.get(a.id)!
        const cb = calcs.get(b.id)!
        return Number(ca.balance <= 0) - Number(cb.balance <= 0) || a.dueDate.localeCompare(b.dueDate) || roomNo(a).localeCompare(roomNo(b), undefined, { numeric: true })
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoices, calcs, period, scope, filter, q, rooms, tenants])

  const billed = invoices.filter((i) => i.period === period && !i.voided).reduce((s, i) => s + calcs.get(i.id)!.total, 0)
  const totals = list.reduce(
    (t, i) => {
      const c = calcs.get(i.id)!
      return { total: t.total + c.total, paid: t.paid + c.paid, balance: t.balance + c.balance }
    },
    { total: 0, paid: 0, balance: 0 },
  )

  return (
    <>
      <PageHeader
        title="ใบแจ้งหนี้"
        sub={scope === 'all' ? `บิลสะสมถึงรอบ${periodLabel(period)}` : `รอบ${periodLabel(period)} · เรียกเก็บ ${baht(billed)}`}
        actions={
          <>
            <Button icon={<Icon name="chat" />} onClick={() => setLineOpen(true)}>
              ส่งทาง LINE
            </Button>
            <Button variant="primary" icon={<Icon name="bill" />} onClick={() => setGen(nextPeriodToBill(invoices))}>
              ออกบิลจากมิเตอร์
            </Button>
          </>
        }
      />

      <section className="panel" aria-label="รายการใบแจ้งหนี้">
        <div className="toolbar">
          <Chips label="กรองสถานะบิล" value={filter} onChange={setFilter} options={CHIP_OPTIONS} />
          <div className="button-row">
            <SelectBox label="ขอบเขตรอบบิล" value={scope} onChange={(v) => setScope(v as 'current' | 'all')}>
              <option value="current">รอบที่เลือก</option>
              <option value="all">ทุกเดือนถึงรอบนี้</option>
            </SelectBox>
            <SearchBox value={q} onChange={setQ} placeholder="ค้นหาเลขห้องหรือผู้เช่า" />
          </div>
        </div>
        <div className="table-scroll" role="region" aria-label="ตารางใบแจ้งหนี้" tabIndex={0}>
          <table className="tbl">
            <thead>
              <tr>
                <th scope="col">ห้อง</th>
                <th scope="col">ผู้เช่า</th>
                <th scope="col">รอบบิล</th>
                <th scope="col">ครบกำหนด</th>
                <th scope="col" className="text-right">
                  ยอดเรียกเก็บ
                </th>
                <th scope="col" className="text-right">
                  คงค้าง
                </th>
                <th scope="col">สถานะ</th>
                <th scope="col">จัดการ</th>
              </tr>
            </thead>
            <tbody>
              {list.length ? (
                list.map((i) => {
                  const c = calcs.get(i.id)!
                  const st = statusInfo(c)
                  return (
                    <tr key={i.id}>
                      <td>
                        <a href={href(`invoice/${i.id}`)} className="font-bold hover:text-brand-deep">
                          {roomOf(i.roomId)?.number}
                        </a>
                        <div className="text-[.75rem] whitespace-nowrap text-muted">{i.no}</div>
                      </td>
                      <td className="max-w-[190px] truncate">{tenantOf(i.tenantId)?.name}</td>
                      <td className="whitespace-nowrap">{periodLabel(i.period, true)}</td>
                      <td className="whitespace-nowrap">{thDate(i.dueDate)}</td>
                      <td className="num text-right">{baht(c.total)}</td>
                      <td className={`num text-right font-semibold ${c.balance <= 0 ? 'text-muted' : c.overdueDays > 0 ? 'text-bad' : ''}`}>{c.balance > 0 ? baht(c.balance) : '—'}</td>
                      <td>
                        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                          <Badge tone={st.tone}>{st.label}</Badge>
                          {c.overdueDays > 0 && <span className="text-[.75rem] whitespace-nowrap text-bad">{c.overdueDays} วัน</span>}
                          {c.waivedTotal > 0 && <span className="text-[.75rem] whitespace-nowrap text-good">ยกเว้น {num(c.waivedTotal)}</span>}
                        </div>
                      </td>
                      <td>
                        <div className="flex gap-1.5">
                          <LinkButton size="sm" href={href(`invoice/${i.id}`)}>
                            ดูบิล
                          </LinkButton>
                          {c.balance > 0 && (
                            <Button size="sm" variant="ghost" onClick={() => setPayFor(i.id)}>
                              รับชำระ
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })
              ) : (
                <tr>
                  <td colSpan={8} className="empty">
                    ไม่พบรายการที่ตรงกับตัวกรอง
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {list.length > 0 && (
          <div className="summary-line border-t border-line-soft">
            <p>
              <strong>{list.length} ใบ</strong> · ยอดรวม <strong className="num">{baht(totals.total)}</strong> · ชำระแล้ว <strong className="num text-good">{baht(totals.paid)}</strong> · ค้าง{' '}
              <strong className="num text-bad">{baht(totals.balance)}</strong>
            </p>
          </div>
        )}
      </section>

      <GenerateDialog
        period={gen}
        onClose={() => {
          setGen(null)
          if (generatePeriod) navigate('invoices')
        }}
        onDone={(p) => {
          setPeriod(p)
          setScope('current')
          setFilter('all')
        }}
      />
      <SendLineDialog open={lineOpen} onClose={() => setLineOpen(false)} />
      <PaymentDialog invoiceId={payFor} onClose={() => setPayFor(null)} />
    </>
  )
}

/** first month after the latest billed one, but not beyond the current month */
function nextPeriodToBill(invoices: Invoice[]): string {
  const cur = periodOf(todayStr())
  const last = invoices.filter((i) => !i.voided).reduce((m, i) => (i.period > m ? i.period : m), '')
  if (!last) return cur
  const next = addMonths(last, 1)
  return next > cur ? cur : next
}

function GenerateDialog({ period, onClose, onDone }: { period: string | null; onClose: () => void; onDone: (p: string) => void }) {
  const st = useStore()
  const toast = useToast((s) => s.show)
  const [p, setP] = useState(period ?? '')
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [viaLine, setViaLine] = useState(true)
  useEffect(() => {
    if (period) setP(period)
  }, [period])

  const rows = useMemo(() => {
    if (!p) return []
    return st.rooms
      .filter((r) => r.status === 'occupied' && r.tenantId)
      .sort((a, b) => a.number.localeCompare(b.number))
      .map((room) => {
        const prev = st.readings.find((x) => x.roomId === room.id && x.period === addMonths(p, -1))
        const curr = st.readings.find((x) => x.roomId === room.id && x.period === p)
        const exists = st.invoices.some((i) => i.roomId === room.id && i.period === p && !i.voided)
        return { room, tenant: st.tenants.find((t) => t.id === room.tenantId), ready: !!(prev && curr), exists, total: sumAmounts(buildItems(room, st.settings, prev, curr)) }
      })
  }, [p, st.rooms, st.readings, st.invoices, st.tenants, st.settings])

  useEffect(() => {
    setPicked(new Set(rows.filter((r) => r.ready && !r.exists).map((r) => r.room.id)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p, period])

  if (!period) return null
  const missing = rows.filter((r) => !r.ready && !r.exists).length
  const toggle = (id: string) =>
    setPicked((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  const options = [-2, -1, 0, 1].map((k) => addMonths(periodOf(todayStr()), k))

  return (
    <Modal
      open
      onClose={onClose}
      wide
      title="ออกใบแจ้งหนี้ประจำเดือน"
      footer={
        <>
          <label className="mr-auto flex min-h-[39px] cursor-pointer items-center gap-2 text-[.9rem]">
            <input type="checkbox" className="size-[18px] accent-[var(--brand)]" checked={viaLine} onChange={(e) => setViaLine(e.target.checked)} />
            ส่งให้ผู้เช่าทาง LINE ทันที
            <span className="text-muted">({st.tenants.filter((t) => t.active && t.line && picked.has(t.roomId)).length} ห้อง)</span>
          </label>
          <Button onClick={onClose}>ยกเลิก</Button>
          <Button
            variant="primary"
            disabled={!picked.size}
            onClick={() => {
              const n = st.generateInvoices(p, [...picked])
              let sent = 0
              if (viaLine) {
                const fresh = useStore.getState().invoices.filter((i) => i.period === p && picked.has(i.roomId) && !i.voided && !i.lineSentAt)
                sent = useStore.getState().sendBills(
                  fresh.map((i) => i.id),
                  'bill',
                )
              }
              toast(`ออกใบแจ้งหนี้ ${n} ฉบับ รอบ${periodLabel(p)}${sent ? ` ส่งทาง LINE แล้ว ${sent} ห้อง` : ''}`)
              onDone(p)
              onClose()
            }}
          >
            ออกบิล {picked.size} ห้อง
          </Button>
        </>
      }
    >
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <label htmlFor="gen-period" className="text-[.875rem] font-semibold">
          รอบบิล
        </label>
        <select id="gen-period" className={`${inputCls} w-auto`} value={p} onChange={(e) => setP(e.target.value)}>
          {options.map((o) => (
            <option key={o} value={o}>
              {periodLabel(o)}
            </option>
          ))}
        </select>
        <span className="helper">ครบกำหนดชำระวันที่ {st.settings.dueDay} ของเดือนถัดไป</span>
      </div>
      {missing > 0 && (
        <p className="mt-0 mb-3 flex gap-2 rounded-[10px] bg-warn-soft p-3 text-[.9rem] text-warn">
          <TriangleAlert size={18} className="mt-0.5 shrink-0" />
          <span>
            {missing} ห้องยังไม่ได้จดมิเตอร์รอบนี้ ถ้าเลือกออกบิลจะมีแค่ค่าเช่า ·{' '}
            <a className="font-semibold underline" href={href('meters')}>
              ไปจดมิเตอร์
            </a>
          </span>
        </p>
      )}
      <ul className="divide-y divide-line-soft rounded-[10px] border border-line">
        {rows.map((r) => (
          <li key={r.room.id}>
            <label className={`flex items-center gap-3 px-3 py-2 text-[.9rem] ${r.exists ? 'opacity-55' : 'cursor-pointer hover:bg-[#f8f6fd]'}`}>
              <input type="checkbox" className="size-[18px] accent-[var(--brand)]" disabled={r.exists} checked={picked.has(r.room.id)} onChange={() => toggle(r.room.id)} />
              <b className="w-10">{r.room.number}</b>
              <span className="min-w-0 flex-1 truncate">{r.tenant?.name}</span>
              {r.exists ? <Badge tone="muted">ออกแล้ว</Badge> : !r.ready ? <Badge tone="warn">ยังไม่จดมิเตอร์</Badge> : null}
              <span className="num w-20 text-right">{num(r.total)}</span>
            </label>
          </li>
        ))}
      </ul>
    </Modal>
  )
}
