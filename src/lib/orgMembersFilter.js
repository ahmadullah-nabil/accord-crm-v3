// ─── lib/orgMembersFilter.js ──────────────────────────────────────────────────
// step073. profiles RLS (shares_org_with) lets you read anyone you share ANY
// company with, not only the company you are acting in. Lists of people (Members
// page, assignee pickers) are therefore narrowed to the active company here.
// step086: and each row's `role` is replaced by the person's membership role in
// the active company (profiles.role is a legacy copy and may be wrong or stale).
// `roles` null/undefined = "could not find out" → show everyone as-is (old behaviour).
export function scopeToOrg(rows, roles) {
  if (!roles) return rows
  return rows
    .filter((r) => roles.has(r.id))
    .map((r) => ({ ...r, role: roles.get(r.id) || r.role }))
}
