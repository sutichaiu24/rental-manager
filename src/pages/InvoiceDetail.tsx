import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Ban, Banknote, Copy, History, MessageCircle, Pencil, Percent, Plus, Printer, ReceiptText, Trash2, Undo2 } from 'lucide-react'
import { useStore, useToast } from '../lib/store'
import { useInvoiceCalcs } from '../lib/hooks'
import { invoiceShareText, METHOD_LABEL, statusInfo, sumAmounts } from '../lib/billing'
import { num, periodLabel, round2, thDate, thDateTime, uid } from '../lib/format'
import { href } from '../lib/router'
import type { InvoiceItem, Payment } from '../lib/types'
import { InvoiceDocument } from '../components/InvoiceDocument'
import { PaymentDialog } from '../components/PaymentDialog'
import { Badge, Button, Card, Empty, Field, Modal, copyText, inputCls } from '../components/ui'
import { linkCode } from '../components/LineChat'

const REASONS = ['ผู้เช่าประจำ จ่ายตรงตลอด', 'แจ้งล่วงหน้าแล้ว', 'ระบบธนาคารขัดข้อง', 'เจ้าของอนุมัติ']

const doPrint = () => {
  try {
    window.print()
  } catch {
    /* blocked in some embedded previews */
  }
}

export function InvoiceDetail({ id }: { id?: string }) {
  const inv = useStore((s) => s.invoices.find((i) => i.id === id))
  const allInvoices = useStore((s) => s.invoices)
  const payments = useStore((s) => s.payments)
  const settings = useStore((s) => s.settings)
  const room = useStore((s) => s.rooms.find((r) => r.id === inv?.roomId))
  const tenant = useStore((s) => s.tenants.find((t) => t.id === inv?.tenantId))
  const { waiveItem, unwaiveItem, voidInvoice, deletePayment, sendBills } = useStore.getState()
  const calcs = useInvoiceCalcs()
  const toast = useToast((s) => s.show)

  const [payOpen, setPayOpen] = useState(false)
  const [receipt, setReceipt] = useState<Payment | null>(null)
  const [modal, setModal] = useState<null | 'waive' | 'edit' | 'share' | 'void'>(null)
  const [delPay, setDelPay] = useState<Payment | null>(null)
  const [reason, setReason] = useState('')
  useEffect(() => setReason(''), [modal, delPay])

  const myPayments = useMemo(() => payments.filter((p) => p.invoiceId === id).sort((a, b) => a.date.localeCompare(b.date) || a.at.localeCompare(b.at)), [payments, id])

  if (!inv) return <Empty>ไม่พบใบแจ้งหนี้นี้ · <a className="text-brand" href={href('invoices')}>กลับไปหน้าใบแจ้งหนี้</a></Empty>
  const c = calcs.get(inv.id)!
  const st = statusInfo(c)
  const lateItems = inv.items.filter((i) => i.kind === 'late_fee' && !i.waived && i.amount > 0)
  const waivedItems = inv.items.filter((i) => i.waived)
  const arrears = allInvoices
    .filter((o) => o.id !== inv.id && o.tenantId === inv.tenantId && o.period < inv.period && !o.voided)
    .reduce((s, o) => s + (calcs.get(o.id)?.balance ?? 0), 0)
  const shareText = invoiceShareText(inv, c, room, tenant, settings)

  const paidBefore = (p: Payment) => {
    const idx = myPayments.findIndex((x) => x.id === p.id)
    return round2(myPayments.slice(0, idx).reduce((s, x) => s + x.amount, 0))
  }

  return (
    <>
      <a href={href('invoices')} className="no-print mb-3 inline-flex h-9 items-center gap-1.5 text-[15px] text-muted hover:text-ink">
        <ArrowLeft size={17} /> ใบแจ้งหนี้ทั้งหมด
      </a>
      <div className="no-print mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[clamp(24px,3vw,32px)] leading-tight font-semibold">
            ห้อง {room?.number} · {periodLabel(inv.period)}
            <Badge tone={st.tone}>{st.label}</Badge>
          </h1>
          <p className="mt-1 text-muted">
            {inv.no} · {tenant?.name} {c.overdueDays > 0 && <span className="text-bad">· เกินกำหนด {c.overdueDays} วัน</span>}
          </p>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px] xl:grid-rows-[auto_1fr] xl:items-start">
        {/* summary + actions */}
        <Card className="no-print xl:col-start-2 xl:row-start-1">
          <div className="p-4 md:grid md:grid-cols-2 md:gap-6 xl:block">
            <div>
            <dl className="num grid grid-cols-[1fr_auto] gap-y-1 text-[15px]">
              <dt className="text-muted">ยอดรวม</dt>
              <dd className="text-right">{num(c.total)}</dd>
              {c.waivedTotal > 0 && (
                <>
                  <dt className="text-muted">ยกเว้นให้แล้ว</dt>
                  <dd className="text-right text-good">{num(c.waivedTotal)}</dd>
                </>
              )}
              <dt className="text-muted">ชำระแล้ว ({myPayments.length} ครั้ง)</dt>
              <dd className="text-right">{num(c.paid)}</dd>
            </dl>
            <div className="mt-3 border-t border-line pt-3">
              <div className="text-sm text-muted">คงเหลือต้องชำระ</div>
              <div className={`num text-[34px] leading-tight font-semibold ${c.balance > 0 ? (c.overdueDays > 0 ? 'text-bad' : 'text-ink') : 'text-good'}`}>
                {num(c.balance)} <span className="text-lg font-normal text-muted">บาท</span>
              </div>
              <div className="text-sm text-muted">ครบกำหนด {thDate(inv.dueDate)}</div>
            </div>
            </div>
            <div>

            {!inv.voided && (
              <div className="mt-4 grid gap-2 md:mt-0 xl:mt-4">
                {c.balance > 0 && (
                  <Button variant="primary" icon={<Banknote size={18} />} onClick={() => setPayOpen(true)}>
                    {c.paid > 0 ? 'รับชำระส่วนที่เหลือ' : 'รับชำระ'}
                  </Button>
                )}
                {lateItems.length > 0 && (
                  <Button icon={<Percent size={18} />} onClick={() => setModal('waive')}>
                    ยกเว้นค่าปรับ {num(sumAmounts(lateItems))} บาท
                  </Button>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <Button size="sm" icon={<Pencil size={16} />} onClick={() => setModal('edit')}>
                    แก้ไขรายการ
                  </Button>
                  <Button size="sm" icon={<MessageCircle size={16} />} onClick={() => setModal('share')}>
                    ส่งทาง LINE
                  </Button>
                  <Button size="sm" icon={<Printer size={16} />} onClick={doPrint}>
                    พิมพ์ / PDF
                  </Button>
                  <Button size="sm" variant="ghost" icon={<Ban size={16} />} disabled={myPayments.length > 0} title={myPayments.length ? 'ยกเลิกใบเสร็จก่อนจึงจะยกเลิกบิลได้' : ''} onClick={() => setModal('void')}>
                    ยกเลิกบิล
                  </Button>
                </div>
              </div>
            )}
            {inv.voided && <p className="mt-3 rounded-lg bg-panel p-3 text-sm">ยกเลิกเมื่อ {thDateTime(inv.voided.at)} — {inv.voided.reason}</p>}
            {waivedItems.map((w) => (
              <div key={w.id} className="mt-3 rounded-lg bg-good/8 p-3 text-sm">
                <div className="font-medium text-good">
                  ยกเว้น {w.label} {num(w.waived!.original)} บาท
                </div>
                <div className="text-muted">
                  {w.waived!.reason} · {thDateTime(w.waived!.at)}
                </div>
                {!inv.voided && (
                  <button type="button" className="mt-1 inline-flex items-center gap-1 font-medium text-brand" onClick={() => unwaiveItem(inv.id, w.id)}>
                    <Undo2 size={14} /> กลับมาเรียกเก็บ
                  </button>
                )}
              </div>
            ))}
            </div>
          </div>
        </Card>

        {/* the paper */}
        <div className="xl:col-start-1 xl:row-span-2 xl:row-start-1">
          <InvoiceDocument inv={inv} calc={c} room={room} tenant={tenant} settings={settings} arrears={arrears} printable={!receipt} />
        </div>

        <div className="no-print grid gap-6 md:grid-cols-2 xl:col-start-2 xl:row-start-2 xl:flex xl:flex-col">
          <Card title="การชำระเงิน">
            {myPayments.length ? (
              <ul className="divide-y divide-line">
                {myPayments.map((p) => (
                  <li key={p.id} className="px-4 py-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-medium">{p.receiptNo}</span>
                      <span className="num font-semibold">{num(p.amount)}</span>
                    </div>
                    <div className="text-sm text-muted">
                      {thDate(p.date)} · {METHOD_LABEL[p.method]}
                      {p.note && ` · ${p.note}`}
                    </div>
                    <div className="mt-1 flex gap-3 text-sm">
                      <button type="button" className="inline-flex items-center gap-1 font-medium text-brand" onClick={() => setReceipt(p)}>
                        <ReceiptText size={14} /> ใบเสร็จ
                      </button>
                      <button type="button" className="inline-flex items-center gap-1 text-muted hover:text-bad" onClick={() => setDelPay(p)}>
                        <Trash2 size={14} /> ยกเลิก
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>ยังไม่มีการชำระ</Empty>
            )}
          </Card>

          <Card title={<span className="inline-flex items-center gap-2"><History size={18} /> ประวัติบิลนี้</span>}>
            <ol className="relative mx-4 my-3 border-l border-line">
              {[...inv.history].reverse().map((h, i) => (
                <li key={i} className="relative pb-3 pl-4 last:pb-1">
                  <span className="absolute top-2 -left-[5px] size-2.5 rounded-full border-2 border-bg bg-brand" />
                  <div className="text-[15px] leading-snug">{h.text}</div>
                  <div className="text-[13px] text-muted">
                    {thDateTime(h.at)} · {h.by}
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>

      <PaymentDialog invoiceId={payOpen ? inv.id : null} onClose={() => setPayOpen(false)} onDone={(p) => setReceipt(p)} />

      {/* receipt */}
      <Modal
        open={!!receipt}
        onClose={() => setReceipt(null)}
        title={`ใบเสร็จ ${receipt?.receiptNo ?? ''}`}
        wide
        footer={
          <>
            <Button onClick={() => setReceipt(null)}>ปิด</Button>
            <Button variant="primary" icon={<Printer size={18} />} onClick={doPrint}>
              พิมพ์ใบเสร็จ
            </Button>
          </>
        }
      >
        {receipt && <InvoiceDocument inv={inv} calc={c} room={room} tenant={tenant} settings={settings} receipt={{ payment: receipt, paidBefore: paidBefore(receipt) }} className="shadow-none ring-1 ring-line" />}
      </Modal>

      {/* waive late fee */}
      <Modal
        open={modal === 'waive'}
        onClose={() => setModal(null)}
        title="ยกเว้นค่าปรับชำระล่าช้า"
        footer={
          <>
            <Button onClick={() => setModal(null)}>ยกเลิก</Button>
            <Button
              variant="primary"
              disabled={!reason.trim()}
              onClick={() => {
                lateItems.forEach((it) => waiveItem(inv.id, it.id, reason.trim()))
                toast(`ยกเว้นค่าปรับ ${num(sumAmounts(lateItems))} บาทแล้ว`)
                setModal(null)
              }}
            >
              ยืนยันยกเว้น
            </Button>
          </>
        }
      >
        <p className="mb-3">
          ค่าปรับ <b className="num">{num(sumAmounts(lateItems))} บาท</b> จะเป็น 0 ในบิลนี้ ใบแจ้งหนี้จะแสดงว่า "ยกเว้น" และบันทึกเหตุผลไว้ในประวัติ กลับมาเรียกเก็บได้ภายหลัง
        </p>
        <Field label="เหตุผล">
          <input id="waive-reason-2" className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="เช่น ผู้เช่าแจ้งล่วงหน้า" />
        </Field>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {REASONS.map((r) => (
            <button key={r} type="button" onClick={() => setReason(r)} className="rounded-full border border-line px-3 py-1 text-sm hover:bg-panel">
              {r}
            </button>
          ))}
        </div>
      </Modal>

      <ItemsEditor open={modal === 'edit'} onClose={() => setModal(null)} invoiceId={inv.id} paid={c.paid} />

      {/* send to LINE / copy text */}
      <Modal
        open={modal === 'share'}
        onClose={() => setModal(null)}
        title={tenant?.line ? 'ส่งบิลเข้า LINE ผู้เช่า' : 'ข้อความส่งผู้เช่า'}
        footer={
          <>
            <Button
              variant={tenant?.line ? 'secondary' : 'primary'}
              icon={<Copy size={18} />}
              onClick={async () => {
                const ok = await copyText(shareText)
                toast(ok ? 'คัดลอกแล้ว วางในแชตได้เลย' : 'คัดลอกอัตโนมัติไม่ได้ กรุณาเลือกข้อความแล้วคัดลอกเอง')
              }}
            >
              คัดลอกข้อความ
            </Button>
            {tenant?.line && (
              <Button
                variant="primary"
                icon={<MessageCircle size={18} />}
                onClick={() => {
                  const kind = c.balance > 0 && c.overdueDays > 0 ? 'reminder' : 'bill'
                  sendBills([inv.id], kind)
                  toast(kind === 'bill' ? `ส่งบิลเข้า LINE ห้อง ${room?.number} แล้ว` : `ส่งข้อความเตือนเข้า LINE ห้อง ${room?.number} แล้ว`)
                  setModal(null)
                }}
              >
                {c.balance > 0 && c.overdueDays > 0 ? 'ส่งข้อความเตือน' : inv.lineSentAt ? 'ส่งอีกครั้ง' : 'ส่งเข้า LINE'}
              </Button>
            )}
          </>
        }
      >
        {tenant?.line ? (
          <p className="mb-3 rounded-lg bg-good/10 p-3 text-[15px] text-good">
            ผู้เช่าเชื่อม LINE แล้ว กดส่งแล้วบิลพร้อม QR พร้อมเพย์จะเข้าแชต LINE ของหอทันที
            {inv.lineSentAt && <span className="block text-[13px]">ส่งล่าสุด {thDateTime(inv.lineSentAt)}</span>}
          </p>
        ) : (
          <p className="mb-3 rounded-lg bg-panel p-3 text-[15px]">
            ผู้เช่ายังไม่เชื่อม LINE ให้ผู้เช่าเพิ่มเพื่อน LINE ของหอ แล้วพิมพ์รหัส <b className="num">{linkCode(inv.tenantId)}</b> ครั้งต่อไปจะส่งบิลให้อัตโนมัติ ระหว่างนี้คัดลอกข้อความด้านล่างไปส่งเองได้
          </p>
        )}
        <textarea readOnly className="h-64 w-full rounded-lg border border-line bg-panel p-3 text-[15px] leading-relaxed" value={shareText} onFocus={(e) => e.currentTarget.select()} />
      </Modal>

      {/* void */}
      <Modal
        open={modal === 'void'}
        onClose={() => setModal(null)}
        title="ยกเลิกใบแจ้งหนี้"
        footer={
          <>
            <Button onClick={() => setModal(null)}>ไม่ยกเลิก</Button>
            <Button
              variant="danger"
              disabled={!reason.trim()}
              onClick={() => {
                voidInvoice(inv.id, reason.trim())
                setModal(null)
                toast('ยกเลิกใบแจ้งหนี้แล้ว')
              }}
            >
              ยืนยันยกเลิกบิล
            </Button>
          </>
        }
      >
        <p className="mb-3">บิลที่ยกเลิกยังอยู่ในระบบพร้อมเหตุผล แต่ไม่นับเป็นยอดค้าง และออกบิลใหม่ของรอบนี้ได้</p>
        <Field label="เหตุผล">
          <input id="void-reason" className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="เช่น จดมิเตอร์ผิด ออกบิลใหม่" />
        </Field>
      </Modal>

      {/* cancel payment */}
      <Modal
        open={!!delPay}
        onClose={() => setDelPay(null)}
        title={`ยกเลิกใบเสร็จ ${delPay?.receiptNo ?? ''}`}
        footer={
          <>
            <Button onClick={() => setDelPay(null)}>ไม่ยกเลิก</Button>
            <Button
              variant="danger"
              disabled={!reason.trim()}
              onClick={() => {
                deletePayment(delPay!.id, reason.trim())
                setDelPay(null)
                toast('ยกเลิกใบเสร็จแล้ว ยอดค้างถูกคืนกลับ')
              }}
            >
              ยืนยัน
            </Button>
          </>
        }
      >
        <p className="mb-3">
          ยอด <b className="num">{num(delPay?.amount ?? 0)} บาท</b> จะกลับมาเป็นยอดค้างของบิลนี้ และบันทึกไว้ในประวัติ
        </p>
        <Field label="เหตุผล">
          <input id="del-pay-reason" className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="เช่น บันทึกยอดผิด" />
        </Field>
      </Modal>
    </>
  )
}

function ItemsEditor({ open, onClose, invoiceId, paid }: { open: boolean; onClose: () => void; invoiceId: string; paid: number }) {
  const inv = useStore((s) => s.invoices.find((i) => i.id === invoiceId))
  const saveItems = useStore((s) => s.saveItems)
  const toast = useToast((s) => s.show)
  const [rows, setRows] = useState<InvoiceItem[]>([])
  const [note, setNote] = useState('')
  useEffect(() => {
    if (open && inv) {
      setRows(inv.items.map((i) => ({ ...i })))
      setNote('')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  if (!inv) return null

  const total = sumAmounts(rows)
  const tooLow = total < paid
  const blank = rows.some((r) => !r.label.trim())
  const patch = (id: string, p: Partial<InvoiceItem>) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...p } : r)))

  const save = () => {
    const before = new Map(inv.items.map((i) => [i.id, i]))
    const final = rows.map((r) => {
      const b = before.get(r.id)
      return r.kind === 'late_fee' && b && b.amount !== r.amount && !r.waived ? { ...r, manual: true } : r
    })
    saveItems(inv.id, final, note.trim() || undefined)
    toast('บันทึกการแก้ไขแล้ว')
    onClose()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`แก้ไขรายการ ${inv.no}`}
      wide
      footer={
        <>
          <Button onClick={onClose}>ยกเลิก</Button>
          <Button variant="primary" disabled={tooLow || blank} onClick={save}>
            บันทึก
          </Button>
        </>
      }
    >
      <div className="space-y-2">
        {rows.map((r) => {
          const isDiscount = r.kind === 'discount'
          return (
            <div key={r.id} className={`grid grid-cols-[minmax(0,1fr)_120px_auto] items-center gap-2 rounded-lg p-2 ${r.waived ? 'bg-good/8' : 'bg-panel'}`}>
              <div>
                <input className={`${inputCls} h-10`} value={r.label} onChange={(e) => patch(r.id, { label: e.target.value })} placeholder="ชื่อรายการ" aria-label="ชื่อรายการ" />
                {r.detail && <div className="mt-0.5 truncate px-1 text-[13px] text-muted">{r.detail}</div>}
              </div>
              <input
                type="number"
                inputMode="decimal"
                className={`${inputCls} num h-10 text-right`}
                disabled={!!r.waived}
                value={r.waived ? r.waived.original : isDiscount ? Math.abs(r.amount) : r.amount}
                onChange={(e) => {
                  const v = Number(e.target.value) || 0
                  patch(r.id, { amount: isDiscount ? -Math.abs(v) : v })
                }}
                aria-label="จำนวนเงิน"
              />
              <div className="flex items-center gap-1">
                {r.waived ? (
                  <Button size="sm" variant="ghost" onClick={() => patch(r.id, { amount: r.waived!.original, waived: undefined })}>
                    เก็บ
                  </Button>
                ) : (
                  !isDiscount && (
                    <Button size="sm" variant="ghost" onClick={() => patch(r.id, { waived: { reason: note.trim() || 'ยกเว้นโดยผู้ดูแล', at: new Date().toISOString(), original: r.amount }, amount: 0 })}>
                      ยกเว้น
                    </Button>
                  )
                )}
                <button type="button" aria-label="ลบรายการ" className="grid size-9 place-items-center rounded-lg text-muted hover:bg-bad/10 hover:text-bad" onClick={() => setRows((rs) => rs.filter((x) => x.id !== r.id))}>
                  <Trash2 size={17} />
                </button>
              </div>
              {isDiscount && <div className="col-span-3 -mt-1 px-1 text-[13px] text-good">ส่วนลด หักออกจากยอดรวม</div>}
            </div>
          )
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" icon={<Plus size={16} />} onClick={() => setRows((rs) => [...rs, { id: uid(), kind: 'other', label: '', amount: 0 }])}>
          เพิ่มรายการ
        </Button>
        <Button size="sm" icon={<Percent size={16} />} onClick={() => setRows((rs) => [...rs, { id: uid(), kind: 'discount', label: 'ส่วนลด', amount: 0 }])}>
          เพิ่มส่วนลด
        </Button>
      </div>
      <Field label="เหตุผลการแก้ไข (บันทึกในประวัติ)" className="mt-4">
        <input id="edit-note" className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="เช่น ค่าซ่อมก๊อกน้ำ / ลดให้เพราะน้ำไม่ไหล 2 วัน" />
      </Field>
      <div className="mt-4 flex items-baseline justify-between border-t border-line pt-3">
        <span className="text-muted">ยอดรวมใหม่</span>
        <span className="num text-2xl font-semibold">{num(total)} บาท</span>
      </div>
      {tooLow && <p className="mt-2 text-[15px] text-bad">ยอดรวมน้อยกว่าที่ผู้เช่าชำระแล้ว ({num(paid)} บาท) ให้ยกเลิกใบเสร็จก่อน</p>}
      {blank && <p className="mt-2 text-[15px] text-bad">กรุณาใส่ชื่อทุกรายการ</p>}
    </Modal>
  )
}
