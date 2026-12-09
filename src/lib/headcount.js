// ─── lib/headcount.js ─────────────────────────────────────────────────────────
// step117a. ONE Headcount per client, and an optional monthly history for companies whose staff changes.
// Pure: no React, no Supabase. The database has the same rule in client_headcount_for() (migration 057).
//
//   • A month with an entry uses it. A month without an entry carries the LAST KNOWN value (the newest entry on or
//     before that month). A month before the first entry falls back to the client's own Headcount.
//   • Per-employee pricing bills rate × the headcount OF THE MONTH.
//   • A flat price shows "Covers up to N employees · ৳X per employee" for information only. N is the "up to" of the tier the
//     active terms picked; X is the monthly fee divided by the client's current headcount. Nothing changes by itself.
import { todayDhaka } from './datePick.js'
import { pickTier } from './commercialTerms.js'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** Any date-ish text → 'YYYY-MM-01'. '' when it is not a date. */
export function monthStart(v) {
  const m = /^(\d{4})-(\d{2})/.exec(String(v ?? ''))
  return m && Number(m[2]) >= 1 && Number(m[2]) <= 12 ? `${m[1]}-${m[2]}-01` : ''
}

/** The current month in Dhaka, 'YYYY-MM-01' (same "today" as the date picker). */
export const currentMonth = (today = todayDhaka()) => monthStart(today)

/** '2026-11-01' → 'Nov 2026' (fixed English abbreviations, not locale dependent). */
export function monthLabel(v) {
  const s = monthStart(v)
  return s ? `${MONTHS[Number(s.slice(5, 7)) - 1]} ${s.slice(0, 4)}` : ''
}

/** Next month: '2026-12-01' → '2027-01-01'. */
export function nextMonth(v) {
  const s = monthStart(v)
  if (!s) return ''
  let y = Number(s.slice(0, 4)), m = Number(s.slice(5, 7)) + 1
  if (m > 12) { m = 1; y += 1 }
  return `${y}-${String(m).padStart(2, '0')}-01`
}

const toInt = (v) => {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isInteger(n) && n > 0 ? n : null
}

/** Newest first: [{ month: '2026-12-01', headcount: 47 }]. Entries with a bad month or headcount are ignored. */
export function normalizeEntries(entries = []) {
  return (entries ?? [])
    .map((e) => ({ month: monthStart(e.month), headcount: toInt(e.headcount), id: e.id, clientId: e.clientId }))
    .filter((e) => e.month && e.headcount !== null)
    .sort((a, b) => (a.month < b.month ? 1 : a.month > b.month ? -1 : 0))
}

/**
 * The headcount to bill for a month.
 * @param entries  this client's month entries (any order)
 * @param month    any date in the month
 * @param fallback the client's own Headcount, used before the first entry
 * @returns number | null
 */
export function headcountForMonth(entries, month, fallback = null) {
  const m = monthStart(month)
  if (!m) return toInt(fallback)
  const hit = normalizeEntries(entries).find((e) => e.month <= m)   // newest first, so the first one on/before is the last known
  return hit ? hit.headcount : toInt(fallback)
}

/** Group a whole organisation's entries by client id: Map<clientId, entries[]>. */
export function groupByClient(entries = []) {
  const map = new Map()
  for (const e of entries ?? []) {
    if (!e?.clientId) continue
    if (!map.has(e.clientId)) map.set(e.clientId, [])
    map.get(e.clientId).push(e)
  }
  return map
}

/**
 * The rows of the "Headcount by month" table: newest first, each with its amount before VAT when the client is billed per
 * employee. `rate` null → amount null (flat prices do not change with headcount).
 */
export function monthRows(entries, rate = null) {
  return normalizeEntries(entries).map((e) => ({
    month: e.month, label: monthLabel(e.month), headcount: e.headcount, id: e.id,
    amount: rate === null || rate === undefined ? null : Math.round(Number(rate) * e.headcount * 100) / 100,
  }))
}

/** "Dec 2026: 47 employees × ৳600 = ৳28,200 before VAT." Parts for the teal line; null when a number is missing. */
export function perEmployeeLine({ month, headcount, rate }) {
  const hc = toInt(headcount)
  const r = Number(rate)
  if (hc === null || !Number.isFinite(r) || r < 0) return null
  return { month: monthLabel(month), headcount: hc, rate: r, amount: Math.round(r * hc * 100) / 100 }
}

/** What an active flat-price terms row covers: { upTo, perEmployee, over, headcount } or null (not a flat price / no tier). */
export function flatCoverage({ terms, headcount, monthlyFee }) {
  if (!terms || terms.pricingMode === 'per_employee') return null
  const tier = pickTier(terms.tiers, terms.headcount)
  const upTo = tier ? Number(tier.up_to) : null
  const hc = toInt(headcount)
  const fee = Number(monthlyFee)
  const per = hc !== null && Number.isFinite(fee) && fee >= 0 ? Math.round(fee / hc) : null
  return {
    upTo, perEmployee: per, headcount: hc,
    // The amber note: the client now has more employees than the price covers. Nothing is changed for them.
    over: hc !== null && upTo !== null && hc > upTo,
  }
}

/** The client's list rows with `headcount` replaced by the headcount of the given month (entries by client id). */
export function withMonthHeadcount(clients, byClient, month = currentMonth()) {
  if (!byClient || byClient.size === 0) return clients
  return clients.map((c) => {
    const entries = byClient.get(c.id)
    if (!entries?.length) return c
    const hc = headcountForMonth(entries, month, c.headcount)
    return hc === null || hc === c.headcount ? c : { ...c, headcount: hc }
  })
}

/**
 * Monthly amount without VAT from the active terms, for the month. Per-employee: rate × that month's headcount.
 * Flat: the stored price (AMC prices are yearly, so / 12). Null without terms or when a number is missing.
 */
export function termsMonthlyForMonth(t, { entries = [], clientHeadcount = null, month = currentMonth() } = {}) {
  if (!t) return null
  if (t.pricingMode === 'per_employee') {
    const rate = Number(t.ratePerEmployee)
    const hc = headcountForMonth(entries, month, clientHeadcount ?? t.headcount)
    if (!Number.isFinite(rate) || rate < 0 || hc === null) return null
    return Math.round(rate * hc * 100) / 100
  }
  if (!Number.isFinite(Number(t.selectedPrice))) return null
  return t.recurringType === 'amc' ? Number(t.selectedPrice) / 12 : Number(t.selectedPrice)
}

/** Validation for the Add month / Edit month dialog. Returns an error text or ''. */
export function validateMonthEntry({ month, headcount, today = todayDhaka() }) {
  if (!monthStart(month)) return 'Choose a month.'
  const limit = (() => { const y = Number(today.slice(0, 4)) + 1; return `${y}${today.slice(4, 7)}-01` })()
  if (monthStart(month) > limit) return 'That month is more than a year ahead.'
  if (toInt(headcount) === null) return 'Enter the headcount as a whole number above 0.'
  return ''
}

/** The History line text, the same wording as the database: "Headcount for Nov 2026 changed from 45 to 47". */
export function headcountChangeText(month, from, to) {
  const label = monthLabel(month)
  return from === null || from === undefined
    ? `Headcount for ${label} set to ${to}`
    : `Headcount for ${label} changed from ${from} to ${to}`
}
