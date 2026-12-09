import { useMemo, useState, type ReactNode } from 'react'
import { useStore } from '../lib/store'
import { roomState, useInvoiceCalcs } from '../lib/hooks'
import { useUi, useViewPeriod } from '../lib/ui'
import { baht, num, periodLabel, thDate } from '../lib/format'
import { href, navigate } from '../lib/router'
import { Badge, Button, Card, LinkButton, PageHeader } from '../components/ui'
import { Icon, type IconName } from '../components/icons'
import { FloorPlan, RoomSummary } from '../components/RoomBoard'
import { PaymentDialog } from '../components/PaymentDialog'
import { RoomDialog } from './Rooms'

export function Dashboard() {
  const rooms = useStore((s) => s.rooms)
  const invoices = useStore((s) => s.invoices)
  const pendingSlips = useStore((s) => s.slips.filter((x) => x.status === 'pending').length)
  const calcs = useInvoiceCalcs()
  const period = useViewPeriod('bills')
  const setPeriod = useUi((s) => s.setPeriod)
  const [payFor, setPayFor] = useState<string | null>(null)
  const [peek, setPeek] = useState<string | null>(null)
  const [editing, setEditing] = useState<string | null>(null)

  const stats = useMemo(() => {
    const live = invoices.filter((i) => !i.voided)
    const sumFor = (p: string) => {
      const list = live.filter((i) => i.period === p)
      const billed = list.reduce((s, i) => s + calcs.get(i.id)!.total, 0)
      const paid = list.reduce((s, i) => s + Math.min(calcs.get(i.id)!.paid, calcs.get(i.id)!.total), 0)
      return { billed, paid, count: list.length, pct: billed ? Math.round((paid / billed) * 100) : 0 }
    }
    const number = (roomId: string) => rooms.find((r) => r.id === roomId)?.number ?? ''
    // every bill still owed up to the chosen round, the one due first on top
    const open = live
      .filter((i) => i.period <= period)
      .map((inv) => ({ inv, c: calcs.get(inv.id)! }))
      .filter((x) => x.c.balance > 0)
      .sort((a, b) => a.inv.dueDate.localeCompare(b.inv.dueDate) || b.c.balance - a.c.balance || number(a.inv.roomId).localeCompare(number(b.inv.roomId), undefined, { numeric: true }))
    const billedPeriods = [...new Set(live.map((i) => i.period))].sort().slice(-3).reverse()
    return {
      cur: sumFor(period),
      history: billedPeriods.map((p) => ({ p, ...sumFor(p) })),
      open,
      owed: open.reduce((s, x) => s + x.c.balance, 0),
      dueRooms: new Set(open.map((x) => x.inv.roomId)).size,
      number,
    }
  }, [invoices, calcs, period, rooms])

  const states = useMemo(() => new Map(rooms.map((r) => [r.id, roomState(r, invoices, calcs, period)])), [rooms, invoices, calcs, period])
  const occupied = rooms.filter((r) => r.status === 'occupied').length

  return (
    <>
      <PageHeader
        title="ภาพรวมหอพัก"
        sub={`รอบบิล${periodLabel(period)} · ${stats.dueRooms ? `มี ${stats.dueRooms} ห้องที่ต้องติดตาม` : 'ไม่มีห้องค้างชำระ'}`}
        actions={
          <>
            <LinkButton href={href('meters')} icon={<Icon name="meter" />}>
              จดมิเตอร์
            </LinkButton>
            <LinkButton href={href('invoices')} variant="primary" icon={<Icon name="bill" />}>
              ใบแจ้งหนี้
            </LinkButton>
          </>
        }
      />

      <section className="metrics" aria-label="ตัวเลขสำคัญ">
        <Metric label="ยอดเรียกเก็บ" icon="bill" value={baht(stats.cur.billed)} meta={`${stats.cur.count} ใบแจ้งหนี้`} />
        <Metric
          label="เก็บได้แล้ว"
          icon="wallet"
          style="good"
          value={baht(stats.cur.paid)}
          meta={
            <>
              <Progress pct={stats.cur.pct} className="good" />
              <b>{stats.cur.pct}%</b>
            </>
          }
        />
        <Metric label="ยอดค้างสะสม" icon="alert" style={stats.owed > 0 ? 'late' : undefined} value={baht(stats.owed)} meta={`${stats.open.length} บิล · ${stats.dueRooms} ห้อง`} />
        <Metric
          label="ห้องที่มีผู้เช่า"
          icon="room"
          style="blue"
          value={
            <>
              {occupied}
              <small> / {rooms.length} ห้อง</small>
            </>
          }
          meta={`อัตราเข้าพัก ${Math.round((occupied / Math.max(1, rooms.length)) * 100)}%`}
        />
      </section>

      <div className="overview">
        <Card
          title="ผังห้องพัก"
          sub="เลือกห้องเพื่อดูรายละเอียดและยอดค้าง"
          action={
            <LinkButton href={href('rooms')} size="sm">
              จัดการห้อง
            </LinkButton>
          }
        >
          <FloorPlan rooms={rooms} states={states} onPick={setPeek} />
        </Card>

        <Card title="ต้องติดตาม" sub="แสดงบิลที่ครบกำหนดก่อน" action={<Badge tone={stats.open.length ? 'bad' : 'good'}>{stats.open.length} บิล</Badge>}>
          {pendingSlips > 0 && (
            <a href={href('slips')} className="slip-alert">
              <span>{pendingSlips}</span>
              <span className="flex-1">สลิปรอตรวจ กดดูแล้วรับเงินได้เลย</span>
              <Icon name="chevron" className="-rotate-90" />
            </a>
          )}
          {stats.open.length ? (
            <>
              <ul className="follow-list">
                {stats.open.slice(0, 4).map(({ inv, c }) => (
                  <li key={inv.id}>
                    <div className="follow-info">
                      <a className="follow-name" href={href(`invoice/${inv.id}`)}>
                        ห้อง {stats.number(inv.roomId)}
                      </a>
                      <small>
                        {periodLabel(inv.period, true)} · {c.overdueDays > 0 ? <b>เกิน {c.overdueDays} วัน</b> : `ครบกำหนด ${thDate(inv.dueDate)}`}
                      </small>
                    </div>
                    <span className="follow-amount">{baht(c.balance)}</span>
                    <Button size="sm" variant="ghost" onClick={() => setPayFor(inv.id)}>
                      รับชำระ
                    </Button>
                  </li>
                ))}
              </ul>
              <div className="follow-footer">
                <Button size="sm" onClick={() => navigate('invoices/unpaid')}>
                  ดูบิลค้างทั้งหมด {stats.open.length} รายการ
                </Button>
              </div>
            </>
          ) : (
            <div className="empty">ไม่มีบิลค้างชำระในรอบนี้</div>
          )}
        </Card>
      </div>

      <Card title="ยอดเก็บเงินรายเดือน" sub="ยอดที่ได้รับเทียบกับยอดเรียกเก็บ">
        {stats.history.length ? (
          <div className="trend">
            {stats.history.map((h) => (
              <button
                key={h.p}
                type="button"
                className="trend-row"
                aria-pressed={h.p === period}
                aria-label={`${periodLabel(h.p)} เก็บได้ ${baht(h.paid)} จาก ${baht(h.billed)}`}
                onClick={() => setPeriod(h.p)}
              >
                <span className="period">{periodLabel(h.p, true)}</span>
                <Progress pct={h.pct} className={`bar ${h.pct >= 100 ? 'good' : ''}`} />
                <span className="trend-value">
                  <b>{baht(h.paid)}</b> / {num(h.billed)}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <div className="empty">ยังไม่มีใบแจ้งหนี้</div>
        )}
      </Card>

      <RoomSummary
        roomId={peek}
        period={period}
        onClose={() => setPeek(null)}
        onPay={(id) => {
          setPeek(null)
          setPayFor(id)
        }}
        onEdit={(id) => {
          setPeek(null)
          setEditing(id)
        }}
      />
      <RoomDialog roomId={editing} onClose={() => setEditing(null)} />
      <PaymentDialog invoiceId={payFor} onClose={() => setPayFor(null)} />
    </>
  )
}

function Metric({ label, icon, value, meta, style }: { label: string; icon: IconName; value: ReactNode; meta: ReactNode; style?: 'good' | 'late' | 'blue' }) {
  return (
    <article className={`metric ${style === 'late' ? 'alert' : ''}`}>
      <div className="metric-line">
        <h2 className="metric-label">{label}</h2>
        <span className={`metric-icon ${style ?? ''}`}>
          <Icon name={icon} />
        </span>
      </div>
      <p className="metric-number">{value}</p>
      <div className="metric-meta">{meta}</div>
    </article>
  )
}

export function Progress({ pct, className = '' }: { pct: number; className?: string }) {
  const v = Math.max(0, Math.min(100, pct))
  return (
    <span className={`progress ${className}`} role="progressbar" aria-label="สัดส่วนยอดที่เก็บได้" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100}>
      <i style={{ width: `${v}%` }} />
    </span>
  )
}
