// ─── Lead value — derived, never typed ────────────────────────────────────────
//
// step072. A lead's money is two inputs: OTC (one-time) and MMC (monthly).
// The single figure every list, total and export shows is
//
//     value = OTC + 12 × MMC
//
// and it is computed HERE and nowhere else. The form, the service, the CSV
// importer and the Contact→Lead conversion all call this file, so the formula
// has one definition.
//
// WHY THE leads.value COLUMN STAYS (and is kept in sync on every write)
// ─────────────────────────────────────────────────────────────────────
// • Sorting, totals and exports read lead.value in a dozen places; keeping the
//   column means none of them needed touching.
// • The column holds real history: leads created before step067 have a typed
//   value and no OTC/MMC. Computing only on read would show those as zero.
// • Server-side readers (SQL, reports, other tools) can only see the column.
//
// Read side (leadsService.toApp) uses effectiveLeadValue(), so the UI is right
// even if a row's stored value is stale. Write side (leadsService.toDb) stores
// the same number. 033 also adds a trigger so a writer that is NOT this app
// cannot let the column drift.

export const MONTHS_PER_YEAR = 12

/** Label for this figure everywhere the UI names it. */
export const LEAD_VALUE_LABEL = 'Est. value'
export const LEAD_VALUE_FORMULA = 'OTC + 12 × MMC, or OTC + AMC'

/** Any input → a non-negative finite number. Blank, NaN, text and negatives → 0. */
export function toAmount(n) {
  if (n === null || n === undefined || n === '') return 0
  const v = typeof n === 'number' ? n : Number(String(n).replace(/[,৳\s]/g, ''))
  return Number.isFinite(v) && v > 0 ? v : 0
}

/**
 * step074. Recurring fee is either monthly (MMC) or annual (AMC):
 *   mmc → OTC + 12 × MMC        amc → OTC + AMC
 * Blank counts as 0. `recurringType` defaults to 'mmc', so callers that only
 * know otc/mmc (the importer) behave as before.
 */
export function computeLeadValue({ otc, mmc, amc, recurringType } = {}) {
  const recurring = recurringType === 'amc'
    ? toAmount(amc)
    : MONTHS_PER_YEAR * toAmount(mmc)
  return toAmount(otc) + recurring
}

/** "৳300/mo (MMC)" / "৳40,000/yr (AMC)", or null when there is no recurring fee. */
export function recurringText(lead, fmt) {
  if (lead?.recurringType === 'amc') return toAmount(lead.amc) > 0 ? `${fmt(toAmount(lead.amc))}/yr (AMC)` : null
  return toAmount(lead?.mmc) > 0 ? `${fmt(toAmount(lead.mmc))}/mo (MMC)` : null
}

/** "Other: <text>" for source = Other, else the source. */
export function sourceText(lead) {
  if (!lead?.source) return ''
  return lead.source === 'Other' && lead.sourceOther ? `Other: ${lead.sourceOther}` : lead.source
}

/** True when the lead carries any OTC/MMC pricing. */
export function hasLeadPricing(lead) {
  return computeLeadValue(lead) > 0
}

/**
 * What to SHOW. Derived when OTC/MMC exist; otherwise the stored value, so
 * leads created before OTC/MMC existed keep the figure they were saved with.
 */
export function effectiveLeadValue(lead) {
  const derived = computeLeadValue(lead)
  return derived > 0 ? derived : toAmount(lead?.value)
}

/**
 * What to WRITE to leads.value from the form.
 *   • pricing present                → the derived figure
 *   • pricing just cleared on a lead that had it → 0 (do not keep a stale number)
 *   • legacy lead (stored value, never had pricing) → keep the stored value
 *   • new lead with nothing          → 0
 */
export function valueForSave(form, existing) {
  const derived = computeLeadValue(form)
  if (derived > 0) return derived
  if (!existing) return 0
  if (hasLeadPricing(existing)) return 0
  return toAmount(existing.value)
}
