// PromptPay QR payload (EMVCo / Thai QR Payment standard)
// target: mobile number (10 digits), national/tax ID (13 digits) or e-wallet ID (15 digits)

const f = (id: string, value: string) => id + String(value.length).padStart(2, '0') + value

export function crc16(data: string): string {
  let crc = 0xffff
  for (let i = 0; i < data.length; i++) {
    crc ^= data.charCodeAt(i) << 8
    for (let j = 0; j < 8; j++) {
      crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1
      crc &= 0xffff
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

export function promptPayPayload(target: string, amount?: number): string | null {
  const digits = target.replace(/\D/g, '')
  if (digits.length < 10) return null
  let account: string
  if (digits.length >= 15) account = f('03', digits)
  else if (digits.length >= 13) account = f('02', digits)
  else account = f('01', ('0000000000000' + digits.replace(/^0/, '66')).slice(-13))

  const merchant = f('00', 'A000000677010111') + account
  let data = f('00', '01') + f('01', amount ? '12' : '11') + f('29', merchant) + f('58', 'TH') + f('53', '764')
  if (amount && amount > 0) data += f('54', amount.toFixed(2))
  data += '6304'
  return data + crc16(data)
}

/** The demo ships with 000-000-0000 so nobody can pay a real account by scanning a demo invoice */
export const isDemoPromptPay = (id: string) => /^0+$/.test(id.replace(/\D/g, ''))

export function formatPromptPayId(id: string): string {
  const d = id.replace(/\D/g, '')
  if (d.length === 10) return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`
  if (d.length === 13) return `${d[0]}-${d.slice(1, 5)}-${d.slice(5, 10)}-${d.slice(10, 12)}-${d[12]}`
  return id
}
