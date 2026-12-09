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

// ═════════════════════════════════════════════════════════════════════════════
// step114 — the VAT-aware calculator, contract dates and the new reminder rules
// ═════════════════════════════════════════════════════════════════════════════
// Every figure is Without VAT / VAT / With VAT, each line rounded half-up to 2
// decimals BEFORE summing. Dates are YYYY-MM-DD strings in UTC arithmetic.

export const PRICING_MODES = ['flat_tier', 'per_employee']
export const TERM_PRESETS = [12, 24, 36]
export const DEFAULT_VAT_SOFTWARE = 5
export const DEFAULT_VAT_MANAGED = 15
export const PRICE_REVIEW_LEAD_DAYS = 60
export const RENEWAL_LEAD_DAYS = 90

/** Half-up to 2 decimals. */
export const r2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100
const num = (v) => (v === '' || v == null ? NaN : Number(v))

/** One VAT line: {net, vat, gross}. */
export function vatLine(net, pct) {
  const n = r2(net)
  const v = r2(n * (Number(pct) || 0) / 100)
  return { net: n, vat: v, gross: r2(n + v) }
}
const addLines = (a, b) => ({ net: r2(a.net + b.net), vat: r2(a.vat + b.vat), gross: r2(a.gross + b.gross) })
const ZERO = { net: 0, vat: 0, gross: 0 }

/** MMC from a per-employee rate; stored on the lead at save (does NOT follow later headcount changes). */
export const mmcFromRate = (rate, headcount) => r2((Number(rate) || 0) * (Number(headcount) || 0))

/** Contract end = start + term months (day clamped to month end) minus one day. */
export function contractEndDate(startDate, termMonths) {
  const t = Number(termMonths)
  if (!parse(startDate) || !Number.isInteger(t) || t <= 0) return null
  return addDays(addMonths(startDate, t), -1)
}

/** [] when the instalments are positive and total exactly 100. */
export function validateOtcPlan(plan) {
  if (plan == null) return []
  if (!Array.isArray(plan) || !plan.length) return ['Add at least one instalment, or choose a single payment.']
  const errs = []
  let total = 0
  plan.forEach((p, i) => {
    const pct = num(p?.percent)
    if (!Number.isFinite(pct) || pct <= 0 || pct > 100) errs.push(`Instalment ${i + 1}: percent must be above 0 and at most 100.`)
    else total += pct
  })
  if (!errs.length && Math.abs(total - 100) > 1e-9) errs.push(`Instalments total ${Math.round(total * 100) / 100}%, they must total 100%.`)
  return errs
}

/** Recurring monthly price for contract month m (0-based): the increase steps in at the lock end. */
function monthPriceAt(m, base, { lock, pct, repeat, every }) {
  if (!(pct > 0) || !(lock > 0) || m < lock) return r2(base)
  const steps = 1 + (repeat && every > 0 ? Math.floor((m - lock) / every) : 0)
  return r2(base * Math.pow(1 + pct / 100, steps))
}

/**
 * The whole calculation.
 * @param {object} i  pricingMode, tiers, ratePerEmployee, headcount, recurringType,
 *   otcAmount, otcWaived, otcPlan[{label,percent,due_date}], billingFrequencyMonths, billingTiming,
 *   billingStartOffsetMonths, termMonths, startDate, lockMonths, increasePercent,
 *   priceStepRepeat, priceStepEveryMonths, priceStepToBeAgreed, vatSoftwarePercent,
 *   managedSupportEnabled, managedSupportFee, managedSupportBasis, vatManagedPercent, today,
 *   headcountForMonth (optional, per-employee only): (isoMonthStart) => headcount of that month. When given, each month of the
 *   schedule bills rate x THAT month's headcount (step117a); without it every month uses `headcount`, as before.
 */
export function computeTerms(i) {
  const errors = []
  const warnings = []
  const notes = []
  const perEmployee = i.pricingMode === 'per_employee'
  const type = isAmc(i.recurringType) ? 'amc' : 'mmc'
  const headcount = num(i.headcount)
  if (!Number.isInteger(headcount) || headcount <= 0) errors.push('Headcount is required (a whole number above 0).')
  const term = num(i.termMonths)
  if (!Number.isInteger(term) || term <= 0) errors.push('Choose the contract term.')
  const freq = num(i.billingFrequencyMonths)
  if (!Number.isInteger(freq) || freq <= 0) errors.push('Billing frequency must be a whole number of months above 0.')
  const offset = i.billingStartOffsetMonths === '' || i.billingStartOffsetMonths == null ? 0 : Number(i.billingStartOffsetMonths)
  if (!Number.isInteger(offset) || offset < 0) errors.push('Billing start offset must be 0 or more months.')
  if (!parse(i.startDate)) errors.push('Contract start date is required.')
  const vatS = i.vatSoftwarePercent === '' || i.vatSoftwarePercent == null ? DEFAULT_VAT_SOFTWARE : Number(i.vatSoftwarePercent)
  const vatM = i.vatManagedPercent === '' || i.vatManagedPercent == null ? DEFAULT_VAT_MANAGED : Number(i.vatManagedPercent)
  if (!(vatS >= 0 && vatS <= 100) || !(vatM >= 0 && vatM <= 100)) errors.push('VAT must be between 0 and 100.')

  // Recurring price
  let price = null
  if (perEmployee) {
    const rate = num(i.ratePerEmployee)
    if (!Number.isFinite(rate) || rate < 0) errors.push('Rate per employee is required.')
    else if (Number.isInteger(headcount) && headcount > 0) price = r2(rate * headcount * (type === 'amc' ? 12 : 1))
    // step117a: the employee cap and "over the cap" switch are no longer read (the stored values are kept, unread).
  } else {
    const tierErrs = validateTiers(i.tiers)
    errors.push(...tierErrs)
    if (!tierErrs.length && Number.isInteger(headcount) && headcount > 0) {
      const tier = pickTier(i.tiers, headcount)
      if (!tier) warnings.push(`No price tier covers ${headcount} employees. Add a tier or change the headcount.`)
      else price = tier.price
    }
  }

  // Increase
  const lock = num(i.lockMonths)
  const pct = i.increasePercent === '' || i.increasePercent == null ? 0 : Number(i.increasePercent)
  if (!(pct >= 0 && pct <= 100)) errors.push('Increase percent must be between 0 and 100.')
  const repeat = !!i.priceStepRepeat
  const every = num(i.priceStepEveryMonths)
  if (repeat && !(Number.isInteger(every) && every > 0)) errors.push('Enter how often the price steps (months).')
  const tba = !!i.priceStepToBeAgreed
  const incInside = pct > 0 && Number.isInteger(lock) && lock > 0 && Number.isInteger(term) && lock < term
  const applyInc = incInside && !tba
  if (incInside && tba) notes.push('Price increase to be agreed, not included in these totals.')

  // One-time fee
  const otc = i.otcWaived ? 0 : (Number(i.otcAmount) || 0)
  if (otc < 0) errors.push('One-time fee must be 0 or more.')
  let plan = []
  if (!i.otcWaived && Array.isArray(i.otcPlan) && i.otcPlan.length) {
    errors.push(...validateOtcPlan(i.otcPlan))
    let used = 0
    plan = i.otcPlan.map((p, idx) => {
      const last = idx === i.otcPlan.length - 1
      const amount = last ? r2(otc - used) : r2(otc * (Number(p.percent) || 0) / 100)
      used = r2(used + amount)
      return { label: p.label || `Instalment ${idx + 1}`, percent: Number(p.percent) || 0, due_date: p.due_date || null, ...vatLine(amount, vatS) }
    })
  }
  const oneTime = plan.length ? plan.reduce((a, p) => addLines(a, p), ZERO) : vatLine(otc, vatS)

  const out = {
    ok: false, errors, warnings, notes, pricingMode: perEmployee ? 'per_employee' : 'flat_tier',
    recurringType: type, selectedPrice: price, oneTime, plan,
    perInvoice: ZERO, invoices: [], managed: null, managedTerm: ZERO, subscriptionTerm: ZERO, term: oneTime,
    incrementIncluded: applyInc,
  }
  if (errors.length || price === null || !Number.isInteger(term) || !Number.isInteger(freq)) return out

  const baseMonthly = type === 'amc' ? price / 12 : price
  // Per-employee: the rate is monthly, so a month bills rate x the headcount of that month (carried forward when it has no entry).
  const rateNow = perEmployee ? num(i.ratePerEmployee) : null
  const baseAt = (monthIndex) => {
    if (!perEmployee || typeof i.headcountForMonth !== 'function' || !parse(i.startDate)) return baseMonthly
    const hc = i.headcountForMonth(addMonths(i.startDate, monthIndex).slice(0, 7) + '-01')
    return Number.isInteger(hc) && hc > 0 ? rateNow * hc : baseMonthly
  }
  const billable = Math.max(0, term - offset)
  const today = i.today || null
  const rules = { lock: applyInc ? lock : 0, pct: applyInc ? pct : 0, repeat, every }

  // Managed support per month
  const msOn = !!i.managedSupportEnabled
  let msMonth = null
  if (msOn) {
    const fee = num(i.managedSupportFee)
    if (!Number.isFinite(fee) || fee < 0 || !['monthly', 'annual'].includes(i.managedSupportBasis)) {
      errors.push('Managed support needs a fee and a basis (monthly or annual).')
      return out
    }
    msMonth = vatLine(i.managedSupportBasis === 'annual' ? fee / 12 : fee, vatM)
    out.managed = { perMonth: msMonth, basis: i.managedSupportBasis, fee }
  }

  const count = Math.ceil(billable / freq)
  let subTotal = ZERO
  let msTotal = ZERO
  for (let k = 0; k < count; k++) {
    const startM = offset + k * freq
    const months = Math.min(freq, billable - k * freq)
    let net = 0
    for (let j = 0; j < months; j++) net += monthPriceAt(startM + j, baseAt(startM + j), rules)
    const sub = vatLine(net, vatS)
    const periodStart = addMonths(i.startDate, startM)
    const periodEnd = addDays(addMonths(i.startDate, startM + months), -1)
    const date = i.billingTiming === 'advance' ? periodStart : periodEnd
    let ms = null
    if (msOn) {
      const fee = Number(i.managedSupportFee)
      ms = vatLine(i.managedSupportBasis === 'annual' ? (fee * months) / 12 : fee * months, vatM)
      msTotal = addLines(msTotal, ms)
    }
    subTotal = addLines(subTotal, sub)
    out.invoices.push({
      index: k + 1, date, periodStart, periodEnd, months, subscription: sub, managed: ms,
      total: ms ? addLines(sub, ms) : sub,
      state: today && date <= today ? 'invoiced' : 'scheduled',
    })
  }
  out.perInvoice = out.invoices[0]?.subscription ?? ZERO
  out.subscriptionTerm = subTotal
  out.managedTerm = msTotal
  out.term = addLines(addLines(oneTime, subTotal), msTotal)
  out.ok = true
  return out
}

// ── Reminders v2 (replaces the 90/60/30 set) ─────────────────────────────────
function dueOrToday(target, hardEnd, today) {
  if (!parse(target) || !parse(today)) return null
  if (daysBetween(today, target) >= 0) return target
  // The target day has passed: still remind once (today) while the date it refers to is ahead.
  return hardEnd && daysBetween(today, hardEnd) >= 0 ? today : null
}

/**
 * [{kind, title, due_date}] for the RPC. price_review = lock end − 60 days;
 * renewal = contract end − 90 days. Idempotent per kind + client + due date in the database.
 */
export function buildTermsReminders({ clientName, startDate, lockMonths, increasePercent, toBeAgreed, contractEnd, today }) {
  const out = []
  const name = clientName || 'the client'
  const lockEnd = parse(startDate) && Number(lockMonths) > 0 ? addMonths(startDate, Number(lockMonths)) : null
  const pct = Number(increasePercent) || 0
  if (lockEnd && (toBeAgreed || pct > 0)) {
    const due = dueOrToday(addDays(lockEnd, -PRICE_REVIEW_LEAD_DAYS), lockEnd, today)
    if (due) {
      out.push({
        kind: 'price_review', due_date: due,
        title: toBeAgreed ? `Negotiate price increase with ${name}` : `Notify ${name} of ${pct}% increase`,
      })
    }
  }
  if (parse(contractEnd)) {
    const due = dueOrToday(addDays(contractEnd, -RENEWAL_LEAD_DAYS), contractEnd, today)
    if (due) out.push({ kind: 'renewal', due_date: due, title: `Renewal due: discuss and confirm with ${name}` })
  }
  return out
}

export const ADVANCE_INVOICE_TAG = 'advance_invoice'

/** The NEXT advance invoice not yet in the past (null for arrears or when none is left). */
export function nextAdvanceInvoice(terms, startDate, termMonths, today) {
  if (!terms || terms.billingTiming !== 'advance') return null
  const calc = computeTerms({ ...terms, startDate, termMonths, today })
  if (!calc.invoices.length) return null
  return calc.invoices.find((x) => x.date >= today) ?? null
}

/**
 * One open advance-invoice reminder per client at a time. `existing` = that client's advance_invoice
 * tasks [{due_date, status}]. Returns the upcoming invoice that needs a task, or null.
 * An invoice date that has passed never blocks; a completed task moves on to the next invoice.
 */
export function advanceInvoiceDue(invoices, existing, today) {
  for (const inv of invoices || []) {
    if (inv.date < today) continue
    const t = (existing || []).find((e) => e.due_date === inv.date)
    if (!t) return inv
    if (String(t.status || '').toLowerCase() !== 'completed') return null
  }
  return null
}
