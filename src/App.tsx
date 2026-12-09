import { useEffect, type ReactNode } from 'react'
import { Building2, DoorOpen, Gauge, LayoutDashboard, MessageCircle, ReceiptText, Settings as SettingsIcon, Tag } from 'lucide-react'
import { useRoute, href } from './lib/router'
import { useStore } from './lib/store'
import { Toast } from './components/ui'
import { Dashboard } from './pages/Dashboard'
import { Rooms } from './pages/Rooms'
import { Meters } from './pages/Meters'
import { Invoices } from './pages/Invoices'
import { InvoiceDetail } from './pages/InvoiceDetail'
import { SettingsPage } from './pages/Settings'
import { Pricing } from './pages/Pricing'
import { Slips } from './pages/Slips'

const NAV = [
  { path: '', label: 'ภาพรวม', short: 'ภาพรวม', icon: LayoutDashboard },
  { path: 'rooms', label: 'ห้องพัก', short: 'ห้อง', icon: DoorOpen },
  { path: 'meters', label: 'จดมิเตอร์', short: 'มิเตอร์', icon: Gauge },
  { path: 'invoices', label: 'ใบแจ้งหนี้', short: 'บิล', icon: ReceiptText },
  { path: 'slips', label: 'สลิปและ LINE', short: 'สลิป', icon: MessageCircle },
  { path: 'settings', label: 'ตั้งค่าหอพัก', short: 'ตั้งค่า', icon: SettingsIcon },
]

export default function App() {
  const route = useRoute()
  const syncLateFees = useStore((s) => s.syncLateFees)
  const propertyName = useStore((s) => s.settings.propertyName)
  const pendingSlips = useStore((s) => s.slips.filter((x) => x.status === 'pending').length)
  useEffect(() => {
    syncLateFees()
  }, [syncLateFees])

  const [section, id, extra] = route
  const active = section === 'invoice' ? 'invoices' : (section ?? '')

  let page: ReactNode
  switch (section) {
    case 'rooms':
      page = <Rooms />
      break
    case 'meters':
      page = <Meters />
      break
    case 'invoices':
      page = <Invoices generatePeriod={id === 'generate' ? extra : undefined} />
      break
    case 'invoice':
      page = <InvoiceDetail id={id} />
      break
    case 'settings':
      page = <SettingsPage />
      break
    case 'pricing':
      page = <Pricing />
      break
    case 'slips':
      page = <Slips />
      break
    default:
      page = <Dashboard />
  }

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[232px_minmax(0,1fr)]">
      {/* sidebar */}
      <aside className="no-print sticky top-0 hidden h-dvh flex-col border-r border-line bg-panel md:flex">
        <a href={href('')} className="flex items-center gap-2.5 px-5 pt-5 pb-1">
          <span className="grid size-9 place-items-center rounded-lg bg-brand text-brand-ink">
            <Building2 size={20} />
          </span>
          <span className="text-lg font-semibold">Rental Manager</span>
        </a>
        <div className="truncate px-5 pb-4 text-sm text-muted">{propertyName}</div>
        <nav className="flex flex-col gap-0.5 px-3">
          {NAV.map((n) => (
            <a
              key={n.path}
              href={href(n.path)}
              className={`flex h-11 items-center gap-3 rounded-lg px-3 font-medium transition ${active === n.path ? 'bg-bg text-brand shadow-sm' : 'text-ink/80 hover:bg-bg/60'}`}
            >
              <n.icon size={19} />
              {n.label}
              {n.path === 'slips' && pendingSlips > 0 && <span className="num ml-auto grid h-6 min-w-6 place-items-center rounded-full bg-bad px-1.5 text-[13px] font-semibold text-white">{pendingSlips}</span>}
            </a>
          ))}
        </nav>
        <div className="mt-auto p-3">
          <a
            href={href('pricing')}
            className={`flex h-11 items-center gap-3 rounded-lg px-3 font-medium transition ${active === 'pricing' ? 'bg-bg text-brand shadow-sm' : 'text-ink/80 hover:bg-bg/60'}`}
          >
            <Tag size={19} />
            แพ็กเกจและราคา
          </a>
          <p className="px-3 pt-2 text-[13px] text-muted">โหมดเดโม ข้อมูลเป็นตัวอย่างและเก็บไว้ในเบราว์เซอร์นี้</p>
        </div>
      </aside>

      {/* phone top bar */}
      <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-bg/95 px-4 backdrop-blur md:hidden">
        <a href={href('')} className="flex items-center gap-2 font-semibold">
          <span className="grid size-8 place-items-center rounded-lg bg-brand text-brand-ink">
            <Building2 size={18} />
          </span>
          Rental Manager
        </a>
        <a href={href('pricing')} className="flex h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-brand">
          <Tag size={16} />
          ราคา
        </a>
      </header>

      <main className="mx-auto w-full max-w-[1240px] px-4 pt-5 pb-28 sm:px-6 md:pt-8 md:pb-12 lg:px-10">{page}</main>

      {/* phone bottom tabs */}
      <nav className="no-print fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 border-t border-line bg-bg/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        {NAV.map((n) => (
          <a key={n.path} href={href(n.path)} className={`relative flex h-16 flex-col items-center justify-center gap-0.5 text-[13px] ${active === n.path ? 'text-brand' : 'text-muted'}`}>
            <n.icon size={21} />
            {n.short}
            {n.path === 'slips' && pendingSlips > 0 && <span className="num absolute top-1.5 left-1/2 ml-2 grid h-5 min-w-5 place-items-center rounded-full bg-bad px-1 text-[12px] font-semibold text-white">{pendingSlips}</span>}
          </a>
        ))}
      </nav>
      <Toast />
    </div>
  )
}
