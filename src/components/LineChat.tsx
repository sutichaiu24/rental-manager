import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import { CircleCheck } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useStore } from '../lib/store'
import { calcInvoice } from '../lib/billing'
import { num, periodLabel, thDate, todayStr } from '../lib/format'
import { buildSlipPayload, BANKS } from '../lib/slip'
import type { ChatMsg, Slip } from '../lib/types'

const time = (iso: string) => new Date(iso).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })
const day = (iso: string) => new Date(iso).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' })

/** Sample transfer slip drawn by the app for the demo (no bank branding) */
export function DemoSlip({ transRef, small }: { transRef: string; small?: boolean }) {
  const t = useStore((s) => s.demoTransfers[transRef])
  if (!t) return null
  return (
    <div className={`paper rounded-lg border border-neutral-200 text-center font-sans ${small ? 'w-[168px] p-2.5 text-[11px]' : 'w-[240px] p-4 text-[13px]'}`}>
      <div className="rounded bg-neutral-100 py-0.5 text-[10px] text-neutral-500">สลิปตัวอย่าง (เดโม)</div>
      <CircleCheck className="mx-auto mt-2 text-[#1f7a4a]" size={small ? 20 : 28} />
      <div className="font-semibold">โอนเงินสำเร็จ</div>
      <div className={`num font-bold ${small ? 'text-[17px]' : 'text-[24px]'}`}>{num(t.amount)} บาท</div>
      <div className="text-neutral-500">
        {day(t.date)} {time(t.date)}
      </div>
      <div className="mt-1.5 space-y-0.5 border-t border-dashed border-neutral-300 pt-1.5 text-left">
        <div className="truncate">จาก {t.payer}</div>
        <div className="truncate">ไป {t.receiver}</div>
        <div className="truncate text-neutral-500">{BANKS[t.bankCode]}</div>
      </div>
      <div className="mt-1.5 flex items-end justify-between gap-2 text-left">
        <span className="min-w-0 text-[10px] break-all text-neutral-500">เลขที่รายการ {transRef}</span>
        <QRCodeSVG value={buildSlipPayload(transRef, t.bankCode)} size={small ? 40 : 56} className="shrink-0" />
      </div>
    </div>
  )
}

export function SlipPicture({ slip, small }: { slip: Slip; small?: boolean }) {
  if (slip.image) return <img src={slip.image} alt="สลิป" className={`rounded-lg border border-line object-contain ${small ? 'max-h-[220px] w-[168px]' : 'max-h-[360px] w-[240px]'}`} />
  if (slip.demoRef) return <DemoSlip transRef={slip.demoRef} small={small} />
  return null
}

/** What the tenant sees in the property's LINE OA chat */
export function PhoneChat({ tenantId, children }: { tenantId: string; children?: ReactNode }) {
  const settings = useStore((s) => s.settings)
  const chatAll = useStore((s) => s.chat)
  const invoices = useStore((s) => s.invoices)
  const payments = useStore((s) => s.payments)
  const slips = useStore((s) => s.slips)
  const rooms = useStore((s) => s.rooms)
  const chat = useMemo(() => chatAll.filter((m) => m.tenantId === tenantId), [chatAll, tenantId])
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = end.current?.parentElement
    if (el) el.scrollTop = el.scrollHeight
  }, [chat.length, tenantId])

  const initial = settings.lineOaName.replace(/[\sะ-ฺเ-๎]/g, '').slice(0, 1) || 'R'

  const render = (m: ChatMsg) => {
    if (m.from === 'tenant') {
      const slip = slips.find((x) => x.id === m.slipId)
      return slip ? <SlipPicture slip={slip} small /> : <Bubble me>{m.text}</Bubble>
    }
    if (m.kind === 'text') return <Bubble>{m.text}</Bubble>
    const inv = invoices.find((i) => i.id === m.invoiceId)
    if (!inv) return null
    const room = rooms.find((r) => r.id === inv.roomId)
    if (m.kind === 'receipt') {
      const p = payments.find((x) => x.id === m.paymentId)
      if (!p) return <Bubble>ยกเลิกใบเสร็จแล้ว</Bubble>
      const paidUpTo = payments.filter((x) => x.invoiceId === inv.id && x.at <= p.at).reduce((s, x) => s + x.amount, 0)
      const left = Math.max(0, calcInvoice(inv, [], todayStr()).total - paidUpTo)
      return (
        <Card head="รับชำระแล้ว" color="#1f7a4a">
          <div className="num text-[22px] font-bold">{num(p.amount)} บาท</div>
          <div className="text-neutral-500">
            ห้อง {room?.number} · {periodLabel(inv.period, true)}
          </div>
          <div className="mt-1 text-neutral-500">ใบเสร็จ {p.receiptNo}</div>
          <div className={`mt-1.5 rounded px-2 py-1 font-medium ${left > 0 ? 'bg-amber-50 text-[#a95f00]' : 'bg-green-50 text-[#1f7a4a]'}`}>
            {left > 0 ? `คงเหลือ ${num(left)} บาท` : 'ชำระครบแล้ว ขอบคุณครับ/ค่ะ'}
          </div>
        </Card>
      )
    }
    const c = calcInvoice(inv, payments.filter((x) => x.at <= m.at), todayStr())
    const reminder = m.kind === 'reminder'
    return (
      <Card head={reminder ? 'แจ้งเตือนค้างชำระ' : 'ใบแจ้งหนี้'} color={reminder ? '#c40f09' : settings.accent}>
        <div className="text-neutral-500">
          ห้อง {room?.number} · รอบ{periodLabel(inv.period, true)}
        </div>
        <div className="num text-[22px] font-bold">{num(reminder ? c.balance : c.total)} บาท</div>
        <div className={reminder ? 'text-[#c40f09]' : 'text-neutral-500'}>ครบกำหนด {thDate(inv.dueDate)}</div>
        <div className="mt-2 rounded bg-neutral-100 py-1.5 text-center font-medium" style={{ color: settings.accent }}>
          ดูบิลและสแกนจ่าย
        </div>
      </Card>
    )
  }

  let lastDay = ''
  return (
    <div className="mx-auto w-full max-w-[360px] overflow-hidden rounded-[28px] border-[6px] border-neutral-800 bg-neutral-800 shadow-xl">
      <div className="flex items-center gap-2.5 bg-[#273246] px-3 py-2.5 text-white">
        <span className="grid size-8 place-items-center rounded-full text-sm font-bold" style={{ background: settings.accent }}>
          {initial}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] font-semibold">{settings.lineOaName}</span>
          <span className="block text-[11px] opacity-70">LINE Official Account · ห้อง {rooms.find((r) => r.tenantId === tenantId)?.number}</span>
        </span>
      </div>
      <div className="h-[clamp(300px,52dvh,440px)] space-y-2 overflow-y-auto bg-[#a9bdd6] px-3 py-3 text-[13px]">
        {chat.length === 0 && <div className="mt-24 text-center text-[13px] text-neutral-700">ยังไม่มีข้อความ</div>}
        {chat.map((m) => {
          const d = day(m.at)
          const showDay = d !== lastDay
          lastDay = d
          return (
            <div key={m.id}>
              {showDay && <div className="my-2 text-center"><span className="rounded-full bg-black/20 px-2.5 py-0.5 text-[11px] text-white">{d}</span></div>}
              <div className={`flex items-end gap-1.5 ${m.from === 'tenant' ? 'justify-end' : ''}`}>
                {m.from === 'oa' && (
                  <span className="grid size-7 shrink-0 place-items-center self-start rounded-full text-[11px] font-bold text-white" style={{ background: settings.accent }}>
                    {initial}
                  </span>
                )}
                {m.from === 'tenant' && <span className="text-[10px] text-neutral-700">{time(m.at)}</span>}
                {render(m)}
                {m.from === 'oa' && <span className="text-[10px] text-neutral-700">{time(m.at)}</span>}
              </div>
            </div>
          )
        })}
        <div ref={end} />
      </div>
      {children && <div className="bg-bg p-3">{children}</div>}
    </div>
  )
}

function Bubble({ children, me }: { children: ReactNode; me?: boolean }) {
  return <div className={`max-w-[220px] rounded-2xl px-3 py-2 leading-snug ${me ? 'rounded-br-sm bg-[#8de055] text-neutral-900' : 'rounded-tl-sm bg-white text-neutral-900'}`}>{children}</div>
}

function Card({ head, color, children }: { head: string; color: string; children: ReactNode }) {
  return (
    <div className="paper w-[220px] overflow-hidden rounded-2xl rounded-tl-sm font-sans">
      <div className="px-3 py-1.5 text-[12px] font-semibold text-white" style={{ background: color }}>
        {head}
      </div>
      <div className="px-3 py-2">{children}</div>
    </div>
  )
}

/** 6-digit code a tenant types into the OA chat to link their room (stable per tenant) */
export function linkCode(tenantId: string): string {
  let h = 7
  for (const ch of tenantId) h = (h * 31 + ch.charCodeAt(0)) % 1_000_000
  return String(h).padStart(6, '0')
}
