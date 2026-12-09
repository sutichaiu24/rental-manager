import type { Room } from '../lib/types'
import { ROOM_TONE_LABEL, roomState, useInvoiceCalcs, type RoomState, type RoomTone } from '../lib/hooks'
import { useStore } from '../lib/store'
import { baht, num, periodLabel, thDate } from '../lib/format'
import { href } from '../lib/router'
import { Icon } from './icons'
import { Badge, Button, LinkButton, Modal, type Tone } from './ui'

/** The five tile colours of the floor plan */
type TileKind = 'good' | 'late' | 'pending' | 'vacant' | 'repair'
const TILE: Record<RoomTone, TileKind> = { paid: 'good', overdue: 'late', partial: 'pending', unpaid: 'pending', nobill: 'pending', vacant: 'vacant', repair: 'repair' }
const LEGEND: [TileKind, string][] = [
  ['good', 'จ่ายครบ'],
  ['late', 'เกินกำหนด'],
  ['pending', 'รอบิล / ชำระ'],
  ['vacant', 'ห้องว่าง'],
  ['repair', 'ปิดซ่อม'],
]
export const ROOM_BADGE: Record<RoomTone, Tone> = { paid: 'good', overdue: 'bad', partial: 'warn', unpaid: 'warn', nobill: 'warn', vacant: 'neutral', repair: 'neutral' }

export const byRoomNumber = (a: Room, b: Room) => a.number.localeCompare(b.number, undefined, { numeric: true })

/** Floor plan: top floor first, one tile per room, coloured by what the room owes up to the chosen round */
export function FloorPlan({ rooms, states, onPick }: { rooms: Room[]; states: Map<string, RoomState>; onPick: (roomId: string) => void }) {
  const floors = [...new Set(rooms.map((r) => r.floor))].sort((a, b) => b - a)
  const counts: Record<TileKind, number> = { good: 0, late: 0, pending: 0, vacant: 0, repair: 0 }
  for (const r of rooms) counts[TILE[states.get(r.id)!.tone]]++
  return (
    <div className="rooms-body">
      <div className="floor-list">
        {floors.map((f) => (
          <div key={f} className="floor">
            <span className="floor-label">ชั้น {f}</span>
            <div className="room-grid">
              {rooms
                .filter((r) => r.floor === f)
                .sort(byRoomNumber)
                .map((r) => (
                  <Tile key={r.id} room={r} state={states.get(r.id)!} onClick={() => onPick(r.id)} />
                ))}
            </div>
          </div>
        ))}
      </div>
      <div className="legend">
        {LEGEND.filter(([k]) => k !== 'pending' || counts.pending > 0).map(([k, label]) => (
          <span key={k} className="legend-item">
            <i className={`swatch ${k}`} />
            {label} <b>{counts[k]}</b>
          </span>
        ))}
      </div>
    </div>
  )
}

function Tile({ room, state, onClick }: { room: Room; state: RoomState; onClick: () => void }) {
  const kind = TILE[state.tone]
  const label = ROOM_TONE_LABEL[state.tone]
  const debt = state.owed > 0 ? ` · ${baht(state.owed)}` : ''
  const sub = state.owed > 0 ? num(state.owed) : kind === 'good' ? <Icon name="smile" /> : kind === 'repair' ? <Icon name="wrench" /> : kind === 'vacant' ? 'ว่าง' : 'รอบิล'
  return (
    <button type="button" className={`room ${kind}`} title={`ห้อง ${room.number} · ${label}${debt}`} aria-label={`ห้อง ${room.number} ${label}${debt}`} onClick={onClick}>
      <strong>{room.number}</strong>
      <small>{sub}</small>
    </button>
  )
}

/** Quick look at one room: who lives there, what is still owed up to the chosen round, and the way to take payment */
export function RoomSummary({
  roomId,
  period,
  onClose,
  onPay,
  onEdit,
}: {
  roomId: string | null
  period: string
  onClose: () => void
  onPay: (invoiceId: string) => void
  onEdit: (roomId: string) => void
}) {
  const room = useStore((s) => s.rooms.find((r) => r.id === roomId))
  const tenants = useStore((s) => s.tenants)
  const invoices = useStore((s) => s.invoices)
  const calcs = useInvoiceCalcs()
  if (!room) return null
  const state = roomState(room, invoices, calcs, period)
  const tenant = tenants.find((t) => t.id === room.tenantId)
  const open = invoices
    .filter((i) => i.roomId === room.id && !i.voided && i.period <= period && (calcs.get(i.id)?.balance ?? 0) > 0)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
  const owed = open.reduce((s, i) => s + calcs.get(i.id)!.balance, 0)
  return (
    <Modal open onClose={onClose} title={`ห้อง ${room.number} · ชั้น ${room.floor}`}>
      <dl className="details">
        <dt>ผู้เช่า</dt>
        <dd>{tenant?.name ?? '—'}</dd>
        <dt>สถานะ</dt>
        <dd>
          <Badge tone={ROOM_BADGE[state.tone]}>{ROOM_TONE_LABEL[state.tone]}</Badge>
        </dd>
        <dt>ค่าเช่า / เดือน</dt>
        <dd>{baht(room.rent)}</dd>
        <dt>ยอดค้างถึงรอบที่เลือก</dt>
        <dd className={owed > 0 ? 'text-bad' : ''}>{baht(owed)}</dd>
      </dl>
      {open.length > 0 && (
        <section className="mt-4">
          <h3 className="panel-title">บิลค้างชำระ</h3>
          <ul className="follow-list">
            {open.map((i) => {
              const c = calcs.get(i.id)!
              return (
                <li key={i.id}>
                  <div className="follow-info">
                    <a className="follow-name" href={href(`invoice/${i.id}`)} onClick={onClose}>
                      รอบ{periodLabel(i.period)}
                    </a>
                    <small>
                      {i.no} · {c.overdueDays > 0 ? <b>เกิน {c.overdueDays} วัน</b> : `ครบกำหนด ${thDate(i.dueDate)}`}
                    </small>
                  </div>
                  <span className="follow-amount">{baht(c.balance)}</span>
                  <Button size="sm" variant="ghost" onClick={() => onPay(i.id)}>
                    รับชำระ
                  </Button>
                </li>
              )
            })}
          </ul>
        </section>
      )}
      <div className="form-actions">
        {state.latest && !open.length && (
          <LinkButton href={href(`invoice/${state.latest.id}`)} icon={<Icon name="bill" />}>
            ดูบิลล่าสุด
          </LinkButton>
        )}
        <Button onClick={() => onEdit(room.id)}>แก้ไขข้อมูลห้อง</Button>
      </div>
    </Modal>
  )
}
