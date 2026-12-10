// ─── lib/financialYear.js ─────────────────────────────────────────────────────
// step118 (Settings → Company → "Financial year starts in"). The company stores the month NAME ('July'); Analytics uses it for
// the "This financial year" range: from the 1st of that month, in the current or the previous calendar year, up to today.
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** 'July' → 7. Anything unknown → 1 (January: the calendar year). */
export function monthNumber(name) {
  const i = MONTHS.indexOf(String(name ?? ''))
  return i < 0 ? 1 : i + 1
}

/** First day of the financial year that contains `today` ('YYYY-MM-DD'), for a start month 1–12. */
export function financialYearStart(month, today = new Date()) {
  const m = Math.min(12, Math.max(1, Number(month) || 1))
  const y = today.getMonth() + 1 >= m ? today.getFullYear() : today.getFullYear() - 1
  return `${y}-${String(m).padStart(2, '0')}-01`
}

/** The range key Analytics sends to the service: 'fy:7' for "This financial year" starting in July; other ranges unchanged. */
export const rangeKeyOf = (range, fiscalYearName) => (range === 'fy' ? `fy:${monthNumber(fiscalYearName)}` : range)
export const parseFyKey = (range) => { const m = /^fy:(\d{1,2})$/.exec(String(range ?? '')); return m ? Number(m[1]) : null }
