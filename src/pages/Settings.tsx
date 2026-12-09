import { useMemo, useState, type ReactNode } from 'react'
import { RotateCcw, Trash2, Upload } from 'lucide-react'
import { useStore, useToast } from '../lib/store'
import { useInvoiceCalcs } from '../lib/hooks'
import { num } from '../lib/format'
import type { LateFeeMode, Settings } from '../lib/types'
import { InvoiceDocument } from '../components/InvoiceDocument'
import { Button, Card, Field, Modal, PageHeader, inputCls } from '../components/ui'

const ACCENTS = ['#2e6f8e', '#1d6b48', '#1f3a68', '#8c1d2c', '#b4531a', '#222222']

export function SettingsPage() {
  const s = useStore((st) => st.settings)
  const update = useStore((st) => st.updateSettings)
  const invoices = useStore((st) => st.invoices)
  const rooms = useStore((st) => st.rooms)
  const tenants = useStore((st) => st.tenants)
  const resetDemo = useStore((st) => st.resetDemo)
  const calcs = useInvoiceCalcs()
  const toast = useToast((t) => t.show)
  const [confirmReset, setConfirmReset] = useState(false)

  // preview with a real overdue invoice so the QR, late fee and arrears show
  const sample = useMemo(() => {
    const open = invoices.filter((i) => (calcs.get(i.id)?.balance ?? 0) > 0)
    return open.find((i) => i.items.some((x) => x.kind === 'late_fee' && x.amount > 0)) ?? open[0] ?? invoices[invoices.length - 1]
  }, [invoices, calcs])

  const text = (k: keyof Settings, label: string, opts: { hint?: string; placeholder?: string; className?: string } = {}) => (
    <Field label={label} hint={opts.hint} className={opts.className}>
      <input id={`s-${k}`} className={inputCls} value={String(s[k] ?? '')} placeholder={opts.placeholder} onChange={(e) => update({ [k]: e.target.value } as Partial<Settings>)} />
    </Field>
  )
  const number = (k: keyof Settings, label: string, unit: string, hint?: string) => (
    <Field label={label} hint={hint}>
      <div className="relative">
        <input id={`s-${k}`} type="number" min={0} className={`${inputCls} num pr-16`} value={Number(s[k])} onChange={(e) => update({ [k]: Number(e.target.value) || 0 } as Partial<Settings>)} />
        <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted">{unit}</span>
      </div>
    </Field>
  )

  const onLogo = (file?: File) => {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const img = new Image()
      img.onload = () => {
        const max = 240
        const k = Math.min(1, max / Math.max(img.width, img.height))
        const c = document.createElement('canvas')
        c.width = Math.round(img.width * k)
        c.height = Math.round(img.height * k)
        c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
        update({ logo: c.toDataURL('image/png') })
        toast('อัปโหลดโลโก้แล้ว')
      }
      img.src = String(reader.result)
    }
    reader.readAsDataURL(file)
  }

  return (
    <>
      <PageHeader title="ตั้งค่าหอพัก" sub="ทุกช่องบันทึกทันที ตัวอย่างใบแจ้งหนี้ด้านข้างเปลี่ยนตามที่แก้" />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,600px)] xl:items-start">
        <div className="flex flex-col gap-6">
          <Section title="หัวกระดาษใบแจ้งหนี้และใบเสร็จ">
            {text('propertyName', 'ชื่อหอพัก / อพาร์ตเมนต์', { className: 'sm:col-span-2' })}
            <Field label="ที่อยู่" className="sm:col-span-2">
              <textarea id="s-address" rows={2} className={`${inputCls} h-auto py-2`} value={s.address} onChange={(e) => update({ address: e.target.value })} />
            </Field>
            {text('phone', 'เบอร์โทร')}
            {text('lineId', 'LINE')}
            {text('taxId', 'เลขประจำตัวผู้เสียภาษี', { hint: 'ไม่บังคับ ใส่เมื่อต้องออกใบเสร็จในนามนิติบุคคล' })}
            <Field label="โลโก้" group>
              <div className="flex items-center gap-2">
                {s.logo && <img src={s.logo} alt="" className="size-11 rounded-lg border border-line object-contain" />}
                <label className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg border border-line px-4 font-medium hover:bg-panel">
                  <Upload size={18} /> {s.logo ? 'เปลี่ยน' : 'อัปโหลด'}
                  <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => onLogo(e.target.files?.[0])} />
                </label>
                {s.logo && (
                  <button type="button" className="grid size-11 place-items-center rounded-lg text-muted hover:text-bad" aria-label="ลบโลโก้" onClick={() => update({ logo: undefined })}>
                    <Trash2 size={18} />
                  </button>
                )}
              </div>
            </Field>
            <Field label="สีของเอกสาร" className="sm:col-span-2" group>
              <div className="flex flex-wrap gap-2">
                {ACCENTS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`สี ${c}`}
                    onClick={() => update({ accent: c })}
                    className={`size-10 rounded-full border-2 transition ${s.accent === c ? 'scale-110 border-ink' : 'border-transparent'}`}
                    style={{ background: c }}
                  />
                ))}
              </div>
            </Field>
          </Section>

          <Section title="ค่าน้ำ ค่าไฟ ค่าส่วนกลาง">
            {number('waterRate', 'ค่าน้ำต่อหน่วย', 'บาท')}
            {number('waterMin', 'ค่าน้ำขั้นต่ำ/เดือน', 'บาท', '0 = ไม่มีขั้นต่ำ')}
            {number('elecRate', 'ค่าไฟต่อหน่วย', 'บาท')}
            {number('elecMin', 'ค่าไฟขั้นต่ำ/เดือน', 'บาท', '0 = ไม่มีขั้นต่ำ')}
            {text('commonFeeLabel', 'ชื่อรายการค่าส่วนกลาง')}
            {number('commonFee', 'ค่าส่วนกลาง/เดือน', 'บาท', '0 = ไม่เก็บ')}
          </Section>

          <Section title="กำหนดชำระและค่าปรับ">
            {number('dueDay', 'ครบกำหนดชำระทุกวันที่', 'ของเดือน')}
            <Field label="วิธีคิดค่าปรับ">
              <select id="s-lateFeeMode" className={inputCls} value={s.lateFeeMode} onChange={(e) => update({ lateFeeMode: e.target.value as LateFeeMode })}>
                <option value="per_day">คิดเป็นรายวัน</option>
                <option value="flat">เหมาจ่ายครั้งเดียว</option>
                <option value="none">ไม่คิดค่าปรับ</option>
              </select>
            </Field>
            {s.lateFeeMode !== 'none' && (
              <>
                {number('lateFeeAmount', s.lateFeeMode === 'per_day' ? 'ค่าปรับต่อวัน' : 'ค่าปรับเหมาจ่าย', 'บาท')}
                {s.lateFeeMode === 'per_day' && number('lateFeeMax', 'ค่าปรับสูงสุด', 'บาท', '0 = ไม่จำกัด')}
                {number('graceDays', 'ผ่อนผันก่อนเริ่มปรับ', 'วัน')}
                <label className="flex items-start gap-3 self-end pb-1">
                  <input type="checkbox" className="mt-1 size-5 accent-[var(--brand)]" checked={s.lateFeeAuto} onChange={(e) => update({ lateFeeAuto: e.target.checked })} />
                  <span>
                    <span className="font-medium">เพิ่มค่าปรับในบิลอัตโนมัติ</span>
                    <span className="block text-[13px] text-muted">ยกเว้นทีละบิลได้ตอนรับชำระ</span>
                  </span>
                </label>
              </>
            )}
            <p className="text-[15px] text-muted sm:col-span-2">
              ตัวอย่าง: เกินกำหนด 3 วัน คิดค่าปรับ{' '}
              <b className="text-ink">
                {s.lateFeeMode === 'none' ? 0 : s.lateFeeMode === 'flat' ? (3 > s.graceDays ? num(s.lateFeeAmount) : 0) : num(Math.min(Math.max(0, 3 - s.graceDays) * s.lateFeeAmount, s.lateFeeMax || Infinity))} บาท
              </b>
            </p>
          </Section>

          <Section title="ช่องทางรับเงิน">
            {text('promptPayId', 'พร้อมเพย์ (เบอร์โทรหรือเลขบัตร/นิติบุคคล)', { hint: 'ใช้สร้าง QR พร้อมยอดเงินในใบแจ้งหนี้ ตอนนี้เป็นเลขตัวอย่าง' })}
            {text('bankName', 'ธนาคาร')}
            {text('bankAccountNo', 'เลขที่บัญชี')}
            {text('bankAccountName', 'ชื่อบัญชี')}
          </Section>

          <Section title="LINE และสลิป">
            {text('lineOaName', 'ชื่อ LINE Official Account ของหอ', { hint: 'ชื่อที่ผู้เช่าเห็นในแชต' })}
            <label className="flex items-start gap-3 self-end pb-1">
              <input type="checkbox" className="mt-1 size-5 accent-[var(--brand)]" checked={s.slipAutoApprove} onChange={(e) => update({ slipAutoApprove: e.target.checked })} />
              <span>
                <span className="font-medium">รับเงินอัตโนมัติเมื่อสลิปถูกต้องและยอดตรงกับบิล</span>
                <span className="block text-[13px] text-muted">ระบบออกใบเสร็จและส่งให้ผู้เช่าเอง สลิปที่ยอดไม่ตรงจะรอให้คุณกดรับ</span>
              </span>
            </label>
          </Section>

          <Section title="ข้อความในเอกสาร">
            <Field label="หมายเหตุท้ายใบแจ้งหนี้" className="sm:col-span-2">
              <textarea id="s-invoiceNote" rows={2} className={`${inputCls} h-auto py-2`} value={s.invoiceNote} onChange={(e) => update({ invoiceNote: e.target.value })} />
            </Field>
            {text('receiptNote', 'ข้อความท้ายใบเสร็จ')}
            {text('staffName', 'ชื่อผู้รับเงิน / ผู้ใช้งาน')}
          </Section>

          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <div className="font-semibold">ข้อมูลตัวอย่าง</div>
                <div className="text-[15px] text-muted">ล้างทุกอย่างที่ลองทำ แล้วเริ่มเดโมใหม่ด้วยข้อมูลชุดเดิม</div>
              </div>
              <Button variant="danger" icon={<RotateCcw size={18} />} onClick={() => setConfirmReset(true)}>
                รีเซ็ตเดโม
              </Button>
            </div>
          </Card>
        </div>

        <div className="xl:sticky xl:top-6">
          <div className="mb-2 text-sm font-medium text-muted">ตัวอย่างใบแจ้งหนี้</div>
          {sample && (
            <InvoiceDocument
              inv={sample}
              calc={calcs.get(sample.id)!}
              room={rooms.find((r) => r.id === sample.roomId)}
              tenant={tenants.find((t) => t.id === sample.tenantId)}
              settings={s}
              printable={false}
            />
          )}
        </div>
      </div>

      <Modal
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title="รีเซ็ตข้อมูลเดโม"
        footer={
          <>
            <Button onClick={() => setConfirmReset(false)}>ยกเลิก</Button>
            <Button
              variant="danger"
              onClick={() => {
                resetDemo()
                setConfirmReset(false)
                toast('รีเซ็ตข้อมูลตัวอย่างแล้ว')
              }}
            >
              รีเซ็ต
            </Button>
          </>
        }
      >
        ห้อง ผู้เช่า บิล การชำระ และการตั้งค่าทั้งหมดจะกลับเป็นข้อมูลตัวอย่าง สิ่งที่แก้ไว้จะหายและย้อนกลับไม่ได้
      </Modal>
    </>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card title={title}>
      <div className="grid gap-4 p-4 sm:grid-cols-2">{children}</div>
    </Card>
  )
}
