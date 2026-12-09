import { create } from 'zustand'
import { useStore } from './store'
import { latestPeriod } from './hooks'
import { periodOf, todayStr } from './format'

/** Screen-only state that is not saved: the billing round picked in the top bar, and the phone menu */
interface UiState {
  period: string | null
  setPeriod: (p: string | null) => void
  menuOpen: boolean
  setMenu: (open: boolean) => void
}

export const useUi = create<UiState>((set) => ({
  period: null,
  setPeriod: (period) => set({ period }),
  menuOpen: false,
  setMenu: (menuOpen) => set({ menuOpen }),
}))

/**
 * The round a page shows. Until the owner picks one in the top bar:
 * bills pages show the newest billed round, the meter page shows this month.
 */
export function useViewPeriod(kind: 'bills' | 'meters' = 'bills'): string {
  const picked = useUi((s) => s.period)
  const latest = useStore((s) => latestPeriod(s.invoices))
  const current = periodOf(todayStr())
  if (picked) return picked
  return kind === 'meters' ? current : (latest ?? current)
}

/** Rounds offered in the top bar: every billed or metered month plus this month, newest first */
export function usePeriodOptions(): string[] {
  const invoices = useStore((s) => s.invoices)
  const readings = useStore((s) => s.readings)
  const current = periodOf(todayStr())
  const set = new Set<string>([current])
  for (const i of invoices) if (!i.voided) set.add(i.period)
  for (const r of readings) set.add(r.period)
  return [...set].sort().reverse()
}
