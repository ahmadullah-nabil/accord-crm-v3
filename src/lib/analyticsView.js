// step115b Batch 5: pure shaping for the analytics bar cards (design-reference/analytics.html). No React.
// The design draws every chart as a row: label, a teal bar, and the number. The number is always printed, so
// nothing depends on colour.

/** Width in % of the longest bar. Anything above zero is at least 3% wide so it stays visible; zero is 0. */
export function barPct(value, max) {
  const v = Number(value) || 0
  const m = Number(max) || 0
  if (v <= 0 || m <= 0) return 0
  return Math.max(3, Math.min(100, Math.round((v / m) * 100)))
}

/** rows: [{ label, value, sub?, display? }] -> same rows plus pct (relative to the largest value). */
export function withPct(rows) {
  const list = rows ?? []
  const max = list.reduce((m, r) => Math.max(m, Number(r.value) || 0), 0)
  return list.map((r) => ({ ...r, pct: barPct(r.value, max) }))
}

// Leads by status, in the order and words the design draws.
const STATUS_ORDER = ['active', 'paused', 'unlikely', 'lost', 'onboarded']
const STATUS_LABEL = { active: 'Active', paused: 'Paused', unlikely: 'Unlikely', lost: 'Lost', onboarded: 'Onboarded' }
const STATUS_SUB = { onboarded: 'converted to client' }

/** statuses: [{ key, count }] from getLeadStatuses. */
export function statusRows(statuses) {
  const by = Object.fromEntries((statuses ?? []).map((s) => [s.key, s.count]))
  return withPct(STATUS_ORDER.map((k) => ({ label: STATUS_LABEL[k], sub: STATUS_SUB[k] ?? '', value: by[k] ?? 0 })))
}

/** "63 leads in this period, 28 open" */
export function statusSubtitle(statuses) {
  const total = (statuses ?? []).reduce((n, s) => n + s.count, 0)
  const open = (statuses ?? []).find((s) => s.key === 'active')?.count ?? 0
  return total ? `${total.toLocaleString('en-US')} leads in this period, ${open.toLocaleString('en-US')} open` : ''
}

/** Prospect -> lead -> client, each bar relative to the prospects total. */
export function flowRows({ prospects = 0, leads = 0, clients = 0 }) {
  return withPct([
    { label: 'Prospects', value: prospects },
    { label: 'Leads, this period', value: leads },
    { label: 'Clients', value: clients },
  ])
}

/** sources: [{ name, value }] */
export function sourceRows(sources) {
  return withPct((sources ?? []).map((s) => ({ label: s.name, value: s.value })))
}

/** Clients and terms: "1 of 4 clients have commercial terms recorded" */
export function termsLine({ total = 0, withTerms = 0 }) {
  return { text: `${withTerms} of ${total}`, tail: `${total === 1 ? 'client has' : 'clients have'} commercial terms recorded`, pct: total ? Math.round((withTerms / total) * 100) : 0 }
}

/**
 * step117b. From the offboarding rows: how many clients left this month (the date they left, not the day it was recorded) and
 * the reasons for leaving, most common first. Every row counts: a reactivated client that left once is still a departure.
 */
export function offboardingFigures(list, today) {
  const month = String(today ?? '').slice(0, 7)
  const rows = list ?? []
  const by = new Map()
  for (const o of rows) by.set(o.reason, (by.get(o.reason) || 0) + 1)
  return {
    total: rows.length,
    thisMonth: rows.filter((o) => String(o.leftOn ?? '').slice(0, 7) === month).length,
    reasons: [...by.entries()].map(([name, count]) => ({ name, count })).sort((x, y) => y.count - x.count || x.name.localeCompare(y.name)),
  }
}
