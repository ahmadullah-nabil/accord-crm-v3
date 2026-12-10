// ─── lib/clientPricing.js ─────────────────────────────────────────────────────
//
// step071. THE ONE PLACE a client's monthly amount is calculated.
//
// The list, the record panel, the record page, the summary bar and the CSV
// export all call monthlyAmount(). Nothing else multiplies a rate by a
// headcount, and nothing stores the result (032 has no monthly_amount column),
// so the figures on those five surfaces cannot disagree.
//
//   monthly_override  set        → that wins, whatever the model
//   pricing_model     fixed      → fixed_fee
//   pricing_model     per_employee → rate_per_employee × headcount
//   anything else, or a missing input → null  (rendered "—", counted as 0)
//
// NULL, NEVER NaN AND NEVER 0, for "cannot be calculated". Zero is a real
// price (a free pilot); null means an input is missing. Totals use
// amountOrZero() so a blank client adds nothing, and the list shows "—" for it
// so nobody reads a missing rate as a free client.

export const PRICING_MODELS = [
  { value: 'per_employee', label: 'Per employee' },
  { value: 'fixed',        label: 'Fixed' },
]

/** Any input → finite number ≥ 0, or null. '', null, undefined, NaN → null. */
export function toNum(v) {
  if (v === null || v === undefined || v === '') return null
  const n = typeof v === 'number' ? v : Number(String(v).replace(/,/g, '').trim())
  return Number.isFinite(n) && n >= 0 ? n : null
}

/**
 * @returns {{
 *   amount: number|null,
 *   source: 'override'|'fixed'|'per_employee'|null,
 *   overCovered: boolean,
 * }}
 */
export function monthlyAmount(c) {
  if (!c) return { amount: null, source: null, overCovered: false }

  const headcount = toNum(c.headcount)
  // step117a: the number a flat price covers is the "up to" of the tier the active terms picked (attached to the row as
  // coveredUpTo). clients.employees_covered is still stored but no longer read.
  const covered   = toNum(c.coveredUpTo)
  const overCovered =
    c.pricingModel === 'fixed' && headcount !== null && covered !== null && headcount > covered

  const override = toNum(c.monthlyOverride)
  if (override !== null) return { amount: override, source: 'override', overCovered }

  if (c.pricingModel === 'fixed') {
    const fee = toNum(c.fixedFee)
    return { amount: fee, source: fee === null ? null : 'fixed', overCovered }
  }

  if (c.pricingModel === 'per_employee') {
    const rate = toNum(c.ratePerEmployee)
    if (rate === null || headcount === null) return { amount: null, source: null, overCovered: false }
    return { amount: rate * headcount, source: 'per_employee', overCovered: false }
  }

  return { amount: null, source: null, overCovered: false }
}

/** For totals: a client with no calculable amount contributes 0. */
export const amountOrZero = (c) => monthlyAmount(c).amount ?? 0

import { defaultCurrency } from './companyDefaults.js'

// ── Formatting ────────────────────────────────────────────────────────────────

const SYMBOL = { BDT: '৳', USD: '$' }

/** 40000 → '৳40,000'. null → null so callers can render "—". */
export function fmtMoney(n, currency = defaultCurrency()) {
  if (n === null || n === undefined || !Number.isFinite(n)) return null
  const code = (currency || defaultCurrency()).toUpperCase()
  const body = Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 })
  return SYMBOL[code] ? `${SYMBOL[code]}${body}` : `${code} ${body}`
}

/**
 * The readable pricing line: "300 / employee" or "40,000 fixed (50 emp)".
 * null when there is no model. Does not include the monthly total.
 */
export function pricingLabel(c) {
  if (!c) return null
  const code = c.currency || defaultCurrency()
  const bare = (n) => {
    const s = fmtMoney(n, code)
    return s ? s.replace(/^[৳$]/, '') : null
  }
  if (c.pricingModel === 'per_employee') {
    const rate = bare(toNum(c.ratePerEmployee))
    return rate ? `${rate} / employee` : 'Per employee'
  }
  if (c.pricingModel === 'fixed') {
    const fee     = bare(toNum(c.fixedFee))
    const covered = toNum(c.coveredUpTo)
    if (!fee) return 'Fixed'
    return covered !== null ? `${fee} fixed (${covered} emp)` : `${fee} fixed`
  }
  return null
}

// ── Totals ────────────────────────────────────────────────────────────────────

/**
 * Per-currency totals. Different currencies are NEVER added together — adding
 * ৳40,000 to $300 produces a number that is neither.
 *
 * @returns {Array<{
 *   currency: string, clients: number, total: number,
 *   perEmployee: number, fixed: number, other: number,
 * }>}  sorted with the most clients first
 */
export function totalsByCurrency(clients = []) {
  const byCur = new Map()
  for (const c of clients) {
    const cur = (c.currency || defaultCurrency()).toUpperCase()
    if (!byCur.has(cur)) {
      byCur.set(cur, { currency: cur, clients: 0, total: 0, perEmployee: 0, fixed: 0, other: 0 })
    }
    const t = byCur.get(cur)
    const amount = amountOrZero(c)
    t.clients += 1
    t.total   += amount
    if (c.pricingModel === 'per_employee')  t.perEmployee += amount
    else if (c.pricingModel === 'fixed')    t.fixed       += amount
    else                                    t.other       += amount
  }
  return [...byCur.values()].sort((a, b) => b.clients - a.clients)
}
