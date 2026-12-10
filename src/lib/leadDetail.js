// ─── leadDetail ───────────────────────────────────────────────────────────────
// step115b Batch 3. Pure text helpers for the full lead page (design-reference/lead-detail.html): the Offer
// and Proposal cards, the stepper, the follow-up headline and the History list wording. No React, no Supabase.
import { toLocalDay, formatShortDate, KIND_LABEL } from './leadActivity.js'
import { parseLocalDate } from './dates.js'
import { computeLeadValue, toAmount } from './leadValue.js'

export const bdt = (n) => `BDT ${Math.round(Number(n) || 0).toLocaleString('en-US')}`

/** Whole days from a to b (ISO dates). */
export function daysBetween(a, b) {
  const x = parseLocalDate(a), y = parseLocalDate(b)
  if (!x || !y) return 0
  return Math.round((y.getTime() - x.getTime()) / 86400000)
}

const plural = (n) => `${n} day${n === 1 ? '' : 's'}`

/** "Next follow-up, overdue by 6 days" / "Next follow-up, due today" / "Next follow-up, due in 3 days". */
export function followUpHeadline(next, today) {
  if (!next) return ''
  const d = daysBetween(next.due, today)          // > 0 = overdue
  if (d > 0) return `Next follow-up, overdue by ${plural(d)}`
  if (d === 0) return 'Next follow-up, due today'
  return `Next follow-up, due in ${plural(-d)}`
}

export const PRICING_MODE_LABEL = { flat_tier: 'Flat tier', per_employee: 'Per employee' }

/** Offer card: only fields that have a value, in the design's order. */
export function offerFields(lead) {
  if (!lead) return []
  const amc = lead.recurringType === 'amc'
  const out = []
  if (PRICING_MODE_LABEL[lead.pricingMode]) out.push(['Pricing mode', PRICING_MODE_LABEL[lead.pricingMode]])
  if (toAmount(amc ? lead.amc : lead.mmc) > 0 || toAmount(lead.otc) > 0) out.push(['Recurring type', amc ? 'Annual' : 'Monthly'])
  if (toAmount(lead.otc) > 0) out.push(['One time', bdt(lead.otc)])
  if (amc ? toAmount(lead.amc) > 0 : toAmount(lead.mmc) > 0) out.push([amc ? 'AMC' : 'MMC', bdt(amc ? lead.amc : lead.mmc)])
  const off = lead.billingStartOffsetMonths
  if (off !== null && off !== undefined && off !== '') out.push(['Billing starts', Number(off) === 0 ? 'At go-live' : `Month ${off} after go-live`])
  const total = computeLeadValue(lead)
  if (total > 0) out.push(['Total value, derived', bdt(total)])
  return out
}

/** "Telecom and internet, Dhaka" */
export const companySubline = (lead) => [lead?.industry, lead?.address].map((v) => String(v ?? '').trim()).filter(Boolean).join(', ')

/** "V2" — the stored text, upper-cased only when it is a bare "v2". */
export function proposalVersionText(v) {
  const s = String(v ?? '').trim()
  return /^v\d+$/i.test(s) ? s.toUpperCase() : s
}

/** The three steps. A converted lead sits on step 3. */
export function stepperSteps(converted) {
  return [
    { n: 1, name: 'Prospect', hint: 'done', state: 'done' },
    { n: 2, name: 'Lead', hint: converted ? 'done' : 'you are here', state: converted ? 'done' : 'here' },
    { n: 3, name: 'Client', hint: '', state: converted ? 'here' : 'todo' },
  ]
}

export const PRIORITY_CHIP = {
  High:   { text: 'High priority',   cls: 'bg-chip-amber-bg text-chip-amber' },
  Medium: { text: 'Medium priority', cls: 'bg-chip-grey-bg text-chip-grey' },
  Low:    { text: 'Low priority',    cls: 'bg-chip-grey-bg text-chip-grey' },
}

// ── History list wording ─────────────────────────────────────────────────────
const KIND_VERB = { call: 'Call', email: 'Email', visit: 'Visit', meeting: 'Meeting' }

/** Bold line of a History row. The type is always in the words, never only a colour. */
export function rowTitle(r) {
  if (r.kind === 'note') return 'Note added'
  if (r.source?.type === 'meeting') {
    const s = r.sched ?? { day: r.day, time: r.time }
    const when = [formatShortDateNoYear(s.day), s.time].filter(Boolean).join(' ')
    return `Meeting scheduled: ${r.description}${when ? `, ${when}` : ''}`
  }
  if (r.source?.type === 'task') return `${r.kind === 'followup' ? 'Follow-up' : 'Task'}: ${r.description}`
  if (r.kind === 'system') return r.description
  if (r.kind === 'email' && !r.evType) return `Email sent: ${r.description}`
  if (r.evType === 'followup_logged' && r.kind === 'email' && r.subject) return `Email sent: ${r.subject}`   // step118: the subject the dialog asked for
  if (r.evType === 'followup_logged') return `${KIND_VERB[r.kind] ?? 'Follow-up'} logged`
  if (r.evType === 'followup_scheduled') return `${KIND_VERB[r.kind] ?? 'Follow-up'} follow-up scheduled`
  return r.description || KIND_LABEL[r.kind] || 'Update'
}

/** Detail text under the title (the note body, the call summary). Empty when the title already says it. */
export function rowBody(r) {
  if (r.kind === 'note' || r.evType === 'followup_logged' || r.evType === 'followup_scheduled') return r.description || ''
  return ''
}

/** "28 Nov 2026, Nabil" / "11 Nov 2026". */
export function rowSub(r) {
  return [formatShortDate(r.day), r.by].filter(Boolean).join(', ')
}

/** Dot colour: grey for notes and the "created / imported" line, teal for everything else that happened. */
export function rowTone(r) {
  return r.kind === 'note' || r.created ? 'grey' : 'teal'
}

function formatShortDateNoYear(day) {
  const d = parseLocalDate(toLocalDay(day))
  return d ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : ''
}

/**
 * The lead page lists a meeting as the EVENT "Meeting scheduled: ..." at the time it was created (the meeting's own
 * date and time stay in the title), so the list reads newest first like every other row. `next` (the follow-up task
 * already shown in the card above) is not repeated as a row.
 */
export function historyRowsForPage(rows, nextTaskId = null) {
  return rows
    .filter((r) => !(nextTaskId && r.source?.type === 'task' && r.source.id === nextTaskId))
    .map((r) => {
      if (r.source?.type !== 'meeting' || !r.raw?.createdAt) return r
      return { ...r, sched: { day: r.day, time: r.time }, date: r.raw.createdAt, day: toLocalDay(r.raw.createdAt), time: '' }
    })
    .sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0))
}
