// ─── commercialTerms (step109) ───────────────────────────────────────────────
// Pure logic for client commercial terms: tier pricing by headcount, the
// price increase, billing cycles, the price-review date, reminder dates and the
// lead → client guards. No React, no Supabase, so it is unit-tested in Node.
//
// Money: recurring prices are whole taka. MMC = per month, AMC = per year.
// Anything derived is rounded with Math.round, the same as clientForm.js.
// Dates are 'YYYY-MM-DD' strings handled in UTC arithmetic so the user's
// timezone never shifts a calendar day (see lib/dates.js).

import { fullMoney } from './money.js'

export const PRICE_REVIEW_TAG = 'price_review'
export const REMINDER_OFFSETS = [90, 60, 30]
export const DEFAULT_LOCK_MONTHS = 24
export const BILLING_PRESETS = [1, 3, 6, 12]

export const taka = (n) => (Number.isFinite(Number(n)) ? fullMoney(Math.round(Number(n))) : '—')
const round = (n) => Math.round(Number(n) || 0)

// ── Dates (UTC arithmetic on YYYY-MM-DD) ─────────────────────────────────────
const pad = (n) => String(n).padStart(2, '0')
function parse(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''))
  if (!m) return null
  return { y: +m[1], mo: +m[2], d: +m[3] }
}
const toIso = (dt) => `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`
const utc = (p) => new Date(Date.UTC(p.y, p.mo - 1, p.d))

export function addDays(iso, n) {
  const p = parse(iso); if (!p) return null
  const dt = utc(p); dt.setUTCDate(dt.getUTCDate() + n); return toIso(dt)
}
/** Calendar months, clamping the day (31 Jan + 1 month = 28/29 Feb). */
export function addMonths(iso, n) {
  const p = parse(iso); if (!p) return null
  const total = p.y * 12 + (p.mo - 1) + n
  const y = Math.floor(total / 12), mo = (total % 12 + 12) % 12
  const last = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate()
  return `${y}-${pad(mo + 1)}-${pad(Math.min(p.d, last))}`
}
export function daysBetween(fromIso, toIsoStr) {
  const a = parse(fromIso), b = parse(toIsoStr)
  if (!a || !b) return null
  return Math.round((utc(b) - utc(a)) / 86400000)
}
export function formatDate(iso) {
  const p = parse(iso); if (!p) return '—'
  return utc(p).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
}
export function monthYear(iso) {
  const p = parse(iso); if (!p) return '—'
  return utc(p).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })
}

// ── Tiers ────────────────────────────────────────────────────────────────────
/** Tiers cleaned to numbers and sorted by limit. Rows missing a value are kept
 *  as NaN so validateTiers can report them. */
export function normalizeTiers(tiers) {
  return (Array.isArray(tiers) ? tiers : [])
    .map((t) => ({ up_to: Number(t?.up_to), price: Number(t?.price) }))
    .sort((a, b) => a.up_to - b.up_to)
}

/** [] when valid. Limits must be positive whole numbers, strictly ascending
 *  (so ranges never overlap); prices are non-negative. At least one tier. */
export function validateTiers(tiers) {
  const errs = []
  const list = Array.isArray(tiers) ? tiers : []
  if (!list.length) return ['Add at least one price tier.']
  let prev = 0
  list.forEach((t, i) => {
    const n = i + 1, up = Number(t?.up_to), pr = Number(t?.price)
    if (!Number.isInteger(up) || up <= 0) errs.push(`Tier ${n}: "up to" must be a whole number above 0.`)
    else if (up <= prev) errs.push(`Tier ${n}: "up to" must be higher than the tier before it.`)
    if (!Number.isFinite(pr) || pr < 0) errs.push(`Tier ${n}: price must be 0 or more.`)
    if (Number.isInteger(up) && up > prev) prev = up
  })
  return errs
}

/** First tier (lowest limit) whose limit >= headcount; null when none. */
export function pickTier(tiers, headcount) {
  const h = Number(headcount)
  if (!Number.isFinite(h) || h <= 0) return null
  return normalizeTiers(tiers).find((t) => Number.isFinite(t.up_to) && t.up_to >= h) ?? null
}

// ── Money ────────────────────────────────────────────────────────────────────
export const isAmc = (type) => String(type || '').toLowerCase() === 'amc'

/** Recurring price after the increase, whole taka. */
export const increasedPrice = (price, pct) => round(Number(price) * (1 + (Number(pct) || 0) / 100))

/** Amount for one billing cycle. MMC price is monthly, AMC price is annual. */
export function cycleAmount(type, price, months) {
  const m = Number(months)
  if (!Number.isFinite(m) || m <= 0) return 0
  return round(isAmc(type) ? (Number(price) * m) / 12 : Number(price) * m)
}

/** Recurring charge over the lock period (OTC excluded). */
export const lockPeriodRecurring = (type, price, lockMonths) => cycleAmount(type, price, lockMonths)

/** The date the lock ends = the price review date (new price applies from it). */
export const priceReviewDate = (startDate, lockMonths) => addMonths(startDate, Number(lockMonths))

/** 'passed' | 'soon' (within 90 days) | 'ok' | 'none'. */
export function reviewState(reviewDate, today) {
  const d = daysBetween(today, reviewDate)
  if (d === null) return { state: 'none', days: null }
  if (d < 0) return { state: 'passed', days: d }
  return { state: d <= 90 ? 'soon' : 'ok', days: d }
}

// ── The live calculator ──────────────────────────────────────────────────────
/**
 * @param {{recurringType, headcount, tiers, otcAmount, startDate, lockMonths,
 *          increasePercent, billingFrequencyMonths, paymentDueDays}} i
 * @returns {{ok:boolean, errors:string[], warning:string|null, ...numbers}}
 */
export function calculate(i) {
  const errors = []
  const headcount = Number(i.headcount)
  if (!Number.isInteger(headcount) || headcount <= 0) errors.push('Headcount is required (a whole number above 0).')
  const tierErrs = validateTiers(i.tiers)
  errors.push(...tierErrs)
  const lock = Number(i.lockMonths)
  if (!Number.isInteger(lock) || lock <= 0) errors.push('Price lock months must be a whole number above 0.')
  const pct = i.increasePercent === '' || i.increasePercent == null ? NaN : Number(i.increasePercent)
  if (!Number.isFinite(pct)) errors.push('Increase percent is required (0 is allowed).')
  else if (pct < 0 || pct > 100) errors.push('Increase percent must be between 0 and 100.')
  const freq = Number(i.billingFrequencyMonths)
  if (!Number.isInteger(freq) || freq <= 0) errors.push('Billing frequency must be a whole number of months above 0.')
  const due = i.paymentDueDays === '' || i.paymentDueDays == null ? 0 : Number(i.paymentDueDays)
  if (!Number.isInteger(due) || due < 0) errors.push('Payment due days must be 0 or more.')
  const adv = i.advancePercent === '' || i.advancePercent == null ? 0 : Number(i.advancePercent)
  if (!Number.isFinite(adv) || adv < 0 || adv > 100) errors.push('Advance percent must be between 0 and 100.')
  const otc = Number(i.otcAmount) || 0
  if (otc < 0) errors.push('OTC must be 0 or more.')
  if (!parse(i.startDate)) errors.push('Start date is required.')

  const tier = tierErrs.length ? null : pickTier(i.tiers, headcount)
  let warning = null
  if (!tierErrs.length && Number.isInteger(headcount) && headcount > 0 && !tier) {
    const top = normalizeTiers(i.tiers).at(-1)
    warning = `No price tier covers ${headcount} employees (the top tier ends at ${top.up_to}). Add a tier or change the headcount.`
  }

  const type = isAmc(i.recurringType) ? 'amc' : 'mmc'
  const price = tier ? tier.price : null
  const out = {
    errors, warning, ok: !errors.length && !warning && tier !== null,
    recurringType: type, tier, selectedPrice: price,
    recurringNow: null, recurringAfter: null, cycleNow: null, cycleAfter: null,
    reviewDate: null, firstBillDate: null, firstDueDate: null,
    lockRecurring: null, contractValue: null,
  }
  if (price === null) return out

  out.recurringNow   = price
  out.recurringAfter = increasedPrice(price, pct)
  if (Number.isInteger(freq) && freq > 0) {
    out.cycleNow   = cycleAmount(type, out.recurringNow, freq)
    out.cycleAfter = cycleAmount(type, out.recurringAfter, freq)
  }
  if (parse(i.startDate)) {
    out.firstBillDate = i.startDate
    out.firstDueDate  = addDays(i.startDate, due)
    if (Number.isInteger(lock) && lock > 0) out.reviewDate = priceReviewDate(i.startDate, lock)
  }
  if (Number.isInteger(lock) && lock > 0) {
    out.lockRecurring = lockPeriodRecurring(type, price, lock)
    out.contractValue = round(otc) + out.lockRecurring
  }
  return out
}

// ── Billing schedule (derived, not invoices) ─────────────────────────────────
/**
 * Next `count` cycles from the start date. A cycle uses the increased amount
 * when it STARTS on or after the review date; the first such cycle is marked
 * `changes`. (If the lock is not a multiple of the frequency, the cycle that
 * straddles the review date still bills at the old price.)
 */
export function billingSchedule(t, count = 12) {
  const freq = Number(t.billingFrequencyMonths)
  if (!parse(t.startDate) || !(freq > 0)) return []
  const review = t.priceReviewDate || priceReviewDate(t.startDate, t.lockMonths)
  const now = cycleAmount(t.recurringType, t.selectedPrice, freq)
  const after = cycleAmount(t.recurringType, increasedPrice(t.selectedPrice, t.increasePercent), freq)
  const due = Number(t.paymentDueDays) || 0
  const rows = []
  let changed = false
  for (let k = 0; k < count; k++) {
    const start = addMonths(t.startDate, k * freq)
    const next = addMonths(t.startDate, (k + 1) * freq)
    const raised = review ? daysBetween(review, start) >= 0 : false
    rows.push({
      index: k + 1, start, end: addDays(next, -1), dueDate: addDays(start, due),
      amount: raised ? after : now, increased: raised,
      changes: raised && !changed,
    })
    if (raised) changed = true
  }
  return rows
}

// ── Reminders ────────────────────────────────────────────────────────────────
/** Due dates for price-review tasks: 90/60/30 days before the lock ends, past
 *  dates skipped; one task due today when the lock ends in under 30 days. */
export function reminderDates(reviewDate, today) {
  if (!parse(reviewDate) || !parse(today)) return []
  const left = daysBetween(today, reviewDate)
  if (left < 30) return [today]
  return REMINDER_OFFSETS.map((o) => addDays(reviewDate, -o)).filter((d) => daysBetween(today, d) >= 0)
}

export const isPriceReviewTask = (t) => Array.isArray(t?.tags) && t.tags.includes(PRICE_REVIEW_TAG)
const isOpenTask = (t) => String(t?.status || '').toLowerCase() !== 'completed'

/** Editing terms: delete only OPEN price-review tasks for this client, keep completed. */
export function partitionReminders(tasks, clientId) {
  const mine = (tasks || []).filter((t) => isPriceReviewTask(t) && String(t.relatedId) === String(clientId))
  return { remove: mine.filter(isOpenTask), keep: mine.filter((t) => !isOpenTask(t)) }
}

export function reminderTitle({ clientName, increasePercent, reviewDate }) {
  const pct = Number(increasePercent) || 0
  return `Price review: ${clientName} — inform client of the new price (+${pct}% from ${formatDate(reviewDate)})`
}

/** Plain, editable message the user can copy; nothing is sent. */
export function clientMessage({ clientName, companyName, reviewDate, newPrice, recurringType }) {
  const per = isAmc(recurringType) ? 'year' : 'month'
  return [
    `Dear ${clientName},`, '',
    `As per our agreement, the price for ${companyName || clientName} will be revised from ${formatDate(reviewDate)} to ${taka(newPrice)} per ${per}, effective ${monthYear(reviewDate)}.`,
    '', 'Please let us know if you have any questions.', '', 'Kind regards',
  ].join('\n')
}

// ── Lead → Client guards ─────────────────────────────────────────────────────
/** {allowed, existingClientId, needsConfirm, reason} for the Convert button. */
export function conversionGuard(lead, existingClient) {
  if (existingClient?.id) {
    return { allowed: false, existingClientId: existingClient.id, needsConfirm: false,
             reason: 'This lead has already been converted to a client.' }
  }
  const st = lead?.status
  const needsConfirm = st === 'lost'
  return { allowed: true, existingClientId: null, needsConfirm,
           reason: needsConfirm ? 'This lead is marked Cancelled / Lost. Convert it anyway?' : '' }
}

/** Short summary written into the lead's History. */
export function historySummary({ headcount, tier, recurringType, lockMonths, increasePercent, billingFrequencyMonths }) {
  const type = isAmc(recurringType) ? 'AMC' : 'MMC'
  return `Converted to client. Headcount ${headcount}; tier up to ${tier.up_to} at ${taka(tier.price)} (${type}); `
    + `price locked ${lockMonths} months; +${Number(increasePercent) || 0}% after; billed every ${billingFrequencyMonths} month(s).`
}

/** Starting form values from a lead. */
export function termsFromLead(lead, today) {
  const type = isAmc(lead?.recurringType) ? 'amc' : 'mmc'
  const price = Math.round(Number(type === 'amc' ? lead?.amc : lead?.mmc) || 0)
  const headcount = Number(lead?.headcount) || ''
  return {
    recurringType: type,
    headcount,
    tiers: [{ up_to: headcount || 50, price }],
    otcAmount: Math.round(Number(lead?.otc) || 0),
    startDate: today,
    lockMonths: DEFAULT_LOCK_MONTHS,
    increasePercent: '',
    billingFrequencyMonths: 1,
    paymentDueDays: 7,
    advancePercent: '',
    paymentNote: '',
  }
}

// ── Pieces the dialog and the client page share ──────────────────────────────
/** Query-key prefixes to refresh after a conversion / terms change. */
export const TERMS_REFRESH_KEYS = [['clients'], ['client-terms'], ['tasks'], ['dashboard'], ['leads'], ['timeline'], ['global-search']]

/** The client row fields the RPC needs; mirrors clientsService.convertLeadToClient. */
export function clientFromLead(lead, accountOwner) {
  return {
    name: lead?.company || lead?.name || '', modules: lead?.modules ?? [],
    assignee: accountOwner || lead?.assignee || '', contact_id: lead?.contactId || null, notes: lead?.notes || '',
  }
}

/** Reminder rows for the RPC: [{title, due_date}] */
export function buildReminders({ clientName, increasePercent, reviewDate, today }) {
  const title = reminderTitle({ clientName, increasePercent, reviewDate })
  return reminderDates(reviewDate, today).map((due_date) => ({ title, due_date }))
}

/** Clients-list filter: price review within 90 days (not passed? passed counts as due). */
export function reviewDueWithin(terms, today, days = 90) {
  if (!terms?.priceReviewDate) return false
  const d = daysBetween(today, terms.priceReviewDate)
  return d !== null && d <= days
}
