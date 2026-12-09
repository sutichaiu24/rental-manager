import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { useToast } from '../lib/store'
import { Icon } from './icons'

/** ghost = the prototype's soft violet button; quiet = no fill until hover */
type Variant = 'primary' | 'secondary' | 'ghost' | 'quiet' | 'danger'
const VARIANT: Record<Variant, string> = { primary: 'primary', secondary: '', ghost: 'ghost', quiet: 'quiet', danger: 'danger' }
const btnCls = (variant: Variant, size: 'md' | 'sm', className: string) => `btn ${VARIANT[variant]} ${size === 'sm' ? 'compact' : ''} ${className}`

export function Button({
  variant = 'secondary',
  size = 'md',
  icon,
  className = '',
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'md' | 'sm'; icon?: ReactNode }) {
  return (
    <button type="button" className={btnCls(variant, size, className)} {...rest}>
      {icon}
      {children}
    </button>
  )
}

export function LinkButton({
  href,
  variant = 'secondary',
  size = 'md',
  icon,
  children,
  className = '',
}: {
  href: string
  variant?: Variant
  size?: 'md' | 'sm'
  icon?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <a href={href} className={btnCls(variant, size, className)}>
      {icon}
      {children}
    </a>
  )
}

export type Tone = 'good' | 'warn' | 'bad' | 'muted' | 'neutral' | 'brand'
const TONE: Record<Tone, string> = { good: 'good', warn: 'warn', bad: 'bad', muted: '', neutral: '', brand: 'brand' }
export function Badge({ tone = 'neutral', children, className = '' }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={`badge ${TONE[tone]} ${className}`}>{children}</span>
}

export function Card({ children, className = '', title, sub, action }: { children: ReactNode; className?: string; title?: ReactNode; sub?: ReactNode; action?: ReactNode }) {
  return (
    <section className={`panel ${className}`}>
      {(title || action) && (
        <header className="panel-header">
          <div className="panel-heading">
            <h2 className="panel-title">{title}</h2>
            {sub && <p className="panel-sub">{sub}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  )
}

export function PageHeader({ title, sub, actions }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {actions && <div className="header-actions">{actions}</div>}
    </div>
  )
}

export const inputCls = 'field-control'

/** Field wraps its control in a <label>; pass group for several controls (buttons, nested labels) */
export function Field({ label, hint, children, className = '', group }: { label: ReactNode; hint?: ReactNode; children: ReactNode; className?: string; group?: boolean }) {
  const Tag = group ? 'div' : 'label'
  return (
    <Tag className={`form-field ${className}`}>
      <span>{label}</span>
      {children}
      {hint && <span className="helper">{hint}</span>}
    </Tag>
  )
}

/** Row of filter buttons; the pressed one is the current value */
export function Chips<T extends string>({
  value,
  onChange,
  options,
  label,
  className = '',
}: {
  value: T
  onChange: (v: T) => void
  options: readonly (readonly [T, ReactNode])[]
  label: string
  className?: string
}) {
  return (
    <div className={`chips ${className}`} role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} type="button" className="chip" aria-pressed={value === v} onClick={() => onChange(v)}>
          {text}
        </button>
      ))}
    </div>
  )
}

export function SearchBox({ value, onChange, placeholder, className = '' }: { value: string; onChange: (v: string) => void; placeholder: string; className?: string }) {
  return (
    <label className={`search ${className}`}>
      <Icon name="search" />
      <input type="search" aria-label={placeholder} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}

/** The prototype's select: optional leading icon and its own chevron */
export function SelectBox({
  value,
  onChange,
  label,
  icon,
  children,
  className = '',
}: {
  value: string
  onChange: (v: string) => void
  label: string
  icon?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <span className={`select-wrap ${icon ? 'with-icon' : ''} ${className}`}>
      {icon && <span className="select-icon">{icon}</span>}
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        {children}
      </select>
      <Icon name="chevron" className="chevron" />
    </span>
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
  const box = useRef<HTMLDivElement>(null)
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
  // move focus into the dialog once when it opens, so keyboard users land inside it
  useEffect(() => {
    if (open && box.current && !box.current.contains(document.activeElement)) box.current.focus()
  }, [open])
  if (!open) return null
  return (
    <div className="dialog-backdrop no-print" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} tabIndex={-1} className={`dialog pop ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true">
        <header className="dialog-header">
          <h2 className="panel-title">{title}</h2>
          <button type="button" onClick={onClose} className="icon-btn" aria-label="ปิด">
            <Icon name="close" />
          </button>
        </header>
        <div className="dialog-body">{children}</div>
        {footer && <footer className="dialog-actions">{footer}</footer>}
      </div>
    </div>
  )
}

export function Toast() {
  const msg = useToast((s) => s.msg)
  if (!msg) return null
  return (
    <div className="toast pop no-print" role="status">
      {msg}
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>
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
