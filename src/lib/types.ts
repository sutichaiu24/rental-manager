export type RoomStatus = 'vacant' | 'occupied' | 'maintenance'

export interface Room {
  id: string
  number: string
  floor: number
  type: string
  rent: number
  status: RoomStatus
  tenantId?: string
  note?: string
}

export interface Tenant {
  id: string
  name: string
  phone: string
  lineId?: string
  roomId: string
  moveIn: string // YYYY-MM-DD
  moveOut?: string
  deposit: number
  active: boolean
  note?: string
  /** linked to the property's LINE OA (in the demo: simulated) */
  line?: { linkedAt: string; displayName: string }
}

/** Meter value read at the END of a billing period (YYYY-MM). Units used = this - previous reading. */
export interface Reading {
  roomId: string
  period: string
  water: number
  elec: number
  at: string
}

export type ItemKind = 'rent' | 'water' | 'electric' | 'common' | 'late_fee' | 'discount' | 'other'

export interface InvoiceItem {
  id: string
  kind: ItemKind
  label: string
  detail?: string
  amount: number
  /** amount set by hand — automatic late-fee updates leave it alone */
  manual?: boolean
  waived?: { reason: string; at: string; original: number }
}

export interface HistoryEntry {
  at: string // ISO timestamp
  text: string
  by: string
}

export interface Invoice {
  id: string
  no: string
  roomId: string
  tenantId: string
  period: string // YYYY-MM
  issueDate: string
  dueDate: string
  items: InvoiceItem[]
  history: HistoryEntry[]
  voided?: { reason: string; at: string }
  lineSentAt?: string
}

export type PayMethod = 'cash' | 'transfer' | 'promptpay'

export interface Payment {
  id: string
  invoiceId: string
  receiptNo: string
  date: string
  amount: number
  method: PayMethod
  note?: string
  at: string
  /** bank transaction reference from a verified slip */
  ref?: string
}

/** Parsed mini-QR printed on Thai bank transfer slips (BOT slip-verification format) */
export interface SlipQr {
  raw: string
  bankCode?: string
  bankName?: string
  transRef: string
  crcOk: boolean
}

export interface BankCheck {
  status: 'pass' | 'fail' | 'unavailable'
  amount?: number
  date?: string
  receiver?: string
  message: string
}

/** A transfer the simulated bank knows about (stands in for a slip-verification API in the demo) */
export interface DemoTransfer {
  amount: number
  date: string // ISO
  payer: string
  receiver: string
  toProperty: boolean
  bankCode: string
}

export interface Slip {
  id: string
  tenantId: string
  invoiceId?: string
  receivedAt: string
  source: 'line' | 'upload'
  /** uploaded photo (downscaled data URL) */
  image?: string
  /** sample slip drawn by the app for the demo */
  demoRef?: string
  qr: SlipQr | null
  bank: BankCheck
  duplicateOf?: string
  amount?: number
  status: 'pending' | 'approved' | 'rejected'
  autoApproved?: boolean
  paymentId?: string
  rejectReason?: string
  decidedAt?: string
}

export interface ChatMsg {
  id: string
  tenantId: string
  at: string
  from: 'oa' | 'tenant'
  kind: 'bill' | 'reminder' | 'slip' | 'receipt' | 'text'
  invoiceId?: string
  slipId?: string
  paymentId?: string
  text?: string
}

export type LateFeeMode = 'per_day' | 'flat' | 'none'

export interface Settings {
  propertyName: string
  address: string
  phone: string
  lineId: string
  taxId: string
  logo?: string // data URL
  accent: string
  waterRate: number
  waterMin: number
  elecRate: number
  elecMin: number
  commonFee: number
  commonFeeLabel: string
  dueDay: number
  lateFeeMode: LateFeeMode
  lateFeeAmount: number
  lateFeeMax: number
  graceDays: number
  lateFeeAuto: boolean
  promptPayId: string
  bankName: string
  bankAccountName: string
  bankAccountNo: string
  invoiceNote: string
  receiptNote: string
  staffName: string
  lineOaName: string
  slipAutoApprove: boolean
}

export type InvoiceStatus = 'void' | 'paid' | 'partial' | 'unpaid'
