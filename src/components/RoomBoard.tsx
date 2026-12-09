import { Wrench } from 'lucide-react'
import type { Room, Tenant } from '../lib/types'
import { ROOM_TONE_LABEL, type RoomState, type RoomTone } from '../lib/hooks'
import { num } from '../lib/format'

const TAG: Record<RoomTone, string> = {
  paid: 'bg-good/10 border-good/45 text-ink',
  partial: 'bg-warn/14 border-warn/55 text-ink',
  overdue: 'bg-bad border-bad text-white',
  unpaid: 'bg-bg border-line text-ink',
  nobill: 'bg-bg border-line text-ink',
  vacant: 'bg-transparent border-dashed border-line text-muted',
  repair: 'stripes bg-panel border-line text-muted',
}
const NUM: Record<RoomTone, string> = {
  paid: 'text-good',
  partial: 'text-warn',
  overdue: 'text-white',
  unpaid: 'text-ink',
  nobill: 'text-ink',
  vacant: 'text-muted',
  repair: 'text-muted',
}
export const SWATCH: Record<RoomTone, string> = {
  paid: 'bg-good/25 border-good/60',
  partial: 'bg-warn/25 border-warn/70',
  overdue: 'bg-bad border-bad',
  unpaid: 'bg-bg border-line',
  nobill: 'bg-bg border-line',
  vacant: 'border-dashed border-line',
  repair: 'stripes border-line',
}

export function RoomTag({ room, state, tenant, size = 'sm', onClick }: { room: Room; state: RoomState; tenant?: Tenant; size?: 'sm' | 'lg'; onClick?: () => void }) {
  const lg = size === 'lg'
  return (
    <button
      type="button"
      onClick={onClick}
      title={`ห้อง ${room.number} · ${ROOM_TONE_LABEL[state.tone]}`}
      className={`group relative flex flex-col items-center rounded-t-[16px] rounded-b-lg border-[1.5px] px-1.5 pt-2 text-center transition hover:-translate-y-0.5 hover:shadow-md ${lg ? 'min-h-[132px] pb-2.5' : 'min-h-[76px] pb-1.5'} ${TAG[state.tone]}`}
    >
      <span className="tag-hole" />
      <span className={`num mt-1 leading-none font-semibold ${lg ? 'text-[22px]' : 'text-[17px]'} ${NUM[state.tone]}`}>{room.number}</span>
      {lg ? (
        <>
          <span className={`mt-1.5 line-clamp-1 w-full text-[13px] ${state.tone === 'overdue' ? 'text-white/90' : 'text-muted'}`}>{room.type}</span>
          <span className="mt-1 line-clamp-1 w-full text-[14px] font-medium">{tenant?.name ?? (state.tone === 'repair' ? 'ปิดซ่อม' : 'ว่าง')}</span>
          <span className={`num mt-auto pt-1 text-[13px] ${state.tone === 'overdue' ? 'font-semibold text-white' : state.owed > 0 ? 'font-semibold text-bad' : 'text-muted'}`}>
            {state.owed > 0 ? `ค้าง ${num(state.owed)}` : room.status === 'occupied' ? ROOM_TONE_LABEL[state.tone] : `${num(room.rent)}/ด.`}
          </span>
        </>
      ) : (
        <span className={`num mt-auto text-[12px] leading-tight ${state.tone === 'overdue' ? 'text-white/95' : 'text-muted'}`}>
          {state.tone === 'repair' ? <Wrench size={13} className="inline" /> : state.owed > 0 ? num(state.owed) : state.tone === 'vacant' ? 'ว่าง' : '✓'}
        </span>
      )}
    </button>
  )
}

export function Legend({ counts }: { counts: Partial<Record<RoomTone, number>> }) {
  const order: RoomTone[] = ['paid', 'partial', 'unpaid', 'overdue', 'vacant', 'repair']
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] text-muted">
      {order
        .filter((t) => counts[t])
        .map((t) => (
          <span key={t} className="inline-flex items-center gap-1.5">
            <span className={`inline-block size-3.5 rounded border-[1.5px] ${SWATCH[t]}`} />
            {ROOM_TONE_LABEL[t]} <b className="num font-semibold text-ink">{counts[t]}</b>
          </span>
        ))}
    </div>
  )
}
