import { useMemo } from 'react'
import { useStore } from './store'
import { calcInvoice, type InvoiceCalc } from './billing'
import { todayStr } from './format'
import type { Invoice, Room } from './types'

export function useInvoiceCalcs(): Map<string, InvoiceCalc> {
  const invoices = useStore((s) => s.invoices)
  const payments = useStore((s) => s.payments)
  return useMemo(() => {
    const today = todayStr()
    return new Map(invoices.map((inv) => [inv.id, calcInvoice(inv, payments, today)]))
  }, [invoices, payments])
}

export const latestPeriod = (invoices: Invoice[]) =>
  invoices.filter((i) => !i.voided).reduce<string | undefined>((m, i) => (!m || i.period > m ? i.period : m), undefined)

export type RoomTone = 'paid' | 'partial' | 'overdue' | 'unpaid' | 'vacant' | 'repair' | 'nobill'
export const ROOM_TONE_LABEL: Record<RoomTone, string> = {
  paid: 'จ่ายครบ',
  partial: 'จ่ายบางส่วน',
  overdue: 'ค้างเกินกำหนด',
  unpaid: 'รอชำระ',
  vacant: 'ว่าง',
  repair: 'ปิดซ่อม',
  nobill: 'ยังไม่มีบิล',
}

export interface RoomState {
  tone: RoomTone
  owed: number
  latest?: Invoice
}

export function roomState(room: Room, invoices: Invoice[], calcs: Map<string, InvoiceCalc>): RoomState {
  if (room.status === 'vacant') return { tone: 'vacant', owed: 0 }
  if (room.status === 'maintenance') return { tone: 'repair', owed: 0 }
  const mine = invoices.filter((i) => i.roomId === room.id && i.tenantId === room.tenantId && !i.voided)
  if (!mine.length) return { tone: 'nobill', owed: 0 }
  const latest = mine.reduce((a, b) => (b.period > a.period ? b : a))
  let owed = 0
  let overdue = false
  for (const i of mine) {
    const c = calcs.get(i.id)!
    owed += c.balance
    if (c.overdueDays > 0) overdue = true
  }
  const lc = calcs.get(latest.id)!
  const tone: RoomTone = overdue ? 'overdue' : lc.status === 'partial' ? 'partial' : owed > 0 ? 'unpaid' : 'paid'
  return { tone, owed, latest }
}
