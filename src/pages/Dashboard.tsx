import { useMemo, useState, type ReactNode } from 'react'
import { ArrowRight, Gauge, ReceiptText } from 'lucide-react'
import { useStore } from '../lib/store'
import { latestPeriod, roomState, useInvoiceCalcs, type RoomTone } from '../lib/hooks'
import { baht, num, periodLabel } from '../lib/format'
import { href, navigate } from '../lib/router'
import { Button, Card, LinkButton, PageHeader } from '../components/ui'
import { Legend, RoomTag } from '../components/RoomBoard'
import { PaymentDialog } from '../components/PaymentDialog'

export function Dashboard() {
  const rooms = useStore((s) => s.rooms)
  const tenants = useStore((s) => s.tenants)
  const invoices = useStore((s) => s.invoices)
  const pendingSlips = useStore((s) => s.slips.filter((x) => x.status === 'pending').length)
  const calcs = useInvoiceCalcs()
  const [payFor, setPayFor] = useState<string | null>(null)

  const period = latestPeriod(invoices)
  const stats = useMemo(() => {
    const live = invoices.filter((i) => !i.voided)
    const sumFor = (p: string) => {
      const list = live.filter((i) => i.period === p)
      const billed = list.reduce((s, i) => s + calcs.get(i.id)!.total, 0)
      const paid = list.reduce((s, i) => s + Math.min(calcs.get(i.id)!.paid, calcs.get(i.id)!.total), 0)
      return { billed, paid, count: list.length }
    }
    const periods = [...new Set(live.map((i) => i.period))].sort().slice(-4)
    const open = live
      .map((i) => ({ inv: i, c: calcs.get(i.id)! }))
      .filter((x) => x.c.balance > 0)
      .sort((a, b) => b.c.overdueDays - a.c.overdueDays || b.c.balance - a.c.balance)
    return {
      cur: period ? sumFor(period) : { billed: 0, paid: 0, count: 0 },
      history: periods.map((p) => ({ p, ...sumFor(p) })),
      open,
      owed: open.reduce((s, x) => s + x.c.balance, 0),
      overdueRooms: new Set(open.filter((x) => x.c.overdueDays > 0).map((x) => x.inv.roomId)).size,
      owingRooms: new Set(open.map((x) => x.inv.roomId)).size,
    }
  }, [invoices, calcs, period])

  const states = useMemo(() => new Map(rooms.map((r) => [r.id, roomState(r, invoices, calcs)])), [rooms, invoices, calcs])
  const counts: Partial<Record<RoomTone, number>> = {}
  states.forEach((s) => (counts[s.tone] = (counts[s.tone] ?? 0) + 1))
  const occupied = rooms.filter((r) => r.status === 'occupied').length
  const floors = [...new Set(rooms.map((r) => r.floor))].sort((a, b) => b - a)
  const pct = stats.cur.billed ? Math.round((stats.cur.paid / stats.cur.billed) * 100) : 0

  const tenantOf = (id: string) => tenants.find((t) => t.id === id)
  const roomOf = (id: string) => rooms.find((r) => r.id === id)

  return (
    <>
      <PageHeader
        title={period ? `รอบบิล${periodLabel(period)} เก็บแล้ว ${pct}%` : 'ยินดีต้อนรับ'}
        sub={
          stats.owed > 0
            ? `ค้างชำระรวม ${baht(stats.owed)} จาก ${stats.owingRooms} ห้อง · เกินกำหนด ${stats.overdueRooms} ห้อง`
            : 'ทุกห้องชำระครบแล้ว'
        }
        actions={
          <>
            <LinkButton href={href('meters')} icon={<Gauge size={18} />}>
              จดมิเตอร์
            </LinkButton>
            <LinkButton href={href('invoices')} variant="primary" icon={<ReceiptText size={18} />}>
              ใบแจ้งหนี้
            </LinkButton>
          </>
        }
      />

      <div className="mb-6 grid grid-cols-2 border-y border-line lg:grid-cols-4">
        <Stat label={`เรียกเก็บรอบ${period ? periodLabel(period, true) : ''}`} value={baht(stats.cur.billed)} note={`${stats.cur.count} ใบแจ้งหนี้`} />
        <Stat label="เก็บได้แล้ว" value={baht(stats.cur.paid)} note={<Meter pct={pct} />} />
        <Stat label="ค้างชำระทุกรอบ" value={baht(stats.owed)} note={`${stats.open.length} บิล`} tone={stats.owed > 0 ? 'text-bad' : undefined} />
        <Stat label="ห้องที่มีผู้เช่า" value={`${occupied}/${rooms.length}`} note={`เข้าพัก ${Math.round((occupied / Math.max(1, rooms.length)) * 100)}%`} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <Card title="ผังห้องพัก" action={<a href={href('rooms')} className="text-sm font-medium text-brand">จัดการห้อง</a>}>
          <div className="space-y-3 p-4">
            {floors.map((f) => (
              <div key={f} className="grid grid-cols-[36px_minmax(0,1fr)] items-start gap-2">
                <div className="pt-6 text-center text-[13px] text-muted">ชั้น {f}</div>
                <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8">
                  {rooms
                    .filter((r) => r.floor === f)
                    .sort((a, b) => a.number.localeCompare(b.number))
                    .map((r) => {
                      const st = states.get(r.id)!
                      return (
                        <RoomTag
                          key={r.id}
                          room={r}
                          state={st}
                          onClick={() => (st.latest ? navigate(`invoice/${st.latest.id}`) : navigate('rooms'))}
                        />
                      )
                    })}
                </div>
              </div>
            ))}
            <div className="pt-2">
              <Legend counts={counts} />
            </div>
          </div>
        </Card>

        <div className="flex flex-col gap-6">
          <Card title="ต้องติดตาม" action={<span className="text-sm text-muted">{stats.open.length} บิล</span>}>
            {pendingSlips > 0 && (
              <a href={href('slips')} className="flex items-center gap-3 border-b border-line bg-warn/10 px-4 py-3 text-[15px] font-medium text-warn hover:bg-warn/15">
                <span className="num grid size-7 place-items-center rounded-full bg-warn text-sm text-white">{pendingSlips}</span>
                <span className="flex-1">สลิปรอตรวจ กดดูแล้วรับเงินได้เลย</span>
                <ArrowRight size={18} />
              </a>
            )}
            <ul className="max-h-[560px] divide-y divide-line overflow-y-auto">
              {stats.open.slice(0, 12).map(({ inv, c }) => (
                <li key={inv.id} className="flex items-center gap-3 px-4 py-2.5">
                  <a href={href(`invoice/${inv.id}`)} className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <span className="num shrink-0 font-semibold">{roomOf(inv.roomId)?.number}</span>
                      <span className="truncate text-[15px]">{tenantOf(inv.tenantId)?.name}</span>
                    </div>
                    <div className="text-[13px] text-muted">
                      {periodLabel(inv.period, true)} ·{' '}
                      {c.overdueDays > 0 ? <span className="text-bad">เกิน {c.overdueDays} วัน</span> : c.status === 'partial' ? 'จ่ายบางส่วน' : 'ยังไม่ถึงกำหนด'}
                    </div>
                  </a>
                  <span className="num nowrap font-semibold">{num(c.balance)}</span>
                  <Button size="sm" onClick={() => setPayFor(inv.id)}>
                    รับชำระ
                  </Button>
                </li>
              ))}
              {!stats.open.length && <li className="px-4 py-8 text-center text-muted">ไม่มียอดค้าง</li>}
            </ul>
          </Card>
        </div>
      </div>

      <Card title="ยอดเก็บเงินรายเดือน" className="mt-6">
        <div className="grid gap-3 p-4">
          {stats.history.map((h) => {
            const p = h.billed ? (h.paid / h.billed) * 100 : 0
            return (
              <div key={h.p} className="grid grid-cols-[64px_minmax(0,1fr)_auto] items-center gap-3">
                <span className="text-sm text-muted">{periodLabel(h.p, true)}</span>
                <div className="h-3.5 overflow-hidden rounded-full bg-panel-2">
                  <div className={`h-full rounded-full ${p >= 99.5 ? 'bg-good' : 'bg-brand'}`} style={{ width: `${p}%` }} />
                </div>
                <span className="num nowrap text-sm">
                  <b className="font-semibold">{num(h.paid)}</b> <span className="text-muted">/ {num(h.billed)}</span>
                </span>
              </div>
            )
          })}
        </div>
      </Card>

      <PaymentDialog invoiceId={payFor} onClose={() => setPayFor(null)} />
    </>
  )
}

function Stat({ label, value, note, tone }: { label: string; value: string; note?: ReactNode; tone?: string }) {
  return (
    <div className="border-line px-1 py-4 odd:pr-4 even:border-l even:pl-4 lg:border-l lg:px-5 lg:first:border-l-0 lg:first:pl-0">
      <div className="text-sm text-muted">{label}</div>
      <div className={`num mt-0.5 text-[clamp(22px,2.6vw,30px)] leading-tight font-semibold ${tone ?? ''}`}>{value}</div>
      <div className="mt-1 text-[13px] text-muted">{note}</div>
    </div>
  )
}

function Meter({ pct }: { pct: number }) {
  return (
    <span className="flex items-center gap-2">
      <span className="h-2 flex-1 overflow-hidden rounded-full bg-panel-2">
        <span className="block h-full rounded-full bg-good" style={{ width: `${pct}%` }} />
      </span>
      <span className="num">{pct}%</span>
    </span>
  )
}
