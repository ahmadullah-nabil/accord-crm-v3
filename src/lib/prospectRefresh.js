// ─── prospectRefresh ──────────────────────────────────────────────────────────
// step106. What must reload after each kind of change to a prospect. One pure table (tested),
// applied by hooks/useProspectRefresh.js with the same query-key conventions as importRefresh.js.
// Invalidation only: no page reload, so scroll position, the open tab and any typed draft stay.
//
// Keys (all org-scoped, see hooks/useProspects.js):
//   ['prospects', org, 'list', filters]        the list, its counts and totals
//   ['prospects', org, 'one', id]              the open prospect page / panel
//   ['prospects', org, 'comments', id]         its comment history
//   ['prospect-categories', org, …]            category tabs, filters and usage counts
//   ['leads'] + the leads store                the Leads list (a lead is created on convert)
//   ['tasks']                                  follow-ups are tasks linked to the prospect

import { keysAfterImport } from './importRefresh.js'

export const PROSPECT_CHANGES = ['comment', 'field', 'followup', 'convert', 'delete', 'bulkDelete', 'import', 'link']

/** Query-key prefixes to invalidate for `kind` (a change to prospect `id`, in company `orgId`). */
export function keysAfterProspectChange(kind, orgId, id) {
  const org = orgId ? [orgId] : []
  const list = ['prospects', ...org, 'list']
  const one = id ? ['prospects', ...org, 'one', id] : null
  const comments = id ? ['prospects', ...org, 'comments', id] : null
  const cats = ['prospect-categories', ...org]
  const keep = (...ks) => ks.filter(Boolean)
  switch (kind) {
    case 'comment':    return keep(comments, list, one, cats)
    case 'field':      return keep(['prospects', ...org], cats, ['global-search'])
    case 'link':       return keep(['prospects', ...org], cats)
    case 'followup':   return keep(list, one, ['tasks'], ['dashboard'])
    case 'convert':    return keep(['prospects', ...org], cats, ['leads'], ['tasks'], ['dashboard'], ['global-search'])
    case 'delete':
    case 'bulkDelete': return keep(['prospects', ...org], cats, ['dashboard'], ['analytics'], ['global-search'], ['tasks'])
    case 'import':     return keysAfterImport('prospects', orgId)
    default:           return []
  }
}

/** Does this kind change the Leads list (which lives in the leads store, not React Query)? */
export const reloadsLeadsStore = (kind) => kind === 'convert'
