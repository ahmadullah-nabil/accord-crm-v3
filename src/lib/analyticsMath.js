// ─── lib/analyticsMath.js ─────────────────────────────────────────────────────
// step090 (A2). Pure lead maths for Analytics. Stage is OFF in this app
// (LEADS_STAGE_ENABLED = false), so nothing here reads leads.stage. Money comes from
// the derived lead value (lib/leadValue.js) — never an old deal-value field.
// One currency (BDT) is assumed because leads carry no currency field.
import { effectiveLeadValue, toAmount, MONTHS_PER_YEAR } from './leadValue.js'

/** rows = raw `leads` rows (snake_case). */
export function leadMoneyTotals(rows) {
  let value = 0, otc = 0, recurringYear = 0
  const list = rows ?? []
  for (const r of list) {
    const lead = { ...r, recurringType: r.recurring_type }
    value += effectiveLeadValue(lead)
    otc += toAmount(r.otc)
    recurringYear += r.recurring_type === 'amc' ? toAmount(r.amc) : MONTHS_PER_YEAR * toAmount(r.mmc)
  }
  return { count: list.length, value, otc, recurringYear }
}

/** [{ name, count }] in the given order first, then any other values, blanks as "None". */
export function countByPriority(rows, order = ['High', 'Medium', 'Low']) {
  const counts = new Map()
  for (const r of rows ?? []) {
    const k = r.priority || 'None'
    counts.set(k, (counts.get(k) ?? 0) + 1)
  }
  const out = order.filter((k) => counts.has(k)).map((k) => ({ name: k, count: counts.get(k) }))
  for (const [k, n] of counts) if (!order.includes(k)) out.push({ name: k, count: n })
  return out
}
