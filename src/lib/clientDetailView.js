// ─── lib/clientDetailView.js (step115b, Batch 3) ─────────────────────────────
// Pure text and numbers for the client page of design-reference/client-detail.html: header dates and progress,
// the four stat cards, the Commercial terms grid and the invoice rows. No React, no I/O. Every figure comes from
// the stored terms and the calculator (lib/commercialTerms.js computeTerms); nothing is invented here.
import { addDays, daysBetween, isAmc, pickTier, RENEWAL_LEAD_DAYS } from './commercialTerms.js'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** "9 Sep 2028": fixed three-letter months (Intl gives "Sept" in some browsers; the design writes Sep). '—' when not a date. */
export function formatDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''))
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}` : '—'
}

/** "BDT 94,500" (whole taka, no decimals). */
export const bdt = (n) => (Number.isFinite(Number(n)) ? `BDT ${Math.round(Number(n)).toLocaleString('en-US')}` : '—')
/** "94,500" */
export const num0 = (n) => (Number.isFinite(Number(n)) ? Math.round(Number(n)).toLocaleString('en-US') : '—')

/** "9 Dec" from an ISO date (the invoice "Covers 9 Dec to 8 Mar" line). */
export function shortDay(iso) {
  const full = formatDate(iso)
  return full === '—' ? full : full.split(' ').slice(0, 2).join(' ')
}

/** Contract progress: { day, total, pct } or null when the start or end is unknown. Day 1 is the start date. */
export function contractProgress(client, today) {
  const start = client?.contractStartDate, end = client?.contractEndDate
  const span = daysBetween(start, end)
  if (span === null || span < 0) return null
  const total = span + 1
  const elapsed = daysBetween(start, today)
  const day = Math.min(total, Math.max(0, (elapsed ?? 0) + 1))
  return { day, total, pct: Math.round((day / total) * 100) }
}

/** The word under the price-review card: "10% increase, to be agreed". */
export function increaseText(terms) {
  const pct = Number(terms?.increasePercent) || 0
  if (pct <= 0) return 'No price increase'
  if (terms.priceStepRepeat && terms.priceStepEveryMonths) return `${pct}% increase every ${terms.priceStepEveryMonths} months`
  return `${pct}% increase${terms.priceStepToBeAgreed ? ', to be agreed' : ''}`
}

/** "Price step" cell: "+10% after 24 months, to be agreed". */
export function priceStepText(terms) {
  const pct = Number(terms?.increasePercent) || 0
  if (pct <= 0) return 'None'
  const when = terms.priceStepRepeat && terms.priceStepEveryMonths
    ? `every ${terms.priceStepEveryMonths} months` : `after ${terms.lockMonths} months`
  return `+${pct}% ${when}${terms.priceStepToBeAgreed ? ', to be agreed' : ''}`
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`

/** Billing frequency as a phrase: "every month", "every 3 months". */
export const everyText = (months) => (Number(months) === 1 ? 'every month' : `every ${months} months`)

/** The eight Commercial terms cells, in the order the design draws them: [{ label, value }] (value '—' when not set). */
export function termsCells(terms, { headcountNow = null } = {}) {
  if (!terms) return []
  const amc = isAmc(terms.recurringType)
  const tier = terms.pricingMode === 'per_employee' ? null : pickTier(terms.tiers, terms.headcount)
  const pricing = terms.pricingMode === 'per_employee'
    ? `Per employee, ${bdt(terms.ratePerEmployee)} each ${amc ? 'year' : 'month'}`
    : tier ? `Flat tier, up to ${tier.up_to} employees` : 'Flat tier'
  // step117a: per-employee bills rate x the headcount of the month, so the figure is not the price frozen at the last terms save.
  const perEmp = terms.pricingMode === 'per_employee' && Number.isFinite(Number(terms.ratePerEmployee)) && Number(headcountNow) > 0
  const subscription = perEmp
    ? `${bdt(Number(terms.ratePerEmployee) * Number(headcountNow) * (amc ? 12 : 1))} per ${amc ? 'year' : 'month'}`
    : `${bdt(terms.selectedPrice)} per ${amc ? 'year' : 'month'}`
  let oneTime
  if (terms.otcWaived) oneTime = 'Waived'
  else {
    const split = Array.isArray(terms.otcPlan) && terms.otcPlan.length ? `, paid ${terms.otcPlan.map((p) => p.percent).join(' / ')} %` : ''
    oneTime = `${bdt(terms.otcAmount)}${split}`
  }
  const timing = terms.billingTiming === 'advance' ? ' in advance' : terms.billingTiming === 'arrears' ? ' in arrears' : ''
  const billing = `${everyText(terms.billingFrequencyMonths).replace(/^./, (c) => c.toUpperCase())}${timing}, due in ${terms.paymentDueDays} days`
  const renewal = terms.renewalMode === 'auto' ? 'Renews automatically' : 'On mutual agreement'
  const vat = `Software ${terms.vatSoftwarePercent}%, managed support ${terms.managedSupportEnabled ? `${terms.vatManagedPercent}%` : 'off'}`
  const notices = [
    terms.noticeTerminationDays != null ? `${plural(terms.noticeTerminationDays, 'day', 'days')} termination` : null,
    terms.noticeBreachDays != null ? `${plural(terms.noticeBreachDays, 'day', 'days')} breach` : null,
  ].filter(Boolean)
  return [
    { label: 'Pricing mode', value: pricing },
    { label: 'Subscription', value: subscription },
    { label: 'One-time implementation', value: oneTime },
    { label: 'Billing', value: billing },
    { label: 'Price step', value: priceStepText(terms) },
    { label: 'Renewal', value: renewal },
    { label: 'VAT', value: vat },
    { label: 'Notice', value: notices.length ? notices.join(', ') : '—' },
  ]
}

/** The four cards under the header, or [] without terms. `calc` = computeTerms(...) (may be null). */
export function statCards({ terms, calc, client, today }) {
  if (!terms) return []
  const timing = terms.billingTiming === 'advance' ? ' in advance' : terms.billingTiming === 'arrears' ? ' in arrears' : ''
  const invoices = calc?.ok ? calc.invoices : []
  const first = invoices[0]
  const next = invoices.find((v) => v.state === 'scheduled')
  const per = first
    ? {
      label: `Per invoice, ${everyText(terms.billingFrequencyMonths)}${timing}`,
      value: bdt(first.subscription.gross),
      sub: `${num0(first.subscription.net)} without VAT, ${num0(first.subscription.vat)} VAT at ${terms.vatSoftwarePercent}%`,
    }
    : { label: `Per invoice, ${everyText(terms.billingFrequencyMonths)}${timing}`, value: '—', sub: 'Set the contract term and dates to see invoices' }
  const nxt = next
    ? { label: 'Next invoice', value: formatDate(next.date), sub: `In ${plural(Math.max(0, daysBetween(today, next.date)), 'day', 'days')}, ${num0(next.total.gross)} with VAT` }
    : { label: 'Next invoice', value: '—', sub: invoices.length ? 'No invoices left' : 'No invoice schedule yet' }
  const days = daysBetween(today, terms.priceReviewDate)
  const reviewSub = days !== null && days < 0
    ? `${increaseText(terms)} · ${Math.abs(days)} days ago, not applied yet` : increaseText(terms)
  const review = { label: 'Price review reminder', value: formatDate(terms.priceReviewDate), sub: reviewSub, alert: days !== null && days < 0 && Number(terms.increasePercent) > 0 }
  const renewalOn = client?.contractEndDate ? addDays(client.contractEndDate, -RENEWAL_LEAD_DAYS) : null
  const renewal = {
    label: 'Renewal',
    value: terms.renewalMode === 'auto' ? 'Automatic renewal' : 'Mutual agreement',
    sub: renewalOn ? `Reminder on ${formatDate(renewalOn)}` : 'Set the contract end date for a reminder',
  }
  return [per, nxt, review, renewal]
}

/** Invoice schedule rows from calc.invoices: [{ key, date, covers, amount, state }]. */
export function invoiceRows(calc) {
  if (!calc?.ok) return []
  return calc.invoices.map((v) => ({
    key: v.index, date: formatDate(v.date), covers: `Covers ${shortDay(v.periodStart)} to ${shortDay(v.periodEnd)}`,
    amount: num0(v.total.gross), state: v.state === 'invoiced' ? 'Invoiced' : 'Scheduled',
  }))
}

/** Totals table rows: [{ label, net, vat, gross, strong }]; the managed support rows appear only when it is on. */
export function totalsRows({ calc, termMonths }) {
  if (!calc?.ok) return []
  const row = (label, l, strong = false) => ({ label, net: num0(l.net), vat: num0(l.vat), gross: num0(l.gross), strong })
  return [
    row('One-time implementation', calc.oneTime),
    row('Subscription, per invoice', calc.perInvoice),
    ...(calc.managed ? [row('Managed support, per month', calc.managed.perMonth), row('Managed support, whole term', calc.managedTerm)] : []),
    row(`Whole ${termMonths}-month term`, calc.term, true),
  ]
}

