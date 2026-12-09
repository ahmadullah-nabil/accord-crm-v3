// ─── leadStatus ───────────────────────────────────────────────────────────────
//
// step099. Lead Status: a simple "where does this lead stand" field, SEPARATE from
// the (hidden) pipeline stage. ONE file defines the values, the labels, which
// statuses count as "open", how text is parsed (CSV import), the filter rule and
// the remembered filter. Pure: no React, no Supabase.
//
// Stored as a stable lowercase key in leads.status (migration 046, CHECK on these
// five keys). Labels are display only.

export const LEAD_STATUSES = [
  { key: 'active',    label: 'Active',            chip: 'bg-emerald-50 text-emerald-700' },
  { key: 'paused',    label: 'Paused',            chip: 'bg-amber-50 text-amber-700'     },
  { key: 'onboarded', label: 'Onboarded',         chip: 'bg-blue-50 text-blue-700'       },
  { key: 'unlikely',  label: 'Unlikely',          chip: 'bg-gray-100 text-gray-600'      },
  { key: 'lost',      label: 'Cancelled / Lost',  chip: 'bg-red-50 text-red-700'         },
]

export const LEAD_STATUS_KEYS  = LEAD_STATUSES.map((s) => s.key)
export const DEFAULT_LEAD_STATUS = 'active'

/** THE rule for "an open lead / a lead that needs action". Dashboard, My pipeline,
 *  the inactive-lead scan and any open count read this, nothing else. */
export const OPEN_LEAD_STATUSES = ['active']

const BY_KEY = new Map(LEAD_STATUSES.map((s) => [s.key, s]))

/** The stored key for a lead; anything missing or unknown reads as Active
 *  (rows written before migration 046 have no status). */
export function statusOf(lead) {
  const k = lead?.status
  return BY_KEY.has(k) ? k : DEFAULT_LEAD_STATUS
}

export const leadStatusLabel = (key) => (BY_KEY.get(key) ?? BY_KEY.get(DEFAULT_LEAD_STATUS)).label
export const leadStatusChip  = (key) => (BY_KEY.get(key) ?? BY_KEY.get(DEFAULT_LEAD_STATUS)).chip

export function isOpenLead(lead) {
  return OPEN_LEAD_STATUSES.includes(statusOf(lead))
}

// ── Parsing text (CSV import) ────────────────────────────────────────────────
// Labels or keys, any case, common spellings. "Won" is deliberately NOT mapped.
const norm = (v) => String(v ?? '').toLowerCase().replace(/[^a-z]/g, '')
const VARIANTS = {
  active: 'active',
  paused: 'paused', pause: 'paused', onhold: 'paused', hold: 'paused',
  onboarded: 'onboarded', onboard: 'onboarded',
  unlikely: 'unlikely', notlikely: 'unlikely',
  lost: 'lost', cancelled: 'lost', canceled: 'lost',
  cancelledlost: 'lost', canceledlost: 'lost', cancelledorlost: 'lost', lostcancelled: 'lost',
}

/** → { status, blank, unknown }. Blank → Active. Unknown → Active + unknown:true
 *  so the caller can warn (never silent). */
export function parseLeadStatus(value) {
  const raw = String(value ?? '').trim()
  if (!raw) return { status: DEFAULT_LEAD_STATUS, blank: true, unknown: false }
  const hit = VARIANTS[norm(raw)]
  return hit
    ? { status: hit, blank: false, unknown: false }
    : { status: DEFAULT_LEAD_STATUS, blank: false, unknown: true }
}

// ── Filter ───────────────────────────────────────────────────────────────────
/** 'All' (or anything unrecognised) shows everything; otherwise exact key. */
export function matchesStatusFilter(lead, filter) {
  if (!filter || filter === 'All' || !BY_KEY.has(filter)) return true
  return statusOf(lead) === filter
}

/** [{ key, label, count }] for every status, zeros included. */
export function countByStatus(rows) {
  const counts = Object.fromEntries(LEAD_STATUS_KEYS.map((k) => [k, 0]))
  for (const r of rows ?? []) counts[statusOf(r)] += 1
  return LEAD_STATUSES.map((s) => ({ key: s.key, label: s.label, count: counts[s.key] }))
}

/** History wording: "Status changed from Active to Paused". */
export const statusChangeText = (from, to) =>
  `Status changed from ${leadStatusLabel(from)} to ${leadStatusLabel(to)}`

// ── Default filter (step105) ─────────────────────────────────────────────────
// The Leads list opens on Active. Two things are kept in the store: the filter value
// ('All' or a status key) and whether the person CHOSE it. An untouched default is
// "Active", but a search ignores it so a Paused or Lost lead can still be found.
// Held in memory only: a reload or a new sign-in starts on Active again.
export const DEFAULT_STATUS_FILTER = 'active'

/** Anything that is not 'All' or a known key (null, '', an old stored value) → the default. */
export const normalizeStatusFilter = (raw) =>
  raw === 'All' ? 'All' : (BY_KEY.has(raw) ? raw : DEFAULT_STATUS_FILTER)

/** The filter the list actually applies. */
export function effectiveStatusFilter(filter, chosen, search) {
  const f = normalizeStatusFilter(filter)
  return !chosen && String(search ?? '').trim() ? 'All' : f
}

/** True while an untouched default is being set aside for a search. */
export const searchWidensStatus = (filter, chosen, search) =>
  effectiveStatusFilter(filter, chosen, search) !== normalizeStatusFilter(filter)

// step114: optional reason shown when a lead is set to Unlikely or Lost (leads.lost_reason CHECKs these keys).
export const LOST_REASONS = [
  ['price', 'Price'], ['timing', 'Timing'], ['competitor', 'Went with a competitor'],
  ['no_response', 'No response'], ['other', 'Other'],
]
