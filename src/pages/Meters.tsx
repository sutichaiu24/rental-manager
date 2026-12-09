import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Droplet, FileText, Sparkles, Zap } from 'lucide-react'
import { useStore, useToast } from '../lib/store'
import { addMonths, num, periodLabel, periodOf, todayStr } from '../lib/format'
import { navigate } from '../lib/router'
import { Button, Card, PageHeader, inputCls } from '../components/ui'

type Row = { water: string; elec: string }

export function Meters() {
  const rooms = useStore((s) => s.rooms)
  const tenants = useStore((s) => s.tenants)
  const readings = useStore((s) => s.readings)
  const settings = useStore((s) => s.settings)
  const invoices = useStore((s) => s.invoices)
  const saveReadings = useStore((s) => s.saveReadings)
  const toast = useToast((s) => s.show)

  const cur = periodOf(todayStr())
  const options = [-3, -2, -1, 0].map((k) => addMonths(cur, k))
  const [period, setPeriod] = useState(cur)
  const [form, setForm] = useState<Record<string, Row>>({})
  const [saved, setSaved] = useState(false)

  const list = useMemo(
    () =>
      rooms
        .filter((r) => r.status === 'occupied')
        .sort((a, b) => a.number.localeCompare(b.number))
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
  let estimate = 0
  for (const x of list) {
    const r = form[x.room.id]
    if (!r || r.water === '' || r.elec === '') continue
    filled++
    const w = Number(r.water)
    const e = Number(r.elec)
    if ((x.prev && w < x.prev.water) || (x.prev && e < x.prev.elec) || isNaN(w) || isNaN(e)) errors.add(x.room.id)
    else if (x.prev) estimate += Math.max((w - x.prev.water) * settings.waterRate, settings.waterMin) + Math.max((e - x.prev.elec) * settings.elecRate, settings.elecMin)
  }

  const save = () => {
    const rows = list
      .filter((x) => form[x.room.id]?.water !== '' && form[x.room.id]?.elec !== '' && !errors.has(x.room.id))
      .map((x) => ({ roomId: x.room.id, water: Number(form[x.room.id].water), elec: Number(form[x.room.id].elec) }))
    saveReadings(period, rows)
    setSaved(true)
    toast(`บันทึกเลขมิเตอร์ ${rows.length} ห้องแล้ว`)
  }

  return (
    <>
      <PageHeader
        title="จดมิเตอร์น้ำ-ไฟ"
        sub={`ใส่เลขมิเตอร์ปลายเดือน ระบบคำนวณหน่วยจากเลขเดือนก่อน · น้ำ ${num(settings.waterRate)} / ไฟ ${num(settings.elecRate)} บาทต่อหน่วย`}
        actions={
          <>
            <Button icon={<Sparkles size={18} />} onClick={fillDemo}>
              กรอกตัวอย่าง
            </Button>
            <Button variant="primary" disabled={!filled || errors.size > 0} onClick={save}>
              บันทึก {filled}/{list.length} ห้อง
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex gap-1 overflow-x-auto rounded-lg bg-panel p-1">
          {options.map((o) => (
            <button
              key={o}
              type="button"
              onClick={() => setPeriod(o)}
              className={`h-9 rounded-md px-3 text-[15px] whitespace-nowrap ${period === o ? 'bg-bg font-medium shadow-sm' : 'text-muted hover:text-ink'}`}
            >
              {periodLabel(o, true)}
            </button>
          ))}
        </div>
        <span className="text-[15px] text-muted">
          รอบ{periodLabel(period)} · ค่าน้ำไฟโดยประมาณ <b className="num text-ink">{num(estimate)}</b> บาท
        </span>
      </div>

      {saved && (
        <div className="pop mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-good/40 bg-good/8 p-4">
          <span>บันทึกเลขมิเตอร์รอบ{periodLabel(period)}แล้ว ออกใบแจ้งหนี้ต่อได้เลย</span>
          <Button variant="primary" icon={<FileText size={18} />} onClick={() => navigate(`invoices/generate/${period}`)}>
            ออกบิลรอบนี้
          </Button>
        </div>
      )}

      <Card>
        <div className="hidden grid-cols-[150px_minmax(0,1fr)_minmax(0,1fr)] gap-4 border-b border-line px-4 py-2 text-sm text-muted md:grid">
          <span>ห้อง</span>
          <span className="inline-flex items-center gap-1.5">
            <Droplet size={15} /> น้ำ (เลขเดิม → เลขใหม่)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Zap size={15} /> ไฟ (เลขเดิม → เลขใหม่)
          </span>
        </div>
        <ul className="divide-y divide-line">
          {list.map((x) => {
            const r = form[x.room.id] ?? { water: '', elec: '' }
            const err = errors.has(x.room.id)
            const wu = x.prev && r.water !== '' ? Number(r.water) - x.prev.water : null
            const eu = x.prev && r.elec !== '' ? Number(r.elec) - x.prev.elec : null
            return (
              <li key={x.room.id} className={`grid gap-3 px-4 py-3 md:grid-cols-[150px_minmax(0,1fr)_minmax(0,1fr)] md:items-center md:gap-4 ${err ? 'bg-bad/6' : ''}`}>
                <div className="flex items-baseline gap-2 md:block">
                  <b className="num text-lg">{x.room.number}</b>
                  <span className="truncate text-sm text-muted md:block">{x.tenant?.name}</span>
                  {x.billed && <span className="text-[13px] text-good md:block">ออกบิลแล้ว</span>}
                </div>
                <MeterInput icon={<Droplet size={15} />} label="น้ำ" prev={x.prev?.water} value={r.water} units={wu} onChange={(v) => set(x.room.id, 'water', v)} id={`w-${x.room.id}`} />
                <MeterInput icon={<Zap size={15} />} label="ไฟ" prev={x.prev?.elec} value={r.elec} units={eu} onChange={(v) => set(x.room.id, 'elec', v)} id={`e-${x.room.id}`} />
              </li>
            )
          })}
        </ul>
      </Card>
    </>
  )
}

function MeterInput({ icon, label, prev, value, units, onChange, id }: { icon: ReactNode; label: string; prev?: number; value: string; units: number | null; onChange: (v: string) => void; id: string }) {
  const bad = units !== null && units < 0
  return (
    <div className="grid grid-cols-[auto_minmax(96px,1fr)_auto] items-center gap-2">
      <span className="flex min-w-[64px] items-center gap-1 text-[15px] text-muted">
        <span className="md:hidden">{icon}</span>
        <span className="md:hidden">{label}</span>
        <span className="num">{prev !== undefined ? num(prev) : '—'}</span>
      </span>
      <input id={id} type="number" inputMode="numeric" className={`${inputCls} num ${bad ? 'border-bad' : ''}`} placeholder="เลขใหม่" value={value} onChange={(e) => onChange(e.target.value)} />
      <span className={`num min-w-[64px] text-right text-[15px] whitespace-nowrap ${bad ? 'text-bad' : units !== null ? 'font-medium' : 'text-muted'}`}>{units === null ? '' : bad ? 'น้อยกว่าเดิม' : `${num(units)} หน่วย`}</span>
    </div>
  )
}
