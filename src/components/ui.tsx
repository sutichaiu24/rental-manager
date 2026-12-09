import { useEffect, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { useToast } from '../lib/store'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
const VARIANT: Record<Variant, string> = {
  primary: 'bg-brand text-brand-ink hover:brightness-110 active:brightness-95 border border-transparent',
  secondary: 'bg-bg text-ink border border-line hover:bg-panel active:bg-panel-2',
  ghost: 'text-ink hover:bg-panel border border-transparent',
  danger: 'bg-bg text-bad border border-bad/40 hover:bg-bad/8',
}

export function Button({
  variant = 'secondary',
  size = 'md',
  icon,
  className = '',
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'md' | 'sm'; icon?: ReactNode }) {
  const sz = size === 'sm' ? 'h-9 px-3 text-sm gap-1.5' : 'h-11 px-4 gap-2'
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center rounded-lg font-medium whitespace-nowrap transition disabled:opacity-45 disabled:pointer-events-none cursor-pointer ${sz} ${VARIANT[variant]} ${className}`}
      {...rest}
    >
      {icon}
      {children}
    </button>
  )
}

export function LinkButton({ href, variant = 'secondary', icon, children, className = '' }: { href: string; variant?: Variant; icon?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <a href={href} className={`inline-flex h-11 items-center justify-center gap-2 rounded-lg px-4 font-medium whitespace-nowrap transition ${VARIANT[variant]} ${className}`}>
      {icon}
      {children}
    </a>
  )
}

export type Tone = 'good' | 'warn' | 'bad' | 'muted' | 'neutral' | 'brand'
const TONE: Record<Tone, string> = {
  good: 'bg-good/12 text-good',
  warn: 'bg-warn/14 text-warn',
  bad: 'bg-bad/12 text-bad',
  muted: 'bg-panel text-muted',
  neutral: 'bg-panel-2 text-ink',
  brand: 'bg-brand/12 text-brand',
}
export function Badge({ tone = 'neutral', children, className = '' }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[13px] font-medium whitespace-nowrap ${TONE[tone]} ${className}`}>{children}</span>
}

export function Card({ children, className = '', title, action }: { children: ReactNode; className?: string; title?: ReactNode; action?: ReactNode }) {
  return (
    <section className={`rounded-xl border border-line bg-bg ${className}`}>
      {(title || action) && (
        <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
          <h2 className="text-[17px] font-semibold">{title}</h2>
          {action}
        </header>
      )}
      {children}
    </section>
  )
}

export function PageHeader({ title, sub, actions }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div>
        <h1 className="text-[clamp(26px,3.2vw,34px)] leading-tight font-semibold">{title}</h1>
        {sub && <p className="mt-1 text-muted">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

export const inputCls =
  'h-11 w-full rounded-lg border border-line bg-bg px-3 text-base outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/20 disabled:bg-panel'

/** Field wraps its control in a <label>; pass group for several controls (buttons, nested labels) */
export function Field({ label, hint, children, className = '', group }: { label: ReactNode; hint?: ReactNode; children: ReactNode; className?: string; group?: boolean }) {
  const Tag = group ? 'div' : 'label'
  return (
    <Tag className={`block ${className}`}>
      <span className="mb-1 block text-sm font-medium text-ink">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[13px] text-muted">{hint}</span>}
    </Tag>
  )
}

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  wide,
}: {
  open: boolean
  onClose: () => void
  title: ReactNode
  children: ReactNode
  footer?: ReactNode
  wide?: boolean
}) {
  useEffect(() => {
    if (!open) return
    const on = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    addEventListener('keydown', on)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      removeEventListener('keydown', on)
      document.body.style.overflow = prev
    }
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="no-print fixed inset-0 z-50 flex items-end justify-center bg-black/45 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`pop flex max-h-[92dvh] w-full flex-col rounded-t-2xl bg-bg shadow-xl sm:rounded-2xl ${wide ? 'sm:max-w-3xl' : 'sm:max-w-lg'}`} role="dialog" aria-modal="true">
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button type="button" onClick={onClose} className="grid size-10 place-items-center rounded-lg hover:bg-panel" aria-label="ปิด">
            <X size={20} />
          </button>
        </header>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && <footer className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3">{footer}</footer>}
      </div>
    </div>
  )
}

export function Toast() {
  const msg = useToast((s) => s.msg)
  if (!msg) return null
  return (
    <div className="no-print pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex justify-center px-4 md:bottom-6">
      <div className="pop rounded-xl bg-ink px-4 py-3 text-[15px] text-bg shadow-lg">{msg}</div>
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="px-4 py-10 text-center text-muted">{children}</div>
}

/** Copy to clipboard; falls back to selecting the text when the browser refuses */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}
