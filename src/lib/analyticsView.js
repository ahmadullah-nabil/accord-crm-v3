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
