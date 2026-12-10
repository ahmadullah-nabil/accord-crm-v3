// ─── lib/leadOffer.js ─────────────────────────────────────────────────────────
// step117a. Offer and proposal as VERSIONS on a lead (design-reference/lead-offer.html). Pure: no React, no Supabase.
//
//   • One offer belongs to one proposal. Every revision is a NEW version (v1, v2, v3 ...). The newest is the current one.
//   • Old versions are never edited or deleted; the page lists them with their old prices next to the new one.
//   • A version stores its recurring fee type: monthly ('mmc') or yearly ('amc'). The amount is kept AS ENTERED: a yearly
//     offer shows "per year" and is never converted to a monthly figure.
//   • A lead that has offer data but no stored version yet (created before migration 057, or imported) shows a VIRTUAL v1
//     read from its old columns; the first revision stores the real v1 (the database does that, see revise_lead_offer).
//   • Convert to client reads the CURRENT version (leadWithCurrentOffer), not the lead's columns.
import { toAmount } from './leadValue.js'
import { parseLocalDate } from './dates.js'

/** "4 Dec": the version rows show the day and month only (design lead-offer). '' for a bad date. */
export function formatDayMonth(iso) {
  const d = parseLocalDate(String(iso ?? '').slice(0, 10))
  return d ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : ''
}

const PCT = (n) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)}%`

export const taka = (n) => `৳${Math.round(Number(n) || 0).toLocaleString('en-US')}`

/** Fractions as the design writes them: 11 -> "+11%", -6.666 -> "−6.7%", 0 -> "0%". */
export function pctText(n) {
  if (n === null || n === undefined || !Number.isFinite(n)) return ''
  const r = Math.abs(n) >= 10 ? Math.round(n) : Math.round(n * 10) / 10
  return r === 0 ? '0%' : PCT(r)
}

/** Percent change from `a` to `b`: null when it cannot be told (a is 0 or missing). */
export function pctChange(a, b) {
  const x = Number(a), y = Number(b)
  if (!Number.isFinite(x) || !Number.isFinite(y) || x === 0) return null
  return ((y - x) / x) * 100
}

export const isYearly = (v) => v?.recurringType === 'amc'
export const recurringWord = (v) => (isYearly(v) ? 'yearly' : 'monthly')
export const recurringShort = (v) => (isYearly(v) ? 'per year' : 'per month')

/**
 * step117a-fix. An offer exists only when there is a price (one-time, recurring, rate per employee) or a sent date.
 * A pricing mode, a headcount or the proposal_version text alone is NOT an offer (that column used to default to 'V1').
 */
export const hasOfferData = (lead) => Boolean(lead) && (
  toAmount(lead.otc) > 0 || toAmount(lead.mmc) > 0 || toAmount(lead.amc) > 0 || toAmount(lead.ratePerEmployee) > 0)
export const hasProposalData = (lead) => Boolean(lead) && Boolean(lead.proposalSentDate)

const optNum = (v) => (v === null || v === undefined || v === '' ? null : Number(v))

/** A stored row (snake case) -> the app shape. */
export function toAppVersion(r) {
  if (!r) return null
  return {
    id: r.id, leadId: r.lead_id, version: Number(r.version), recurringType: r.recurring_type === 'amc' ? 'amc' : 'mmc',
    oneTime: Number(r.one_time) || 0, recurringAmount: Number(r.recurring_amount) || 0,
    pricingMode: r.pricing_mode ?? null, ratePerEmployee: optNum(r.rate_per_employee), coversUpTo: optNum(r.covers_up_to),
    billingStartOffsetMonths: optNum(r.billing_start_offset_months), sentDate: r.sent_date ?? '', proposalLabel: r.proposal_label ?? '',
    changeNote: r.change_note ?? '', createdBy: r.created_by ?? '', createdAt: r.created_at ?? null, virtual: false,
  }
}

/** The version 1 the lead's own columns stand for (null when the lead has no offer and no sent date). The label is never read from leads.proposal_version. */
export function versionFromLead(lead) {
  if (!hasOfferData(lead) && !hasProposalData(lead)) return null
  const amc = lead.recurringType === 'amc'
  return {
    id: null, leadId: lead.id, version: 1, recurringType: amc ? 'amc' : 'mmc',
    oneTime: toAmount(lead.otc), recurringAmount: toAmount(amc ? lead.amc : lead.mmc),
    pricingMode: lead.pricingMode || null, ratePerEmployee: optNum(lead.ratePerEmployee), coversUpTo: optNum(lead.headcount),
    billingStartOffsetMonths: optNum(lead.billingStartOffsetMonths), sentDate: lead.proposalSentDate || '',
    proposalLabel: '', changeNote: '', createdBy: '', createdAt: lead.createdAt ?? null, virtual: true,
  }
}

/** Newest first. Without stored versions: the virtual v1 of the lead's columns (or an empty list). */
export function versionsForLead(versions, lead) {
  const list = (versions ?? []).filter(Boolean).slice().sort((a, b) => b.version - a.version)
  if (list.length) return list
  const v1 = versionFromLead(lead)
  return v1 ? [v1] : []
}

export const currentVersion = (versions, lead) => versionsForLead(versions, lead)[0] ?? null

/** "v2" */
export const versionName = (v) => `v${v.version}`

/** The number the dialog says it will create: "version 3". */
export const nextVersionNumber = (versions, lead) => (currentVersion(versions, lead)?.version ?? 0) + 1

/** The monthly-equivalent price of one employee, for the "Per employee" row: null when it cannot be told. */
export function perEmployeeOf(v) {
  if (!v || !(v.coversUpTo > 0)) return null
  const monthly = isYearly(v) ? v.recurringAmount / 12 : v.recurringAmount
  return monthly > 0 ? Math.round(monthly / v.coversUpTo) : null
}

/** "Flat, covers up to 50 employees" / "Per employee, 600 each month × 50 employees" / '' */
export function pricingText(v) {
  if (!v) return ''
  if (v.pricingMode === 'per_employee') {
    const n = v.coversUpTo > 0 ? ` × ${v.coversUpTo} employees` : ''
    return `Per employee, ${taka(v.ratePerEmployee)} each month${n}`
  }
  if (v.pricingMode === 'flat_tier') return v.coversUpTo > 0 ? `Flat, covers up to ${v.coversUpTo} employees` : 'Flat'
  return v.coversUpTo > 0 ? `Covers up to ${v.coversUpTo} employees` : ''
}

/** "Month 3 after go-live" / "At go-live" / '' */
export const billingStartText = (v) => {
  const o = v?.billingStartOffsetMonths
  return o === null || o === undefined ? '' : Number(o) === 0 ? 'At go-live' : `${o} month${Number(o) === 1 ? '' : 's'} after go-live`
}

const plural = (n) => `${Number(n).toLocaleString('en-US')} employee${Number(n) === 1 ? '' : 's'}`

/** The lead's total value, as the database derives it: one-time + a year of the recurring fee. */
export const totalValueOf = (v) => (v ? (Number(v.oneTime) || 0) + (isYearly(v) ? Number(v.recurringAmount) || 0 : 12 * (Number(v.recurringAmount) || 0)) : 0)

/**
 * step117a2. The rows of the Offer and proposal card, label left / value right: [[label, value]]. Rows with no value are not
 * returned (a "Per employee" row is never 0). `headcount` is the lead's CURRENT headcount: it divides the monthly fee of a flat price.
 *   flat price:   One-time cost · Monthly (or Yearly) maintenance · Covers up to · Per employee, derived · Billing starts · Total value, derived
 *   per employee: One-time cost · Rate per employee · Headcount · Monthly, derived · Billing starts · Total value, derived
 */
export function offerRows(v, headcount) {
  if (!v) return []
  const rows = []
  const per = v.pricingMode === 'per_employee'
  if (v.oneTime > 0) rows.push(['One-time cost', taka(v.oneTime)])
  if (per) {
    if (v.ratePerEmployee > 0) rows.push(['Rate per employee', taka(v.ratePerEmployee)])
    if (v.coversUpTo > 0) rows.push(['Headcount', plural(v.coversUpTo)])
    const monthly = v.recurringAmount > 0 ? (isYearly(v) ? v.recurringAmount / 12 : v.recurringAmount) : 0
    if (monthly > 0) rows.push(['Monthly, derived', taka(monthly)])
  } else {
    if (v.recurringAmount > 0) rows.push([isYearly(v) ? 'Yearly maintenance' : 'Monthly maintenance', taka(v.recurringAmount)])
    if (v.coversUpTo > 0) rows.push(['Covers up to', plural(v.coversUpTo)])
    // Decided: the version's monthly price / the lead's CURRENT headcount. (The drawing's example divides by "Covers up to";
    // that is deliberately not followed.) No lead headcount: no row.
    const hc = Number(headcount) > 0 ? Number(headcount) : 0
    const monthly = v.recurringAmount > 0 ? (isYearly(v) ? v.recurringAmount / 12 : v.recurringAmount) : 0
    if (hc > 0 && monthly > 0) rows.push(['Per employee, derived', taka(monthly / hc)])
  }
  const start = billingStartText(v)
  if (start) rows.push(['Billing starts', start])
  const total = totalValueOf(v)
  if (total > 0) rows.push(['Total value, derived', taka(total)])
  return rows
}

/** One line of the version list: "৳200,000 + ৳30,000 per month" (zero parts left out). */
export function versionPriceText(v) {
  const parts = []
  if (v.oneTime > 0) parts.push(taka(v.oneTime))
  if (v.recurringAmount > 0) parts.push(`${taka(v.recurringAmount)}${isYearly(v) ? ' per year' : ''}`)
  return parts.join(' + ')
}

/** The grey text beside the History chip: "৳200,000 one time · ৳28,000 per month · covers up to 50". */
export function offerSummaryText(v) {
  if (!v) return ''
  const parts = []
  if (v.oneTime > 0) parts.push(`${taka(v.oneTime)} one time`)
  if (v.recurringAmount > 0) parts.push(`${taka(v.recurringAmount)} ${recurringShort(v)}`)
  if (v.coversUpTo > 0) parts.push(`covers up to ${v.coversUpTo}`)
  return parts.join(' · ')
}

/** The two chips on top: "Proposal v2" and "Sent 4 Dec 2026". `fmt` formats an ISO date. */
export function proposalChips(v, fmt) {
  if (!v) return []
  const chips = []
  const label = v.proposalLabel && /^v\d+$/i.test(v.proposalLabel) ? v.proposalLabel.toUpperCase() : v.proposalLabel
  if (v.oneTime > 0 || v.recurringAmount > 0 || v.ratePerEmployee > 0 || v.sentDate) {
    chips.push({ key: 'ver', text: `Proposal ${label || versionName(v)}`.replace('Proposal V', 'Proposal v'), tone: 'teal' })
  }
  if (v.sentDate && fmt(v.sentDate)) chips.push({ key: 'sent', text: `Sent ${fmt(v.sentDate)}`, tone: 'green' })
  return chips
}

/**
 * The "Change" cell of a row: how this version moved against the one before it.
 * "First offer" for the oldest; "+11% one-time, +20% monthly"; "No price change"; a changed fee type says so.
 */
export function changeText(v, prev) {
  if (!prev) return 'First offer'
  if (prev.recurringType !== v.recurringType) {
    return `Fee changed from ${recurringWord(prev)} to ${recurringWord(v)}`
  }
  const parts = []
  const cap = (t) => (parts.length ? t : t.replace(/^./, (c) => c.toUpperCase()))
  const one = pctChange(prev.oneTime, v.oneTime)
  const rec = pctChange(prev.recurringAmount, v.recurringAmount)
  if (one !== null && one !== 0) parts.push(cap(`one-time ${pctText(one)}`))
  else if (one === null && v.oneTime !== prev.oneTime) parts.push(cap(prev.oneTime === 0 ? 'one-time added' : 'one-time changed'))
  if (rec !== null && rec !== 0) parts.push(cap(`${recurringWord(v)} ${pctText(rec)}`))
  else if (rec === null && v.recurringAmount !== prev.recurringAmount) parts.push(cap(prev.recurringAmount === 0 ? `${recurringWord(v)} added` : `${recurringWord(v)} changed`))
  return parts.length ? parts.join(', ') : 'No price change'
}

/** Which way the change moved, for the colour: 'up' (amber, dearer) | 'down' (green) | 'same'. */
export function changeTone(v, prev) {
  if (!prev) return 'same'
  const d = (v.oneTime - prev.oneTime) + (v.recurringAmount - prev.recurringAmount)
  return d > 0 ? 'up' : d < 0 ? 'down' : 'same'
}

/** The dialog's "Compared with v2": "One-time 0%, monthly −6.7%". */
export function compareText(draft, prev) {
  if (!prev) return ''
  if (prev.recurringType !== draft.recurringType) return `Fee changed from ${recurringWord(prev)} to ${recurringWord(draft)}`
  const one = pctChange(prev.oneTime, draft.oneTime)
  const rec = pctChange(prev.recurringAmount, draft.recurringAmount)
  const bits = []
  if (one !== null) bits.push(`One-time ${pctText(one)}`)
  if (rec !== null) bits.push(`${bits.length ? recurringWord(draft) : recurringWord(draft).replace(/^./, (c) => c.toUpperCase())} ${pctText(rec)}`)
  return bits.join(', ')
}

// ── The Revise offer dialog's form ────────────────────────────────────────────

/** The form's starting values: the current version (so nothing is retyped), the sent date empty (set it when sent). */
export function reviseFormFrom(v, lead) {
  return {
    oneTime: v ? String(v.oneTime || '') : '', recurringAmount: v ? String(v.recurringAmount || '') : '',
    recurringType: v?.recurringType === 'amc' ? 'amc' : 'mmc',
    pricingMode: v?.pricingMode === 'per_employee' ? 'per_employee' : 'flat_tier',
    ratePerEmployee: v?.ratePerEmployee == null ? '' : String(v.ratePerEmployee),
    // The first version starts from the lead's own headcount; later ones from the current version.
    coversUpTo: v ? (v.coversUpTo == null ? '' : String(v.coversUpTo)) : (lead?.headcount > 0 ? String(lead.headcount) : ''), sentDate: '', changeNote: '',
  }
}

const money = (s) => { const n = Number(String(s ?? '').replace(/,/g, '')); return Number.isFinite(n) && n >= 0 ? n : null }

/** The monthly price a per-employee offer comes to: rate × headcount (× 12 when billed yearly). */
export function perEmployeeAmount(form) {
  const rate = money(form.ratePerEmployee), hc = Number(form.coversUpTo)
  if (rate === null || !Number.isInteger(hc) || hc <= 0) return null
  return Math.round(rate * hc * (form.recurringType === 'amc' ? 12 : 1) * 100) / 100
}

/** True when the form holds nothing an offer needs: no price, no rate and no sent date. */
export function isEmptyReviseForm(form) {
  const d = draftFromForm(form)
  return !(d.oneTime > 0) && !(d.recurringAmount > 0) && !(Number(d.ratePerEmployee) > 0) && !form.sentDate
}

export const EMPTY_OFFER_TEXT = 'Enter a one-time cost, a recurring amount, a rate per employee or the date the proposal was sent.'

/** { field: message } — "_empty" when there is nothing to record. */
export function validateReviseForm(form) {
  const e = {}
  const per = form.pricingMode === 'per_employee'
  if (form.oneTime !== '' && money(form.oneTime) === null) e.oneTime = 'Enter an amount of 0 or more'
  if (per) {
    if (form.ratePerEmployee === '' || money(form.ratePerEmployee) === null) e.ratePerEmployee = 'Enter the rate per employee'
    if (!(Number(form.coversUpTo) > 0) || !Number.isInteger(Number(form.coversUpTo))) e.coversUpTo = 'Headcount is needed for per-employee pricing'
  } else {
    if (form.recurringAmount !== '' && money(form.recurringAmount) === null) e.recurringAmount = 'Enter an amount of 0 or more'
    if (form.coversUpTo !== '' && (!Number.isInteger(Number(form.coversUpTo)) || Number(form.coversUpTo) < 0)) e.coversUpTo = 'Whole numbers only'
  }
  if (!Object.keys(e).length && isEmptyReviseForm(form)) e._empty = EMPTY_OFFER_TEXT
  return e
}

/** What the dialog would store, in the app shape (for the live "Compared with" line). */
export function draftFromForm(form) {
  const per = form.pricingMode === 'per_employee'
  return {
    recurringType: form.recurringType === 'amc' ? 'amc' : 'mmc', oneTime: money(form.oneTime) ?? 0,
    recurringAmount: per ? (perEmployeeAmount(form) ?? 0) : (money(form.recurringAmount) ?? 0),
    pricingMode: form.pricingMode, ratePerEmployee: per ? money(form.ratePerEmployee) : null,
    coversUpTo: form.coversUpTo === '' ? null : Number(form.coversUpTo),
  }
}

/**
 * The jsonb for revise_lead_offer. The billing start offset is deliberately NOT sent: the database carries it forward from the
 * previous version (the dialog does not show it). Sent date / note are sent only when typed.
 */
export function revisePayload(form) {
  const d = draftFromForm(form)
  return {
    recurring_type: d.recurringType, one_time: d.oneTime, recurring_amount: d.recurringAmount,
    pricing_mode: d.pricingMode, rate_per_employee: d.ratePerEmployee, covers_up_to: d.coversUpTo,
    sent_date: form.sentDate || null, change_note: form.changeNote.trim() || null,
  }
}

// ── Lead form: did the offer / proposal part change? ──────────────────────────

/** The offer part of a lead-form payload (buildLeadPayload), in the version shape. */
export function offerOfPayload(p) {
  const amc = p.recurringType === 'amc'
  return {
    recurringType: amc ? 'amc' : 'mmc', oneTime: toAmount(p.otc), recurringAmount: toAmount(amc ? p.amc : p.mmc),
    pricingMode: p.pricingMode || null, ratePerEmployee: p.pricingMode === 'per_employee' ? optNum(p.ratePerEmployee) : null,
    coversUpTo: optNum(p.headcount), billingStartOffsetMonths: optNum(p.billingStartOffsetMonths),
    sentDate: p.proposalSentDate || '', proposalLabel: String(p.proposalVersion ?? '').trim(),
  }
}

const same = (a, b) => (a ?? null) === (b ?? null)

/** True when two offers differ in anything a version stores. `a` / `b` are version-shaped. */
export function offerDiffers(a, b) {
  if (!a || !b) return Boolean(a) !== Boolean(b)
  return !(same(a.recurringType, b.recurringType) && same(a.oneTime, b.oneTime) && same(a.recurringAmount, b.recurringAmount)
    && same(a.pricingMode, b.pricingMode) && same(a.ratePerEmployee, b.ratePerEmployee) && same(a.coversUpTo, b.coversUpTo)
    && same(a.billingStartOffsetMonths, b.billingStartOffsetMonths) && same(a.sentDate || null, b.sentDate || null)
    && same(a.proposalLabel || null, b.proposalLabel || null))
}

/** Like offerDiffers but ignoring the sent date and the label: only what PRICES the offer (a new version is made for these only). */
export function offerPriceDiffers(a, b) {
  if (!a || !b) return Boolean(a) !== Boolean(b)
  return offerDiffers({ ...a, sentDate: '', proposalLabel: '' }, { ...b, sentDate: '', proposalLabel: '' })
}

/** True when the offer part of a lead-form payload holds a price or a sent date (else the lead has no offer). */
export const payloadHasOffer = (after) => Boolean(after) && (after.oneTime > 0 || after.recurringAmount > 0 || Number(after.ratePerEmployee) > 0 || Boolean(after.sentDate))

/** The jsonb for revise_lead_offer when the lead FORM saved a changed offer (here the form does hold the offset). */
export function payloadFromOffer(o) {
  return {
    recurring_type: o.recurringType, one_time: o.oneTime, recurring_amount: o.recurringAmount, pricing_mode: o.pricingMode,
    rate_per_employee: o.ratePerEmployee, covers_up_to: o.coversUpTo, billing_start_offset_months: o.billingStartOffsetMonths,
    sent_date: o.sentDate || null, proposal_label: o.proposalLabel || null, change_note: null,
  }
}

/**
 * Convert to client reads the CURRENT version: the lead as the terms form expects it (termsFormFromLead), with the version's
 * numbers laid over the lead's own columns. Everything else on the lead (company, contact, modules ...) is untouched.
 */
export function leadWithCurrentOffer(lead, versions) {
  const v = currentVersion(versions, lead)
  if (!v) return lead
  const amc = v.recurringType === 'amc'
  return {
    ...lead,
    otc: v.oneTime, recurringType: v.recurringType,
    mmc: amc ? lead.mmc : v.recurringAmount, amc: amc ? v.recurringAmount : lead.amc,
    pricingMode: v.pricingMode, ratePerEmployee: v.ratePerEmployee,
    headcount: v.coversUpTo ?? lead.headcount, billingStartOffsetMonths: v.billingStartOffsetMonths,
    proposalSentDate: v.sentDate || lead.proposalSentDate, proposalVersion: v.proposalLabel || lead.proposalVersion,
  }
}
