// Slip checks. Reading the slip's mini-QR and catching re-used slips is real;
// confirming amount/receiver with the bank needs a slip-verification API, simulated in the demo.
import jsQR from 'jsqr'
import type { BankCheck, DemoTransfer, SlipQr } from './types'
import { crc16 } from './promptpay'

export const BANKS: Record<string, string> = {
  '002': 'ธนาคารกรุงเทพ',
  '004': 'ธนาคารกสิกรไทย',
  '006': 'ธนาคารกรุงไทย',
  '011': 'ธนาคารทหารไทยธนชาต',
  '014': 'ธนาคารไทยพาณิชย์',
  '022': 'ธนาคารซีไอเอ็มบี ไทย',
  '024': 'ธนาคารยูโอบี',
  '025': 'ธนาคารกรุงศรีอยุธยา',
  '030': 'ธนาคารออมสิน',
  '033': 'ธนาคารอาคารสงเคราะห์',
  '034': 'ธ.ก.ส.',
  '067': 'ธนาคารทิสโก้',
  '069': 'ธนาคารเกียรตินาคินภัทร',
  '073': 'ธนาคารแลนด์ แอนด์ เฮ้าส์',
  '999': 'ธนาคารตัวอย่าง (เดโม)',
}

const f = (id: string, v: string) => id + String(v.length).padStart(2, '0') + v

/** Split an EMVCo-style tag-length-value string; null if it doesn't parse cleanly */
function tlv(s: string): Record<string, string> | null {
  const out: Record<string, string> = {}
  let i = 0
  while (i < s.length) {
    const id = s.slice(i, i + 2)
    const lenStr = s.slice(i + 2, i + 4)
    if (!/^\d{2}$/.test(id) || !/^\d{2}$/.test(lenStr)) return null
    const len = Number(lenStr)
    const v = s.slice(i + 4, i + 4 + len)
    if (v.length !== len) return null
    out[id] = v
    i += 4 + len
  }
  return out
}

/** Parse the slip-verification mini-QR: tag 00 { 00 API id, 01 sending bank, 02 transaction ref }, 51 country, 91 CRC */
export function parseSlipQr(raw: string): SlipQr | null {
  const text = raw.trim()
  const top = tlv(text)
  if (!top?.['00']) return null
  const sub = tlv(top['00'])
  if (!sub?.['02']) return null
  const bankCode = sub['01']
  const crcOk = text.length > 8 && text.slice(-8, -4) === '9104' && crc16(text.slice(0, -4)) === text.slice(-4).toUpperCase()
  return { raw: text, bankCode, bankName: bankCode ? (BANKS[bankCode] ?? `ธนาคารรหัส ${bankCode}`) : undefined, transRef: sub['02'], crcOk }
}

export function buildSlipPayload(transRef: string, bankCode: string): string {
  const data = f('00', f('00', '000001') + f('01', bankCode) + f('02', transRef)) + f('51', 'TH') + '9104'
  return data + crc16(data)
}

export function newTransRef(date = new Date()): string {
  const ymd = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`
  const rand = Array.from({ length: 10 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('')
  return `${ymd}${rand}`
}

/** Stand-in for a slip-verification API: the demo "bank" only knows transfers the demo created */
export function bankCheck(qr: SlipQr | null, transfers: Record<string, DemoTransfer>, propertyName: string): BankCheck {
  if (!qr) return { status: 'fail', message: 'ไม่พบ QR ตรวจสอบบนสลิป อาจไม่ใช่สลิปโอนเงิน หรือรูปไม่ชัด' }
  const t = transfers[qr.transRef]
  if (!t) return { status: 'unavailable', message: 'ยังไม่ได้เชื่อม API ตรวจสลิปกับธนาคาร กรุณาเช็กยอดในบัญชีเอง' }
  if (!t.toProperty) return { status: 'fail', amount: t.amount, date: t.date, receiver: t.receiver, message: `โอนเข้าบัญชีอื่น (${t.receiver}) ไม่ใช่บัญชีของ${propertyName}` }
  return { status: 'pass', amount: t.amount, date: t.date, receiver: t.receiver, message: 'ธนาคารยืนยันรายการโอน ยอดและบัญชีผู้รับถูกต้อง (จำลอง)' }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const img = new Image()
    img.onload = () => res(img)
    img.onerror = () => rej(new Error('อ่านรูปไม่ได้'))
    img.src = src
  })
}

function readFile(file: File): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader()
    r.onload = () => res(String(r.result))
    r.onerror = () => rej(r.error)
    r.readAsDataURL(file)
  })
}

function scanAt(img: HTMLImageElement, maxW: number, crop?: { x: number; y: number; w: number; h: number }): string | null {
  const sx = crop ? crop.x * img.naturalWidth : 0
  const sy = crop ? crop.y * img.naturalHeight : 0
  const sw = crop ? crop.w * img.naturalWidth : img.naturalWidth
  const sh = crop ? crop.h * img.naturalHeight : img.naturalHeight
  const k = Math.min(1, maxW / sw)
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(sw * k))
  c.height = Math.max(1, Math.round(sh * k))
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height)
  const data = ctx.getImageData(0, 0, c.width, c.height)
  return jsQR(data.data, c.width, c.height, { inversionAttempts: 'attemptBoth' })?.data ?? null
}

/** Find the slip QR in a photo and make a small preview for storage */
export async function readSlipImage(file: File): Promise<{ raw: string | null; preview: string }> {
  const src = await readFile(file)
  const img = await loadImage(src)
  let raw: string | null = null
  // whole slip first, then the lower half where Thai bank apps print the QR
  const tries: [number, { x: number; y: number; w: number; h: number } | undefined][] = [
    [1600, undefined],
    [1000, undefined],
    [1200, { x: 0, y: 0.45, w: 1, h: 0.55 }],
    [1200, { x: 0.4, y: 0.55, w: 0.6, h: 0.45 }],
  ]
  for (const [w, crop] of tries) {
    raw = scanAt(img, w, crop)
    if (raw && parseSlipQr(raw)) break
  }
  const k = Math.min(1, 520 / img.naturalWidth)
  const c = document.createElement('canvas')
  c.width = Math.round(img.naturalWidth * k)
  c.height = Math.round(img.naturalHeight * k)
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  return { raw, preview: c.toDataURL('image/jpeg', 0.72) }
}
