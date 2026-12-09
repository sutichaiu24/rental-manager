// Formatting helpers: Thai dates (Buddhist era), money, baht-in-words

export const pad = (n: number, w = 2) => String(n).padStart(w, '0')

/** Local date as YYYY-MM-DD (never toISOString, which is UTC) */
export function toDateStr(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
export const todayStr = () => toDateStr(new Date())

export function parseDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
}

export function addDays(s: string, n: number): string {
  const d = parseDate(s)
  d.setDate(d.getDate() + n)
  return toDateStr(d)
}

/** whole days from a to b (b - a) */
export function daysBetween(a: string, b: string): number {
  return Math.round((parseDate(b).getTime() - parseDate(a).getTime()) / 86400000)
}

export const periodOf = (date: string) => date.slice(0, 7)

export function addMonths(period: string, n: number): string {
  const [y, m] = period.split('-').map(Number)
  const d = new Date(y, m - 1 + n, 1)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
}

/** date in month `period` on `day` (clamped to month length) */
export function dateInPeriod(period: string, day: number): string {
  const [y, m] = period.split('-').map(Number)
  const last = new Date(y, m, 0).getDate()
  return `${period}-${pad(Math.min(day, last))}`
}

const fmtShort = new Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'short', year: 'numeric' })
const fmtLong = new Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'long', year: 'numeric' })
const fmtTime = new Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' })

export const thDate = (s?: string) => (s ? fmtShort.format(parseDate(s)) : '-')
export const thDateLong = (s?: string) => (s ? fmtLong.format(parseDate(s)) : '-')
export const thDateTime = (iso: string) => fmtTime.format(new Date(iso))

const MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม']
const MONTHS_SHORT = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']

export function periodLabel(period: string, short = false): string {
  const [y, m] = period.split('-').map(Number)
  return short ? `${MONTHS_SHORT[m - 1]} ${String(y + 543).slice(2)}` : `${MONTHS[m - 1]} ${y + 543}`
}

const nf0 = new Intl.NumberFormat('th-TH', { maximumFractionDigits: 2 })
const nf2 = new Intl.NumberFormat('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** 1,234 or 1,234.50 */
export const num = (n: number) => nf0.format(n)
/** always 2 decimals, for documents */
export const num2 = (n: number) => nf2.format(n)
export const baht = (n: number) => `฿${nf0.format(n)}`

export const round2 = (n: number) => Math.round(n * 100) / 100

// ---- Baht text (จำนวนเงินเป็นตัวอักษร) ----
const DIGITS = ['ศูนย์', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า']
const PLACES = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน']

function readBelowMillion(n: number, hasHigher: boolean): string {
  const s = String(n)
  let out = ''
  for (let i = 0; i < s.length; i++) {
    const d = Number(s[i])
    const place = s.length - i - 1
    if (d === 0) continue
    if (place === 0 && d === 1 && (s.length > 1 || hasHigher)) out += 'เอ็ด'
    else if (place === 1 && d === 1) out += 'สิบ'
    else if (place === 1 && d === 2) out += 'ยี่สิบ'
    else out += DIGITS[d] + PLACES[place]
  }
  return out
}

function readInt(n: number): string {
  if (n === 0) return ''
  if (n < 1_000_000) return readBelowMillion(n, false)
  const high = Math.floor(n / 1_000_000)
  const low = n % 1_000_000
  return readInt(high) + 'ล้าน' + (low ? readBelowMillion(low, true) : '')
}

export function bahtText(amount: number): string {
  if (amount < 0) return 'ลบ' + bahtText(-amount)
  const satangTotal = Math.round(amount * 100)
  const bahtPart = Math.floor(satangTotal / 100)
  const satang = satangTotal % 100
  if (bahtPart === 0 && satang === 0) return 'ศูนย์บาทถ้วน'
  let out = bahtPart ? readInt(bahtPart) + 'บาท' : ''
  out += satang ? readBelowMillion(satang, false) + 'สตางค์' : 'ถ้วน'
  return out
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)
