import { QRCodeSVG } from 'qrcode.react'
import type { Invoice, Payment, Room, Settings, Tenant } from '../lib/types'
import { METHOD_LABEL, type InvoiceCalc } from '../lib/billing'
import { bahtText, num2, periodLabel, thDate, thDateLong } from '../lib/format'
import { formatPromptPayId, isDemoPromptPay, promptPayPayload } from '../lib/promptpay'

interface Props {
  inv: Invoice
  calc: InvoiceCalc
  room?: Room
  tenant?: Tenant
  settings: Settings
  /** other unpaid invoices of this tenant, shown as a reminder line */
  arrears?: number
  /** when set, render the receipt for this payment instead of the invoice */
  receipt?: { payment: Payment; paidBefore: number }
  printable?: boolean
  className?: string
}

export function DocHeader({ settings: s, title, titleEn }: { settings: Settings; title: string; titleEn: string }) {
  // first letter without Thai vowel/tone marks, e.g. "บ้านสุขใจ" → "บ"
  const initial = s.propertyName.replace(/[\s\u0E30-\u0E3A\u0E40-\u0E4E]/g, '').slice(0, 1) || 'R'
  return (
    <div className="flex flex-col gap-3 border-b-2 pb-4 @md:flex-row @md:items-start @md:justify-between @md:gap-4" style={{ borderColor: s.accent }}>
      <div className="flex min-w-0 items-start gap-3">
        {s.logo ? (
          <img src={s.logo} alt="" className="size-16 shrink-0 rounded-lg object-contain" />
        ) : (
          <div className="grid size-16 shrink-0 place-items-center rounded-lg text-2xl font-bold text-white" style={{ background: s.accent }}>
            {initial}
          </div>
        )}
        <div className="min-w-0 text-[13px] leading-snug">
          <div className="text-[19px] leading-tight font-bold" style={{ color: s.accent }}>
            {s.propertyName || 'ชื่อหอพัก'}
          </div>
          {s.address && <div className="mt-0.5">{s.address}</div>}
          <div className="mt-0.5 flex flex-wrap gap-x-3">
            {s.phone && <span>โทร {s.phone}</span>}
            {s.lineId && <span>LINE {s.lineId}</span>}
          </div>
          {s.taxId && <div>เลขประจำตัวผู้เสียภาษี {s.taxId}</div>}
        </div>
      </div>
      <div className="shrink-0 @md:text-right">
        <div className="text-[22px] leading-tight font-bold">{title}</div>
        <div className="text-[13px] tracking-wide text-neutral-500">{titleEn}</div>
      </div>
    </div>
  )
}

export function InvoiceDocument({ inv, calc, room, tenant, settings: s, arrears = 0, receipt, printable = true, className = '' }: Props) {
  const isReceipt = !!receipt
  const qrAmount = !isReceipt && calc.balance > 0 ? calc.balance : undefined
  const payload = qrAmount && s.promptPayId ? promptPayPayload(s.promptPayId, qrAmount) : null
  const stamp = isReceipt ? null : calc.status === 'paid' ? { t: 'ชำระแล้ว', c: '#1f7a4a' } : calc.status === 'void' ? { t: 'ยกเลิก', c: '#888' } : calc.status === 'partial' ? { t: 'ชำระบางส่วน', c: '#a95f00' } : null

  return (
    <article className={`paper @container ${printable ? 'print-area' : ''} relative mx-auto w-full max-w-[794px] rounded-md p-[clamp(16px,4vw,40px)] text-[14px] shadow-[0_1px_3px_rgb(0_0_0/.12),0_8px_24px_rgb(0_0_0/.06)] ${className}`}>
      <DocHeader settings={s} title={isReceipt ? 'ใบเสร็จรับเงิน' : 'ใบแจ้งหนี้'} titleEn={isReceipt ? 'RECEIPT' : 'INVOICE'} />

      <div className="mt-4 grid grid-cols-1 gap-3 @lg:grid-cols-2">
        <div className="rounded-md bg-neutral-100 px-3 py-2">
          <div className="text-[12px] text-neutral-500">ผู้เช่า</div>
          <div className="font-semibold">{tenant?.name ?? '-'}</div>
          <div>
            ห้อง <b>{room?.number ?? '-'}</b> · {room?.type}
          </div>
          {tenant?.phone && <div className="text-neutral-600">โทร {tenant.phone}</div>}
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5 self-start px-1 @lg:text-right [&_dd]:font-semibold [&_dt]:text-neutral-500">
          {isReceipt ? (
            <>
              <dt>เลขที่ใบเสร็จ</dt>
              <dd>{receipt.payment.receiptNo}</dd>
              <dt>วันที่ชำระ</dt>
              <dd>{thDateLong(receipt.payment.date)}</dd>
              <dt>อ้างอิงใบแจ้งหนี้</dt>
              <dd>{inv.no}</dd>
            </>
          ) : (
            <>
              <dt>เลขที่</dt>
              <dd>{inv.no}</dd>
              <dt>วันที่ออก</dt>
              <dd>{thDate(inv.issueDate)}</dd>
              <dt>ครบกำหนดชำระ</dt>
              <dd style={{ color: calc.overdueDays > 0 ? '#c40f09' : undefined }}>{thDate(inv.dueDate)}</dd>
            </>
          )}
          <dt>รอบบิล</dt>
          <dd>{periodLabel(inv.period)}</dd>
        </dl>
      </div>

      <table className="mt-5 w-full border-collapse">
        <thead>
          <tr className="text-left text-[13px] text-white" style={{ background: s.accent }}>
            <th className="w-8 px-2 py-1.5 font-semibold">#</th>
            <th className="px-2 py-1.5 font-semibold">รายการ</th>
            <th className="px-2 py-1.5 text-right font-semibold">จำนวนเงิน (บาท)</th>
          </tr>
        </thead>
        <tbody>
          {inv.items.map((it, i) => (
            <tr key={it.id} className="border-b border-neutral-200 align-top">
              <td className="px-2 py-1.5 text-neutral-500">{i + 1}</td>
              <td className="px-2 py-1.5">
                <div className={it.waived ? 'text-neutral-500' : ''}>
                  {it.label}
                  {it.waived && <span className="ml-1.5 rounded bg-neutral-200 px-1.5 text-[12px] text-neutral-700">ยกเว้น</span>}
                </div>
                {it.detail && <div className="text-[12px] text-neutral-500">{it.detail}</div>}
              </td>
              <td className="num nowrap px-2 py-1.5 text-right">
                {it.waived ? (
                  <>
                    <s className="mr-2 text-neutral-400">{num2(it.waived.original)}</s>0.00
                  </>
                ) : (
                  num2(it.amount)
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-3 flex flex-col-reverse gap-4 @lg:flex-row @lg:items-start @lg:justify-between">
        <div className="text-[13px] @lg:max-w-[55%]">
          {calc.waivedTotal > 0 && <div className="mb-1 text-neutral-600">ส่วนที่ได้รับการยกเว้น {num2(calc.waivedTotal)} บาท</div>}
          {!isReceipt && arrears > 0 && (
            <div className="mb-1 rounded bg-red-50 px-2 py-1 text-[#c40f09]">มียอดค้างชำระจากรอบก่อน {num2(arrears)} บาท (แยกใบแจ้งหนี้)</div>
          )}
        </div>
        <dl className="num grid min-w-[260px] grid-cols-[1fr_auto] gap-x-6 gap-y-1 text-right">
          <dt className="text-neutral-600">รวมทั้งสิ้น</dt>
          <dd>{num2(calc.total)}</dd>
          {isReceipt ? (
            <>
              {receipt.paidBefore > 0 && (
                <>
                  <dt className="text-neutral-600">ชำระก่อนหน้า</dt>
                  <dd>{num2(receipt.paidBefore)}</dd>
                </>
              )}
              <dt className="text-[16px] font-bold">รับชำระครั้งนี้</dt>
              <dd className="text-[16px] font-bold">{num2(receipt.payment.amount)}</dd>
              <dt className="text-neutral-600">คงเหลือค้างชำระ</dt>
              <dd>{num2(Math.max(0, calc.total - receipt.paidBefore - receipt.payment.amount))}</dd>
            </>
          ) : (
            <>
              {calc.paid > 0 && (
                <>
                  <dt className="text-neutral-600">ชำระแล้ว</dt>
                  <dd>-{num2(calc.paid)}</dd>
                </>
              )}
              <dt className="border-t border-neutral-300 pt-1 text-[16px] font-bold">ยอดที่ต้องชำระ</dt>
              <dd className="border-t border-neutral-300 pt-1 text-[16px] font-bold">{num2(calc.balance)}</dd>
            </>
          )}
        </dl>
      </div>
      <div className="mt-2 rounded-md px-3 py-1.5 text-center font-semibold" style={{ background: `${s.accent}14`, color: s.accent }}>
        ({bahtText(isReceipt ? receipt.payment.amount : calc.balance)})
      </div>

      {isReceipt ? (
        <div className="mt-5 grid gap-6 @lg:grid-cols-2">
          <div>
            <div>
              ชำระโดย: <b>{METHOD_LABEL[receipt.payment.method]}</b>
            </div>
            {receipt.payment.note && <div className="text-neutral-600">หมายเหตุ: {receipt.payment.note}</div>}
            {s.receiptNote && <div className="mt-2 text-neutral-600">{s.receiptNote}</div>}
          </div>
          <div className="pt-8 text-center">
            <div className="mx-auto w-56 border-b border-dotted border-neutral-500" />
            <div className="mt-1">ผู้รับเงิน ({s.staffName})</div>
          </div>
        </div>
      ) : (
        calc.balance > 0 && (
          <div className="mt-5 flex flex-col gap-4 rounded-md border border-neutral-200 p-3 @lg:flex-row @lg:items-center">
            {payload && (
              <div className="shrink-0 text-center">
                <div className="mx-auto w-fit rounded bg-[#113566] px-2 py-0.5 text-[11px] font-bold tracking-wide text-white">PromptPay</div>
                <QRCodeSVG value={payload} size={128} level="M" className="mx-auto mt-1" />
                {isDemoPromptPay(s.promptPayId) && <div className="text-[11px] text-neutral-500">QR ตัวอย่าง ใช้จ่ายจริงไม่ได้</div>}
              </div>
            )}
            <div className="text-[13px] leading-relaxed">
              <div className="text-[15px] font-semibold">ช่องทางชำระเงิน</div>
              {s.promptPayId && <div>พร้อมเพย์ {formatPromptPayId(s.promptPayId)} (สแกน QR ยอด {num2(calc.balance)} บาท)</div>}
              {s.bankAccountNo && (
                <div>
                  {s.bankName} เลขที่ {s.bankAccountNo}
                  <br />
                  ชื่อบัญชี {s.bankAccountName}
                </div>
              )}
              {s.invoiceNote && <div className="mt-1 text-neutral-600">{s.invoiceNote}</div>}
            </div>
          </div>
        )
      )}

      {stamp && (
        <div className="pointer-events-none absolute top-28 right-8 @lg:top-24 @lg:right-48">
          <div className="stamp text-[20px]" style={{ color: stamp.c }}>
            {stamp.t}
          </div>
        </div>
      )}
    </article>
  )
}
