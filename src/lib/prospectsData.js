// ─── lib/prospectsData.js ─────────────────────────────────────────────────────
//
// step087. Constants and small pure helpers for the Prospects module.

export const PAGE_SIZE = 50

// step089: the status a company has NOT progressed past is called "Untouched" in the
// UI; the database value stays 'prospect'.
export const PROSPECT_STATUSES = ['Untouched', 'Lead', 'Client']   // filter labels

/** filter label → the value prospects_with_status() takes (null = all). */
export const statusParam = (label) => {
  if (!label || label === 'All') return null
  return label === 'Untouched' ? 'prospect' : String(label).toLowerCase()
}

/** step092: page-size choices (remembered per user) and the first-visit sort. */
export const PAGE_SIZES = [25, 50, 100]
export const DEFAULT_SORT = { key: 'attention', dir: 'asc' }

/** Sort choices on the list: Needs attention (default), Last activity, Company A–Z, Newest. */
export const SORT_OPTIONS = [
  { key: 'attention', dir: 'asc',  label: 'Needs attention' },
  { key: 'activity', dir: 'desc', label: 'Last activity' },
  { key: 'company',  dir: 'asc',  label: 'Company A to Z' },
  { key: 'created',  dir: 'desc', label: 'Newest' },
]

export const STATUS_BADGE = {
  prospect: 'bg-chip-grey-bg text-chip-grey',
  lead:     'bg-teal-50 text-teal-800',
  client:   'bg-chip-green-bg text-chip-green',
}

export const STATUS_LABEL = { prospect: 'Untouched', lead: 'Lead', client: 'Client' }

/** table column key → server sort key accepted by prospects_with_status(). */
export const SORT_KEYS = {
  company: 'company', category: 'category', status: 'status',
  comment: 'comment', headcount: 'headcount', created: 'created', activity: 'activity', attention: 'attention',
}

/** DB row from prospects_with_status() → app shape. */
export function toProspect(r) {
  return {
    id:             r.id,
    orgId:          r.org_id,
    categoryId:     r.category_id,
    categoryName:   r.category_name ?? '',
    categoryStatus: r.category_status ?? 'active',
    company:        r.company_name ?? '',
    comment:        r.comment ?? '',
    contactName:    r.contact_name ?? '',
    contactPhone:   r.contact_phone ?? '',
    designation:    r.designation ?? '',
    headcount:      r.headcount === null || r.headcount === undefined ? null : Number(r.headcount),
    createdAt:      r.created_at,
    commentCount:   r.comment_count === null || r.comment_count === undefined ? 0 : Number(r.comment_count),
    lastCommentAt:  r.last_comment_at ?? null,
    // 045: latest comment or follow-up task (null = never touched). Before 045 ran,
    // the columns are absent: fall back to the comment alone.
    followUpCount:  r.follow_up_count === null || r.follow_up_count === undefined ? 0 : Number(r.follow_up_count),
    lastActivityAt: r.last_activity_at ?? r.last_comment_at ?? null,
    status:         r.status ?? 'prospect',
    clientId:       r.client_id ?? null,
    leadId:         r.lead_id ?? null,
    clientMatch:    r.client_match ?? null,     // 'linked' | 'name' | null
    leadMatch:      r.lead_match ?? null,
  }
}

/** Which of these details have a value, in display order. */
export function contactDetails(p) {
  return [
    ['Contact name', p.contactName],
    ['Contact no',   p.contactPhone],
    ['Designation',  p.designation],
    ['Headcount',    p.headcount === null || p.headcount === undefined ? '' : String(p.headcount)],
  ].filter(([, v]) => v !== '' && v !== null && v !== undefined)
}

/** Why Convert is unavailable for a row, or null when it is allowed. */
export function convertBlockReason(p) {
  if (p.status === 'client') return p.clientMatch === 'name'
    ? 'Already a client (matched by name)' : 'Already a client'
  if (p.status === 'lead') return p.leadMatch === 'name'
    ? 'Already a lead (matched by name)' : 'Already a lead'
  return null
}

/** Split selected rows into convertible and skipped (for the confirmation). */
export function splitConvertible(rows) {
  const ok = []; const skipped = []
  for (const r of rows) (convertBlockReason(r) ? skipped : ok).push(r)
  return { ok, skipped }
}

export const statusTooltip = (p) => {
  if (p.status === 'client') return p.clientMatch === 'name' ? 'Client — matched by company name' : 'Client — linked'
  if (p.status === 'lead')   return p.leadMatch   === 'name' ? 'Lead — matched by company name'   : 'Lead — linked'
  return 'Not a lead or client yet — untouched'
}

/** Plain-words version of a save error from the unique rule. */
export function friendlyProspectError(err) {
  const m = String(err?.message ?? err ?? '')
  if (/prospects_org_category_key_uq|duplicate key|unique/i.test(m)) {
    return 'That company is already in this category.'
  }
  return m || 'Could not save the prospect.'
}

// ── step090/092: pure rules (covered by a Node test) ─────────────────────────────

/** "Last activity" shows ONLY a real comment / follow-up time, else "—" — never the
 *  import or creation time. */
export function lastActivityOf(p) {
  return p?.lastActivityAt ?? p?.lastCommentAt ?? null
}

/** Untouched = no comment and no linked follow-up task. */
export function isUntouched(p) {
  return !(Number(p?.commentCount) > 0) && !(Number(p?.followUpCount) > 0) && !lastActivityOf(p)
}

/** JS mirror of the server's 'attention' order (045): untouched first, oldest added
 *  first; then touched by last activity, oldest first. Used to test the rule. */
export function attentionCompare(a, b) {
  const ua = isUntouched(a), ub = isUntouched(b)
  if (ua !== ub) return ua ? -1 : 1
  const ka = lastActivityOf(a) ?? a.createdAt, kb = lastActivityOf(b) ?? b.createdAt
  if (ka !== kb) return ka < kb ? -1 : 1
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1
  return String(a.id) < String(b.id) ? -1 : 1
}

/** The next untouched prospect after `currentId` in list order; if none follows,
 *  the first untouched one before it; else null. The current one is never returned. */
export function nextUntouched(rows, currentId) {
  const list = rows ?? []
  const i = list.findIndex((r) => r.id === currentId)
  const after = list.slice(i + 1).find((r) => r.id !== currentId && isUntouched(r))
  if (after) return after
  return list.slice(0, Math.max(i, 0)).find((r) => r.id !== currentId && isUntouched(r)) ?? null
}
