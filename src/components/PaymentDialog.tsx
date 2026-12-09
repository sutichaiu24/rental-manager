import { useEffect, useMemo, useState } from 'react'
import { Banknote, Info } from 'lucide-react'
import { useStore, useToast } from '../lib/store'
import { calcInvoice, METHOD_LABEL } from '../lib/billing'
import { num, round2, todayStr } from '../lib/format'
import type { Payment, PayMethod } from '../lib/types'
import { Button, Field, Modal, inputCls } from './ui'

const REASONS = ['ผู้เช่าประจำ จ่ายตรงตลอด', 'แจ้งล่วงหน้าแล้ว', 'ระบบธนาคารขัดข้อง', 'เจ้าของอนุมัติ']

export function PaymentDialog({ invoiceId, onClose, onDone }: { invoiceId: string | null; onClose: () => void; onDone?: (p: Payment) => void }) {
  const inv = useStore((s) => s.invoices.find((i) => i.id === invoiceId))
  const payments = useStore((s) => s.payments)
  const room = useStore((s) => s.rooms.find((r) => r.id === inv?.roomId))
  const tenant = useStore((s) => s.tenants.find((t) => t.id === inv?.tenantId))
  const addPayment = useStore((s) => s.addPayment)
  const toast = useToast((s) => s.show)

  const calc = useMemo(() => (inv ? calcInvoice(inv, payments, todayStr()) : null), [inv, payments])
  const lateItems = inv?.items.filter((i) => i.kind === 'late_fee' && !i.waived && i.amount > 0) ?? []
  const lateTotal = lateItems.reduce((s, i) => s + i.amount, 0)

  const [waive, setWaive] = useState(false)
  const [reason, setReason] = useState('')
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<PayMethod>('transfer')
  const [date, setDate] = useState(todayStr())
  const [note, setNote] = useState('')

  const due = calc ? round2(calc.balance - (waive ? lateTotal : 0)) : 0

  useEffect(() => {
    if (!invoiceId) return
    setWaive(false)
    setReason('')
    setNote('')
    setDate(todayStr())
    setMethod('transfer')
  }, [invoiceId])
  useEffect(() => setAmount(due > 0 ? String(due) : ''), [due, invoiceId])

  if (!inv || !calc) return null
  const amt = Number(amount)
  const valid = amt > 0 && amt <= due + 0.001 && (!waive || reason.trim())
  const partial = amt > 0 && amt < due

  const submit = () => {
    if (!valid) return
    const p = addPayment({
      invoiceId: inv.id,
      amount: amt,
      method,
      date,
      note: note.trim() || undefined,
      waiveItemIds: waive ? lateItems.map((i) => i.id) : undefined,
      waiveReason: reason.trim(),
    })
    toast(partial ? `บันทึกชำระบางส่วน ${num(amt)} บาท คงเหลือ ${num(round2(due - amt))} บาท` : `รับชำระครบแล้ว ออกใบเสร็จ ${p.receiptNo}`)
    onDone?.(p)
    onClose()
  }

  return (
    <Modal
      open={!!invoiceId}
      onClose={onClose}
      title={`รับชำระ ห้อง ${room?.number ?? ''}`}
      footer={
        <>
          <Button onClick={onClose}>ยกเลิก</Button>
          <Button variant="primary" icon={<Banknote size={18} />} disabled={!valid} onClick={submit}>
            {partial ? 'บันทึกชำระบางส่วน' : 'บันทึกรับชำระ'}
          </Button>
        </>
      }
    >
      <div className="mb-4 rounded-lg bg-panel p-3">
        <div className="flex justify-between gap-3 text-sm text-muted">
          <span>
            {inv.no} · {tenant?.name}
          </span>
          {calc.overdueDays > 0 && <span className="font-medium text-bad">เกินกำหนด {calc.overdueDays} วัน</span>}
        </div>
        <dl className="num mt-2 grid grid-cols-[1fr_auto] gap-y-0.5">
          <dt>ยอดตามใบแจ้งหนี้</dt>
          <dd className="text-right">{num(calc.total)}</dd>
          {calc.paid > 0 && (
            <>
              <dt>ชำระแล้ว</dt>
              <dd className="text-right">-{num(calc.paid)}</dd>
            </>
          )}
          {waive && (
            <>
              <dt className="text-good">ยกเว้นค่าปรับ</dt>
              <dd className="text-right text-good">-{num(lateTotal)}</dd>
            </>
          )}
          <dt className="font-semibold">ยอดที่ต้องชำระ</dt>
          <dd className="text-right text-lg font-semibold">{num(due)} บาท</dd>
        </dl>
      </div>

      {lateTotal > 0 && (
        <div className={`mb-4 rounded-lg border p-3 ${waive ? 'border-good/50 bg-good/6' : 'border-line'}`}>
          <label className="flex cursor-pointer items-start gap-3">
            <input type="checkbox" checked={waive} onChange={(e) => setWaive(e.target.checked)} className="mt-1 size-5 accent-[var(--brand)]" />
            <span>
              <span className="font-medium">ยกเว้นค่าปรับชำระล่าช้า {num(lateTotal)} บาท</span>
              <span className="block text-sm text-muted">บิลยังเก็บประวัติว่ายกเว้นเท่าไร โดยใคร เพราะอะไร</span>
            </span>
          </label>
          {waive && (
            <div className="mt-3">
              <input className={inputCls} id="waive-reason" placeholder="เหตุผลที่ยกเว้น" value={reason} onChange={(e) => setReason(e.target.value)} />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {REASONS.map((r) => (
                  <button key={r} type="button" onClick={() => setReason(r)} className="rounded-full border border-line px-3 py-1 text-sm hover:bg-panel">
                    {r}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="grid gap-4">
        <Field label="จำนวนเงินที่รับ (บาท)" group>
          <div className="flex gap-2">
            <input id="pay-amount" type="number" inputMode="decimal" min={0} step="0.01" className={`${inputCls} num text-lg font-semibold`} value={amount} onChange={(e) => setAmount(e.target.value)} />
            <Button onClick={() => setAmount(String(due))}>เต็มจำนวน</Button>
          </div>
        </Field>
        {partial && (
          <p className="flex gap-2 rounded-lg bg-warn/12 p-3 text-[15px] text-warn">
            <Info size={18} className="mt-0.5 shrink-0" />
            <span>
              บันทึกเป็น <b>ชำระบางส่วน</b> ออกใบเสร็จเท่ายอดที่รับ บิลนี้จะค้างอีก <b className="num">{num(round2(due - amt))} บาท</b> และรับชำระเพิ่มได้ภายหลัง
            </span>
          </p>
        )}
        {amt > due + 0.001 && <p className="text-[15px] text-bad">ยอดเกินกว่าที่ต้องชำระ ({num(due)} บาท)</p>}

        <Field label="ช่องทาง" group>
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-panel p-1">
            {(Object.keys(METHOD_LABEL) as PayMethod[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMethod(m)}
                className={`h-10 rounded-md text-[15px] font-medium transition ${method === m ? 'bg-bg shadow-sm' : 'text-muted hover:text-ink'}`}
              >
                {METHOD_LABEL[m]}
              </button>
            ))}
          </div>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="วันที่รับเงิน">
            <input id="pay-date" type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="หมายเหตุ">
            <input id="pay-note" className={inputCls} placeholder="เช่น โอนจากบัญชีแม่" value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </div>
      </div>
    </Modal>
  )
}
