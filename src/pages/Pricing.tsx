import { useState } from 'react'
import { Check } from 'lucide-react'
import { useStore } from '../lib/store'
import { num } from '../lib/format'
import { Badge, Card, PageHeader } from '../components/ui'

interface Plan {
  id: string
  name: string
  price: number
  maxRooms: number
  users: string
  features: string[]
  soon?: string[]
}

// Proposed prices, set from a survey of Thai dorm software (docs/pricing-research.md, Dec 2026). Not final.
const PLANS: Plan[] = [
  {
    id: 'free',
    name: 'หอเล็ก',
    price: 0,
    maxRooms: 10,
    users: 'ผู้ใช้ 1 คน',
    features: ['ทุกฟีเจอร์ของแพ็กเกจเริ่มต้น', 'เหมาะกับห้องเช่าและบ้านเช่าขนาดเล็ก'],
  },
  {
    id: 'starter',
    name: 'เริ่มต้น',
    price: 290,
    maxRooms: 50,
    users: 'ผู้ใช้ 2 คน',
    features: [
      'ผังห้องและข้อมูลผู้เช่า',
      'จดมิเตอร์ ออกบิลทั้งตึกในครั้งเดียว',
      'หัวกระดาษบิลและใบเสร็จของหอเอง',
      'QR พร้อมเพย์พร้อมยอดในบิล',
      'ค่าปรับอัตโนมัติ ยกเว้นค่าปรับได้ พร้อมประวัติ',
      'รับชำระบางส่วน ออกใบเสร็จทุกครั้ง',
    ],
  },
  {
    id: 'standard',
    name: 'มาตรฐาน',
    price: 590,
    maxRooms: 150,
    users: 'ผู้ใช้ 5 คน',
    features: ['ทุกอย่างในแพ็กเกจเริ่มต้น', 'ส่งบิลและใบเสร็จทาง LINE OA ทั้งรอบในคลิกเดียว', 'ตรวจสลิป รับเงินอัตโนมัติเมื่อยอดตรง', 'สรุปยอดเก็บเงินรายเดือน'],
  },
  {
    id: 'pro',
    name: 'มืออาชีพ',
    price: 990,
    maxRooms: 300,
    users: 'ผู้ใช้ไม่จำกัด',
    features: ['ทุกอย่างในแพ็กเกจมาตรฐาน'],
    soon: ['หลายอาคารในบัญชีเดียว', 'กำหนดสิทธิ์พนักงานแต่ละคน', 'ส่งออกข้อมูลให้สำนักงานบัญชี'],
  },
]

export function Pricing() {
  const roomCount = useStore((s) => s.rooms.length)
  const [rooms, setRooms] = useState(roomCount || 24)
  const [yearly, setYearly] = useState(false)
  const pick = PLANS.find((p) => rooms <= p.maxRooms)
  const monthly = (p: Plan) => (yearly ? (p.price * 10) / 12 : p.price)

  return (
    <>
      <PageHeader title="แพ็กเกจและราคา" sub="คิดรายเดือนตามจำนวนห้อง ทดลองใช้ทุกฟีเจอร์ฟรี 60 วัน ไม่ต้องผูกบัตร" />

      <Card className="mb-6">
        <div className="grid gap-6 p-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:items-center">
          <div>
            <label htmlFor="room-slider" className="font-medium">
              หอพักของคุณมีกี่ห้อง
            </label>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="num text-[44px] leading-none font-semibold">{rooms}</span>
              <span className="text-muted">ห้อง</span>
            </div>
            <input id="room-slider" type="range" min={5} max={350} value={rooms} onChange={(e) => setRooms(Number(e.target.value))} className="mt-3 w-full accent-[var(--brand)]" />
            <div className="mt-3 inline-flex rounded-lg bg-panel p-1">
              {[false, true].map((y) => (
                <button key={String(y)} type="button" onClick={() => setYearly(y)} className={`h-9 rounded-md px-4 text-[15px] ${yearly === y ? 'bg-bg font-medium shadow-sm' : 'text-muted'}`}>
                  {y ? 'รายปี (จ่าย 10 เดือน)' : 'รายเดือน'}
                </button>
              ))}
            </div>
          </div>
          <div className="rounded-xl bg-brand p-5 text-brand-ink">
            {pick && pick.price === 0 ? (
              <>
                <div className="opacity-85">ไม่เกิน {pick.maxRooms} ห้อง</div>
                <div className="mt-1 text-[44px] leading-none font-semibold">ใช้ฟรีตลอด</div>
                <div className="mt-2 opacity-90">ไม่มีค่าใช้จ่าย ห้องเพิ่มเมื่อไรค่อยอัปเกรด</div>
              </>
            ) : pick ? (
              <>
                <div className="opacity-85">แนะนำแพ็กเกจ{pick.name}</div>
                <div className="num mt-1 text-[44px] leading-none font-semibold">
                  ฿{num(Math.round(monthly(pick)))}
                  <span className="text-lg font-normal opacity-85"> /เดือน</span>
                </div>
                <div className="mt-2 opacity-90">
                  ตกห้องละ <b className="num">{(monthly(pick) / rooms).toFixed(1)}</b> บาทต่อเดือน
                  {yearly && <> · จ่ายปีละ ฿{num(pick.price * 10)}</>}
                </div>
              </>
            ) : (
              <>
                <div className="opacity-85">มากกว่า 300 ห้อง หรือหลายสาขา</div>
                <div className="mt-1 text-[32px] leading-tight font-semibold">ราคาตามตกลง</div>
                <div className="mt-2 opacity-90">รวมการย้ายข้อมูลและอบรมพนักงาน</div>
              </>
            )}
          </div>
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {PLANS.map((p) => {
          const active = pick?.id === p.id
          return (
            <section key={p.id} className={`flex flex-col rounded-xl border p-5 ${active ? 'border-brand ring-2 ring-brand/25' : 'border-line'}`}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xl font-semibold">{p.name}</h2>
                {active && <Badge tone="brand">เหมาะกับคุณ</Badge>}
              </div>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="num text-[34px] leading-none font-semibold">{p.price ? `฿${num(Math.round(monthly(p)))}` : 'ฟรี'}</span>
                {p.price > 0 && <span className="text-muted">/เดือน</span>}
              </div>
              <div className="mt-1 text-[15px] text-muted">
                ไม่เกิน {p.maxRooms} ห้อง · {p.users}
              </div>
              <ul className="mt-4 space-y-2 text-[15px]">
                {p.features.map((f) => (
                  <li key={f} className="flex gap-2">
                    <Check size={18} className="mt-0.5 shrink-0 text-good" />
                    {f}
                  </li>
                ))}
                {p.soon?.map((f) => (
                  <li key={f} className="flex gap-2 text-muted">
                    <Check size={18} className="mt-0.5 shrink-0 opacity-40" />
                    <span>
                      {f} <span className="text-[13px]">(เร็ว ๆ นี้)</span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
      </div>

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <Card title="รวมในทุกแพ็กเกจ">
          <ul className="space-y-1.5 p-4 text-[15px]">
            <li>ตั้งค่าหัวกระดาษ อัตราค่าน้ำไฟ และค่าปรับได้เอง</li>
            <li>ใช้ได้ทั้งมือถือและคอมพิวเตอร์ ไม่ต้องติดตั้งโปรแกรม</li>
            <li>จ่ายรายปีคิดแค่ 10 เดือน ยกเลิกได้ทุกเมื่อ</li>
          </ul>
        </Card>
        <Card title="ปรับแต่งเพิ่มเติม">
          <p className="p-4 text-[15px]">รูปแบบเอกสารเฉพาะ รายการค่าใช้จ่ายพิเศษ หรือเชื่อมกับระบบที่ใช้อยู่ ประเมินราคาเป็นงานครั้งเดียวตามขอบเขตงาน</p>
        </Card>
      </div>
      <p className="mt-4 text-[13px] text-muted">ราคาเสนอสำหรับเดโม ยังไม่ใช่ราคาขายจริง</p>
    </>
  )
}
