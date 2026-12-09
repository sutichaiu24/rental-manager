// Pure billing rules: totals, status, late fees, invoice items, numbering, share text
import type { Invoice, InvoiceItem, InvoiceStatus, Payment, PayMethod, Reading, Room, Settings, Tenant } from './types'
import { addDays, dateInPeriod, daysBetween, num, num2, pad, periodLabel, round2, thDate, uid, addMonths } from './format'
import { formatPromptPayId } from './promptpay'

export interface InvoiceCalc {
  total: number
  paid: number
  balance: number
  status: InvoiceStatus
  overdueDays: number
  lateFee: number
  waivedTotal: number
}

export const sumAmounts = (items: { amount: number }[]) => round2(items.reduce((s, i) => s + i.amount, 0))

export function calcInvoice(inv: Invoice, payments: Payment[], today: string): InvoiceCalc {
  const total = sumAmounts(inv.items)
  const paid = sumAmounts(payments.filter((p) => p.invoiceId === inv.id))
  const balance = round2(total - paid)
  const status: InvoiceStatus = inv.voided ? 'void' : balance <= 0 ? 'paid' : paid > 0 ? 'partial' : 'unpaid'
  const open = status === 'partial' || status === 'unpaid'
  return {
    total,
    paid,
    balance: inv.voided ? 0 : balance,
    status,
    overdueDays: open ? Math.max(0, daysBetween(inv.dueDate, today)) : 0,
    lateFee: sumAmounts(inv.items.filter((i) => i.kind === 'late_fee')),
    waivedTotal: round2(inv.items.reduce((s, i) => s + (i.waived?.original ?? 0), 0)),
  }
}

export function computeLateFee(s: Settings, dueDate: string, today: string) {
  const late = daysBetween(dueDate, today)
  const days = late - s.graceDays
  if (s.lateFeeMode === 'none' || days <= 0) return { days: Math.max(0, late), amount: 0, detail: '' }
  if (s.lateFeeMode === 'flat') return { days: late, amount: s.lateFeeAmount, detail: `เกินกำหนด ${late} วัน (เหมาจ่าย)` }
  const raw = days * s.lateFeeAmount
  const capped = s.lateFeeMax > 0 && raw > s.lateFeeMax
  return {
    days: late,
    amount: capped ? s.lateFeeMax : raw,
    detail: `${days} วัน × ${num(s.lateFeeAmount)} บาท${capped ? ` (สูงสุด ${num(s.lateFeeMax)})` : ''}`,
  }
}

/** Keep each overdue invoice's late-fee line up to date. Waived or hand-edited fees are left alone. */
export function applyLateFees(invoices: Invoice[], payments: Payment[], s: Settings, today: string): Invoice[] {
  if (!s.lateFeeAuto || s.lateFeeMode === 'none') return invoices
  let changed = false
  const out = invoices.map((inv) => {
    if (inv.voided) return inv
    const lf = inv.items.find((i) => i.kind === 'late_fee')
    if (lf && (lf.waived || lf.manual)) return inv
    const c = calcInvoice(inv, payments, today)
    const principal = c.total - (lf?.amount ?? 0)
    if (c.paid >= principal) return inv // rent & utilities settled: stop accruing
    const fee = computeLateFee(s, inv.dueDate, today)
    if (fee.amount <= 0 || fee.amount === lf?.amount) return inv
    changed = true
    const item: InvoiceItem = { id: lf?.id ?? uid(), kind: 'late_fee', label: 'ค่าปรับชำระล่าช้า', detail: fee.detail, amount: fee.amount }
    return {
      ...inv,
      items: lf ? inv.items.map((i) => (i.id === lf.id ? item : i)) : [...inv.items, item],
      history: lf ? inv.history : [...inv.history, { at: new Date().toISOString(), text: `ระบบเพิ่มค่าปรับชำระล่าช้า ${num(fee.amount)} บาท (${fee.detail})`, by: 'ระบบ' }],
    }
  })
  return changed ? out : invoices
}

export function buildItems(room: Room, s: Settings, prev?: Reading, curr?: Reading): InvoiceItem[] {
  const items: InvoiceItem[] = [{ id: uid(), kind: 'rent', label: 'ค่าเช่าห้อง', detail: room.type, amount: room.rent }]
  if (prev && curr) {
    const wu = Math.max(0, curr.water - prev.water)
    const eu = Math.max(0, curr.elec - prev.elec)
    const w = round2(wu * s.waterRate)
    const e = round2(eu * s.elecRate)
    items.push({
      id: uid(),
      kind: 'water',
      label: 'ค่าน้ำประปา',
      detail: `${num(prev.water)} → ${num(curr.water)} = ${num(wu)} หน่วย × ${num(s.waterRate)}${w < s.waterMin ? ` (ขั้นต่ำ ${num(s.waterMin)})` : ''}`,
      amount: Math.max(w, s.waterMin),
    })
    items.push({
      id: uid(),
      kind: 'electric',
      label: 'ค่าไฟฟ้า',
      detail: `${num(prev.elec)} → ${num(curr.elec)} = ${num(eu)} หน่วย × ${num(s.elecRate)}${e < s.elecMin ? ` (ขั้นต่ำ ${num(s.elecMin)})` : ''}`,
      amount: Math.max(e, s.elecMin),
    })
  }
  if (s.commonFee > 0) items.push({ id: uid(), kind: 'common', label: s.commonFeeLabel || 'ค่าส่วนกลาง', amount: s.commonFee })
  return items
}

/** Due date for a billing period: `dueDay` of the following month, but never earlier than a week after issue */
export function dueDateFor(period: string, s: Settings, issueDate: string): string {
  const due = dateInPeriod(addMonths(period, 1), s.dueDay)
  return due < issueDate ? addDays(issueDate, 7) : due
}

/** Running numbers per prefix + Buddhist year + month, e.g. INV6912-004 */
export function nextNo(counters: Record<string, number>, prefix: string, date: string): [string, Record<string, number>] {
  const [y, m] = date.split('-').map(Number)
  const key = `${prefix}${pad((y + 543) % 100)}${pad(m)}`
  const n = (counters[key] ?? 0) + 1
  return [`${key}-${pad(n, 3)}`, { ...counters, [key]: n }]
}

export const METHOD_LABEL: Record<PayMethod, string> = { cash: 'เงินสด', transfer: 'โอนเข้าบัญชี', promptpay: 'พร้อมเพย์' }

export function statusInfo(c: InvoiceCalc): { label: string; tone: 'good' | 'warn' | 'bad' | 'muted' | 'neutral' } {
  if (c.status === 'void') return { label: 'ยกเลิก', tone: 'muted' }
  if (c.status === 'paid') return { label: 'ชำระแล้ว', tone: 'good' }
  if (c.overdueDays > 0) return { label: c.status === 'partial' ? 'ค้างบางส่วน' : 'เกินกำหนด', tone: 'bad' }
  if (c.status === 'partial') return { label: 'ชำระบางส่วน', tone: 'warn' }
  return { label: 'รอชำระ', tone: 'neutral' }
}

/** Plain-text invoice for pasting into LINE / SMS */
export function invoiceShareText(inv: Invoice, c: InvoiceCalc, room: Room | undefined, tenant: Tenant | undefined, s: Settings): string {
  const lines = [
    s.propertyName,
    `ใบแจ้งหนี้ ห้อง ${room?.number ?? '-'} รอบบิล ${periodLabel(inv.period)}`,
    tenant ? `คุณ${tenant.name}` : '',
    '',
    ...inv.items.map((i) => (i.waived ? `- ${i.label}: ${num2(i.waived.original)} (ยกเว้น)` : `- ${i.label}: ${num2(i.amount)}`)),
    '',
    `รวม ${num2(c.total)} บาท`,
    c.paid > 0 ? `ชำระแล้ว ${num2(c.paid)} บาท` : '',
    `ยอดที่ต้องชำระ ${num2(c.balance)} บาท`,
    `ครบกำหนด ${thDate(inv.dueDate)}`,
    '',
    s.promptPayId ? `พร้อมเพย์: ${formatPromptPayId(s.promptPayId)}` : '',
    s.bankAccountNo ? `${s.bankName} ${s.bankAccountNo} (${s.bankAccountName})` : '',
    'ชำระแล้วส่งสลิปในแชตนี้ได้เลยครับ/ค่ะ',
  ]
  return lines.filter((l, i, a) => l !== '' || (a[i - 1] !== '' && i > 0)).join('\n').trim()
}
