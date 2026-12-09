// ─── lib/clientsData.js ───────────────────────────────────────────────────────
//
// step071. Suggestion lists and display helpers for the Clients module.
//
// EVERY LIST HERE IS A SUGGESTION, NOT A VALIDATOR. client_group, status,
// payment_status, visit and signing_ceremony are free TEXT in the database
// (032) so the lists can grow without a migration. The form offers these, the
// filters offer these PLUS whatever else is actually in the data, and an
// imported value that is not listed is kept as typed.

export const CLIENT_GROUPS     = ['Accord Direct', 'ACE']
export const CLIENT_STATUSES   = ['Active', 'Paused', 'Closed', 'Lost']
export const PAYMENT_STATUSES  = ['Regular', 'Due', 'No payment yet']
export const CLIENT_CURRENCIES = ['BDT', 'USD']
export const DEFAULT_CURRENCY  = 'BDT'

// Same palette convention as STAGE_COLORS / OPP_STAGE_COLORS. Unlisted values
// fall back to neutral grey via statusColor().
export const CLIENT_STATUS_COLORS = {
  Active: { bg: 'bg-emerald-500', light: 'bg-chip-green-bg text-chip-green' },
  Paused: { bg: 'bg-amber-500',   light: 'bg-chip-amber-bg text-chip-amber' },
  Closed: { bg: 'bg-gray-400',    light: 'bg-chip-grey-bg text-chip-grey'   },
  Lost:   { bg: 'bg-red-500',     light: 'bg-chip-red-bg text-chip-red'     },
}

export const PAYMENT_STATUS_COLORS = {
  'Regular':        'bg-emerald-50 text-emerald-700',
  'Due':            'bg-red-50 text-red-700',
  'No payment yet': 'bg-amber-50 text-amber-700',
}

const NEUTRAL = 'bg-gray-100 text-gray-600'

export const statusColor        = (s) => CLIENT_STATUS_COLORS[s]?.light ?? NEUTRAL
export const statusDot          = (s) => CLIENT_STATUS_COLORS[s]?.bg    ?? 'bg-gray-400'
export const paymentStatusColor = (s) => PAYMENT_STATUS_COLORS[s]       ?? NEUTRAL

/**
 * Suggested values first (in their own order), then anything else found in the
 * data, alphabetically. Blank and null are never offered as an option.
 */
export function optionsFrom(suggested, rows, key) {
  const seen  = new Set(suggested)
  const extra = []
  for (const r of rows ?? []) {
    const v = r?.[key]
    if (typeof v === 'string' && v.trim() && !seen.has(v)) {
      seen.add(v)
      extra.push(v)
    }
  }
  return [...suggested, ...extra.sort((a, b) => a.localeCompare(b))]
}

/** '2025-03-01' → '1 Mar 2025'. Returns null for anything that is not a date. */
export function fmtDate(iso) {
  if (!iso || typeof iso !== 'string') return null
  const d = new Date(`${iso.slice(0, 10)}T00:00:00`)
  if (Number.isNaN(d.getTime())) return null
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

/** true → 'Yes', false → 'No', null/undefined → null (renders "—"). */
export const fmtBool = (v) => (v === true ? 'Yes' : v === false ? 'No' : null)
