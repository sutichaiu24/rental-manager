import { useEffect, useMemo, useState } from 'react'
import { FileText, MessageCircle, Search, TriangleAlert } from 'lucide-react'
import { useStore, useToast } from '../lib/store'
import { useInvoiceCalcs } from '../lib/hooks'
import { buildItems, statusInfo, sumAmounts, type InvoiceCalc } from '../lib/billing'
import { addMonths, num, periodLabel, periodOf, thDate, todayStr } from '../lib/format'
import { href, navigate } from '../lib/router'
import type { Invoice } from '../lib/types'
import { Badge, Button, Card, Empty, Modal, PageHeader, inputCls } from '../components/ui'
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

export function Invoices({ generatePeriod }: { generatePeriod?: string }) {
  const invoices = useStore((s) => s.invoices)
  const rooms = useStore((s) => s.rooms)
  const tenants = useStore((s) => s.tenants)
  const calcs = useInvoiceCalcs()
  const periods = useMemo(() => [...new Set(invoices.map((i) => i.period))].sort().reverse(), [invoices])
  const [period, setPeriod] = useState<string>('all')
  const [filter, setFilter] = useState<Filter>('all')
  const [q, setQ] = useState('')
  const [gen, setGen] = useState<string | null>(generatePeriod ?? null)
  const [lineOpen, setLineOpen] = useState(false)
  useEffect(() => {
    if (generatePeriod) setGen(generatePeriod)
  }, [generatePeriod])

  const roomOf = (id: string) => rooms.find((r) => r.id === id)
  const tenantOf = (id: string) => tenants.find((t) => t.id === id)

  const list = useMemo(() => {
    const f = FILTERS.find((x) => x.id === filter)!
    const needle = q.trim().toLowerCase()
    return invoices
      .filter((i) => period === 'all' || i.period === period)
      .filter((i) => f.test(calcs.get(i.id)!))
      .filter((i) => !needle || [roomOf(i.roomId)?.number, tenantOf(i.tenantId)?.name, i.no].some((s) => s?.toLowerCase().includes(needle)))
      .sort((a, b) => b.period.localeCompare(a.period) || (roomOf(a.roomId)?.number ?? '').localeCompare(roomOf(b.roomId)?.number ?? ''))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoices, calcs, period, filter, q, rooms, tenants])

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
        sub="ออกบิลจากเลขมิเตอร์ รับชำระ ออกใบเสร็จ"
        actions={
          <>
            <Button icon={<MessageCircle size={18} />} onClick={() => setLineOpen(true)}>
              ส่งทาง LINE
            </Button>
            <Button variant="primary" icon={<FileText size={18} />} onClick={() => setGen(nextPeriodToBill(invoices))}>
              ออกบิลประจำเดือน
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap gap-2">
        <select id="period-filter" className={`${inputCls} w-auto`} value={period} onChange={(e) => setPeriod(e.target.value)} aria-label="รอบบิล">
          <option value="all">ทุกรอบบิล</option>
          {periods.map((p) => (
            <option key={p} value={p}>
              {periodLabel(p)}
            </option>
          ))}
        </select>
        <label className="relative min-w-[200px] flex-1">
          <Search size={18} className="absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
          <input id="invoice-search" className={`${inputCls} pl-10`} placeholder="ค้นหาห้อง ชื่อผู้เช่า เลขที่บิล" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </div>
      <div className="-mx-4 mb-4 overflow-x-auto px-4">
        <div className="flex w-max gap-1 rounded-lg bg-panel p-1">
          {FILTERS.map((f) => {
            const n = invoices.filter((i) => (period === 'all' || i.period === period) && f.test(calcs.get(i.id)!)).length
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`h-9 rounded-md px-3 text-[15px] whitespace-nowrap transition ${filter === f.id ? 'bg-bg font-medium shadow-sm' : 'text-muted hover:text-ink'}`}
              >
                {f.label} <span className="num text-muted">{n}</span>
              </button>
            )
          })}
        </div>
      </div>

      <Card>
        <div className="flex flex-wrap gap-x-6 gap-y-1 border-b border-line px-4 py-3 text-[15px]">
          <span>
            ยอดรวม <b className="num">{num(totals.total)}</b>
          </span>
          <span>
            ชำระแล้ว <b className="num text-good">{num(totals.paid)}</b>
          </span>
          <span>
            ค้าง <b className="num text-bad">{num(totals.balance)}</b>
          </span>
        </div>
        {list.length === 0 ? (
          <Empty>ไม่มีใบแจ้งหนี้ตามเงื่อนไขนี้</Empty>
        ) : (
          <>
            <table className="hidden w-full text-[15px] md:table">
              <thead>
                <tr className="border-b border-line text-left text-sm text-muted">
                  <th className="px-4 py-2 font-medium">ห้อง</th>
                  <th className="px-2 py-2 font-medium">ผู้เช่า</th>
                  <th className="px-2 py-2 font-medium">รอบบิล</th>
                  <th className="px-2 py-2 text-right font-medium">ยอดรวม</th>
                  <th className="px-2 py-2 text-right font-medium">คงค้าง</th>
                  <th className="px-2 py-2 font-medium">ครบกำหนด</th>
                  <th className="px-4 py-2 font-medium">สถานะ</th>
                </tr>
              </thead>
              <tbody>
                {list.map((i) => {
                  const c = calcs.get(i.id)!
                  const st = statusInfo(c)
                  return (
                    <tr key={i.id} className="cursor-pointer border-b border-line last:border-0 hover:bg-panel" onClick={() => navigate(`invoice/${i.id}`)}>
                      <td className="px-4 py-2.5">
                        <a href={href(`invoice/${i.id}`)} className="num font-semibold" onClick={(e) => e.stopPropagation()}>
                          {roomOf(i.roomId)?.number}
                        </a>
                        <div className="text-[13px] text-muted">{i.no}</div>
                      </td>
                      <td className="px-2 py-2.5">{tenantOf(i.tenantId)?.name}</td>
                      <td className="px-2 py-2.5 whitespace-nowrap">{periodLabel(i.period, true)}</td>
                      <td className="num px-2 py-2.5 text-right">{num(c.total)}</td>
                      <td className={`num px-2 py-2.5 text-right font-medium ${c.balance <= 0 ? 'text-muted' : c.overdueDays > 0 ? 'text-bad' : ''}`}>{c.balance > 0 ? num(c.balance) : '-'}</td>
                      <td className="px-2 py-2.5 whitespace-nowrap">{thDate(i.dueDate)}</td>
                      <td className="px-4 py-2.5">
                        <Badge tone={st.tone}>{st.label}</Badge>
                        {c.overdueDays > 0 && <span className="ml-1.5 text-[13px] text-bad">{c.overdueDays} วัน</span>}
                        {c.waivedTotal > 0 && <span className="ml-1.5 text-[13px] text-good">ยกเว้น {num(c.waivedTotal)}</span>}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            <ul className="divide-y divide-line md:hidden">
              {list.map((i) => {
                const c = calcs.get(i.id)!
                const st = statusInfo(c)
                return (
                  <li key={i.id}>
                    <a href={href(`invoice/${i.id}`)} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 px-4 py-3">
                      <span className="truncate">
                        <b className="num mr-2">{roomOf(i.roomId)?.number}</b>
                        {tenantOf(i.tenantId)?.name}
                      </span>
                      <span className={`num text-right font-semibold ${c.overdueDays > 0 ? 'text-bad' : ''}`}>{num(c.balance > 0 ? c.balance : c.total)}</span>
                      <span className="text-[13px] text-muted">
                        {periodLabel(i.period, true)} · ครบกำหนด {thDate(i.dueDate)}
                      </span>
                      <span className="text-right">
                        <Badge tone={st.tone}>{st.label}</Badge>
                      </span>
                    </a>
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </Card>

      <GenerateDialog
        period={gen}
        onClose={() => {
          setGen(null)
          if (generatePeriod) navigate('invoices')
        }}
        onDone={(p) => {
          setPeriod(p)
          setFilter('all')
        }}
      />
      <SendLineDialog open={lineOpen} onClose={() => setLineOpen(false)} />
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
  const toggle = (id: string) => setPicked((s) => {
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
          <label className="mr-auto flex h-11 cursor-pointer items-center gap-2 text-[15px]">
            <input type="checkbox" className="size-5 accent-[var(--brand)]" checked={viaLine} onChange={(e) => setViaLine(e.target.checked)} />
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
        <label htmlFor="gen-period" className="font-medium">
          รอบบิล
        </label>
        <select id="gen-period" className={`${inputCls} w-auto`} value={p} onChange={(e) => setP(e.target.value)}>
          {options.map((o) => (
            <option key={o} value={o}>
              {periodLabel(o)}
            </option>
          ))}
        </select>
        <span className="text-sm text-muted">ครบกำหนดชำระวันที่ {st.settings.dueDay} ของเดือนถัดไป</span>
      </div>
      {missing > 0 && (
        <p className="mb-3 flex gap-2 rounded-lg bg-warn/12 p-3 text-[15px] text-warn">
          <TriangleAlert size={18} className="mt-0.5 shrink-0" />
          <span>
            {missing} ห้องยังไม่ได้จดมิเตอร์รอบนี้ ถ้าเลือกออกบิลจะมีแค่ค่าเช่า ·{' '}
            <a className="font-medium underline" href={href('meters')}>
              ไปจดมิเตอร์
            </a>
          </span>
        </p>
      )}
      <ul className="divide-y divide-line rounded-lg border border-line">
        {rows.map((r) => (
          <li key={r.room.id}>
            <label className={`flex items-center gap-3 px-3 py-2 ${r.exists ? 'opacity-55' : 'cursor-pointer hover:bg-panel'}`}>
              <input type="checkbox" className="size-5 accent-[var(--brand)]" disabled={r.exists} checked={picked.has(r.room.id)} onChange={() => toggle(r.room.id)} />
              <b className="num w-10">{r.room.number}</b>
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
