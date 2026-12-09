import { useEffect, useRef, type ReactNode } from 'react'
import { useRoute, href } from './lib/router'
import { useStore } from './lib/store'
import { usePeriodOptions, useUi, useViewPeriod } from './lib/ui'
import { periodLabel } from './lib/format'
import { SelectBox, Toast } from './components/ui'
import { Icon, type IconName } from './components/icons'
import { Dashboard } from './pages/Dashboard'
import { Rooms } from './pages/Rooms'
import { Meters } from './pages/Meters'
import { Invoices } from './pages/Invoices'
import { InvoiceDetail } from './pages/InvoiceDetail'
import { SettingsPage } from './pages/Settings'
import { Pricing } from './pages/Pricing'
import { Slips } from './pages/Slips'

const NAV: { path: string; label: string; icon: IconName }[] = [
  { path: '', label: 'ภาพรวม', icon: 'grid' },
  { path: 'rooms', label: 'ห้องพัก', icon: 'room' },
  { path: 'meters', label: 'จดมิเตอร์', icon: 'meter' },
  { path: 'invoices', label: 'ใบแจ้งหนี้', icon: 'bill' },
  { path: 'slips', label: 'สลิปและ LINE', icon: 'chat' },
  { path: 'settings', label: 'ตั้งค่าหอพัก', icon: 'settings' },
]
/** Pages whose numbers follow the round picked in the top bar */
const PERIOD_PAGES = new Set(['', 'rooms', 'meters', 'invoices'])

export default function App() {
  const route = useRoute()
  const syncLateFees = useStore((s) => s.syncLateFees)
  const propertyName = useStore((s) => s.settings.propertyName)
  const staffName = useStore((s) => s.settings.staffName)
  const roomCount = useStore((s) => s.rooms.length)
  const pendingSlips = useStore((s) => s.slips.filter((x) => x.status === 'pending').length)
  const menuOpen = useUi((s) => s.menuOpen)
  const setMenu = useUi((s) => s.setMenu)
  const sidebar = useRef<HTMLElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    syncLateFees()
  }, [syncLateFees])

  const [section, id, extra] = route
  const active = section === 'invoice' ? 'invoices' : (section ?? '')
  const pageName = active === 'pricing' ? 'แพ็กเกจและราคา' : (NAV.find((n) => n.path === active)?.label ?? 'ภาพรวม')

  // the phone menu closes when the page changes, on Escape, or on a tap outside it
  const routeKey = route.join('/')
  useEffect(() => setMenu(false), [routeKey, setMenu])
  useEffect(() => {
    if (!menuOpen) return
    sidebar.current?.querySelector<HTMLElement>('[aria-current="page"]')?.focus()
    const on = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setMenu(false)
      toggle.current?.focus()
    }
    addEventListener('keydown', on)
    return () => removeEventListener('keydown', on)
  }, [menuOpen, setMenu])

  let page: ReactNode
  switch (section) {
    case 'rooms':
      page = <Rooms />
      break
    case 'meters':
      page = <Meters />
      break
    case 'invoices':
      page = <Invoices key={id ?? ''} generatePeriod={id === 'generate' ? extra : undefined} preset={id === 'unpaid' ? 'unpaid' : undefined} />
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
    <>
      <a className="skip no-print" href="#main" onClick={(e) => (e.preventDefault(), document.getElementById('main')?.focus())}>
        ข้ามไปยังเนื้อหา
      </a>
      <aside id="sidebar" ref={sidebar} className={`sidebar no-print ${menuOpen ? 'open' : ''}`}>
        <a href={href('')} className="sb-brand">
          <span className="sb-symbol">
            <Icon name="building" />
          </span>
          <span>
            <span className="sb-name">Rental Manager</span>
            <span className="sb-caption">ระบบจัดการหอพัก</span>
          </span>
        </a>
        <div className="sb-property">
          <Icon name="building" />
          <div className="min-w-0">
            <div className="sb-property-name">{propertyName}</div>
            <div className="sb-property-sub">อพาร์ตเมนต์ · {roomCount} ห้อง</div>
          </div>
        </div>
        <p className="sb-label">จัดการหอพัก</p>
        <nav className="sb-nav" aria-label="เมนูหลัก">
          {NAV.map((n) => (
            <a key={n.path} href={href(n.path)} aria-current={active === n.path ? 'page' : undefined}>
              <span className="sb-icon">
                <Icon name={n.icon} />
                {n.path === 'slips' && pendingSlips > 0 && (
                  <span className="sb-count" aria-label={`สลิปรอตรวจ ${pendingSlips} รายการ`}>
                    {pendingSlips}
                  </span>
                )}
              </span>
              {n.label}
              {n.path === 'slips' && <span className="sb-new">ใหม่</span>}
            </a>
          ))}
        </nav>
        <div className="sb-foot">
          <nav className="sb-nav" aria-label="เกี่ยวกับโปรแกรม">
            <a href={href('pricing')} aria-current={active === 'pricing' ? 'page' : undefined}>
              <Icon name="tag" />
              แพ็กเกจและราคา
            </a>
          </nav>
          <div className="sb-user">
            <span className="sb-avatar">
              <Icon name="user" />
            </span>
            <div className="min-w-0">
              <strong className="block truncate">{staffName || 'ผู้ดูแลหอพัก'}</strong>
              <small>พื้นที่ทดลอง</small>
            </div>
          </div>
        </div>
      </aside>
      <div className="sb-scrim no-print" onClick={() => setMenu(false)} aria-hidden="true" />

      <div className="layout">
        <header className="topbar no-print">
          <div className="top-left">
            <button ref={toggle} type="button" className="icon-btn menu-toggle" aria-label="เปิดเมนูหลัก" aria-controls="sidebar" aria-expanded={menuOpen} onClick={() => setMenu(!menuOpen)}>
              <Icon name="menu" />
            </button>
            <div className="crumb">
              <Icon name="building" />
              <span className="crumb-prefix">จัดการหอพัก</span>
              <span className="crumb-divider" aria-hidden="true">
                /
              </span>
              <b>{pageName}</b>
            </div>
          </div>
          <div className="top-actions">
            <span className="demo" title="ข้อมูลทดลอง เก็บไว้ในเบราว์เซอร์นี้เท่านั้น">
              ข้อมูลตัวอย่าง
            </span>
            {PERIOD_PAGES.has(active) && section !== 'invoice' && <PeriodSelect kind={active === 'meters' ? 'meters' : 'bills'} />}
          </div>
        </header>
        <main id="main" className="main" tabIndex={-1}>
          {page}
        </main>
      </div>
      <Toast />
    </>
  )
}

function PeriodSelect({ kind }: { kind: 'bills' | 'meters' }) {
  const period = useViewPeriod(kind)
  const options = usePeriodOptions()
  const setPeriod = useUi((s) => s.setPeriod)
  const list = options.includes(period) ? options : [period, ...options]
  return (
    <SelectBox label="เลือกรอบบิล" icon={<Icon name="calendar" />} value={period} onChange={setPeriod}>
      {list.map((p) => (
        <option key={p} value={p}>
          รอบ {periodLabel(p, true)}
        </option>
      ))}
    </SelectBox>
  )
}
