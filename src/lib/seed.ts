// Demo data, generated relative to today so the demo always has: paid, partial, overdue and waived examples
import type { ChatMsg, DemoTransfer, Invoice, Payment, Reading, Room, Settings, Slip, Tenant } from './types'
import { addDays, addMonths, dateInPeriod, num, periodOf, round2, uid } from './format'
import { applyLateFees, buildItems, calcInvoice, computeLateFee, dueDateFor, nextNo, sumAmounts } from './billing'
import { bankCheck, buildSlipPayload, parseSlipQr } from './slip'

export interface Data {
  settings: Settings
  rooms: Room[]
  tenants: Tenant[]
  readings: Reading[]
  invoices: Invoice[]
  payments: Payment[]
  counters: Record<string, number>
  seededOn: string
  slips: Slip[]
  chat: ChatMsg[]
  demoTransfers: Record<string, DemoTransfer>
}

export function defaultSettings(): Settings {
  return {
    propertyName: 'บ้านสุขใจ อพาร์ตเมนต์',
    address: '88/8 ซอยลาดพร้าว 71 แขวงสะพานสอง เขตวังทองหลาง กรุงเทพฯ 10310',
    phone: '02-123-4567',
    lineId: '@sukjai.demo',
    taxId: '',
    accent: '#5143b5',
    waterRate: 18,
    waterMin: 0,
    elecRate: 8,
    elecMin: 0,
    commonFee: 200,
    commonFeeLabel: 'ค่าส่วนกลาง (ขยะ/ทำความสะอาด)',
    dueDay: 5,
    lateFeeMode: 'per_day',
    lateFeeAmount: 50,
    lateFeeMax: 1000,
    graceDays: 0,
    lateFeeAuto: true,
    promptPayId: '0000000000',
    bankName: 'ธนาคารกสิกรไทย',
    bankAccountName: 'บ้านสุขใจ อพาร์ตเมนต์',
    bankAccountNo: '000-0-00000-0',
    invoiceNote: 'กรุณาชำระภายในวันที่ 5 ของทุกเดือน หากเกินกำหนดคิดค่าปรับวันละ 50 บาท ชำระแล้วกรุณาส่งสลิปทาง LINE ของหอพัก',
    receiptNote: 'ขอบคุณที่ใช้บริการ',
    staffName: 'แอดมิน',
    lineOaName: 'บ้านสุขใจ อพาร์ตเมนต์',
    slipAutoApprove: true,
  }
}

function mulberry32(a: number) {
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const NAMES = [
  'สมชาย ใจดี', 'วิภาวดี ศรีสุข', 'ณัฐพล วงศ์ทอง', 'ปิยะนุช แก้วมณี', 'ธนวัฒน์ บุญมา',
  'กมลชนก สายสุวรรณ', 'อรรถพล ทองคำ', 'สุภาพร มีสุข', 'จิราพร พรหมมา', 'ภาณุพงศ์ รัตนชัย',
  'ศิริพร จันทร์เพ็ญ', 'วีรยุทธ เกิดผล', 'พิมพ์ชนก อินทร์แก้ว', 'ชยพล ศักดิ์ดี', 'นันทิดา ทรัพย์สิน',
  'กิตติศักดิ์ ปานทอง', 'เบญจมาศ ศรีวงศ์', 'ธีรวัฒน์ สมบูรณ์', 'รัชนี บุญเรือง', 'อนุชา แสงทอง',
]

const VACANT = ['105', '207', '306']
const REPAIR = '304'

export function createDemoData(today: string): Data {
  const rnd = mulberry32(2569)
  const ri = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1))
  const s = defaultSettings()
  const staff = s.staffName

  const rooms: Room[] = []
  const tenants: Tenant[] = []
  for (const floor of [1, 2, 3]) {
    for (let i = 1; i <= 8; i++) {
      const number = `${floor}${pad2(i)}`
      const corner = i === 1 || i === 8
      const type = floor === 1 ? (corner ? 'ห้องพัดลม หัวมุม' : 'ห้องพัดลม') : corner ? 'ห้องแอร์ใหญ่ หัวมุม' : 'ห้องแอร์'
      const rent = floor === 1 ? (corner ? 3500 : 3200) : corner ? 5200 : floor === 3 ? 4500 : 4200
      const status = VACANT.includes(number) ? 'vacant' : number === REPAIR ? 'maintenance' : 'occupied'
      rooms.push({ id: `r${number}`, number, floor, type, rent, status, note: status === 'maintenance' ? 'ซ่อมแอร์และทาสีใหม่' : undefined })
    }
  }

  const occupied = rooms.filter((r) => r.status === 'occupied')
  occupied.forEach((room, idx) => {
    const t: Tenant = {
      id: `t${room.number}`,
      name: NAMES[idx % NAMES.length],
      phone: `08${ri(1, 9)}-${ri(100, 999)}-${ri(1000, 9999)}`,
      lineId: idx % 3 === 0 ? undefined : `line_${room.number}`,
      roomId: room.id,
      moveIn: addDays(today, -ri(140, 900)),
      deposit: room.rent * 2,
      active: true,
    }
    if (idx % 3 !== 0) t.line = { linkedAt: `${t.moveIn}T10:00:00`, displayName: t.name.split(' ')[0] }
    tenants.push(t)
    room.tenantId = t.id
  })

  // readings: base period + 3 billed periods
  const billP = addMonths(periodOf(today), -1)
  const periods = [-3, -2, -1, 0].map((k) => addMonths(billP, k))
  const readings: Reading[] = []
  for (const room of occupied) {
    let w = ri(100, 900)
    let e = ri(1000, 9000)
    const fan = room.floor === 1
    periods.forEach((p, k) => {
      if (k > 0) {
        w += ri(3, 9)
        e += fan ? ri(55, 120) : ri(130, 320)
      }
      readings.push({ roomId: room.id, period: p, water: w, elec: e, at: `${dateInPeriod(addMonths(p, 1), 1)}T08:00:00` })
    })
  }

  let counters: Record<string, number> = {}
  const invoices: Invoice[] = []
  type Plan = { inv: Invoice; pays: { date: string; amount: number; method: Payment['method']; note?: string }[] }
  const plans: Plan[] = []

  // scatter the payment scenarios across floors (deterministic shuffle)
  const perm = occupied.map((_, i) => i)
  for (let i = perm.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[perm[i], perm[j]] = [perm[j], perm[i]]
  }

  periods.slice(1).forEach((p, pk) => {
    const latest = pk === 2
    const prevMonth = pk === 1
    const issueRaw = dateInPeriod(addMonths(p, 1), 1)
    const issue = issueRaw > today ? today : issueRaw
    occupied.forEach((room, idx) => {
      const sc = perm[idx] // scenario number 0-19
      const prev = readings.find((r) => r.roomId === room.id && r.period === addMonths(p, -1))
      const curr = readings.find((r) => r.roomId === room.id && r.period === p)
      const [no, c2] = nextNo(counters, 'INV', issue)
      counters = c2
      const due = dueDateFor(p, s, issue)
      const inv: Invoice = {
        id: uid(),
        no,
        roomId: room.id,
        tenantId: room.tenantId!,
        period: p,
        issueDate: issue,
        dueDate: due,
        items: buildItems(room, s, prev, curr),
        history: [{ at: `${issue}T09:00:00`, text: 'ออกใบแจ้งหนี้', by: staff }],
      }
      const total = sumAmounts(inv.items)
      const lastPayDay = today < due ? today : due
      const onTime = () => addDays(issue, ri(0, Math.max(0, daysDiff(issue, lastPayDay))))
      const method = (['transfer', 'promptpay', 'cash'] as const)[ri(0, 2)]
      const plan: Plan = { inv, pays: [] }

      if (latest) {
        if (sc <= 12) plan.pays.push({ date: onTime(), amount: total, method })
        else if (sc <= 15) {
          const part = Math.floor((total * (0.45 + rnd() * 0.25)) / 500) * 500
          const notes = ['โอนมาก่อน ส่วนที่เหลือจะจ่ายวันที่ 15', 'จ่ายค่าเช่าก่อน ค่าน้ำไฟจ่ายสิ้นเดือน', 'เงินเดือนออกช้า ขอแบ่งจ่าย']
          plan.pays.push({ date: onTime(), amount: part, method: 'transfer', note: notes[sc - 13] })
        }
        // sc 16-19: unpaid → becomes overdue after the due day
      } else if (prevMonth && sc === 19) {
        // unpaid for over a month
      } else if (prevMonth && (sc === 10 || sc === 15)) {
        const lateDays = sc === 10 ? 3 : 4
        const payDate = addDays(due, lateDays)
        const fee = computeLateFee(s, due, payDate)
        const at = `${addDays(due, 1)}T07:00:00`
        if (sc === 10) {
          inv.items.push({ id: uid(), kind: 'late_fee', label: 'ค่าปรับชำระล่าช้า', detail: fee.detail, amount: 0, waived: { reason: 'แจ้งล่วงหน้าว่าเงินเดือนออกช้า ผู้เช่าประจำ 2 ปี', at: `${payDate}T10:15:00`, original: fee.amount } })
          inv.history.push({ at, text: `ระบบเพิ่มค่าปรับชำระล่าช้า ${num(fee.amount)} บาท (${fee.detail})`, by: 'ระบบ' })
          inv.history.push({ at: `${payDate}T10:15:00`, text: `ยกเว้น "ค่าปรับชำระล่าช้า" ${num(fee.amount)} บาท — แจ้งล่วงหน้าว่าเงินเดือนออกช้า ผู้เช่าประจำ 2 ปี`, by: staff })
          plan.pays.push({ date: payDate, amount: total, method: 'transfer' })
        } else {
          inv.items.push({ id: uid(), kind: 'late_fee', label: 'ค่าปรับชำระล่าช้า', detail: fee.detail, amount: fee.amount })
          inv.history.push({ at, text: `ระบบเพิ่มค่าปรับชำระล่าช้า ${num(fee.amount)} บาท (${fee.detail})`, by: 'ระบบ' })
          plan.pays.push({ date: payDate, amount: round2(total + fee.amount), method: 'cash' })
        }
      } else {
        plan.pays.push({ date: addDays(issue, ri(0, Math.max(0, daysDiff(issue, due)))), amount: total, method })
      }
      invoices.push(inv)
      plans.push(plan)
    })
  })

  // receipts numbered in date order
  const flat = plans.flatMap((pl) => pl.pays.map((p) => ({ ...p, inv: pl.inv }))).sort((a, b) => a.date.localeCompare(b.date))
  const payments: Payment[] = []
  for (const p of flat) {
    const [receiptNo, c2] = nextNo(counters, 'RC', p.date)
    counters = c2
    payments.push({ id: uid(), invoiceId: p.inv.id, receiptNo, date: p.date, amount: p.amount, method: p.method, note: p.note, at: `${p.date}T12:00:00` })
    const c = calcInvoice(p.inv, payments, p.date)
    p.inv.history.push({
      at: `${p.date}T12:00:00`,
      text: `รับชำระ ${num(p.amount)} บาท (${receiptNo})${c.balance > 0 ? ` คงเหลือ ${num(c.balance)} บาท` : ''}`,
      by: staff,
    })
  }
  // ---- LINE: bills sent for the latest period, slips the system checked, one waiting for review ----
  const chat: ChatMsg[] = []
  const slips: Slip[] = []
  const demoTransfers: Record<string, DemoTransfer> = {}
  const linked = (id: string) => tenants.find((t) => t.id === id)?.line
  const ref = () => `${today.replace(/-/g, '')}${Array.from({ length: 10 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(rnd() * 32)]).join('')}`
  const addSlip = (tenantId: string, amount: number, at: string, invoiceId: string | undefined, status: Slip['status'], extra: Partial<Slip> = {}) => {
    const transRef = extra.demoRef ?? ref()
    demoTransfers[transRef] ??= { amount, date: at, payer: tenants.find((t) => t.id === tenantId)!.name, receiver: s.bankAccountName, toProperty: true, bankCode: '999' }
    const qr = parseSlipQr(buildSlipPayload(transRef, '999'))
    const slip: Slip = { id: uid(), tenantId, invoiceId, receivedAt: at, source: 'line', demoRef: transRef, qr, bank: bankCheck(qr, demoTransfers, s.propertyName), amount, status, decidedAt: status === 'pending' ? undefined : at, ...extra }
    slips.push(slip)
    chat.push({ id: uid(), tenantId, at, from: 'tenant', kind: 'slip', slipId: slip.id })
    return slip
  }
  const latestInv = invoices.filter((i) => i.period === billP)
  for (const inv of latestInv) {
    if (!linked(inv.tenantId)) continue
    inv.lineSentAt = `${inv.issueDate}T09:05:00`
    inv.history.push({ at: inv.lineSentAt, text: 'ส่งใบแจ้งหนี้ทาง LINE', by: staff })
    chat.push({ id: uid(), tenantId: inv.tenantId, at: inv.lineSentAt, from: 'oa', kind: 'bill', invoiceId: inv.id })
  }
  for (const p of payments) {
    const inv = invoices.find((i) => i.id === p.invoiceId)!
    if (inv.period !== billP || p.method === 'cash' || !linked(inv.tenantId)) continue
    const full = p.amount >= sumAmounts(inv.items)
    const at = `${p.date}T11:58:00`
    const slip = addSlip(inv.tenantId, p.amount, at, inv.id, 'approved', { paymentId: p.id, autoApproved: full })
    p.ref = slip.qr?.transRef
    p.note = full ? 'ระบบตรวจสลิปแล้วรับเงินอัตโนมัติ' : (p.note ?? 'รับจากสลิป')
    chat.push({ id: uid(), tenantId: inv.tenantId, at: `${p.date}T12:00:30`, from: 'oa', kind: full ? 'receipt' : 'text', paymentId: p.id, invoiceId: inv.id, text: full ? undefined : 'ได้รับสลิปแล้ว เจ้าหน้าที่จะตรวจสอบและส่งใบเสร็จให้' })
    if (!full) chat.push({ id: uid(), tenantId: inv.tenantId, at: `${p.date}T13:10:00`, from: 'oa', kind: 'receipt', paymentId: p.id, invoiceId: inv.id })
  }
  // someone re-sent an old slip: caught as a duplicate
  const firstAuto = slips.find((x) => x.autoApproved)
  if (firstAuto) {
    const at = addDays(firstAuto.receivedAt.slice(0, 10), 1) + 'T20:15:00'
    if (at.slice(0, 10) <= today) {
      addSlip(firstAuto.tenantId, firstAuto.amount!, at, firstAuto.invoiceId, 'rejected', { demoRef: firstAuto.demoRef, duplicateOf: firstAuto.id, rejectReason: 'สลิปนี้เคยส่งมาแล้ว' })
      chat.push({ id: uid(), tenantId: firstAuto.tenantId, at: at.replace('20:15', '20:15:20'), from: 'oa', kind: 'text', text: 'สลิปนี้เคยใช้แล้ว ระบบไม่รับซ้ำ หากมีข้อสงสัยติดต่อเจ้าหน้าที่' })
    }
  }
  // a tenant paid only the rent: waits for the owner
  const waiting = latestInv.find((i) => linked(i.tenantId) && !payments.some((p) => p.invoiceId === i.id))
  if (waiting) {
    const rent = waiting.items.find((i) => i.kind === 'rent')!.amount
    const at = `${today}T08:40:00`
    addSlip(waiting.tenantId, rent, at, waiting.id, 'pending')
    chat.push({ id: uid(), tenantId: waiting.tenantId, at: `${today}T08:40:20`, from: 'oa', kind: 'text', text: 'ได้รับสลิปแล้ว เจ้าหน้าที่จะตรวจสอบและส่งใบเสร็จให้' })
  }
  for (const inv of invoices) inv.history.sort((a, b) => a.at.localeCompare(b.at))
  chat.sort((a, b) => a.at.localeCompare(b.at))

  return {
    settings: s,
    rooms,
    tenants,
    readings,
    invoices: applyLateFees(invoices, payments, s, today),
    payments,
    counters,
    seededOn: today,
    slips,
    chat,
    demoTransfers,
  }
}

const pad2 = (n: number) => String(n).padStart(2, '0')
const daysDiff = (a: string, b: string) => Math.round((new Date(b).getTime() - new Date(a).getTime()) / 86400000)
