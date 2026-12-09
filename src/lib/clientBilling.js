// step115: how a client is billed, for the Clients list (Billing column and filter). Pure.
const FREQ = { 1: 'Monthly', 3: 'Quarterly', 6: 'Six-monthly', 12: 'Yearly' }
export const BILLING_OPTIONS = [
  { value: '1', label: 'Monthly' }, { value: '3', label: 'Quarterly' },
  { value: '6', label: 'Six-monthly' }, { value: '12', label: 'Yearly' },
]

/** "Monthly, in arrears" / "Quarterly, in advance" / "Monthly" / null when there are no terms. */
export function billingLabel(c) {
  const m = Number(c?.billingFrequencyMonths)
  if (!c?.hasTerms || !m) return null
  const base = FREQ[m] ?? `Every ${m} months`
  const timing = c.billingTiming === 'advance' ? ', in advance' : c.billingTiming === 'arrears' ? ', in arrears' : ''
  return `${base}${timing}`
}

/** Monthly amount without VAT from the active terms (AMC is an annual price). Null without terms. */
export function termsMonthly(t) {
  if (!t || !Number.isFinite(Number(t.selectedPrice))) return null
  return t.recurringType === 'amc' ? Number(t.selectedPrice) / 12 : Number(t.selectedPrice)
}

export function matchesBilling(c, filter) {
  if (!filter || filter === 'All') return true
  return String(c?.billingFrequencyMonths ?? '') === String(filter)
}
