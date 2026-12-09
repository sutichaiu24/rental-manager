import type { ReactNode } from 'react'

/** Line icons from the approved prototype (24px grid, 1.75 stroke) */
const PATHS = {
  building: (
    <>
      <rect x="4" y="3" width="16" height="18" rx="2" />
      <path d="M9 21v-4h6v4M8 7h2m4 0h2M8 12h2m4 0h2" />
    </>
  ),
  grid: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
    </>
  ),
  // cute door: rounded top, pink heart window, round knob
  room: (
    <>
      <path d="M4 21h16M6 21V9a6 6 0 0 1 12 0v12" />
      <path d="M12 13.8c-2.3-1.35-3.5-2.8-3.5-4.25a1.75 1.75 0 0 1 3.5-.6 1.75 1.75 0 0 1 3.5.6c0 1.45-1.2 2.9-3.5 4.25Z" fill="#ff8fb1" stroke="none" />
      <path d="M15 16.5h.01" strokeWidth="2.6" />
    </>
  ),
  meter: <path d="M5 18a9 9 0 1 1 14 0H5Zm7-5 4-4m-9 5h.01m5-7h.01m5 7h.01" />,
  bill: <path d="M5 3l2 1.5L9 3l3 1.5L15 3l2 1.5L19 3v18l-2-1.5L15 21l-3-1.5L9 21l-2-1.5L5 21V3Zm4 6h6m-6 4h6m-6 4h3" />,
  chat: <path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l1.8-3.9A8.5 8.5 0 1 1 21 11.5ZM8 11.5h8" />,
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M10 3h4l.7 2.5 2.2 1.3 2.5-.7 2 3.5-1.8 1.8v2.3l1.8 1.8-2 3.5-2.5-.7-2.2 1.3L14 22h-4l-.7-2.4-2.2-1.3-2.5.7-2-3.5 1.8-1.8v-2.3L2.6 9.6l2-3.5 2.5.7 2.2-1.3L10 3Z" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2" />
    </>
  ),
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M7 3v4m10-4v4M3 10h18" />
    </>
  ),
  chevron: <path d="m7 10 5 5 5-5" />,
  check: <path d="m5 12 4 4L19 6" />,
  // happy face for paid rooms on the floor plan, with pink cheeks
  smile: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M8.5 14.2a4.5 4.5 0 0 0 7 0" />
      <path d="M9 9.8h.01M15 9.8h.01" strokeWidth="2.8" />
      <circle cx="7.2" cy="13.4" r="1.4" fill="#ff8fb1" stroke="none" />
      <circle cx="16.8" cy="13.4" r="1.4" fill="#ff8fb1" stroke="none" />
    </>
  ),
  wallet: <path d="M20 7V5a2 2 0 0 0-2-2L5 7m-2 3a3 3 0 0 1 3-3h13a2 2 0 0 1 2 2v2m0 5v2a2 2 0 0 1-2 2H6a3 3 0 0 1-3-3V10Zm14 1h4a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1h-4a2.5 2.5 0 0 1 0-5Zm0 2.5h.01" />,
  alert: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5v5m0 3.5h.01" />
    </>
  ),
  wrench: <path d="M14 7.5 17 5l2 2-2.5 3a4 4 0 0 0 4.2-4.7 5.2 5.2 0 0 1-6.5 6.5L6 20a2 2 0 0 1-2.8-2.8l8.2-8.2A5.2 5.2 0 0 1 18 2.5 4 4 0 0 0 14 7.5Z" />,
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="5.5" />
      <path d="m15 15 4 4" />
    </>
  ),
  copy: (
    <>
      <rect x="8" y="8" width="12" height="12" rx="2" />
      <path d="M16 4H6a2 2 0 0 0-2 2v10" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  tag: (
    <>
      <path d="M3 12.2V4a1 1 0 0 1 1-1h8.2l8.4 8.4a1.5 1.5 0 0 1 0 2.1l-7.1 7.1a1.5 1.5 0 0 1-2.1 0L3 12.2Z" />
      <circle cx="7.6" cy="7.6" r="1.4" />
    </>
  ),
} satisfies Record<string, ReactNode>

export type IconName = keyof typeof PATHS

export function Icon({ name, className = '', size }: { name: IconName; className?: string; size?: number }) {
  return (
    <svg
      className={`ic ${className}`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={size ? { width: size, height: size } : undefined}
    >
      {PATHS[name]}
    </svg>
  )
}
