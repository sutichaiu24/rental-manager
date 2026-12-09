import { useEffect, useMemo, useState } from 'react'
import { useStore, useToast } from '../lib/store'
import { useViewPeriod } from '../lib/ui'
import { addMonths, baht, num, periodLabel } from '../lib/format'
import { href, navigate } from '../lib/router'
import { Badge, Button, LinkButton, PageHeader, inputCls } from '../components/ui'
import { Icon } from '../components/icons'
import { byRoomNumber } from '../components/RoomBoard'

type Row = { water: string; elec: string }

export function Meters() {
  const rooms = useStore((s) => s.rooms)
  const tenants = useStore((s) => s.tenants)
  const readings = useStore((s) => s.readings)
  const settings = useStore((s) => s.settings)
  const invoices = useStore((s) => s.invoices)
  const saveReadings = useStore((s) => s.saveReadings)
  const toast = useToast((s) => s.show)

  const period = useViewPeriod('meters')
  const [form, setForm] = useState<Record<string, Row>>({})
  const [saved, setSaved] = useState(false)

  const list = useMemo(
    () =>
      rooms
        .filter((r) => r.status === 'occupied')
        .sort(byRoomNumber)
        .map((room) => ({
          room,
          tenant: tenants.find((t) => t.id === room.tenantId),
          prev: readings.find((x) => x.roomId === room.id && x.period === addMonths(period, -1)),
          curr: readings.find((x) => x.roomId === room.id && x.period === period),
          billed: invoices.some((i) => i.roomId === room.id && i.period === period && !i.voided),
        })),
    [rooms, tenants, readings, invoices, period],
  )

  useEffect(() => {
    setForm(Object.fromEntries(list.map((x) => [x.room.id, { water: x.curr ? String(x.curr.water) : '', elec: x.curr ? String(x.curr.elec) : '' }])))
    setSaved(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period])

  const set = (id: string, k: keyof Row, v: string) => {
    setForm((f) => ({ ...f, [id]: { ...f[id], [k]: v } }))
    setSaved(false)
  }

  const fillDemo = () => {
    setForm((f) => {
      const n = { ...f }
      for (const x of list) {
        const cur = n[x.room.id] ?? { water: '', elec: '' }
        const pw = x.prev?.water ?? 0
        const pe = x.prev?.elec ?? 0
        n[x.room.id] = {
          water: cur.water || String(pw + 3 + Math.floor(Math.random() * 7)),
          elec: cur.elec || String(pe + (x.room.floor === 1 ? 55 + Math.floor(Math.random() * 65) : 130 + Math.floor(Math.random() * 190))),
        }
      }
      return n
    })
    setSaved(false)
  }

  const errors = new Set<string>()
  let filled = 0
  let changed = 0
  let estimate = 0
  for (const x of list) {
    const r = form[x.room.id]
    if (!r || r.water === '' || r.elec === '') continue
    filled++
    const w = Number(r.water)
    const e = Number(r.elec)
    if (!x.curr || x.curr.water !== w || x.curr.elec !== e) changed++
    if ((x.prev && w < x.prev.water) || (x.prev && e < x.prev.elec) || isNaN(w) || isNaN(e)) errors.add(x.room.id)
    else if (x.prev) estimate += Math.max((w - x.prev.water) * settings.waterRate, settings.waterMin) + Math.max((e - x.prev.elec) * settings.elecRate, settings.elecMin)
  }
  const savedCount = list.filter((x) => x.curr).length
  const allBilled = list.length > 0 && list.every((x) => x.billed)
  const badRooms = list.filter((x) => errors.has(x.room.id)).map((x) => x.room.number)

  const save = (quiet = false) => {
    const rows = list
      .filter((x) => form[x.room.id]?.water !== '' && form[x.room.id]?.elec !== '' && !errors.has(x.room.id))
      .map((x) => ({ roomId: x.room.id, water: Number(form[x.room.id].water), elec: Number(form[x.room.id].elec) }))
    saveReadings(period, rows)
    if (!quiet) {
      setSaved(true)
      toast(`บันทึกเลขมิเตอร์ ${rows.length} ห้องแล้ว`)
    }
  }
  // one button: keep what was typed, then open the billing step for this round
  const bill = () => {
    if (changed) save(true)
    navigate(`invoices/generate/${period}`)
  }

  return (
    <>
      <PageHeader
        title="จดมิเตอร์"
        sub={`รอบ${periodLabel(period)} · ${list.length} ห้องที่มีผู้เช่า`}
        actions={
          allBilled ? (
            <LinkButton href={href('invoices')} variant="primary" icon={<Icon name="bill" />}>
              ดูใบแจ้งหนี้
            </LinkButton>
          ) : (
            <>
              <Button icon={<Icon name="plus" />} onClick={fillDemo}>
                เติมเลขตัวอย่าง
              </Button>
              <Button variant="primary" icon={<Icon name="bill" />} disabled={errors.size > 0} onClick={bill}>
                ออกใบแจ้งหนี้
              </Button>
            </>
          )
        }
      />

      <form
        className="panel"
        onSubmit={(e) => {
          e.preventDefault()
          if (filled && !errors.size) save()
        }}
      >
        <div className="summary-line">
          <p>
            <strong>
              บันทึกแล้ว {savedCount} / {list.length} ห้อง
            </strong>{' '}
            · น้ำ {baht(settings.waterRate)} / หน่วย · ไฟ {baht(settings.elecRate)} / หน่วย
            {estimate > 0 && <> · ค่าน้ำไฟรวมประมาณ {baht(estimate)}</>}
          </p>
          {allBilled ? (
            <Badge tone="good">ออกบิลรอบนี้แล้ว</Badge>
          ) : (
            <Button type="submit" variant="primary" disabled={!filled || errors.size > 0}>
              บันทึกมิเตอร์
            </Button>
          )}
        </div>
        {saved && !allBilled && (
          <div className="pop mx-4 mb-3.5 flex flex-wrap items-center justify-between gap-3 rounded-[10px] bg-good-soft px-3.5 py-2.5 text-[.9rem] text-good">
            <span>บันทึกเลขมิเตอร์รอบ{periodLabel(period)}แล้ว ออกใบแจ้งหนี้ต่อได้เลย</span>
            <Button size="sm" variant="primary" onClick={() => navigate(`invoices/generate/${period}`)}>
              ออกบิลรอบนี้
            </Button>
          </div>
        )}
        <div className="table-scroll border-t border-line" role="region" aria-label="ตารางเลขมิเตอร์" tabIndex={0}>
          <table className="tbl">
            <thead>
              <tr>
                <th scope="col">ห้อง</th>
                <th scope="col">ผู้เช่า</th>
                <th scope="col" className="text-right">
                  น้ำครั้งก่อน
                </th>
                <th scope="col">น้ำล่าสุด</th>
                <th scope="col" className="text-right">
                  ไฟครั้งก่อน
                </th>
                <th scope="col">ไฟล่าสุด</th>
              </tr>
            </thead>
            <tbody>
              {list.length ? (
                list.map((x) => {
                  const r = form[x.room.id] ?? { water: '', elec: '' }
                  return (
                    <tr key={x.room.id} className={errors.has(x.room.id) ? 'bg-bad-soft' : ''}>
                      <td>
                        <strong>{x.room.number}</strong>
                        {x.billed && <div className="text-[.72rem] whitespace-nowrap text-good">ออกบิลแล้ว</div>}
                      </td>
                      <td className="max-w-[180px] truncate">{x.tenant?.name}</td>
                      <td className="num text-right">{x.prev ? num(x.prev.water) : '—'}</td>
                      <td>
                        <MeterInput label={`มิเตอร์น้ำล่าสุด ห้อง ${x.room.number}`} prev={x.prev?.water} value={r.water} onChange={(v) => set(x.room.id, 'water', v)} />
                      </td>
                      <td className="num text-right">{x.prev ? num(x.prev.elec) : '—'}</td>
                      <td>
                        <MeterInput label={`มิเตอร์ไฟล่าสุด ห้อง ${x.room.number}`} prev={x.prev?.elec} value={r.elec} onChange={(v) => set(x.room.id, 'elec', v)} />
                      </td>
                    </tr>
                  )
                })
              ) : (
                <tr>
                  <td colSpan={6} className="empty">
                    ยังไม่มีห้องที่มีผู้เช่า
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {badRooms.length > 0 && (
          <p className="error form-body" role="alert">
            ห้อง {badRooms.join(', ')} เลขใหม่น้อยกว่าเลขครั้งก่อน ตรวจเลขอีกครั้ง
          </p>
        )}
      </form>
    </>
  )
}

function MeterInput({ label, prev, value, onChange }: { label: string; prev?: number; value: string; onChange: (v: string) => void }) {
  const units = prev !== undefined && value !== '' ? Number(value) - prev : null
  const bad = units !== null && units < 0
  return (
    <div className="flex items-center gap-2">
      <input
        type="number"
        inputMode="numeric"
        min={prev}
        className={`${inputCls} num ${bad ? '!border-bad' : ''}`}
        aria-label={label}
        aria-invalid={bad || undefined}
        placeholder="—"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <span className={`num min-w-[58px] text-[.75rem] whitespace-nowrap ${bad ? 'text-bad' : 'text-muted'}`}>{units === null ? '' : bad ? 'น้อยกว่าเดิม' : `${num(units)} หน่วย`}</span>
    </div>
  )
}
