import { useMemo, useState } from 'react'
import { Check, CircleCheck, TriangleAlert, Upload, X } from 'lucide-react'
import { useStore, useToast, type DemoPay } from '../lib/store'
import { useInvoiceCalcs } from '../lib/hooks'
import { num, periodLabel, thDateTime } from '../lib/format'
import { href } from '../lib/router'
import { readSlipImage } from '../lib/slip'
import type { Slip } from '../lib/types'
import { Badge, Button, Card, Empty, Field, Modal, PageHeader, inputCls } from '../components/ui'
import { PhoneChat, SlipPicture } from '../components/LineChat'

export function Slips() {
  const slips = useStore((s) => s.slips)
  const tenants = useStore((s) => s.tenants)
  const rooms = useStore((s) => s.rooms)
  const invoices = useStore((s) => s.invoices)
  const demoTenantPays = useStore((s) => s.demoTenantPays)
  const calcs = useInvoiceCalcs()
  const toast = useToast((s) => s.show)
  const [uploadOpen, setUploadOpen] = useState(false)

  const pending = slips.filter((s) => s.status === 'pending').sort((a, b) => a.receivedAt.localeCompare(b.receivedAt))
  const done = slips
    .filter((s) => s.status !== 'pending')
    .sort((a, b) => (b.decidedAt ?? b.receivedAt).localeCompare(a.decidedAt ?? a.receivedAt))
    .slice(0, 10)
  const owed = (tenantId: string) => invoices.filter((i) => i.tenantId === tenantId).reduce((s, i) => s + (calcs.get(i.id)?.balance ?? 0), 0)
  const linked = tenants.filter((t) => t.active && t.line).sort((a, b) => (rooms.find((r) => r.id === a.roomId)?.number ?? '').localeCompare(rooms.find((r) => r.id === b.roomId)?.number ?? ''))
  // start with a room that owes and has no slip waiting, so "send slip" shows the happy path
  const [who, setWho] = useState(() => (linked.find((t) => owed(t.id) > 0 && !pending.some((x) => x.tenantId === t.id)) ?? linked.find((t) => owed(t.id) > 0) ?? linked[0])?.id ?? '')
  const roomNo = (tenantId: string) => rooms.find((r) => r.tenantId === tenantId || r.id === tenants.find((t) => t.id === tenantId)?.roomId)?.number
  const whoOwes = who ? owed(who) : 0
  // the demo "full" transfer pays the oldest open bill exactly
  const nextBill = invoices.filter((i) => i.tenantId === who && (calcs.get(i.id)?.balance ?? 0) > 0).sort((a, b) => a.period.localeCompare(b.period))[0]
  const nextBal = nextBill ? (calcs.get(nextBill.id)?.balance ?? 0) : 0

  const pay = (mode: DemoPay) => {
    const slip = demoTenantPays(who, mode)
    if (!slip) return toast(mode === 'duplicate' ? 'ห้องนี้ยังไม่เคยส่งสลิป' : 'ห้องนี้ไม่มียอดค้าง')
    if (slip.status === 'approved') toast('สลิปถูกต้อง ระบบรับเงินและส่งใบเสร็จทาง LINE ให้แล้ว')
    else if (slip.status === 'rejected') toast(`ระบบไม่รับสลิปนี้: ${slip.rejectReason}`)
    else toast('สลิปเข้ารายการรอตรวจแล้ว')
  }

  return (
    <>
      <PageHeader
        title={pending.length ? `สลิปรอตรวจ ${pending.length} ใบ` : 'ไม่มีสลิปรอตรวจ'}
        sub="ผู้เช่าส่งสลิปในแชต LINE ของหอ ถ้าสลิปถูกต้องและยอดตรงกับบิล ระบบจะรับเงินและส่งใบเสร็จให้เอง"
        actions={
          <Button icon={<Upload size={18} />} onClick={() => setUploadOpen(true)}>
            อัปโหลดสลิป
          </Button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <div className="flex flex-col gap-4 lg:col-start-1">
          {pending.length ? (
            pending.map((s) => <PendingSlip key={s.id} slip={s} />)
          ) : (
            <Card>
              <Empty>ตรวจครบทุกใบแล้ว ลองกด "ส่งสลิป" ในหน้าจอ LINE ตัวอย่าง</Empty>
            </Card>
          )}
        </div>

        <Card title="ตรวจแล้วล่าสุด" className="lg:col-start-1">
          <ul className="divide-y divide-line">
            {done.map((s) => (
              <li key={s.id}>
                <a href={s.invoiceId ? href(`invoice/${s.invoiceId}`) : undefined} className="flex items-center gap-3 px-4 py-2.5 hover:bg-panel">
                  <span className="num w-10 font-semibold">{roomNo(s.tenantId)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px]">{tenants.find((t) => t.id === s.tenantId)?.name}</span>
                    <span className="block truncate text-[13px] text-muted">{s.status === 'rejected' ? s.rejectReason : thDateTime(s.decidedAt ?? s.receivedAt)}</span>
                  </span>
                  <span className="num">{s.amount !== undefined ? num(s.amount) : '-'}</span>
                  {s.status === 'approved' ? <Badge tone="good">{s.autoApproved ? 'รับอัตโนมัติ' : 'รับแล้ว'}</Badge> : <Badge tone="bad">ไม่รับ</Badge>}
                </a>
              </li>
            ))}
            {!done.length && <li className="px-4 py-6 text-center text-muted">ยังไม่มี</li>}
          </ul>
        </Card>

        <aside className="lg:sticky lg:top-6 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-sm font-medium text-muted">ลองเป็นผู้เช่า: หน้าจอ LINE</span>
            <select id="demo-tenant" className={`${inputCls} h-10 w-auto`} value={who} onChange={(e) => setWho(e.target.value)} aria-label="เลือกห้อง">
              {linked.map((t) => (
                <option key={t.id} value={t.id}>
                  ห้อง {roomNo(t.id)} {owed(t.id) > 0 ? `· ค้าง ${num(owed(t.id))}` : '· จ่ายครบ'}
                </option>
              ))}
            </select>
          </div>
          {who && (
            <PhoneChat tenantId={who}>
              <Button variant="primary" className="w-full" disabled={whoOwes <= 0} onClick={() => pay('full')}>
                {whoOwes > 0 ? `ส่งสลิปโอนครบ ${num(nextBal)} บาท` : 'ห้องนี้จ่ายครบแล้ว'}
              </Button>
              <div className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm">
                <button type="button" className="h-8 text-brand disabled:text-muted" disabled={whoOwes <= 0} onClick={() => pay('partial')}>
                  โอนไม่ครบ
                </button>
                <button type="button" className="h-8 text-brand" onClick={() => pay('duplicate')}>
                  ส่งสลิปเดิมซ้ำ
                </button>
                <button type="button" className="h-8 text-brand disabled:text-muted" disabled={whoOwes <= 0} onClick={() => pay('wrong')}>
                  โอนผิดบัญชี
                </button>
              </div>
            </PhoneChat>
          )}
          <p className="mt-3 text-[13px] text-muted">เดโม: การส่ง LINE และการยืนยันยอดกับธนาคารเป็นการจำลอง ส่วนการอ่าน QR บนสลิปและการจับสลิปซ้ำทำงานจริง</p>
        </aside>
      </div>

      <UploadDialog open={uploadOpen} onClose={() => setUploadOpen(false)} />
    </>
  )
}

/** One plain sentence about the slip, plus the three checks */
function verdict(slip: Slip, balance?: number): { tone: 'good' | 'warn' | 'bad'; text: string } {
  if (slip.bank.status === 'pass' && slip.amount !== undefined) {
    if (balance === undefined || balance <= 0) return { tone: 'warn', text: 'สลิปถูกต้อง แต่ห้องนี้ไม่มียอดค้างแล้ว' }
    const diff = balance - slip.amount
    if (Math.abs(diff) < 0.01) return { tone: 'good', text: 'สลิปถูกต้อง ยอดตรงกับบิล' }
    if (diff > 0)
      return {
        tone: 'warn',
        text: `สลิปถูกต้อง แต่โอนมาไม่ครบ ขาดอีก ${num(diff)} บาท กดรับเงินจะบันทึกเป็นชำระบางส่วน`,
      }
    return { tone: 'warn', text: `สลิปถูกต้อง แต่โอนเกินยอดค้าง ${num(-diff)} บาท` }
  }
  if (slip.bank.status === 'unavailable')
    return {
      tone: 'warn',
      text: 'อ่านสลิปได้ แต่ยังยืนยันยอดกับธนาคารไม่ได้ เช็กยอดในแอปธนาคารก่อนกดรับเงิน',
    }
  return {
    tone: 'warn',
    text: `${slip.bank.message} เช็กยอดในแอปธนาคารก่อนกดรับเงิน`,
  }
}

const REJECT = ['ยอดไม่เข้าบัญชี', 'รูปสลิปไม่ชัด ขอส่งใหม่', 'ไม่ใช่สลิปของห้องนี้']

function PendingSlip({ slip }: { slip: Slip }) {
  const tenant = useStore((s) => s.tenants.find((t) => t.id === slip.tenantId))
  const room = useStore((s) => s.rooms.find((r) => r.id === tenant?.roomId))
  const invoices = useStore((s) => s.invoices)
  const { approveSlip, rejectSlip } = useStore.getState()
  const calcs = useInvoiceCalcs()
  const toast = useToast((s) => s.show)
  const open = useMemo(
    () =>
      invoices
        .filter((i) => i.tenantId === slip.tenantId && (calcs.get(i.id)?.balance ?? 0) > 0)
        .sort((a, b) => a.period.localeCompare(b.period))
        .map((inv) => ({ inv, c: calcs.get(inv.id)! })),
    [invoices, calcs, slip.tenantId],
  )
  const [invId, setInvId] = useState(slip.invoiceId && open.some((x) => x.inv.id === slip.invoiceId) ? slip.invoiceId : open[0]?.inv.id)
  const sel = open.find((x) => x.inv.id === invId)
  const [amount, setAmount] = useState(slip.amount !== undefined ? String(slip.amount) : sel ? String(sel.c.balance) : '')
  const [rejecting, setRejecting] = useState(false)
  const v = verdict(slip, sel?.c.balance)
  const amt = Number(amount)
  const canTake = !!sel && amt > 0 && amt <= sel.c.balance + 0.001
  const checks = [
    { ok: !!slip.qr, label: 'อ่านสลิปได้' },
    { ok: !slip.duplicateOf, label: 'ไม่ใช่สลิปซ้ำ' },
    {
      ok: slip.bank.status === 'pass',
      label: slip.bank.status === 'pass' ? 'ธนาคารยืนยันแล้ว' : 'ยังไม่ได้ยืนยันกับธนาคาร',
    },
  ]

  return (
    <Card className="@container">
      <div className="grid gap-4 p-4 @lg:grid-cols-[auto_minmax(0,1fr)]">
        <div className="justify-self-center">
          <SlipPicture slip={slip} small />
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span className="text-xl font-semibold">ห้อง {room?.number}</span>
            <span className="text-muted">{tenant?.name}</span>
          </div>
          <div className="text-[13px] text-muted">
            ได้รับ {thDateTime(slip.receivedAt)} {slip.source === 'line' ? 'ทาง LINE' : 'จากการอัปโหลด'}
          </div>

          <div className={`mt-3 flex gap-2 rounded-lg p-3 text-[15px] ${v.tone === 'good' ? 'bg-good-soft text-good' : v.tone === 'bad' ? 'bg-bad-soft text-bad' : 'bg-warn-soft text-warn'}`}>
            {v.tone === 'good' ? <CircleCheck size={19} className="mt-0.5 shrink-0" /> : <TriangleAlert size={19} className="mt-0.5 shrink-0" />}
            <span>{v.text}</span>
          </div>
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
            {checks.map((c) => (
              <li key={c.label} className={`inline-flex items-center gap-1 ${c.ok ? 'text-good' : 'text-muted'}`}>
                {c.ok ? <Check size={14} /> : <X size={14} />}
                {c.label}
              </li>
            ))}
          </ul>

          {open.length ? (
            <div className="mt-3 grid gap-3 @md:grid-cols-2">
              <Field label="เป็นค่าบิล">
                <select className={inputCls} value={invId} onChange={(e) => setInvId(e.target.value)}>
                  {open.map((x) => (
                    <option key={x.inv.id} value={x.inv.id}>
                      {periodLabel(x.inv.period, true)} · ค้าง {num(x.c.balance)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="ยอดที่ได้รับ (บาท)">
                <input type="number" inputMode="decimal" className={`${inputCls} num font-semibold`} value={amount} onChange={(e) => setAmount(e.target.value)} />
              </Field>
            </div>
          ) : (
            <p className="mt-3 text-[15px] text-muted">ห้องนี้ไม่มียอดค้าง</p>
          )}

          {rejecting ? (
            <div className="mt-3">
              <div className="mb-1.5 text-sm font-medium">ไม่รับเพราะ (ระบบแจ้งผู้เช่าทาง LINE)</div>
              <div className="flex flex-wrap gap-2">
                {REJECT.map((r) => (
                  <Button
                    key={r}
                    size="sm"
                    onClick={() => {
                      rejectSlip(slip.id, r)
                      toast('ไม่รับสลิป และแจ้งผู้เช่าแล้ว')
                    }}
                  >
                    {r}
                  </Button>
                ))}
                <Button size="sm" variant="ghost" onClick={() => setRejecting(false)}>
                  ยกเลิก
                </Button>
              </div>
            </div>
          ) : (
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                variant="primary"
                icon={<Check size={18} />}
                disabled={!canTake}
                onClick={() => {
                  approveSlip(slip.id, { invoiceId: invId, amount: amt })
                  toast(`รับเงิน ${num(amt)} บาท ส่งใบเสร็จให้ผู้เช่าแล้ว`)
                }}
              >
                รับเงิน {amt > 0 ? num(amt) : ''}
              </Button>
              <Button variant="danger" onClick={() => setRejecting(true)}>
                ไม่รับ
              </Button>
            </div>
          )}
        </div>
      </div>
    </Card>
  )
}

function UploadDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const tenants = useStore((s) => s.tenants)
  const rooms = useStore((s) => s.rooms)
  const receiveSlip = useStore((s) => s.receiveSlip)
  const toast = useToast((s) => s.show)
  const [tenantId, setTenantId] = useState('')
  const [busy, setBusy] = useState(false)
  const occupied = rooms.filter((r) => r.status === 'occupied' && r.tenantId).sort((a, b) => a.number.localeCompare(b.number))

  const onFile = async (file?: File) => {
    if (!file || !tenantId) return
    setBusy(true)
    try {
      const { raw, preview } = await readSlipImage(file)
      const slip = receiveSlip({
        tenantId,
        source: 'upload',
        qrRaw: raw,
        image: preview,
      })
      toast(slip.status === 'rejected' ? `ไม่รับ: ${slip.rejectReason}` : slip.qr ? 'อ่านสลิปได้ เพิ่มในรายการรอตรวจแล้ว' : 'หา QR บนสลิปไม่เจอ เพิ่มในรายการรอตรวจให้เช็กเอง')
      onClose()
    } catch {
      toast('เปิดรูปนี้ไม่ได้ ลองรูปอื่น')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="อัปโหลดสลิป">
      <p className="mb-4 text-[15px] text-muted">ใช้เมื่อผู้เช่าส่งสลิปทางช่องทางอื่น ระบบจะอ่าน QR บนสลิปและเช็กว่าเคยใช้แล้วหรือยัง</p>
      <Field label="ห้อง">
        <select id="upload-room" className={inputCls} value={tenantId} onChange={(e) => setTenantId(e.target.value)}>
          <option value="">เลือกห้อง</option>
          {occupied.map((r) => (
            <option key={r.id} value={r.tenantId}>
              ห้อง {r.number} · {tenants.find((t) => t.id === r.tenantId)?.name}
            </option>
          ))}
        </select>
      </Field>
      <label
        className={`mt-4 flex h-28 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-[#cbc9dd] text-muted transition hover:bg-[#f8f6fd] ${!tenantId || busy ? 'pointer-events-none opacity-50' : ''}`}
      >
        <Upload size={22} />
        <span className="font-medium text-ink">{busy ? 'กำลังอ่านสลิป...' : 'เลือกรูปสลิป'}</span>
        <span className="text-[13px]">รูปจากแอปธนาคาร (JPG, PNG)</span>
        <input type="file" accept="image/*" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
      </label>
    </Modal>
  )
}
