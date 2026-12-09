import { create } from 'zustand'
import { persist, createJSONStorage, type StateStorage } from 'zustand/middleware'
import type { ChatMsg, Invoice, InvoiceItem, PayMethod, Payment, Room, Settings, Slip, Tenant } from './types'
import { createDemoData, defaultSettings, type Data } from './seed'
import { applyLateFees, buildItems, calcInvoice, dueDateFor, nextNo } from './billing'
import { addMonths, num, periodOf, round2, thDateTime, todayStr, uid } from './format'
import { bankCheck, buildSlipPayload, newTransRef, parseSlipQr } from './slip'

export interface PaymentInput {
  invoiceId: string
  amount: number
  method: PayMethod
  date: string
  note?: string
  waiveItemIds?: string[]
  waiveReason?: string
  ref?: string
}

export type DemoPay = 'full' | 'partial' | 'duplicate' | 'wrong'

interface Actions {
  updateSettings: (patch: Partial<Settings>) => void
  saveRoom: (room: Room) => void
  deleteRoom: (id: string) => void
  checkIn: (roomId: string, t: Omit<Tenant, 'id' | 'roomId' | 'active'>, meter?: { water: number; elec: number }) => void
  updateTenant: (id: string, patch: Partial<Tenant>) => void
  checkOut: (roomId: string, date: string) => void
  saveReadings: (period: string, rows: { roomId: string; water: number; elec: number }[]) => void
  generateInvoices: (period: string, roomIds: string[]) => number
  saveItems: (invoiceId: string, items: InvoiceItem[], note?: string) => void
  waiveItem: (invoiceId: string, itemId: string, reason: string) => void
  unwaiveItem: (invoiceId: string, itemId: string) => void
  addPayment: (input: PaymentInput) => Payment
  deletePayment: (paymentId: string, reason: string) => void
  voidInvoice: (invoiceId: string, reason: string) => void
  syncLateFees: () => void
  resetDemo: () => void
  // LINE + slips
  linkLine: (tenantId: string) => void
  sendBills: (invoiceIds: string[], kind: 'bill' | 'reminder') => number
  receiveSlip: (input: { tenantId: string; source: Slip['source']; qrRaw: string | null; image?: string; demoRef?: string }) => Slip
  approveSlip: (slipId: string, opts?: { invoiceId?: string; amount?: number; auto?: boolean }) => void
  rejectSlip: (slipId: string, reason: string) => void
  demoTenantPays: (tenantId: string, mode: DemoPay) => Slip | null
}

export type State = Data & Actions

// localStorage can be missing or throw (private mode, sandboxed previews): never let that break the app
const safeStorage: StateStorage = {
  getItem: (k) => {
    try {
      return localStorage.getItem(k)
    } catch {
      return null
    }
  },
  setItem: (k, v) => {
    try {
      localStorage.setItem(k, v)
    } catch {
      /* ignore */
    }
  },
  removeItem: (k) => {
    try {
      localStorage.removeItem(k)
    } catch {
      /* ignore */
    }
  },
}

const now = () => new Date().toISOString()

const chatMsg = (tenantId: string, from: ChatMsg['from'], kind: ChatMsg['kind'], extra: Partial<ChatMsg> = {}): ChatMsg => ({
  id: uid(),
  tenantId,
  at: now(),
  from,
  kind,
  ...extra,
})

/** tenant's unpaid bills, oldest first */
function openInvoices(st: Data, tenantId: string) {
  const today = todayStr()
  return st.invoices
    .filter((i) => i.tenantId === tenantId && !i.voided)
    .map((inv) => ({ inv, c: calcInvoice(inv, st.payments, today) }))
    .filter((x) => x.c.balance > 0)
    .sort((a, b) => a.inv.period.localeCompare(b.inv.period))
}

/** the bill a transfer is for: one whose balance matches the amount, else the oldest unpaid */
function matchInvoice(st: Data, tenantId: string, amount?: number) {
  const open = openInvoices(st, tenantId)
  return (amount !== undefined && open.find((x) => Math.abs(x.c.balance - amount) < 0.01)) || open[0]
}

function withLog(inv: Invoice, text: string, by: string): Invoice {
  return { ...inv, history: [...inv.history, { at: now(), text, by }] }
}

function describeItemChanges(before: InvoiceItem[], after: InvoiceItem[]): string {
  const out: string[] = []
  for (const a of after) {
    const b = before.find((x) => x.id === a.id)
    if (!b) out.push(`เพิ่ม "${a.label}" ${num(a.amount)}`)
    else if (!b.waived && a.waived) out.push(`ยกเว้น "${a.label}" ${num(a.waived.original)}`)
    else if (b.waived && !a.waived) out.push(`ยกเลิกการยกเว้น "${a.label}" เก็บ ${num(a.amount)}`)
    else {
      if (b.label !== a.label) out.push(`เปลี่ยนชื่อ "${b.label}" เป็น "${a.label}"`)
      if (b.amount !== a.amount) out.push(`"${a.label}" ${num(b.amount)} → ${num(a.amount)}`)
    }
  }
  for (const b of before) if (!after.find((x) => x.id === b.id)) out.push(`ลบ "${b.label}" ${num(b.amount)}`)
  return out.join(', ')
}

export const useStore = create<State>()(
  persist(
    (set, get) => {
      const by = () => get().settings.staffName || 'แอดมิน'
      const mapInvoice = (id: string, fn: (inv: Invoice) => Invoice) =>
        set((st) => ({ invoices: st.invoices.map((i) => (i.id === id ? fn(i) : i)) }))

      return {
        ...createDemoData(todayStr()),

        updateSettings: (patch) => set((st) => ({ settings: { ...st.settings, ...patch } })),

        saveRoom: (room) =>
          set((st) => ({
            rooms: st.rooms.some((r) => r.id === room.id) ? st.rooms.map((r) => (r.id === room.id ? room : r)) : [...st.rooms, room],
          })),

        deleteRoom: (id) => set((st) => ({ rooms: st.rooms.filter((r) => r.id !== id) })),

        checkIn: (roomId, t, meter) =>
          set((st) => {
            const tenant: Tenant = { ...t, id: uid(), roomId, active: true }
            const readings = [...st.readings]
            if (meter) {
              const period = addMonths(periodOf(t.moveIn), -1)
              const i = readings.findIndex((r) => r.roomId === roomId && r.period === period)
              const rd = { roomId, period, water: meter.water, elec: meter.elec, at: now() }
              if (i >= 0) readings[i] = rd
              else readings.push(rd)
            }
            return {
              tenants: [...st.tenants, tenant],
              readings,
              rooms: st.rooms.map((r) => (r.id === roomId ? { ...r, status: 'occupied', tenantId: tenant.id } : r)),
            }
          }),

        updateTenant: (id, patch) => set((st) => ({ tenants: st.tenants.map((t) => (t.id === id ? { ...t, ...patch } : t)) })),

        checkOut: (roomId, date) =>
          set((st) => {
            const room = st.rooms.find((r) => r.id === roomId)
            return {
              tenants: st.tenants.map((t) => (t.id === room?.tenantId ? { ...t, active: false, moveOut: date } : t)),
              rooms: st.rooms.map((r) => (r.id === roomId ? { ...r, status: 'vacant', tenantId: undefined } : r)),
            }
          }),

        saveReadings: (period, rows) =>
          set((st) => {
            const readings = st.readings.filter((r) => !(r.period === period && rows.some((x) => x.roomId === r.roomId)))
            return { readings: [...readings, ...rows.map((r) => ({ ...r, period, at: now() }))] }
          }),

        generateInvoices: (period, roomIds) => {
          const st = get()
          const today = todayStr()
          let counters = st.counters
          const created: Invoice[] = []
          for (const roomId of roomIds) {
            const room = st.rooms.find((r) => r.id === roomId)
            if (!room?.tenantId) continue
            if (st.invoices.some((i) => i.roomId === roomId && i.period === period && !i.voided)) continue
            const prev = st.readings.find((r) => r.roomId === roomId && r.period === addMonths(period, -1))
            const curr = st.readings.find((r) => r.roomId === roomId && r.period === period)
            const [no, c2] = nextNo(counters, 'INV', today)
            counters = c2
            created.push({
              id: uid(),
              no,
              roomId,
              tenantId: room.tenantId,
              period,
              issueDate: today,
              dueDate: dueDateFor(period, st.settings, today),
              items: buildItems(room, st.settings, prev, curr),
              history: [{ at: now(), text: 'ออกใบแจ้งหนี้', by: by() }],
            })
          }
          set({ invoices: [...st.invoices, ...created], counters })
          return created.length
        },

        saveItems: (invoiceId, items, note) =>
          mapInvoice(invoiceId, (inv) => {
            const diff = describeItemChanges(inv.items, items)
            if (!diff) return inv
            return withLog({ ...inv, items }, `แก้ไขรายการ: ${diff}${note ? ` — ${note}` : ''}`, by())
          }),

        waiveItem: (invoiceId, itemId, reason) =>
          mapInvoice(invoiceId, (inv) => {
            const it = inv.items.find((i) => i.id === itemId)
            if (!it || it.waived) return inv
            const items = inv.items.map((i) => (i.id === itemId ? { ...i, amount: 0, waived: { reason, at: now(), original: i.amount } } : i))
            return withLog({ ...inv, items }, `ยกเว้น "${it.label}" ${num(it.amount)} บาท${reason ? ` — ${reason}` : ''}`, by())
          }),

        unwaiveItem: (invoiceId, itemId) =>
          mapInvoice(invoiceId, (inv) => {
            const it = inv.items.find((i) => i.id === itemId)
            if (!it?.waived) return inv
            const items = inv.items.map((i) => (i.id === itemId ? { ...i, amount: it.waived!.original, waived: undefined } : i))
            return withLog({ ...inv, items }, `ยกเลิกการยกเว้น "${it.label}" กลับมาเรียกเก็บ ${num(it.waived.original)} บาท`, by())
          }),

        addPayment: (input) => {
          const { waiveItemIds, waiveReason } = input
          for (const id of waiveItemIds ?? []) get().waiveItem(input.invoiceId, id, waiveReason || 'ยกเว้นตอนรับชำระ')
          const st = get()
          const [receiptNo, counters] = nextNo(st.counters, 'RC', input.date)
          const payment: Payment = {
            id: uid(),
            invoiceId: input.invoiceId,
            receiptNo,
            date: input.date,
            amount: round2(input.amount),
            method: input.method,
            note: input.note,
            at: now(),
            ref: input.ref,
          }
          const payments = [...st.payments, payment]
          const inv = st.invoices.find((i) => i.id === input.invoiceId)!
          const c = calcInvoice(inv, payments, todayStr())
          const text = `รับชำระ ${num(payment.amount)} บาท (${receiptNo})${c.balance > 0 ? ` ชำระบางส่วน คงเหลือ ${num(c.balance)} บาท` : ' ครบยอด'}`
          const tenant = st.tenants.find((t) => t.id === inv.tenantId)
          set({
            payments,
            counters,
            invoices: st.invoices.map((i) => (i.id === inv.id ? withLog(i, text, by()) : i)),
            chat: tenant?.line ? [...st.chat, chatMsg(tenant.id, 'oa', 'receipt', { invoiceId: inv.id, paymentId: payment.id })] : st.chat,
          })
          return payment
        },

        deletePayment: (paymentId, reason) => {
          const p = get().payments.find((x) => x.id === paymentId)
          if (!p) return
          set((st) => ({ payments: st.payments.filter((x) => x.id !== paymentId) }))
          mapInvoice(p.invoiceId, (inv) => withLog(inv, `ยกเลิกใบเสร็จ ${p.receiptNo} (${num(p.amount)} บาท)${reason ? ` — ${reason}` : ''}`, by()))
        },

        voidInvoice: (invoiceId, reason) =>
          mapInvoice(invoiceId, (inv) => withLog({ ...inv, voided: { reason, at: now() } }, `ยกเลิกใบแจ้งหนี้${reason ? ` — ${reason}` : ''}`, by())),

        syncLateFees: () => {
          const st = get()
          const next = applyLateFees(st.invoices, st.payments, st.settings, todayStr())
          if (next !== st.invoices) set({ invoices: next })
        },

        resetDemo: () => set({ ...createDemoData(todayStr()) }),

        linkLine: (tenantId) =>
          set((st) => {
            const t = st.tenants.find((x) => x.id === tenantId)
            if (!t || t.line) return {}
            const room = st.rooms.find((r) => r.id === t.roomId)
            return {
              tenants: st.tenants.map((x) => (x.id === tenantId ? { ...x, line: { linkedAt: now(), displayName: t.name.split(' ')[0] } } : x)),
              chat: [...st.chat, chatMsg(tenantId, 'oa', 'text', { text: `เชื่อมต่อห้อง ${room?.number ?? ''} เรียบร้อย ต่อไปบิลและใบเสร็จจะส่งมาที่แชตนี้ ชำระแล้วส่งรูปสลิปมาได้เลย` })],
            }
          }),

        sendBills: (invoiceIds, kind) => {
          const st = get()
          const at = now()
          const msgs: ChatMsg[] = []
          const invoices = st.invoices.map((inv) => {
            if (!invoiceIds.includes(inv.id)) return inv
            const t = st.tenants.find((x) => x.id === inv.tenantId)
            if (!t?.line) return inv
            msgs.push(chatMsg(t.id, 'oa', kind, { invoiceId: inv.id, at }))
            return withLog({ ...inv, lineSentAt: at }, kind === 'bill' ? 'ส่งใบแจ้งหนี้ทาง LINE' : 'ส่งข้อความเตือนค้างชำระทาง LINE', by())
          })
          set({ invoices, chat: [...st.chat, ...msgs] })
          return msgs.length
        },

        receiveSlip: ({ tenantId, source, qrRaw, image, demoRef }) => {
          const st = get()
          const at = now()
          const qr = qrRaw ? parseSlipQr(qrRaw) : null
          const dup = qr ? st.slips.find((x) => x.qr?.transRef === qr.transRef) : undefined
          const bank = bankCheck(qr, st.demoTransfers, st.settings.propertyName)
          const match = matchInvoice(st, tenantId, bank.amount)
          const slip: Slip = { id: uid(), tenantId, invoiceId: match?.inv.id, receivedAt: at, source, image, demoRef, qr, bank, amount: bank.amount, status: 'pending', duplicateOf: dup?.id }
          let reply: string | null = null
          if (dup) {
            Object.assign(slip, { status: 'rejected', decidedAt: at, rejectReason: `สลิปนี้เคยส่งมาแล้วเมื่อ ${thDateTime(dup.receivedAt)}` })
            reply = 'สลิปนี้เคยใช้แล้ว ระบบไม่รับซ้ำ หากมีข้อสงสัยติดต่อเจ้าหน้าที่'
          } else if (qr && bank.status === 'fail') {
            Object.assign(slip, { status: 'rejected', decidedAt: at, rejectReason: bank.message })
            reply = `ตรวจสลิปไม่ผ่าน: ${bank.message} กรุณาติดต่อเจ้าหน้าที่`
          }
          const viaLine = source === 'line'
          set({ slips: [...st.slips, slip], chat: viaLine ? [...st.chat, chatMsg(tenantId, 'tenant', 'slip', { slipId: slip.id, at })] : st.chat })

          const exact = match && bank.amount !== undefined && Math.abs(match.c.balance - bank.amount) < 0.01
          if (slip.status === 'pending' && st.settings.slipAutoApprove && bank.status === 'pass' && exact) {
            get().approveSlip(slip.id, { auto: true })
          } else {
            if (slip.status === 'pending') reply = 'ได้รับสลิปแล้ว เจ้าหน้าที่จะตรวจสอบและส่งใบเสร็จให้'
            if (reply && viaLine) set((s2) => ({ chat: [...s2.chat, chatMsg(tenantId, 'oa', 'text', { text: reply! })] }))
          }
          return get().slips.find((x) => x.id === slip.id)!
        },

        approveSlip: (slipId, opts = {}) => {
          const slip = get().slips.find((x) => x.id === slipId)
          if (!slip) return
          const invoiceId = opts.invoiceId ?? slip.invoiceId
          const amount = opts.amount ?? slip.amount
          if (!invoiceId || !amount) return
          const p = get().addPayment({
            invoiceId,
            amount,
            method: 'transfer',
            date: todayStr(),
            note: opts.auto ? 'ระบบตรวจสลิปแล้วรับเงินอัตโนมัติ' : 'รับจากสลิป',
            ref: slip.qr?.transRef,
          })
          set((st) => ({
            slips: st.slips.map((x) => (x.id === slipId ? { ...x, status: 'approved', invoiceId, amount, paymentId: p.id, autoApproved: !!opts.auto, decidedAt: now() } : x)),
          }))
        },

        rejectSlip: (slipId, reason) =>
          set((st) => {
            const slip = st.slips.find((x) => x.id === slipId)
            if (!slip) return {}
            return {
              slips: st.slips.map((x) => (x.id === slipId ? { ...x, status: 'rejected', rejectReason: reason, decidedAt: now() } : x)),
              chat: slip.source === 'line' ? [...st.chat, chatMsg(slip.tenantId, 'oa', 'text', { text: `ไม่สามารถรับสลิปนี้ได้: ${reason} กรุณาติดต่อเจ้าหน้าที่` })] : st.chat,
            }
          }),

        demoTenantPays: (tenantId, mode) => {
          const st = get()
          const t = st.tenants.find((x) => x.id === tenantId)
          if (!t) return null
          if (mode === 'duplicate') {
            const last = [...st.slips].reverse().find((x) => x.tenantId === tenantId && x.qr)
            const any = last ?? [...st.slips].reverse().find((x) => x.qr)
            if (!any?.qr) return null
            return get().receiveSlip({ tenantId, source: 'line', qrRaw: any.qr.raw, demoRef: any.demoRef, image: any.image })
          }
          const open = openInvoices(st, tenantId)
          if (!open.length) return null
          const bal = open[0].c.balance
          const amount = mode === 'partial' ? Math.max(500, Math.floor((bal * 0.5) / 500) * 500) : bal
          const transRef = newTransRef()
          set({
            demoTransfers: {
              ...st.demoTransfers,
              [transRef]: {
                amount,
                date: now(),
                payer: t.name,
                receiver: mode === 'wrong' ? 'บัญชีบุคคลอื่น' : st.settings.bankAccountName,
                toProperty: mode !== 'wrong',
                bankCode: '999',
              },
            },
          })
          return get().receiveSlip({ tenantId, source: 'line', qrRaw: buildSlipPayload(transRef, '999'), demoRef: transRef })
        },
      }
    },
    {
      name: 'rental-manager-demo-v1',
      version: 2,
      storage: createJSONStorage(() => safeStorage),
      // v1 had no LINE/slip data: keep what people already did, add the new parts
      migrate: (persisted, version) => {
        const st = persisted as Partial<Data>
        if (version < 2) {
          return {
            ...st,
            settings: { ...defaultSettings(), ...st.settings },
            tenants: (st.tenants ?? []).map((t) => (t.lineId && t.active ? { ...t, line: { linkedAt: new Date().toISOString(), displayName: t.name.split(' ')[0] } } : t)),
            slips: [],
            chat: [],
            demoTransfers: {},
          }
        }
        return st
      },
      partialize: (st) => ({
        settings: st.settings,
        rooms: st.rooms,
        tenants: st.tenants,
        readings: st.readings,
        invoices: st.invoices,
        payments: st.payments,
        counters: st.counters,
        seededOn: st.seededOn,
        slips: st.slips,
        chat: st.chat,
        demoTransfers: st.demoTransfers,
      }),
    },
  ),
)

// persist writes only on change: save the freshly generated demo data now so links survive a reload
useStore.setState({})

// ---- toast ----
interface ToastState {
  msg: string | null
  show: (msg: string) => void
}
let toastTimer: ReturnType<typeof setTimeout> | undefined
export const useToast = create<ToastState>((set) => ({
  msg: null,
  show: (msg) => {
    clearTimeout(toastTimer)
    set({ msg })
    toastTimer = setTimeout(() => set({ msg: null }), 2800)
  },
}))
