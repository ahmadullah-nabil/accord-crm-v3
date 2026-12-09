// ─── Assigned manager (step114) ──────────────────────────────────────────────
// ONE helper decides what is written when a manager is chosen, so the new columns
// and the legacy `assignee` text (which the existing RLS policies compare with the
// profile name) can never drift apart.
//
//   a CRM member  → assigned_manager_user_id = their id, assignee = their profile name,
//                   assigned_manager_name = null
//   "Other" text  → assigned_manager_name = the text, assignee = null,
//                   assigned_manager_user_id = null  (visibility falls back to owner_id —
//                   a deliberate limit: the policies cannot see a person outside the CRM)
//   nothing       → all three null
//
// A selection is { value, other }: value '' | a member id | OTHER; other = the typed name.

export const OTHER = '__other__'

/** Selection from a stored row (camelCase app shape). Unknown ids fall back to "no selection". */
export function selectionFromRow(row) {
  if (row?.assignedManagerUserId) return { value: row.assignedManagerUserId, other: '' }
  const name = String(row?.assignedManagerName ?? '').trim()
  if (name) return { value: OTHER, other: name }
  return { value: '', other: '' }
}

export const hasManager = (sel) => Boolean(sel && ((sel.value && sel.value !== OTHER) || (sel.value === OTHER && String(sel.other || '').trim())))

/** Columns in app (camelCase) shape for toDb(). `members` = [{id, name}]. */
export function managerColumns(sel, members = []) {
  if (sel?.value === OTHER) {
    const name = String(sel.other || '').trim()
    return { assignedManagerUserId: null, assignedManagerName: name || null, assignee: null }
  }
  if (sel?.value) {
    const m = members.find((x) => x.id === sel.value)
    return { assignedManagerUserId: sel.value, assignedManagerName: null, assignee: m?.name || null }
  }
  return { assignedManagerUserId: null, assignedManagerName: null, assignee: null }
}

/** Snake_case keys for the RPCs (the database sets `assignee` itself from the profile). */
export function managerRpc(sel) {
  if (sel?.value === OTHER) return { assigned_manager_user_id: null, assigned_manager_name: String(sel.other || '').trim() || null }
  return { assigned_manager_user_id: sel?.value || null, assigned_manager_name: null }
}

/** Display name for a row (member name when known, else the free text, else the legacy assignee). */
export function managerLabel(row, members = []) {
  if (row?.assignedManagerUserId) return members.find((m) => m.id === row.assignedManagerUserId)?.name || row.assignee || ''
  return String(row?.assignedManagerName || row?.assignee || '').trim()
}
