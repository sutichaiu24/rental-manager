import { useEffect, useMemo, useState } from 'react'
import { Check, LogOut, MessageCircle, Plus, UserPlus } from 'lucide-react'
import { useStore, useToast } from '../lib/store'
import { roomState, useInvoiceCalcs, type RoomTone } from '../lib/hooks'
import { statusInfo } from '../lib/billing'
import { num, periodLabel, thDate, todayStr } from '../lib/format'
import { href } from '../lib/router'
import type { Room, RoomStatus } from '../lib/types'
import { Badge, Button, Field, Modal, PageHeader, inputCls } from '../components/ui'
import { Legend, RoomTag } from '../components/RoomBoard'
import { linkCode } from '../components/LineChat'

type F = 'all' | 'occupied' | 'vacant' | 'owing'

export function Rooms() {
  const rooms = useStore((s) => s.rooms)
  const tenants = useStore((s) => s.tenants)
  const invoices = useStore((s) => s.invoices)
  const calcs = useInvoiceCalcs()
  const [open, setOpen] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [f, setF] = useState<F>('all')

  const states = useMemo(() => new Map(rooms.map((r) => [r.id, roomState(r, invoices, calcs)])), [rooms, invoices, calcs])
  const counts: Partial<Record<RoomTone, number>> = {}
  states.forEach((s) => (counts[s.tone] = (counts[s.tone] ?? 0) + 1))
  const floors = [...new Set(rooms.map((r) => r.floor))].sort((a, b) => b - a)
  const show = (r: Room) =>
    f === 'all' || (f === 'occupied' && r.status === 'occupied') || (f === 'vacant' && r.status !== 'occupied') || (f === 'owing' && (states.get(r.id)?.owed ?? 0) > 0)
  const occupied = rooms.filter((r) => r.status === 'occupied').length

  return (
    <>
      <PageHeader
        title="ห้องพัก"
        sub={`${rooms.length} ห้อง · มีผู้เช่า ${occupied} · ว่าง ${counts.vacant ?? 0} · ปิดซ่อม ${counts.repair ?? 0}`}
        actions={
          <Button icon={<Plus size={18} />} onClick={() => setAdding(true)}>
            เพิ่มห้อง
          </Button>
        }
      />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 rounded-lg bg-panel p-1">
          {(
            [
              ['all', 'ทั้งหมด'],
              ['occupied', 'มีผู้เช่า'],
              ['vacant', 'ว่าง/ซ่อม'],
              ['owing', 'มียอดค้าง'],
            ] as [F, string][]
          ).map(([id, label]) => (
            <button key={id} type="button" onClick={() => setF(id)} className={`h-9 rounded-md px-3 text-[15px] whitespace-nowrap ${f === id ? 'bg-bg font-medium shadow-sm' : 'text-muted hover:text-ink'}`}>
              {label}
            </button>
          ))}
        </div>
        <Legend counts={counts} />
      </div>

      <div className="space-y-6">
        {floors.map((fl) => {
          const list = rooms.filter((r) => r.floor === fl && show(r)).sort((a, b) => a.number.localeCompare(b.number))
          if (!list.length) return null
          return (
            <section key={fl}>
              <h2 className="mb-2 text-[15px] font-semibold text-muted">ชั้น {fl}</h2>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(128px,1fr))] gap-2.5">
                {list.map((r) => (
                  <RoomTag key={r.id} room={r} size="lg" state={states.get(r.id)!} tenant={tenants.find((t) => t.id === r.tenantId)} onClick={() => setOpen(r.id)} />
                ))}
              </div>
            </section>
          )
        })}
      </div>

      <RoomDialog roomId={open} onClose={() => setOpen(null)} />
      <AddRoomDialog open={adding} onClose={() => setAdding(false)} />
    </>
  )
}

function RoomDialog({ roomId, onClose }: { roomId: string | null; onClose: () => void }) {
  const room = useStore((s) => s.rooms.find((r) => r.id === roomId))
  const tenant = useStore((s) => s.tenants.find((t) => t.id === room?.tenantId))
  const invoices = useStore((s) => s.invoices)
  const { saveRoom, updateTenant, checkIn, checkOut, linkLine } = useStore.getState()
  const calcs = useInvoiceCalcs()
  const toast = useToast((s) => s.show)
  const [mode, setMode] = useState<'view' | 'checkin' | 'checkout'>('view')
  const [ci, setCi] = useState({ name: '', phone: '', lineId: '', moveIn: todayStr(), deposit: '', water: '', elec: '' })
  const [outDate, setOutDate] = useState(todayStr())

  useEffect(() => {
    setMode('view')
    setCi({ name: '', phone: '', lineId: '', moveIn: todayStr(), deposit: room ? String(room.rent * 2) : '', water: '', elec: '' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId])

  if (!room) return null
  const roomInvoices = invoices.filter((i) => i.roomId === room.id).sort((a, b) => b.period.localeCompare(a.period))
  const owed = roomInvoices.filter((i) => i.tenantId === room.tenantId).reduce((s, i) => s + (calcs.get(i.id)?.balance ?? 0), 0)

  return (
    <Modal open onClose={onClose} title={`ห้อง ${room.number}`} wide>
      <div className="grid gap-6 md:grid-cols-2">
        <section>
          <h3 className="mb-3 font-semibold">ข้อมูลห้อง</h3>
          <div className="grid grid-cols-2 gap-3">
            <Field label="ประเภทห้อง" className="col-span-2">
              <input id="room-type" className={inputCls} value={room.type} onChange={(e) => saveRoom({ ...room, type: e.target.value })} />
            </Field>
            <Field label="ค่าเช่า/เดือน">
              <input id="room-rent" type="number" className={`${inputCls} num`} value={room.rent} onChange={(e) => saveRoom({ ...room, rent: Number(e.target.value) || 0 })} />
            </Field>
            <Field label="สถานะ">
              <select
                id="room-status"
                className={inputCls}
                value={room.status}
                disabled={room.status === 'occupied'}
                onChange={(e) => saveRoom({ ...room, status: e.target.value as RoomStatus })}
              >
                <option value="vacant">ว่าง</option>
                <option value="maintenance">ปิดซ่อม</option>
                {room.status === 'occupied' && <option value="occupied">มีผู้เช่า</option>}
              </select>
            </Field>
            <Field label="หมายเหตุ" className="col-span-2">
              <input id="room-note" className={inputCls} value={room.note ?? ''} onChange={(e) => saveRoom({ ...room, note: e.target.value })} placeholder="เช่น เพิ่งเปลี่ยนแอร์ใหม่" />
            </Field>
          </div>
          <p className="mt-2 text-[13px] text-muted">แก้แล้วบันทึกทันที ค่าเช่าใหม่มีผลกับบิลรอบถัดไป</p>
        </section>

        <section>
          <h3 className="mb-3 font-semibold">ผู้เช่า</h3>
          {tenant && mode !== 'checkout' && (
            <div className="grid gap-3">
              <Field label="ชื่อ-นามสกุล">
                <input id="t-name" className={inputCls} value={tenant.name} onChange={(e) => updateTenant(tenant.id, { name: e.target.value })} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="โทรศัพท์">
                  <input id="t-phone" className={inputCls} value={tenant.phone} onChange={(e) => updateTenant(tenant.id, { phone: e.target.value })} />
                </Field>
                <Field label="LINE ID">
                  <input id="t-line" className={inputCls} value={tenant.lineId ?? ''} onChange={(e) => updateTenant(tenant.id, { lineId: e.target.value })} />
                </Field>
              </div>
              <div className="flex flex-wrap gap-x-5 gap-y-1 text-[15px]">
                <span>
                  เข้าพัก <b>{thDate(tenant.moveIn)}</b>
                </span>
                <span>
                  เงินประกัน <b className="num">{num(tenant.deposit)}</b>
                </span>
                {owed > 0 && (
                  <span className="text-bad">
                    ค้างชำระ <b className="num">{num(owed)}</b>
                  </span>
                )}
              </div>
              {tenant.line ? (
                <p className="flex items-center gap-2 rounded-lg bg-good/10 px-3 py-2 text-[15px] text-good">
                  <Check size={17} className="shrink-0" />
                  เชื่อม LINE ของหอแล้ว บิลและใบเสร็จส่งเข้าแชตอัตโนมัติ
                </p>
              ) : (
                <div className="rounded-lg bg-panel px-3 py-2 text-[15px]">
                  <div className="flex items-center gap-2">
                    <MessageCircle size={17} className="shrink-0 text-muted" />
                    <span>
                      ยังไม่เชื่อม LINE · รหัสห้อง <b className="num">{linkCode(tenant.id)}</b>
                    </span>
                  </div>
                  <p className="mt-0.5 text-[13px] text-muted">ให้ผู้เช่าเพิ่มเพื่อน LINE ของหอ แล้วพิมพ์รหัสนี้ในแชต</p>
                  <button
                    type="button"
                    className="mt-1 h-8 text-sm font-medium text-brand"
                    onClick={() => {
                      linkLine(tenant.id)
                      toast(`ห้อง ${room.number} เชื่อม LINE แล้ว (จำลอง)`)
                    }}
                  >
                    จำลอง: ผู้เช่าพิมพ์รหัสแล้ว
                  </button>
                </div>
              )}
              <Button variant="danger" size="sm" icon={<LogOut size={16} />} className="justify-self-start" onClick={() => setMode('checkout')}>
                แจ้งย้ายออก
              </Button>
            </div>
          )}
          {tenant && mode === 'checkout' && (
            <div className="grid gap-3 rounded-lg bg-panel p-3">
              <p>
                ย้าย <b>{tenant.name}</b> ออกจากห้อง {room.number}
              </p>
              {owed > 0 && <p className="text-[15px] text-bad">ยังมียอดค้าง {num(owed)} บาท (หักจากเงินประกัน {num(tenant.deposit)} บาท ได้)</p>}
              <Field label="วันที่ย้ายออก">
                <input id="out-date" type="date" className={inputCls} value={outDate} onChange={(e) => setOutDate(e.target.value)} />
              </Field>
              <div className="flex gap-2">
                <Button onClick={() => setMode('view')}>ยกเลิก</Button>
                <Button
                  variant="danger"
                  onClick={() => {
                    checkOut(room.id, outDate)
                    toast(`ห้อง ${room.number} ว่างแล้ว`)
                    setMode('view')
                  }}
                >
                  ยืนยันย้ายออก
                </Button>
              </div>
            </div>
          )}
          {!tenant && mode !== 'checkin' && (
            <div className="rounded-lg border border-dashed border-line p-4 text-center">
              <p className="mb-3 text-muted">{room.status === 'maintenance' ? 'ห้องนี้ปิดซ่อมอยู่' : 'ห้องว่าง พร้อมให้เช่า'}</p>
              <Button variant="primary" icon={<UserPlus size={18} />} onClick={() => setMode('checkin')}>
                เพิ่มผู้เช่าเข้าห้อง
              </Button>
            </div>
          )}
          {!tenant && mode === 'checkin' && (
            <div className="grid gap-3">
              <Field label="ชื่อ-นามสกุล">
                <input id="ci-name" className={inputCls} value={ci.name} onChange={(e) => setCi({ ...ci, name: e.target.value })} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="โทรศัพท์">
                  <input id="ci-phone" className={inputCls} value={ci.phone} onChange={(e) => setCi({ ...ci, phone: e.target.value })} />
                </Field>
                <Field label="LINE ID">
                  <input id="ci-line" className={inputCls} value={ci.lineId} onChange={(e) => setCi({ ...ci, lineId: e.target.value })} />
                </Field>
                <Field label="วันเข้าพัก">
                  <input id="ci-date" type="date" className={inputCls} value={ci.moveIn} onChange={(e) => setCi({ ...ci, moveIn: e.target.value })} />
                </Field>
                <Field label="เงินประกัน">
                  <input id="ci-deposit" type="number" className={`${inputCls} num`} value={ci.deposit} onChange={(e) => setCi({ ...ci, deposit: e.target.value })} />
                </Field>
                <Field label="มิเตอร์น้ำวันเข้า">
                  <input id="ci-water" type="number" className={`${inputCls} num`} value={ci.water} onChange={(e) => setCi({ ...ci, water: e.target.value })} />
                </Field>
                <Field label="มิเตอร์ไฟวันเข้า">
                  <input id="ci-elec" type="number" className={`${inputCls} num`} value={ci.elec} onChange={(e) => setCi({ ...ci, elec: e.target.value })} />
                </Field>
              </div>
              <div className="flex gap-2">
                <Button onClick={() => setMode('view')}>ยกเลิก</Button>
                <Button
                  variant="primary"
                  disabled={!ci.name.trim()}
                  onClick={() => {
                    checkIn(
                      room.id,
                      { name: ci.name.trim(), phone: ci.phone, lineId: ci.lineId || undefined, moveIn: ci.moveIn, deposit: Number(ci.deposit) || 0 },
                      ci.water !== '' && ci.elec !== '' ? { water: Number(ci.water), elec: Number(ci.elec) } : undefined,
                    )
                    toast(`เพิ่ม ${ci.name} เข้าห้อง ${room.number} แล้ว`)
                    setMode('view')
                  }}
                >
                  บันทึกผู้เช่า
                </Button>
              </div>
            </div>
          )}
        </section>
      </div>

      <section className="mt-6">
        <h3 className="mb-2 font-semibold">ใบแจ้งหนี้ของห้องนี้</h3>
        {roomInvoices.length ? (
          <ul className="divide-y divide-line rounded-lg border border-line">
            {roomInvoices.slice(0, 6).map((i) => {
              const c = calcs.get(i.id)!
              const st = statusInfo(c)
              return (
                <li key={i.id}>
                  <a href={href(`invoice/${i.id}`)} onClick={onClose} className="flex items-center gap-3 px-3 py-2.5 hover:bg-panel">
                    <span className="w-24 shrink-0">{periodLabel(i.period, true)}</span>
                    <span className="min-w-0 flex-1 truncate text-sm text-muted">{i.no}</span>
                    <span className="num">{num(c.total)}</span>
                    <Badge tone={st.tone}>{st.label}</Badge>
                  </a>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="text-muted">ยังไม่มีใบแจ้งหนี้</p>
        )}
      </section>
    </Modal>
  )
}

function AddRoomDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const rooms = useStore((s) => s.rooms)
  const saveRoom = useStore((s) => s.saveRoom)
  const toast = useToast((s) => s.show)
  const [r, setR] = useState({ number: '', floor: '1', type: 'ห้องแอร์', rent: '4200' })
  const dup = rooms.some((x) => x.number === r.number.trim())
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="เพิ่มห้อง"
      footer={
        <>
          <Button onClick={onClose}>ยกเลิก</Button>
          <Button
            variant="primary"
            disabled={!r.number.trim() || dup}
            onClick={() => {
              saveRoom({ id: `r${Date.now()}`, number: r.number.trim(), floor: Number(r.floor) || 1, type: r.type, rent: Number(r.rent) || 0, status: 'vacant' })
              toast(`เพิ่มห้อง ${r.number} แล้ว`)
              setR({ ...r, number: '' })
              onClose()
            }}
          >
            เพิ่มห้อง
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="เลขห้อง" hint={dup ? 'มีเลขห้องนี้แล้ว' : undefined}>
          <input id="new-room-no" className={inputCls} value={r.number} onChange={(e) => setR({ ...r, number: e.target.value })} placeholder="เช่น 401" />
        </Field>
        <Field label="ชั้น">
          <input id="new-room-floor" type="number" className={inputCls} value={r.floor} onChange={(e) => setR({ ...r, floor: e.target.value })} />
        </Field>
        <Field label="ประเภทห้อง">
          <input id="new-room-type" className={inputCls} value={r.type} onChange={(e) => setR({ ...r, type: e.target.value })} />
        </Field>
        <Field label="ค่าเช่า/เดือน">
          <input id="new-room-rent" type="number" className={`${inputCls} num`} value={r.rent} onChange={(e) => setR({ ...r, rent: e.target.value })} />
        </Field>
      </div>
    </Modal>
  )
}
