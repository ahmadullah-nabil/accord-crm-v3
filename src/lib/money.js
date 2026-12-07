// ─── lib/money.js ─────────────────────────────────────────────────────────────
// step090 (B10). The shared short money formatter for tables. One rule:
//   < 1,000          ৳750
//   1,000 – 999,999  ৳1.5K  ৳300K  (one decimal, trailing .0 dropped; never rounds 1,500 to "2K")
//   ≥ 1,000,000      ৳2.35M (two decimals, trailing zeros dropped)
// The full figure belongs in the title tooltip (fullMoney).
const CUR = '৳'

function trim(n, d) { return String(Number(n.toFixed(d))) }

export function shortMoney(n) {
  const v = Number(n)
  if (!Number.isFinite(v)) return '—'
  const a = Math.abs(v), sign = v < 0 ? '-' : ''
  if (a >= 1_000_000) return `${sign}${CUR}${trim(a / 1_000_000, 2)}M`
  if (a >= 1_000)     return `${sign}${CUR}${trim(a / 1_000, 1)}K`
  return `${sign}${CUR}${trim(a, 0)}`
}

export const fullMoney = (n) => `${CUR}${Number(n || 0).toLocaleString('en-BD')}`

/** Recurring fee: MMC is always "/mo", AMC always "/yr". `{amount, suffix, label}` or null. */
export function recurringParts(lead) {
  const isAmc = lead?.recurringType === 'amc'
  const amount = Number(isAmc ? lead?.amc : lead?.mmc) || 0
  if (!(amount > 0)) return null
  return { amount, suffix: isAmc ? '/yr' : '/mo', label: isAmc ? 'AMC' : 'MMC', text: shortMoney(amount) }
}
