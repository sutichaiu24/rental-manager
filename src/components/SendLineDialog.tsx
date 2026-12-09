import { useEffect, useMemo, useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { useStore, useToast } from '../lib/store'
import { useInvoiceCalcs } from '../lib/hooks'
import { invoiceShareText } from '../lib/billing'
import { num, periodLabel, thDateTime } from '../lib/format'
import { Badge, Button, Modal, copyText } from './ui'
import { linkCode } from './LineChat'

type Kind = 'bill' | 'reminder'

/** One-button "send this round's bills (or overdue reminders) to every linked tenant" */
export function SendLineDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const st = useStore()
  const calcs = useInvoiceCalcs()
  const toast = useToast((s) => s.show)

  const { bills, reminders, period } = useMemo(() => {
    const openInv = st.invoices.filter((i) => !i.voided && (calcs.get(i.id)?.balance ?? 0) > 0)
    const period = openInv.reduce((m, i) => (i.period > m ? i.period : m), '')
    const byRoom = (a: (typeof openInv)[number], b: (typeof openInv)[number]) =>
      (st.rooms.find((r) => r.id === a.roomId)?.number ?? '').localeCompare(st.rooms.find((r) => r.id === b.roomId)?.number ?? '')
    return {
      period,
      bills: openInv.filter((i) => i.period === period && !i.lineSentAt).sort(byRoom),
      reminders: openInv.filter((i) => (calcs.get(i.id)?.overdueDays ?? 0) > 0).sort(byRoom),
    }
  }, [st.invoices, st.rooms, calcs])

  const [kind, setKind] = useState<Kind>('bill')
  useEffect(() => {
    // open on whichever tab has something to send right now
    if (open) setKind(bills.some((i) => st.tenants.find((t) => t.id === i.tenantId)?.line) || !reminders.length ? 'bill' : 'reminder')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const list = kind === 'bill' ? bills : reminders
  const tenantOf = (id: string) => st.tenants.find((t) => t.id === id)
  const linked = list.filter((i) => tenantOf(i.tenantId)?.line)
  const unlinked = list.filter((i) => !tenantOf(i.tenantId)?.line)

  const send = () => {
    const n = st.sendBills(
      linked.map((i) => i.id),
      kind,
    )
    toast(kind === 'bill' ? `ส่งบิลทาง LINE แล้ว ${n} ห้อง` : `ส่งข้อความเตือนทาง LINE แล้ว ${n} ห้อง`)
    onClose()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="ส่งทาง LINE"
      footer={
        <>
          <Button onClick={onClose}>ปิด</Button>
          <Button variant="primary" disabled={!linked.length} onClick={send}>
            {kind === 'bill' ? `ส่งบิล ${linked.length} ห้อง` : `ส่งข้อความเตือน ${linked.length} ห้อง`}
          </Button>
        </>
      }
    >
      <div className="mb-4 grid grid-cols-2 gap-1 rounded-lg bg-panel p-1">
        {(
          [
            ['bill', `บิลที่ยังไม่ได้ส่ง (${bills.length})`],
            ['reminder', `เตือนห้องเกินกำหนด (${reminders.length})`],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setKind(k)}
            className={`h-10 rounded-md px-2 text-[15px] transition ${kind === k ? 'bg-bg font-medium shadow-sm' : 'text-muted hover:text-ink'}`}
          >
            {label}
          </button>
        ))}
      </div>

      <p className="mb-3 text-[15px] text-muted">
        {kind === 'bill'
          ? `ใบแจ้งหนี้รอบ${period ? periodLabel(period) : 'ล่าสุด'} ผู้เช่าจะได้รับบิลพร้อม QR พร้อมเพย์ในแชต LINE ของหอ จ่ายแล้วส่งสลิปกลับมาในแชตเดียวกัน`
          : 'ส่งข้อความเตือนพร้อมยอดค้างและ QR ชำระเงินไปที่แชต LINE ของผู้เช่า'}
      </p>

      {list.length === 0 ? (
        <p className="rounded-lg bg-good/10 p-4 text-center text-good">{kind === 'bill' ? 'ส่งบิลรอบนี้ครบทุกห้องแล้ว' : 'ไม่มีห้องเกินกำหนด'}</p>
      ) : (
        <>
          {linked.length > 0 && (
            <ul className="mb-4 flex flex-wrap gap-1.5">
              {linked.map((i) => (
                <li key={i.id} className="inline-flex h-8 items-center gap-1 rounded-full bg-good/10 px-3 text-sm text-good">
                  <Check size={14} />
                  <span className="num">{st.rooms.find((r) => r.id === i.roomId)?.number}</span>
                  {kind === 'reminder' && <span className="text-good/80">{periodLabel(i.period, true)}</span>}
                  <span className="num text-good/80">{num(calcs.get(i.id)!.balance)}</span>
                </li>
              ))}
            </ul>
          )}
          {unlinked.length > 0 && (
            <div>
              <div className="mb-1 font-medium">ยังไม่เชื่อม LINE {unlinked.length} ห้อง</div>
              <p className="mb-2 text-[13px] text-muted">คัดลอกข้อความไปส่งเอง หรือให้ผู้เช่าเพิ่มเพื่อน LINE ของหอแล้วพิมพ์รหัสห้อง ครั้งต่อไปจะส่งให้อัตโนมัติ</p>
              <ul className="divide-y divide-line rounded-lg border border-line">
                {unlinked.map((i) => {
                  const room = st.rooms.find((r) => r.id === i.roomId)
                  const t = tenantOf(i.tenantId)
                  return (
                    <li key={i.id} className="flex items-center gap-3 px-3 py-2">
                      <b className="num w-10">{room?.number}</b>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{t?.name}</span>
                        <span className="text-[13px] text-muted">
                          {periodLabel(i.period, true)} · {num(calcs.get(i.id)!.balance)} บาท · รหัสเชื่อม <span className="num font-medium text-ink">{linkCode(i.tenantId)}</span>
                        </span>
                      </span>
                      <Button
                        size="sm"
                        icon={<Copy size={15} />}
                        onClick={async () => {
                          const ok = await copyText(invoiceShareText(i, calcs.get(i.id)!, room, t, st.settings))
                          toast(ok ? `คัดลอกบิลห้อง ${room?.number} แล้ว` : 'คัดลอกไม่ได้ในเบราว์เซอร์นี้')
                        }}
                      >
                        คัดลอก
                      </Button>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
        </>
      )}
      {kind === 'bill' && bills.length === 0 && st.invoices.some((i) => i.period === period && i.lineSentAt) && (
        <p className="mt-3 text-[13px] text-muted">
          ส่งล่าสุด {thDateTime(st.invoices.filter((i) => i.period === period && i.lineSentAt).reduce((m, i) => (i.lineSentAt! > m ? i.lineSentAt! : m), ''))}
          {reminders.length > 0 && <Badge tone="warn" className="ml-2">มี {reminders.length} ห้องเกินกำหนด</Badge>}
        </p>
      )}
    </Modal>
  )
}
